import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { auth, db } from '../firebase.ts';
import {
  Movie,
  User,
  WatchPartyMessage,
  WatchPartyParticipant,
  WatchPartyPoll,
  WatchPartyPollOption,
  WatchPartyPollVote,
  WatchPartyReaction,
  WatchPartyRoom,
} from '../types.ts';
import { handleFirestoreError, OperationType } from './firestoreGuard.ts';
import { getMovieTmdbId, isTvOrSeries } from './streamService.ts';

const PARTY_GUEST_KEY = 'geministream_party_participant_id_v1';

export const generateRoomCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PARTY-${code}`;
};

export const normalizeRoomCode = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Extract ?party=... from pasted full URLs or invite messages containing a URL
  const urlQueryMatch = trimmed.match(/[?&]party=([a-zA-Z0-9\-]+)/i);
  if (urlQueryMatch?.[1]) {
    const extracted = urlQueryMatch[1].toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 32);
    return extracted.startsWith('PARTY-') ? extracted : `PARTY-${extracted}`;
  }

  // Extract PARTY-XXXXXX if embedded inside a longer message
  const embeddedCodeMatch = trimmed.toUpperCase().match(/PARTY-[A-Z0-9]{4,12}/);
  if (embeddedCodeMatch?.[0]) {
    return embeddedCodeMatch[0];
  }

  const cleaned = trimmed.toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 32);
  if (!cleaned) return '';
  if (cleaned.startsWith('PARTY-')) return cleaned;
  // Support users typing just the 6-character code (e.g. K9X4M2 -> PARTY-K9X4M2)
  if (/^[A-Z0-9]{6}$/.test(cleaned)) {
    return `PARTY-${cleaned}`;
  }
  return cleaned;
};

export const getPartyParticipantIdentity = (
  user?: User | null
): { id: string; name: string; avatar: string } => {
  if (auth.currentUser?.uid) {
    const displayName = (auth.currentUser.displayName || user?.name || 'Streamer').trim().slice(0, 80) || 'Streamer';
    return {
      id: auth.currentUser.uid,
      name: displayName,
      avatar: (
        auth.currentUser.photoURL ||
        user?.avatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=E50914&color=fff`
      ).slice(0, 600),
    };
  }
  if (user?.id) {
    const cleanId = user.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120) || 'viewer';
    const displayName = (user.name || 'Viewer').trim().slice(0, 80) || 'Viewer';
    return {
      id: cleanId,
      name: displayName,
      avatar: (
        user.avatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=E50914&color=fff`
      ).slice(0, 600),
    };
  }
  let guestId = 'guest-viewer';
  try {
    const existing = localStorage.getItem(PARTY_GUEST_KEY);
    if (existing) {
      guestId = existing;
    } else {
      guestId = `viewer-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(PARTY_GUEST_KEY, guestId);
    }
  } catch {
    // ignore
  }
  const shortTag = guestId.slice(-4).toUpperCase();
  const displayName = `Guest ${shortTag}`;
  return {
    id: guestId,
    name: displayName,
    avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=27272a&color=fff`,
  };
};

export const createWatchPartyRoom = async (
  movie: Movie,
  options: {
    season?: number;
    episode?: number;
    serverId?: string;
    allowGuestControl?: boolean;
  },
  user?: User | null
): Promise<WatchPartyRoom> => {
  const actor = getPartyParticipantIdentity(user);
  const roomCode = generateRoomCode();
  const now = Date.now();
  const isTv = Boolean(movie.isTv || isTvOrSeries(movie));
  const tmdbId = getMovieTmdbId(movie);

  // If creator isn't signed into Firebase Auth, keep allowGuestControl true so host can update state seamlessly
  const allowGuestControl = auth.currentUser?.uid
    ? options.allowGuestControl !== undefined
      ? options.allowGuestControl
      : true
    : true;

  const roomData: Omit<WatchPartyRoom, 'id'> = {
    roomCode,
    hostId: actor.id.slice(0, 128) || 'host',
    hostName: actor.name.trim().slice(0, 80) || 'Host',
    movieId: String(movie.id || 'movie').trim().slice(0, 128) || 'movie',
    movieTitle: String(movie.title || 'Untitled').trim().slice(0, 200) || 'Untitled',
    moviePoster: String(movie.thumbnail || movie.poster || movie.backdrop || '').slice(0, 1000),
    movieBackdrop: String(movie.backdrop || movie.thumbnail || '').slice(0, 1000),
    movieGenre: String(movie.genre || 'Cinema').slice(0, 120),
    movieYear: Number(movie.year) >= 1900 && Number(movie.year) <= 2100 ? Number(movie.year) : 2024,
    movieIsTv: isTv,
    ...(typeof tmdbId === 'number' && tmdbId > 0 ? { movieTmdbId: tmdbId } : {}),
    season: Math.max(1, Math.min(100, options.season || movie.initialSeason || 1)),
    episode: Math.max(1, Math.min(2000, options.episode || movie.initialEpisode || 1)),
    isPlaying: true,
    currentTimeSeconds: 0,
    serverId: (options.serverId || 'thugtv-primary').slice(0, 64),
    allowGuestControl,
    createdAt: now,
    updatedAt: now,
  };

  const path = `watch_parties/${roomCode}`;
  try {
    await setDoc(doc(db, 'watch_parties', roomCode), roomData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  // Register host participant & welcome system message
  await upsertPartyParticipant(roomCode, actor, true);
  await sendWatchPartyMessage(
    roomCode,
    `${actor.name} started the Watch Party for ${roomData.movieTitle}.`,
    actor,
    true
  );

  return { id: roomCode, ...roomData };
};

export const fetchWatchPartyRoom = async (rawCode: string): Promise<WatchPartyRoom | null> => {
  const roomCode = normalizeRoomCode(rawCode);
  if (!roomCode) return null;
  const path = `watch_parties/${roomCode}`;
  try {
    const snap = await getDoc(doc(db, 'watch_parties', roomCode));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<WatchPartyRoom, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
};

export const upsertPartyParticipant = async (
  roomCode: string,
  actor: { id: string; name: string; avatar: string },
  isHost: boolean
): Promise<void> => {
  const safeParticipantId = actor.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120) || 'viewer';
  const path = `watch_parties/${roomCode}/participants/${safeParticipantId}`;
  try {
    await setDoc(doc(db, 'watch_parties', roomCode, 'participants', safeParticipantId), {
      userId: actor.id.slice(0, 128) || 'viewer',
      name: actor.name.trim().slice(0, 80) || 'Viewer',
      avatar: actor.avatar.slice(0, 600),
      isHost: Boolean(isHost),
      lastSeenAt: Date.now(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // non-fatal presence write
    }
  }
};

export const removePartyParticipant = async (roomCode: string, participantId: string): Promise<void> => {
  const safeId = participantId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  const path = `watch_parties/${roomCode}/participants/${safeId}`;
  try {
    await deleteDoc(doc(db, 'watch_parties', roomCode, 'participants', safeId));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, path);
    } catch {
      // ignore cleanup error
    }
  }
};

export const updateWatchPartyRoomState = async (
  roomCode: string,
  patch: Partial<
    Pick<
      WatchPartyRoom,
      | 'movieId'
      | 'movieTitle'
      | 'moviePoster'
      | 'movieBackdrop'
      | 'movieGenre'
      | 'movieYear'
      | 'movieIsTv'
      | 'movieTmdbId'
      | 'season'
      | 'episode'
      | 'isPlaying'
      | 'currentTimeSeconds'
      | 'serverId'
      | 'allowGuestControl'
    >
  >
): Promise<void> => {
  const path = `watch_parties/${roomCode}`;
  const cleanPatch: Record<string, any> = { updatedAt: Date.now() };
  if (patch.movieId !== undefined) cleanPatch.movieId = String(patch.movieId).slice(0, 128);
  if (patch.movieTitle !== undefined) cleanPatch.movieTitle = String(patch.movieTitle).slice(0, 200);
  if (patch.moviePoster !== undefined) cleanPatch.moviePoster = String(patch.moviePoster).slice(0, 1000);
  if (patch.movieBackdrop !== undefined) cleanPatch.movieBackdrop = String(patch.movieBackdrop).slice(0, 1000);
  if (patch.movieGenre !== undefined) cleanPatch.movieGenre = String(patch.movieGenre).slice(0, 120);
  if (patch.movieYear !== undefined) {
    cleanPatch.movieYear = Math.max(1900, Math.min(2100, Number(patch.movieYear) || 2024));
  }
  if (patch.movieIsTv !== undefined) cleanPatch.movieIsTv = Boolean(patch.movieIsTv);
  if (patch.movieTmdbId !== undefined && Number(patch.movieTmdbId) > 0) {
    cleanPatch.movieTmdbId = Number(patch.movieTmdbId);
  }
  if (patch.season !== undefined) cleanPatch.season = Math.max(1, Math.min(100, Math.floor(patch.season)));
  if (patch.episode !== undefined) cleanPatch.episode = Math.max(1, Math.min(2000, Math.floor(patch.episode)));
  if (patch.isPlaying !== undefined) cleanPatch.isPlaying = Boolean(patch.isPlaying);
  if (patch.currentTimeSeconds !== undefined) {
    cleanPatch.currentTimeSeconds = Math.max(0, Math.min(86400, Number(patch.currentTimeSeconds) || 0));
  }
  if (patch.serverId !== undefined) cleanPatch.serverId = String(patch.serverId).slice(0, 64);
  if (patch.allowGuestControl !== undefined) cleanPatch.allowGuestControl = Boolean(patch.allowGuestControl);

  try {
    await updateDoc(doc(db, 'watch_parties', roomCode), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
};

export const sendWatchPartyMessage = async (
  roomCode: string,
  text: string,
  actor: { id: string; name: string; avatar?: string },
  isSystem: boolean = false
): Promise<void> => {
  const cleanText = text.trim().slice(0, 600);
  if (!cleanText) return;
  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `watch_parties/${roomCode}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'watch_parties', roomCode, 'messages', msgId), {
      senderId: actor.id.slice(0, 128),
      senderName: actor.name.slice(0, 80),
      ...(actor.avatar ? { senderAvatar: actor.avatar.slice(0, 600) } : {}),
      text: cleanText,
      isSystem: Boolean(isSystem),
      createdAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
};

export const sendWatchPartyReaction = async (
  roomCode: string,
  emoji: string,
  actor: { id: string; name: string }
): Promise<void> => {
  const cleanEmoji = emoji.trim().slice(0, 16);
  if (!cleanEmoji) return;
  const reactId = `react-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `watch_parties/${roomCode}/reactions/${reactId}`;
  try {
    await setDoc(doc(db, 'watch_parties', roomCode, 'reactions', reactId), {
      senderId: actor.id.slice(0, 128),
      senderName: actor.name.slice(0, 80),
      emoji: cleanEmoji,
      createdAt: Date.now(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      // non-fatal reaction
    }
  }
};

export const subscribeWatchPartyRoom = (
  roomCode: string,
  onRoom: (room: WatchPartyRoom | null) => void
): (() => void) => {
  const path = `watch_parties/${roomCode}`;
  return onSnapshot(
    doc(db, 'watch_parties', roomCode),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
      } else {
        onRoom({ id: snap.id, ...(snap.data() as Omit<WatchPartyRoom, 'id'>) });
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch {
        // surface via console
      }
    }
  );
};

export const subscribeWatchPartyMessages = (
  roomCode: string,
  onMessages: (msgs: WatchPartyMessage[]) => void
): (() => void) => {
  const path = `watch_parties/${roomCode}/messages`;
  const q = query(
    collection(db, 'watch_parties', roomCode, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: WatchPartyMessage[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WatchPartyMessage, 'id'>) });
      });
      onMessages(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // non-fatal
      }
    }
  );
};

export const subscribeWatchPartyReactions = (
  roomCode: string,
  onReaction: (reaction: WatchPartyReaction) => void
): (() => void) => {
  const path = `watch_parties/${roomCode}/reactions`;
  const mountedAt = Date.now() - 2000;
  const seen = new Set<string>();
  const q = query(
    collection(db, 'watch_parties', roomCode, 'reactions'),
    orderBy('createdAt', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      snap.forEach((d) => {
        if (seen.has(d.id)) return;
        const data = d.data() as Omit<WatchPartyReaction, 'id'>;
        seen.add(d.id);
        if (data.createdAt >= mountedAt) {
          onReaction({ id: d.id, ...data });
        }
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // non-fatal
      }
    }
  );
};

export const subscribeWatchPartyParticipants = (
  roomCode: string,
  onParticipants: (list: WatchPartyParticipant[]) => void
): (() => void) => {
  const path = `watch_parties/${roomCode}/participants`;
  const q = query(collection(db, 'watch_parties', roomCode, 'participants'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list: WatchPartyParticipant[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WatchPartyParticipant, 'id'>) });
      });
      list.sort((a, b) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0) || b.lastSeenAt - a.lastSeenAt);
      onParticipants(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // non-fatal
      }
    }
  );
};

// ============================================================
// WATCH PARTY HOST POLLS ("VOTE NEXT MOVIE")
// ============================================================

export const createWatchPartyPoll = async (
  roomCode: string,
  question: string,
  options: WatchPartyPollOption[],
  actor: { id: string; name: string }
): Promise<WatchPartyPoll> => {
  const cleanQuestion = (question || 'What should we watch next?').trim().slice(0, 160) || 'What should we watch next?';
  const cleanOptions = options.slice(0, 4).map((opt, idx) => ({
    id: (opt.id || `opt-${idx + 1}`).replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 48) || `opt-${idx + 1}`,
    movieId: String(opt.movieId || opt.id).slice(0, 128),
    title: String(opt.title || 'Untitled').trim().slice(0, 120),
    poster: String(opt.poster || '').slice(0, 1000),
    year: typeof opt.year === 'number' && Number.isFinite(opt.year) ? opt.year : 2024,
    isTv: Boolean(opt.isTv),
    ...(typeof opt.tmdbId === 'number' && opt.tmdbId > 0 ? { tmdbId: opt.tmdbId } : {}),
  }));
  if (cleanOptions.length < 2) {
    throw new Error('A poll needs at least 2 movie options.');
  }

  const now = Date.now();
  const pollId = `poll-${now}-${Math.random().toString(36).slice(2, 6)}`;
  const pollPayload = {
    question: cleanQuestion,
    creatorId: actor.id.slice(0, 128) || 'host',
    creatorName: actor.name.trim().slice(0, 80) || 'Host',
    status: 'open' as const,
    options: cleanOptions,
    createdAt: now,
    updatedAt: now,
  };

  const path = `watch_parties/${roomCode}/polls/${pollId}`;
  try {
    await setDoc(doc(db, 'watch_parties', roomCode, 'polls', pollId), pollPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return { id: pollId, ...pollPayload };
};

export const voteWatchPartyPoll = async (
  roomCode: string,
  pollId: string,
  optionId: string,
  actor: { id: string; name: string }
): Promise<void> => {
  const safeVoterId = actor.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120) || 'viewer';
  const path = `watch_parties/${roomCode}/polls/${pollId}/votes/${safeVoterId}`;
  try {
    await setDoc(doc(db, 'watch_parties', roomCode, 'polls', pollId, 'votes', safeVoterId), {
      voterId: actor.id.slice(0, 128) || 'viewer',
      voterName: actor.name.trim().slice(0, 80) || 'Viewer',
      optionId: optionId.slice(0, 64),
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
};

export const closeWatchPartyPoll = async (
  roomCode: string,
  pollId: string,
  winnerOptionId?: string
): Promise<void> => {
  const path = `watch_parties/${roomCode}/polls/${pollId}`;
  try {
    await updateDoc(doc(db, 'watch_parties', roomCode, 'polls', pollId), {
      status: 'closed',
      ...(winnerOptionId ? { winnerOptionId: winnerOptionId.slice(0, 64) } : {}),
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
};

export const subscribeWatchPartyPolls = (
  roomCode: string,
  onPolls: (polls: WatchPartyPoll[]) => void
): (() => void) => {
  const path = `watch_parties/${roomCode}/polls`;
  const q = query(
    collection(db, 'watch_parties', roomCode, 'polls'),
    orderBy('createdAt', 'desc'),
    limit(8)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: WatchPartyPoll[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WatchPartyPoll, 'id'>) });
      });
      onPolls(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // non-fatal
      }
    }
  );
};

export const subscribeWatchPartyPollVotes = (
  roomCode: string,
  pollId: string,
  onVotes: (votes: WatchPartyPollVote[]) => void
): (() => void) => {
  const path = `watch_parties/${roomCode}/polls/${pollId}/votes`;
  const q = query(collection(db, 'watch_parties', roomCode, 'polls', pollId, 'votes'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: WatchPartyPollVote[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WatchPartyPollVote, 'id'>) });
      });
      onVotes(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // non-fatal
      }
    }
  );
};

export const getWatchPartyShareUrl = (roomCode: string): string => {
  try {
    const url = new URL(window.location.href);
    // Convert private AI Studio dev preview host to the public Shared App URL so friends can open it
    if (/^ais-dev-/i.test(url.hostname)) {
      url.hostname = url.hostname.replace(/^ais-dev-/i, 'ais-pre-');
    }
    url.search = '';
    url.hash = '';
    url.searchParams.set('party', roomCode);
    return url.toString();
  } catch {
    return `${window.location.origin}/?party=${encodeURIComponent(roomCode)}`;
  }
};

export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe clipboard contexts
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};
