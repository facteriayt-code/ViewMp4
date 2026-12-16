import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Users,
  Copy,
  Check,
  Send,
  Play,
  SkipForward,
  Search,
  Tv,
  Film,
  Layers,
  MessageSquare,
  Loader2,
  LogOut,
  ShieldCheck,
  RefreshCw,
  Share2,
  Link2,
  Pause,
  Volume2,
  Zap,
  Wrench,
  SlidersHorizontal,
  BarChart3,
  Plus,
  Trophy,
  Sparkles,
} from 'lucide-react';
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
import {
  closeWatchPartyPoll,
  copyTextToClipboard,
  createWatchPartyPoll,
  createWatchPartyRoom,
  fetchWatchPartyRoom,
  getPartyParticipantIdentity,
  getWatchPartyShareUrl,
  normalizeRoomCode,
  removePartyParticipant,
  sendWatchPartyMessage,
  sendWatchPartyReaction,
  subscribeWatchPartyMessages,
  subscribeWatchPartyParticipants,
  subscribeWatchPartyPolls,
  subscribeWatchPartyPollVotes,
  subscribeWatchPartyReactions,
  subscribeWatchPartyRoom,
  updateWatchPartyRoomState,
  upsertPartyParticipant,
  voteWatchPartyPoll,
} from '../services/watchPartyService.ts';
import {
  getMovieImdbId,
  getMovieStreamServers,
  getMovieTmdbId,
  isIndianContent,
  isTvOrSeries,
  StreamServer,
} from '../services/streamService.ts';
import {
  DirectoryMatchResponse,
  DirectStreamQuality,
  DIRECT_QUALITY_OPTIONS,
  getChromeMkvStreamUrl,
  getGhuriStreamUrl,
  GhuriMatchResponse,
  isVerifiedFsPlusUrl,
  matchMovieInDirectory,
  matchMovieInGhuri,
} from '../services/movieDirectoryService.ts';

interface WatchPartyModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  catalogMovies: Movie[];
  initialMovie?: Movie | null;
  initialSeason?: number;
  initialEpisode?: number;
  initialRoomCode?: string | null;
}

const REACTION_EMOJIS = ['🔥', '😂', '😮', '❤️', '👏', '🍿', '🤯', '💀'];

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=600&auto=format&fit=crop';

interface FloatingReaction extends WatchPartyReaction {
  leftPercent: number;
  driftPx: number;
  durationMs: number;
}

// Map any legacy server ID aliases to real streamService IDs
const normalizeServerId = (rawId?: string): string => {
  if (!rawId) return 'ghuri-direct';
  if (rawId === 'ghuri') return 'ghuri-direct';
  if (rawId === 'plus' || rawId === 'fsplus') return 'fsplus-direct';
  if (rawId === 'thugtv') return 'thugtv-primary';
  if (rawId === 'filmu') return 'filmu-primary';
  if (rawId === 'streamrip') return 'streamrip-primary';
  if (rawId === 'autoembed') return 'autoembed-mirror';
  if (rawId === 'vidrock') return 'vidrock-stream';
  return rawId;
};

const formatClockTime = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

export const WatchPartyModal: React.FC<WatchPartyModalProps> = ({
  isOpen,
  onClose,
  user,
  catalogMovies,
  initialMovie = null,
  initialSeason = 1,
  initialEpisode = 1,
  initialRoomCode = null,
}) => {
  const actor = useMemo(() => getPartyParticipantIdentity(user), [user]);

  // Lobby state
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(initialMovie);
  const [lobbySearch, setLobbySearch] = useState('');
  const [lobbySeason, setLobbySeason] = useState(initialSeason);
  const [lobbyEpisode, setLobbyEpisode] = useState(initialEpisode);
  const [lobbyServerId, setLobbyServerId] = useState<'ghuri-direct' | 'fsplus-direct' | 'thugtv-primary'>('ghuri-direct');
  const [allowGuestControl, setAllowGuestControl] = useState(true);
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode || '');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Active Room state
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<WatchPartyRoom | null>(null);
  const [messages, setMessages] = useState<WatchPartyMessage[]>([]);
  const [participants, setParticipants] = useState<WatchPartyParticipant[]>([]);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showInvitePopover, setShowInvitePopover] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'chat' | 'polls'>('chat');
  const [polls, setPolls] = useState<WatchPartyPoll[]>([]);
  const [activePollVotes, setActivePollVotes] = useState<WatchPartyPollVote[]>([]);
  const [showCreatePoll, setShowCreatePoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('What should we watch next?');
  const [pollDraftMovies, setPollDraftMovies] = useState<Movie[]>([]);
  const [pollMovieSearch, setPollMovieSearch] = useState('');
  const [isLaunchingPoll, setIsLaunchingPoll] = useState(false);
  const [showMovieSwitcher, setShowMovieSwitcher] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [iframeReloadNonce, setIframeReloadNonce] = useState(0);
  const [adShieldEnabled, setAdShieldEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('geministream_server_ad_shield');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [roomNotice, setRoomNotice] = useState<string | null>(null);

  // Direct HD Servers state (Ghuri Hindi/HD Direct + Plus Direct HD)
  const [ghuriMatch, setGhuriMatch] = useState<GhuriMatchResponse | null>(null);
  const [ghuriStatus, setGhuriStatus] = useState<'idle' | 'checking' | 'matched' | 'not-found'>('idle');
  const [ghuriUseRemux, setGhuriUseRemux] = useState(false);
  const [ghuriAudioTrack, setGhuriAudioTrack] = useState(0);
  const [directoryMatch, setDirectoryMatch] = useState<DirectoryMatchResponse | null>(null);
  const [directoryStatus, setDirectoryStatus] = useState<'idle' | 'checking' | 'matched' | 'not-found'>('idle');
  const [plusUseMkvFix, setPlusUseMkvFix] = useState(false);
  const [directQuality, setDirectQuality] = useState<DirectStreamQuality>('auto');
  const [remuxStartSec, setRemuxStartSec] = useState(0);
  const [directAutoplayBlocked, setDirectAutoplayBlocked] = useState(false);
  const [directPlaybackError, setDirectPlaybackError] = useState<string | null>(null);
  const [localVideoTime, setLocalVideoTime] = useState(0);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const roomRef = useRef<WatchPartyRoom | null>(null);
  const invitePopoverRef = useRef<HTMLDivElement | null>(null);
  const directVideoRef = useRef<HTMLVideoElement | null>(null);
  const isApplyingRemoteSyncRef = useRef(false);
  const lastLocalSyncPushRef = useRef(0);
  const ghuriStatusRef = useRef<'idle' | 'checking' | 'matched' | 'not-found'>('idle');
  const directoryStatusRef = useRef<'idle' | 'checking' | 'matched' | 'not-found'>('idle');

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const showTempNotice = (msg: string) => {
    setRoomNotice(msg);
    setTimeout(() => {
      setRoomNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Close invite popover when clicking outside
  useEffect(() => {
    if (!showInvitePopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (invitePopoverRef.current && !invitePopoverRef.current.contains(e.target as Node)) {
        setShowInvitePopover(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showInvitePopover]);

  // Sync initialMovie / initialRoomCode when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setLobbyError(null);
    if (initialMovie) {
      setSelectedMovie(initialMovie);
      setLobbySeason(initialSeason || initialMovie.initialSeason || 1);
      setLobbyEpisode(initialEpisode || initialMovie.initialEpisode || 1);
    } else if (!selectedMovie && catalogMovies.length > 0) {
      setSelectedMovie(catalogMovies[0]);
    }
  }, [isOpen, initialMovie, initialSeason, initialEpisode, catalogMovies]);

  // Auto-join if opened with a deep-linked room code
  useEffect(() => {
    if (!isOpen || !initialRoomCode || activeRoomCode) return;
    const normalized = normalizeRoomCode(initialRoomCode);
    if (!normalized) return;
    setJoinCodeInput(normalized);
    let active = true;
    setIsBusy(true);
    setLobbyError(null);
    fetchWatchPartyRoom(normalized)
      .then(async (found) => {
        if (!active) return;
        if (!found) {
          setLobbyError(`Room "${normalized}" was not found or has ended.`);
          return;
        }
        setRoom(found);
        setActiveRoomCode(found.roomCode);
        await upsertPartyParticipant(found.roomCode, actor, found.hostId === actor.id);
        await sendWatchPartyMessage(found.roomCode, `${actor.name} joined the party.`, actor, true).catch(() => {});
      })
      .catch(() => {
        if (active) setLobbyError('Unable to join Watch Party room. Please check the code.');
      })
      .finally(() => {
        if (active) setIsBusy(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, initialRoomCode, activeRoomCode, actor]);

  // Real-time Firestore subscriptions for active room
  useEffect(() => {
    if (!activeRoomCode) return;
    const unsubRoom = subscribeWatchPartyRoom(activeRoomCode, (updated) => {
      if (updated) setRoom(updated);
    });
    const unsubMsgs = subscribeWatchPartyMessages(activeRoomCode, (msgs) => {
      setMessages(msgs);
    });
    const unsubUsers = subscribeWatchPartyParticipants(activeRoomCode, (list) => {
      setParticipants(list);
    });
    const unsubReactions = subscribeWatchPartyReactions(activeRoomCode, (reaction) => {
      const durationMs = 2700 + Math.floor(Math.random() * 900);
      const floating: FloatingReaction = {
        ...reaction,
        leftPercent: 10 + Math.floor(Math.random() * 78),
        driftPx: Math.floor(Math.random() * 44) - 22,
        durationMs,
      };
      setFloatingReactions((prev) => [...prev.slice(-18), floating]);
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, durationMs + 150);
    });
    const unsubPolls = subscribeWatchPartyPolls(activeRoomCode, (list) => {
      setPolls(list);
    });

    // Heartbeat presence every 45s using fresh roomRef
    const heartbeat = setInterval(() => {
      void upsertPartyParticipant(
        activeRoomCode,
        actor,
        roomRef.current?.hostId === actor.id
      );
    }, 45000);

    return () => {
      clearInterval(heartbeat);
      unsubRoom();
      unsubMsgs();
      unsubUsers();
      unsubReactions();
      unsubPolls();
    };
  }, [activeRoomCode, actor.id, actor.name, actor.avatar]);

  const activePoll = useMemo(() => {
    return polls.find((p) => p.status === 'open') || polls[0] || null;
  }, [polls]);

  useEffect(() => {
    if (!activeRoomCode || !activePoll?.id) {
      setActivePollVotes([]);
      return;
    }
    return subscribeWatchPartyPollVotes(activeRoomCode, activePoll.id, (votes) => {
      setActivePollVotes(votes);
    });
  }, [activeRoomCode, activePoll?.id]);

  const pollSearchMatches = useMemo(() => {
    const q = pollMovieSearch.trim().toLowerCase();
    const selectedIds = new Set(pollDraftMovies.map((m) => m.id));
    const filtered = catalogMovies.filter((m) => {
      if (selectedIds.has(m.id)) return false;
      if (!q) return m.id !== room?.movieId;
      return m.title.toLowerCase().includes(q) || (m.genre || '').toLowerCase().includes(q);
    });
    return filtered.slice(0, 8);
  }, [catalogMovies, pollMovieSearch, pollDraftMovies, room?.movieId]);

  // Auto-scroll chat to newest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  const lobbyFilteredMovies = useMemo(() => {
    const q = lobbySearch.trim().toLowerCase();
    const list = q
      ? catalogMovies.filter(
          (m) => m.title.toLowerCase().includes(q) || (m.genre || '').toLowerCase().includes(q)
        )
      : catalogMovies;
    return list.slice(0, 18);
  }, [catalogMovies, lobbySearch]);

  const switcherFilteredMovies = useMemo(() => {
    const q = switcherQuery.trim().toLowerCase();
    const list = q
      ? catalogMovies.filter(
          (m) => m.title.toLowerCase().includes(q) || (m.genre || '').toLowerCase().includes(q)
        )
      : catalogMovies;
    return list.slice(0, 16);
  }, [catalogMovies, switcherQuery]);

  // Resolve full Movie object for active room
  const resolvedRoomMovie: Movie | null = useMemo(() => {
    if (!room) return null;
    const catalogMatch = catalogMovies.find((m) => m.id === room.movieId);
    return {
      ...(catalogMatch || {}),
      id: room.movieId,
      title: room.movieTitle,
      description: catalogMatch?.description || '',
      thumbnail: room.moviePoster || catalogMatch?.thumbnail || '',
      backdrop: room.movieBackdrop || catalogMatch?.backdrop || '',
      genre: room.movieGenre || catalogMatch?.genre || 'Cinema',
      year: room.movieYear || catalogMatch?.year || 2024,
      rating: catalogMatch?.rating || (room.movieIsTv ? 'TV-14' : 'PG-13'),
      views: catalogMatch?.views || 0,
      isTv: room.movieIsTv,
      tmdbId: room.movieTmdbId ?? catalogMatch?.tmdbId,
      watchmodeId: room.movieTmdbId ?? catalogMatch?.watchmodeId,
    };
  }, [room, catalogMovies]);

  // Parallel Auto-Match for Ghuri Hindi/HD Direct & Plus Direct HD whenever active room title/episode changes
  useEffect(() => {
    if (!room || !resolvedRoomMovie) {
      setGhuriMatch(null);
      setGhuriStatus('idle');
      ghuriStatusRef.current = 'idle';
      setDirectoryMatch(null);
      setDirectoryStatus('idle');
      directoryStatusRef.current = 'idle';
      return;
    }

    let cancelled = false;
    const alreadyFsPlus =
      resolvedRoomMovie.directorySource === 'fs.plus.net.bd' &&
      Boolean(resolvedRoomMovie.videoUrl && isVerifiedFsPlusUrl(resolvedRoomMovie.videoUrl));

    setGhuriMatch(null);
    setGhuriUseRemux(false);
    setGhuriAudioTrack(0);
    setGhuriStatus('checking');
    ghuriStatusRef.current = 'checking';

    setDirectoryMatch(null);
    setPlusUseMkvFix(false);
    setDirectQuality('auto');
    setRemuxStartSec(0);
    setDirectPlaybackError(null);
    setDirectAutoplayBlocked(false);
    setDirectoryStatus(alreadyFsPlus ? 'matched' : 'checking');
    directoryStatusRef.current = alreadyFsPlus ? 'matched' : 'checking';

    const matchParams = {
      title: resolvedRoomMovie.title,
      year: resolvedRoomMovie.year,
      tmdbId: getMovieTmdbId(resolvedRoomMovie),
      imdbId: getMovieImdbId(resolvedRoomMovie),
      isTv: Boolean(room.movieIsTv),
      isIndian: isIndianContent(resolvedRoomMovie),
      season: room.season,
      episode: room.episode,
    };

    const autoFallbackIfCurrent = (failedId: 'ghuri-direct' | 'fsplus-direct') => {
      const currentRoom = roomRef.current;
      if (!currentRoom) return;
      const currId = normalizeServerId(currentRoom.serverId);
      if (currId !== failedId) return;

      if (failedId === 'ghuri-direct') {
        if (directoryStatusRef.current === 'matched' || directoryStatusRef.current === 'checking') {
          setRoom((prev) => (prev ? { ...prev, serverId: 'fsplus-direct' } : prev));
          return;
        }
        setRoom((prev) => (prev ? { ...prev, serverId: 'thugtv-primary' } : prev));
        showTempNotice('Title not on Ghuri/Plus Direct — switched to ThugTV 4K');
        return;
      }

      if (failedId === 'fsplus-direct') {
        if (ghuriStatusRef.current === 'matched') {
          setRoom((prev) => (prev ? { ...prev, serverId: 'ghuri-direct' } : prev));
          return;
        }
        setRoom((prev) => (prev ? { ...prev, serverId: 'thugtv-primary' } : prev));
        showTempNotice('Title not on Plus Direct HD — switched to ThugTV 4K');
      }
    };

    // 1. Auto-match Ghuri Hindi/HD Direct
    matchMovieInGhuri(matchParams)
      .then((res) => {
        if (cancelled) return;
        if (res?.found && res.videoPath && res.streamUrl) {
          setGhuriMatch(res);
          setGhuriStatus('matched');
          ghuriStatusRef.current = 'matched';
          setGhuriAudioTrack(typeof res.defaultAudioTrack === 'number' ? res.defaultAudioTrack : 0);
          setGhuriUseRemux(Boolean(res.needsAudioFix && res.canTranscodeMkv));
          return;
        }
        setGhuriStatus('not-found');
        ghuriStatusRef.current = 'not-found';
        autoFallbackIfCurrent('ghuri-direct');
      })
      .catch(() => {
        if (cancelled) return;
        setGhuriStatus('not-found');
        ghuriStatusRef.current = 'not-found';
        autoFallbackIfCurrent('ghuri-direct');
      });

    // 2. Auto-match Plus Direct HD (fs.plus.net.bd)
    if (!alreadyFsPlus) {
      matchMovieInDirectory(matchParams)
        .then((res) => {
          if (cancelled) return;
          if (res?.found && res.video?.directUrl && isVerifiedFsPlusUrl(res.video.directUrl)) {
            setDirectoryMatch(res);
            setDirectoryStatus('matched');
            directoryStatusRef.current = 'matched';
            setPlusUseMkvFix(Boolean(res.isMkv && res.needsAudioFix && res.canTranscodeMkv));
            return;
          }
          setDirectoryStatus('not-found');
          directoryStatusRef.current = 'not-found';
          autoFallbackIfCurrent('fsplus-direct');
        })
        .catch(() => {
          if (cancelled) return;
          setDirectoryStatus('not-found');
          directoryStatusRef.current = 'not-found';
          autoFallbackIfCurrent('fsplus-direct');
        });
    }

    return () => {
      cancelled = true;
    };
  }, [room?.movieId, room?.movieTitle, room?.season, room?.episode, room?.movieIsTv, resolvedRoomMovie]);

  // Build real, working server list: Ghuri Direct + Plus Direct HD + Embed Servers
  const availableServers: StreamServer[] = useMemo(() => {
    if (!room || !resolvedRoomMovie) return [];

    const ghuriServer: StreamServer =
      ghuriMatch?.found && ghuriMatch.videoPath && ghuriMatch.streamUrl
        ? {
            id: 'ghuri-direct',
            name: `Ghuri Direct HD (${ghuriMatch.quality || 'HD'})`,
            badge: 'Live Sync • Zero Ads',
            url: ghuriMatch.streamUrl,
            type: 'video',
            quality: ghuriMatch.quality || '1080p',
            description: 'Direct ad-free stream with frame-accurate Watch Party sync',
            isGhuriDirect: true,
            ghuriVideoPath: ghuriMatch.videoPath,
            ghuriAudioTracks: ghuriMatch.audioTracks || [],
            isMkv: Boolean(ghuriMatch.isMkv),
            needsAudioFix: Boolean(ghuriMatch.needsAudioFix),
            canTranscodeMkv: Boolean(ghuriMatch.canTranscodeMkv),
            durationSeconds: ghuriMatch.durationSeconds ?? null,
          }
        : {
            id: 'ghuri-direct',
            name:
              ghuriStatus === 'checking'
                ? 'Ghuri Direct HD (Checking...)'
                : 'Ghuri Direct HD (Not found)',
            badge: ghuriStatus === 'checking' ? 'Checking' : 'Unavailable',
            url: '',
            type: 'video',
            quality: '1080p',
            description: 'Checking Ghuri direct server',
            isGhuriDirect: true,
          };

    const existingFsPlus =
      resolvedRoomMovie.directorySource === 'fs.plus.net.bd' &&
      resolvedRoomMovie.videoUrl &&
      isVerifiedFsPlusUrl(resolvedRoomMovie.videoUrl);

    const plusServer: StreamServer =
      directoryMatch?.found && directoryMatch.video?.directUrl
        ? {
            id: 'fsplus-direct',
            name: `Plus Direct HD (${directoryMatch.video.quality || 'HD'})`,
            badge: 'Live Sync • Zero Ads',
            url: directoryMatch.video.directUrl,
            rawDirectUrl: directoryMatch.video.directUrl,
            directoryHref: directoryMatch.video.href,
            subtitleUrl: directoryMatch.subtitleUrl || undefined,
            type: 'video',
            quality: directoryMatch.video.quality || '1080p',
            description: 'Direct Plus HD stream with real-time Watch Party sync',
            isDirectDirectory: true,
            isMkv: Boolean(directoryMatch.isMkv),
            needsAudioFix: Boolean(directoryMatch.needsAudioFix),
            canTranscodeMkv: Boolean(directoryMatch.canTranscodeMkv),
            durationSeconds: directoryMatch.durationSeconds ?? null,
          }
        : existingFsPlus
          ? {
              id: 'fsplus-direct',
              name: 'Plus Direct HD (Ready)',
              badge: 'Live Sync • Zero Ads',
              url: resolvedRoomMovie.videoUrl!,
              rawDirectUrl: resolvedRoomMovie.videoUrl!,
              subtitleUrl: resolvedRoomMovie.subtitleUrl,
              type: 'video',
              quality: resolvedRoomMovie.rating || '1080p',
              description: 'Direct Plus HD stream with real-time Watch Party sync',
              isDirectDirectory: true,
            }
          : {
              id: 'fsplus-direct',
              name:
                directoryStatus === 'checking'
                  ? 'Plus Direct HD (Checking...)'
                  : 'Plus Direct HD (Not found)',
              badge: directoryStatus === 'checking' ? 'Checking' : 'Unavailable',
              url: '',
              type: 'video',
              quality: '1080p',
              description: 'Checking Plus Direct HD server',
              isDirectDirectory: true,
            };

    const embeds = getMovieStreamServers(resolvedRoomMovie, room.season, room.episode).filter(
      (s) => s.type === 'iframe' && Boolean(s.url)
    );
    return [ghuriServer, plusServer, ...embeds];
  }, [room, resolvedRoomMovie, ghuriMatch, ghuriStatus, directoryMatch, directoryStatus]);

  const activeServer: StreamServer | null = useMemo(() => {
    if (!room || availableServers.length === 0) return null;
    const normalizedId = normalizeServerId(room.serverId);
    return (
      availableServers.find((s) => s.id === normalizedId) ||
      availableServers.find((s) => s.id === 'thugtv-primary') ||
      availableServers[0]
    );
  }, [room, availableServers]);

  const isDirectVideoMode = activeServer?.type === 'video';

  // Compute active direct HTML5 <video> URL for Ghuri or Plus Direct HD
  const resolvedDirectVideoUrl = useMemo(() => {
    if (!activeServer || activeServer.type !== 'video') return null;
    if (activeServer.id === 'ghuri-direct') {
      if (!activeServer.ghuriVideoPath) return null;
      if ((ghuriUseRemux && activeServer.canTranscodeMkv) || directQuality !== 'auto') {
        return getGhuriStreamUrl(activeServer.ghuriVideoPath, {
          transcode: true,
          audioTrack: ghuriAudioTrack,
          startSec: remuxStartSec,
          quality: directQuality,
        });
      }
      return getGhuriStreamUrl(activeServer.ghuriVideoPath);
    }
    if (activeServer.id === 'fsplus-direct') {
      const dirHref =
        activeServer.directoryHref ||
        (activeServer.rawDirectUrl && isVerifiedFsPlusUrl(activeServer.rawDirectUrl)
          ? (() => {
              try {
                return new URL(activeServer.rawDirectUrl!).pathname;
              } catch {
                return null;
              }
            })()
          : null);
      if (dirHref && ((plusUseMkvFix && activeServer.canTranscodeMkv) || directQuality !== 'auto')) {
        return getChromeMkvStreamUrl(dirHref, remuxStartSec, false, directQuality);
      }
      return activeServer.rawDirectUrl || activeServer.url || null;
    }
    return activeServer.url || null;
  }, [activeServer, ghuriUseRemux, ghuriAudioTrack, plusUseMkvFix, directQuality, remuxStartSec]);

  // Apply real-time Firestore playback sync (play / pause / timestamp) to native <video> element
  const applyRemoteDirectSync = (targetRoom: WatchPartyRoom | null, forceSeek = false) => {
    const video = directVideoRef.current;
    if (!video || !targetRoom || !isDirectVideoMode || !resolvedDirectVideoUrl) return;

    const elapsedSinceUpdate = targetRoom.isPlaying
      ? Math.max(0, (Date.now() - (targetRoom.updatedAt || Date.now())) / 1000)
      : 0;
    let targetSec = Math.max(0, (targetRoom.currentTimeSeconds || 0) + elapsedSinceUpdate);
    if (Number.isFinite(video.duration) && video.duration > 2) {
      targetSec = Math.min(targetSec, Math.max(0, video.duration - 1));
    }

    const drift = Math.abs((video.currentTime || 0) - targetSec);
    isApplyingRemoteSyncRef.current = true;

    if (video.readyState >= 1 && (forceSeek || drift > 2.6)) {
      try {
        video.currentTime = targetSec;
      } catch {
        // ignore seek before seekable
      }
    }

    if (targetRoom.isPlaying && video.paused) {
      video
        .play()
        .then(() => {
          setDirectAutoplayBlocked(false);
        })
        .catch(() => {
          setDirectAutoplayBlocked(true);
        });
    } else if (!targetRoom.isPlaying && !video.paused) {
      video.pause();
    }

    window.setTimeout(() => {
      isApplyingRemoteSyncRef.current = false;
    }, 450);
  };

  useEffect(() => {
    if (!room || !isDirectVideoMode || !resolvedDirectVideoUrl) return;
    applyRemoteDirectSync(room, false);
  }, [room?.isPlaying, room?.currentTimeSeconds, room?.updatedAt, isDirectVideoMode, resolvedDirectVideoUrl]);

  const inviteShareUrl = useMemo(() => {
    if (!room) return '';
    return getWatchPartyShareUrl(room.roomCode);
  }, [room]);

  if (!isOpen) return null;

  const canControl = Boolean(room && (room.hostId === actor.id || room.allowGuestControl));

  const pushDirectPlaybackState = async (isPlaying: boolean, currentSeconds: number, announce?: string) => {
    if (!room || !canControl) return;
    const now = Date.now();
    if (now - lastLocalSyncPushRef.current < 350 && !announce) return;
    lastLocalSyncPushRef.current = now;
    const safeSec = Math.max(0, Math.floor(currentSeconds || 0));
    setRoom((prev) =>
      prev ? { ...prev, isPlaying, currentTimeSeconds: safeSec, updatedAt: now } : prev
    );
    try {
      await updateWatchPartyRoomState(room.roomCode, {
        isPlaying,
        currentTimeSeconds: safeSec,
      });
      if (announce) {
        showTempNotice(announce);
      }
    } catch {
      // non-fatal sync push
    }
  };

  const handleDirectVideoPlay = () => {
    setDirectAutoplayBlocked(false);
    if (isApplyingRemoteSyncRef.current || !canControl || !directVideoRef.current) return;
    void pushDirectPlaybackState(true, directVideoRef.current.currentTime + remuxStartSec);
  };

  const handleDirectVideoPause = () => {
    if (isApplyingRemoteSyncRef.current || !canControl || !directVideoRef.current) return;
    void pushDirectPlaybackState(false, directVideoRef.current.currentTime + remuxStartSec);
  };

  const handleDirectVideoSeeked = () => {
    if (isApplyingRemoteSyncRef.current || !canControl || !directVideoRef.current) return;
    const sec = directVideoRef.current.currentTime + remuxStartSec;
    void pushDirectPlaybackState(!directVideoRef.current.paused, sec, `Synced everyone to ${formatClockTime(sec)}`);
  };

  const handleToggleDirectPlayPause = () => {
    const video = directVideoRef.current;
    if (!video || !room || !canControl) return;
    if (video.paused) {
      video.play().catch(() => setDirectAutoplayBlocked(true));
      void pushDirectPlaybackState(true, video.currentTime + remuxStartSec, 'Resumed for everyone');
    } else {
      video.pause();
      void pushDirectPlaybackState(false, video.currentTime + remuxStartSec, 'Paused for everyone');
    }
  };

  const handleCreateRoom = async () => {
    if (!selectedMovie) {
      setLobbyError('Please choose a movie or series first.');
      return;
    }
    setIsBusy(true);
    setLobbyError(null);
    try {
      const created = await createWatchPartyRoom(
        selectedMovie,
        {
          season: lobbySeason,
          episode: lobbyEpisode,
          serverId: lobbyServerId,
          allowGuestControl,
        },
        user
      );
      setRoom(created);
      setActiveRoomCode(created.roomCode);
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('party', created.roomCode);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore
      }
    } catch (err) {
      console.error('Watch Party create error:', err);
      setLobbyError('Could not create Watch Party room. Please check your connection and try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(joinCodeInput);
    if (!code) {
      setLobbyError('Enter a valid room code (e.g. PARTY-K9X4M2) or paste an invite link.');
      return;
    }
    setIsBusy(true);
    setLobbyError(null);
    try {
      const found = await fetchWatchPartyRoom(code);
      if (!found) {
        setLobbyError(`No active room found for code "${code}".`);
        return;
      }
      setRoom(found);
      setActiveRoomCode(found.roomCode);
      await upsertPartyParticipant(found.roomCode, actor, found.hostId === actor.id);
      await sendWatchPartyMessage(found.roomCode, `${actor.name} joined the Watch Party.`, actor, true).catch(() => {});
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('party', found.roomCode);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore
      }
    } catch (err) {
      console.error('Watch Party join error:', err);
      setLobbyError('Failed to join Watch Party. Please verify the room code and try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleLeaveParty = async () => {
    if (activeRoomCode) {
      await sendWatchPartyMessage(activeRoomCode, `${actor.name} left the party.`, actor, true).catch(() => {});
      await removePartyParticipant(activeRoomCode, actor.id).catch(() => {});
    }
    setActiveRoomCode(null);
    setRoom(null);
    setMessages([]);
    setParticipants([]);
    setShowInvitePopover(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('party');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
    onClose();
  };

  const handleCopyInviteLink = async () => {
    if (!inviteShareUrl) return;
    const ok = await copyTextToClipboard(inviteShareUrl);
    if (ok) {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2200);
      showTempNotice('Invite link copied!');
    }
  };

  const handleCopyRoomCode = async () => {
    if (!room) return;
    const ok = await copyTextToClipboard(room.roomCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2200);
      showTempNotice(`Room code ${room.roomCode} copied!`);
    }
  };

  const handleNativeShare = async () => {
    if (!room || !inviteShareUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Watch Party: ${room.movieTitle}`,
          text: `Join my Watch Party for ${room.movieTitle} (Room Code: ${room.roomCode})`,
          url: inviteShareUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyInviteLink();
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    try {
      await sendWatchPartyMessage(room.roomCode, text, actor, false);
    } catch {
      showTempNotice('Could not send message. Please try again.');
    }
  };

  const handleSendReaction = async (emoji: string) => {
    if (!room) return;
    try {
      await sendWatchPartyReaction(room.roomCode, emoji, actor);
    } catch {
      // non-fatal
    }
  };

  const handleAutoPickPollMovies = () => {
    const pool = catalogMovies.filter((m) => m.id !== room?.movieId);
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    setPollDraftMovies(shuffled);
  };

  const handleLaunchPoll = async () => {
    if (!room || pollDraftMovies.length < 2) return;
    setIsLaunchingPoll(true);
    try {
      const options: WatchPartyPollOption[] = pollDraftMovies.slice(0, 4).map((m, idx) => ({
        id: `opt-${idx + 1}`,
        movieId: m.id,
        title: m.title,
        poster: m.thumbnail || m.poster || m.backdrop || '',
        year: m.year || 2024,
        isTv: Boolean(m.isTv || isTvOrSeries(m)),
        tmdbId: getMovieTmdbId(m) || undefined,
      }));
      await createWatchPartyPoll(room.roomCode, pollQuestion, options, actor);
      await sendWatchPartyMessage(
        room.roomCode,
        `${actor.name} started a live poll: "${pollQuestion.trim() || 'What should we watch next?'}"`,
        actor,
        true
      ).catch(() => {});
      setShowCreatePoll(false);
      setPollDraftMovies([]);
      setPollMovieSearch('');
      setPollQuestion('What should we watch next?');
      showTempNotice('Live poll launched for everyone!');
    } catch {
      showTempNotice('Could not launch poll. Please try again.');
    } finally {
      setIsLaunchingPoll(false);
    }
  };

  const handleVotePoll = async (pollId: string, optionId: string) => {
    if (!room) return;
    try {
      await voteWatchPartyPoll(room.roomCode, pollId, optionId, actor);
    } catch {
      showTempNotice('Could not record vote.');
    }
  };

  const handlePlayPollWinner = async (poll: WatchPartyPoll) => {
    if (!room || !canControl) return;
    const tally = new Map<string, number>();
    for (const v of activePollVotes) {
      tally.set(v.optionId, (tally.get(v.optionId) || 0) + 1);
    }
    const sorted = [...poll.options].sort(
      (a, b) => (tally.get(b.id) || 0) - (tally.get(a.id) || 0)
    );
    const winner = sorted[0];
    if (!winner) return;

    try {
      if (poll.status === 'open') {
        await closeWatchPartyPoll(room.roomCode, poll.id, winner.id);
      }
      const matchedCatalog = catalogMovies.find((m) => m.id === winner.movieId);
      const targetMovie: Movie = matchedCatalog || {
        id: winner.movieId,
        title: winner.title,
        description: '',
        thumbnail: winner.poster || FALLBACK_POSTER,
        backdrop: winner.poster || FALLBACK_POSTER,
        genre: winner.isTv ? 'TV Series' : 'Cinema',
        year: winner.year || 2024,
        rating: winner.isTv ? 'TV-14' : 'PG-13',
        views: 0,
        isTv: Boolean(winner.isTv),
        tmdbId: winner.tmdbId,
        watchmodeId: winner.tmdbId,
      };
      await handleSwitchMovie(targetMovie);
      showTempNotice(`Playing poll winner: ${winner.title}`);
    } catch {
      showTempNotice('Unable to switch to poll winner.');
    }
  };

  const handleSwitchEpisode = async (nextSeason: number, nextEpisode: number) => {
    if (!room || !canControl) return;
    // Optimistic update for snappy feedback
    setRoom((prev) =>
      prev ? { ...prev, season: nextSeason, episode: nextEpisode, currentTimeSeconds: 0, isPlaying: true } : prev
    );
    try {
      await updateWatchPartyRoomState(room.roomCode, {
        season: nextSeason,
        episode: nextEpisode,
        currentTimeSeconds: 0,
        isPlaying: true,
      });
      await sendWatchPartyMessage(
        room.roomCode,
        `${actor.name} switched everyone to Season ${nextSeason} · Episode ${nextEpisode}.`,
        actor,
        true
      ).catch(() => {});
    } catch {
      showTempNotice('Unable to sync episode change.');
    }
  };

  const handleSwitchServer = async (serverId: string) => {
    if (!room || !canControl) return;
    const serverLabel = availableServers.find((s) => s.id === serverId)?.name || serverId;
    // Optimistic local switch so iframe loads immediately
    setRoom((prev) => (prev ? { ...prev, serverId } : prev));
    showTempNotice(`Switched server to ${serverLabel}`);
    try {
      await updateWatchPartyRoomState(room.roomCode, { serverId });
      await sendWatchPartyMessage(
        room.roomCode,
        `${actor.name} switched playback server to ${serverLabel}.`,
        actor,
        true
      ).catch(() => {});
    } catch {
      showTempNotice(`Loaded ${serverLabel} locally (sync restricted by host).`);
    }
  };

  const handleSwitchMovie = async (movie: Movie) => {
    if (!room || !canControl) return;
    const isTv = Boolean(movie.isTv || isTvOrSeries(movie));
    const tmdbId = getMovieTmdbId(movie);
    const nextPatch = {
      movieId: movie.id,
      movieTitle: movie.title,
      moviePoster: movie.thumbnail || movie.poster || movie.backdrop || '',
      movieBackdrop: movie.backdrop || movie.thumbnail || '',
      movieGenre: movie.genre || 'Cinema',
      movieYear: Number(movie.year) >= 1900 && Number(movie.year) <= 2100 ? Number(movie.year) : 2024,
      movieIsTv: isTv,
      movieTmdbId: tmdbId || undefined,
      season: 1,
      episode: 1,
      currentTimeSeconds: 0,
      isPlaying: true,
    };
    setRoom((prev) => (prev ? { ...prev, ...nextPatch } : prev));
    setShowMovieSwitcher(false);
    try {
      await updateWatchPartyRoomState(room.roomCode, nextPatch);
      await sendWatchPartyMessage(
        room.roomCode,
        `${actor.name} changed the screening to ${movie.title}.`,
        actor,
        true
      ).catch(() => {});
    } catch {
      showTempNotice('Unable to sync title change.');
    }
  };

  // ── MODE A: ACTIVE LIVE WATCH PARTY THEATER ──
  if (room && activeRoomCode) {
    return (
      <div className="fixed inset-0 z-[210] bg-[#07080c] text-white flex flex-col overflow-hidden select-none">
        {/* Top Control Bar */}
        <header className="h-14 px-3 sm:px-5 border-b border-white/10 bg-[#0d0e15] flex items-center justify-between gap-2 shrink-0 relative z-40">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-bold text-white truncate max-w-[130px] sm:max-w-[240px]">
                  {room.movieTitle}
                </h2>
                {room.movieIsTv && (
                  <span className="text-[11px] font-semibold text-white/60 tabular-nums shrink-0">
                    S{room.season} · E{room.episode}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-white/45 truncate">
                Room <span className="font-mono text-white/80">{room.roomCode}</span> · {participants.length || 1} watching
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Synced Real Server Switcher (sm+) */}
            {canControl && availableServers.length > 0 && (
              <div className="hidden sm:flex items-center gap-1.5 bg-white/[0.06] border border-white/15 rounded-lg px-2.5 h-9">
                <Layers className="w-3.5 h-3.5 text-white/60 shrink-0" />
                <select
                  aria-label="Synced playback server"
                  value={activeServer?.id || ''}
                  onChange={(e) => handleSwitchServer(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer pr-1 max-w-[155px]"
                >
                  {availableServers.map((s) => (
                    <option key={s.id} value={s.id} className="bg-[#12131a] text-white">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Ad Shield Toggle (embed servers only) OR Direct HD Sync status */}
            {isDirectVideoMode ? (
              <div className="hidden md:flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-semibold whitespace-nowrap">
                <Zap className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Live HD Sync</span>
                <span className="font-mono tabular-nums text-[11px] text-emerald-200/90">
                  {formatClockTime(localVideoTime)}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAdShieldEnabled((prev) => {
                    const next = !prev;
                    try {
                      localStorage.setItem('geministream_server_ad_shield', String(next));
                    } catch {}
                    showTempNotice(next ? 'Ad Shield enabled (popups blocked)' : 'Ad Shield off (compatibility mode)');
                    return next;
                  });
                }}
                className={`flex h-9 px-2.5 rounded-lg border text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap ${
                  adShieldEnabled
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    : 'bg-white/[0.06] border-white/15 text-white/60 hover:text-white'
                }`}
                title="Toggle Ad Shield (turn off only if a server refuses to play)"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{adShieldEnabled ? 'Ad Shield' : 'Shield Off'}</span>
              </button>
            )}

            {/* Synced Next Episode for Series */}
            {room.movieIsTv && canControl && (
              <button
                type="button"
                onClick={() => handleSwitchEpisode(room.season, room.episode + 1)}
                className="h-9 px-2.5 sm:px-3 rounded-lg bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition whitespace-nowrap"
                title="Sync everyone to the next episode"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Next Ep</span>
              </button>
            )}

            {/* Change Title Button */}
            {canControl && (
              <button
                type="button"
                onClick={() => setShowMovieSwitcher((p) => !p)}
                className="h-9 px-2.5 sm:px-3 rounded-lg bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition whitespace-nowrap"
                title="Change movie or show for everyone"
              >
                <Film className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Change Title</span>
              </button>
            )}

            {/* Re-sync Player */}
            <button
              type="button"
              onClick={() => {
                if (isDirectVideoMode && room) {
                  applyRemoteDirectSync(room, true);
                  showTempNotice('Re-synced playback timestamp');
                } else {
                  setIframeReloadNonce((n) => n + 1);
                }
              }}
              className="w-9 h-9 rounded-lg bg-white/[0.07] hover:bg-white/15 border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition"
              title="Reload & re-sync stream"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Invite Link & Room Code Popover Trigger */}
            <div className="relative" ref={invitePopoverRef}>
              <button
                type="button"
                onClick={() => {
                  setShowInvitePopover((prev) => !prev);
                  void handleCopyInviteLink();
                }}
                className="h-9 px-3 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap"
              >
                {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedInvite ? 'Copied!' : 'Invite'}</span>
              </button>

              {showInvitePopover && (
                <div className="absolute right-0 top-11 w-[min(340px,calc(100vw-1.5rem))] bg-[#14151e] border border-white/15 rounded-2xl shadow-2xl p-4 space-y-3 z-50">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Invite Friends to Watch Party</span>
                    <button
                      type="button"
                      onClick={() => setShowInvitePopover(false)}
                      className="text-white/50 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Direct Shareable URL */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-white/60">Shareable Invite Link</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        readOnly
                        value={inviteShareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-black/60 border border-white/15 text-[11px] text-white/90 font-mono select-text focus:outline-none focus:border-white/40"
                      />
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        className="h-9 px-3 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center gap-1 shrink-0"
                      >
                        {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Room Code Box */}
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-white/45">Room Code</p>
                      <p className="text-sm font-mono font-bold text-white select-text">{room.roomCode}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 transition"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCode ? 'Copied' : 'Code'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNativeShare}
                        className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white flex items-center gap-1 transition"
                        title="Share invite"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Toggle Chat Panel */}
            <button
              type="button"
              onClick={() => setShowSidebar((p) => !p)}
              className={`w-9 h-9 rounded-lg border flex items-center justify-center transition ${
                showSidebar
                  ? 'bg-white/15 border-white/30 text-white'
                  : 'bg-white/[0.07] border-white/10 text-white/70 hover:text-white'
              }`}
              title="Toggle Party Chat"
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            {/* Leave Party */}
            <button
              type="button"
              onClick={handleLeaveParty}
              className="h-9 px-2.5 sm:px-3 rounded-lg bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-red-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition"
              title="Leave Watch Party"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </header>

        {/* Main Split Theater */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden relative">
          {/* Left: Video Canvas + Floating Reactions */}
          <div className="flex-1 relative bg-black flex flex-col min-h-[260px]">
            <div className="flex-1 relative w-full h-full">
              {roomNotice && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-black/85 border border-white/15 text-xs font-semibold text-white shadow-xl pointer-events-none">
                  {roomNotice}
                </div>
              )}

              {isDirectVideoMode ? (
                resolvedDirectVideoUrl ? (
                  <div className="relative w-full h-full bg-black flex items-center justify-center">
                    <video
                      key={`${activeServer?.id}-${resolvedDirectVideoUrl}-${iframeReloadNonce}`}
                      ref={directVideoRef}
                      src={resolvedDirectVideoUrl}
                      poster={room.movieBackdrop || room.moviePoster || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-contain bg-black"
                      onLoadedMetadata={() => {
                        setDirectPlaybackError(null);
                        applyRemoteDirectSync(roomRef.current, true);
                      }}
                      onPlay={handleDirectVideoPlay}
                      onPause={handleDirectVideoPause}
                      onSeeked={handleDirectVideoSeeked}
                      onTimeUpdate={(e) => {
                        setLocalVideoTime(Math.floor(e.currentTarget.currentTime + remuxStartSec));
                      }}
                      onError={() => {
                        if (
                          activeServer?.id === 'ghuri-direct' &&
                          !ghuriUseRemux &&
                          activeServer.canTranscodeMkv
                        ) {
                          setGhuriUseRemux(true);
                          showTempNotice('Enabling Chrome MKV Audio Fix for Ghuri...');
                        } else if (
                          activeServer?.id === 'fsplus-direct' &&
                          !plusUseMkvFix &&
                          activeServer.canTranscodeMkv
                        ) {
                          setPlusUseMkvFix(true);
                          showTempNotice('Enabling Chrome MKV Audio Fix for Plus Direct HD...');
                        } else {
                          setDirectPlaybackError(
                            `${activeServer?.name || 'Direct server'} could not decode this file in your browser. Try Chrome Audio Fix or switch to ThugTV 4K.`
                          );
                        }
                      }}
                    >
                      {activeServer?.subtitleUrl && (
                        <track
                          kind="subtitles"
                          src={activeServer.subtitleUrl}
                          srcLang="en"
                          label="English"
                          default
                        />
                      )}
                    </video>

                    {directAutoplayBlocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setDirectAutoplayBlocked(false);
                          applyRemoteDirectSync(roomRef.current, true);
                        }}
                        className="absolute inset-0 z-20 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white"
                      >
                        <span className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-2xl">
                          <Play className="w-7 h-7 fill-black ml-1" />
                        </span>
                        <span className="text-sm font-bold">Tap to Sync &amp; Play with Audio</span>
                      </button>
                    )}

                    {directPlaybackError && (
                      <div className="absolute inset-x-4 bottom-16 z-20 mx-auto max-w-md p-3.5 rounded-xl bg-black/90 border border-white/15 text-center space-y-2.5">
                        <p className="text-xs text-white/85">{directPlaybackError}</p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSwitchServer('thugtv-primary')}
                            className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-bold"
                          >
                            Switch to ThugTV 4K
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                    {(activeServer?.id === 'ghuri-direct' && ghuriStatus === 'checking') ||
                    (activeServer?.id === 'fsplus-direct' && directoryStatus === 'checking') ? (
                      <>
                        <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
                        <p className="text-sm font-semibold text-white">
                          Finding ad-free Direct HD stream on{' '}
                          {activeServer?.id === 'ghuri-direct' ? 'Ghuri' : 'Plus Direct HD'}...
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-white">
                          {room.movieTitle} was not found on{' '}
                          {activeServer?.id === 'ghuri-direct' ? 'Ghuri Direct HD' : 'Plus Direct HD'}.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          {activeServer?.id === 'ghuri-direct' && directoryStatus === 'matched' && (
                            <button
                              type="button"
                              onClick={() => handleSwitchServer('fsplus-direct')}
                              className="px-4 py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold"
                            >
                              Play on Plus Direct HD
                            </button>
                          )}
                          {activeServer?.id === 'fsplus-direct' && ghuriStatus === 'matched' && (
                            <button
                              type="button"
                              onClick={() => handleSwitchServer('ghuri-direct')}
                              className="px-4 py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold"
                            >
                              Play on Ghuri Direct HD
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSwitchServer('thugtv-primary')}
                            className="px-4 py-2 rounded-lg bg-white text-black text-xs font-bold"
                          >
                            Switch to ThugTV 4K
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )
              ) : activeServer?.url ? (
                <iframe
                  key={`${activeServer.id}-${activeServer.url}-${iframeReloadNonce}-${adShieldEnabled ? 'shield' : 'open'}`}
                  src={activeServer.url}
                  title={`${room.movieTitle} — ${activeServer.name}`}
                  className="w-full h-full border-0"
                  loading="eager"
                  referrerPolicy="origin"
                  sandbox={
                    adShieldEnabled && activeServer.id !== 'trailer-stream'
                      ? 'allow-scripts allow-same-origin allow-forms allow-presentation allow-orientation-lock allow-pointer-lock'
                      : undefined
                  }
                  allow="accelerometer *; autoplay *; clipboard-write *; encrypted-media *; gyroscope *; picture-in-picture *; web-share *; fullscreen *"
                  allowFullScreen
                  {...({
                    webkitallowfullscreen: 'true',
                    mozallowfullscreen: 'true',
                  } as any)}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white/50 text-sm">
                  Loading synchronized stream...
                </div>
              )}

              {/* Floating Live Emoji Reactions Overlay (smooth upward float + sway) */}
              <style>{`
                @keyframes wpFloatUp {
                  0% { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.7); }
                  15% { opacity: 1; transform: translate3d(0, -18px, 0) scale(1.12); }
                  75% { opacity: 0.95; transform: translate3d(var(--wp-drift, 0px), -175px, 0) scale(1); }
                  100% { opacity: 0; transform: translate3d(var(--wp-drift, 0px), -235px, 0) scale(0.88); }
                }
              `}</style>
              <div className="pointer-events-none absolute inset-x-0 bottom-14 top-10 overflow-hidden z-20">
                {floatingReactions.map((r) => (
                  <div
                    key={r.id}
                    className="absolute bottom-2 flex flex-col items-center will-change-transform"
                    style={
                      {
                        left: `${r.leftPercent}%`,
                        '--wp-drift': `${r.driftPx}px`,
                        animation: `wpFloatUp ${r.durationMs}ms cubic-bezier(0.16, 1, 0.3, 1) forwards`,
                      } as React.CSSProperties
                    }
                  >
                    <span className="text-3xl sm:text-4xl drop-shadow-[0_6px_16px_rgba(0,0,0,0.85)]">
                      {r.emoji}
                    </span>
                    <span className="text-[10px] font-semibold text-white bg-black/75 border border-white/10 px-1.5 py-0.5 rounded mt-0.5 whitespace-nowrap">
                      {r.senderName.split(' ')[0]}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Reaction + Mobile Server Switcher + Quick Episode Sync Strip */}
            <div className="min-h-12 px-3 sm:px-4 py-1.5 bg-[#0d0e15] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                {REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendReaction(emoji)}
                    className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/15 text-base flex items-center justify-center transition active:scale-90"
                    title={`React ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {/* Direct HD Synced Play/Pause + Audio Track + MKV Fix */}
                {isDirectVideoMode && resolvedDirectVideoUrl && (
                  <>
                    {canControl && (
                      <button
                        type="button"
                        onClick={handleToggleDirectPlayPause}
                        className="h-7 px-2.5 rounded-lg bg-white text-black font-bold flex items-center gap-1 hover:bg-zinc-200 transition"
                        title="Play or pause for everyone in the room"
                      >
                        {room.isPlaying ? (
                          <Pause className="w-3 h-3 fill-black" />
                        ) : (
                          <Play className="w-3 h-3 fill-black" />
                        )}
                        <span>{room.isPlaying ? 'Pause All' : 'Play All'}</span>
                      </button>
                    )}

                    {/* Ghuri Multi-Audio Track Selector */}
                    {activeServer?.id === 'ghuri-direct' &&
                      activeServer.ghuriAudioTracks &&
                      activeServer.ghuriAudioTracks.length > 1 && (
                        <div className="flex items-center gap-1 bg-white/[0.08] border border-white/15 rounded-lg px-2 h-7">
                          <Volume2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <select
                            aria-label="Ghuri Audio Track"
                            value={ghuriAudioTrack}
                            onChange={(e) => {
                              const trackIdx = Number(e.target.value);
                              const curSec = directVideoRef.current
                                ? Math.floor(directVideoRef.current.currentTime + remuxStartSec)
                                : 0;
                              setRemuxStartSec(curSec);
                              setGhuriAudioTrack(trackIdx);
                              setGhuriUseRemux(true);
                              showTempNotice('Switched Ghuri audio track');
                            }}
                            className="bg-transparent text-[11px] font-semibold text-white focus:outline-none max-w-[110px]"
                          >
                            {activeServer.ghuriAudioTracks.map((tr) => (
                              <option key={tr.index} value={tr.index} className="bg-[#12131a]">
                                {tr.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                    {/* Per-Viewer Quality Switcher (1080p / 720p / 480p / 360p) */}
                    <div className="flex items-center gap-1 bg-white/[0.08] border border-white/15 rounded-lg px-2 h-7">
                      <SlidersHorizontal className="w-3 h-3 text-emerald-400 shrink-0" />
                      <select
                        aria-label="Stream Quality"
                        value={directQuality}
                        onChange={(e) => {
                          const nextQ = e.target.value as DirectStreamQuality;
                          const curSec = directVideoRef.current
                            ? Math.floor(directVideoRef.current.currentTime + remuxStartSec)
                            : 0;
                          setRemuxStartSec(nextQ === 'auto' ? 0 : curSec);
                          setDirectQuality(nextQ);
                          const opt = DIRECT_QUALITY_OPTIONS.find((o) => o.id === nextQ);
                          showTempNotice(`Quality: ${opt ? `${opt.label} (${opt.hint})` : nextQ}`);
                        }}
                        className="bg-transparent text-[11px] font-semibold text-white focus:outline-none max-w-[95px]"
                      >
                        {DIRECT_QUALITY_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-[#12131a]">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Chrome MKV Audio Fix Toggle */}
                    {activeServer?.canTranscodeMkv && (
                      <button
                        type="button"
                        onClick={() => {
                          const curSec = directVideoRef.current
                            ? Math.floor(directVideoRef.current.currentTime + remuxStartSec)
                            : 0;
                          setRemuxStartSec(curSec);
                          if (activeServer.id === 'ghuri-direct') {
                            setGhuriUseRemux((prev) => !prev);
                          } else {
                            setPlusUseMkvFix((prev) => !prev);
                          }
                          showTempNotice('Toggled Chrome MKV Audio Fix');
                        }}
                        className={`h-7 px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
                          (activeServer.id === 'ghuri-direct' ? ghuriUseRemux : plusUseMkvFix)
                            ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                            : 'bg-white/[0.06] border-white/15 text-white/65 hover:text-white'
                        }`}
                        title="Enable if MKV audio is silent in Chrome"
                      >
                        <Wrench className="w-3 h-3" />
                        <span className="hidden sm:inline">Audio Fix</span>
                      </button>
                    )}
                  </>
                )}

                {/* Mobile Server Picker */}
                {canControl && availableServers.length > 0 && (
                  <select
                    aria-label="Mobile playback server"
                    value={activeServer?.id || ''}
                    onChange={(e) => handleSwitchServer(e.target.value)}
                    className="sm:hidden bg-white/[0.08] border border-white/15 rounded-lg px-2 py-1 text-xs text-white focus:outline-none max-w-[140px]"
                  >
                    {availableServers.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#12131a]">
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}

                {room.movieIsTv && canControl && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-white/50 hidden sm:inline">Sync Episode:</span>
                    <select
                      aria-label="Season"
                      value={room.season}
                      onChange={(e) => handleSwitchEpisode(Number(e.target.value), 1)}
                      className="bg-white/[0.08] border border-white/15 rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => (
                        <option key={s} value={s} className="bg-[#12131a]">
                          S{s}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Episode"
                      value={room.episode}
                      onChange={(e) => handleSwitchEpisode(room.season, Number(e.target.value))}
                      className="bg-white/[0.08] border border-white/15 rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                    >
                      {Array.from({ length: 24 }, (_, i) => i + 1).map((ep) => (
                        <option key={ep} value={ep} className="bg-[#12131a]">
                          Ep {ep}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Change Title Drawer Overlay */}
            {showMovieSwitcher && (
              <div className="absolute inset-0 z-30 bg-[#0b0c12]/96 backdrop-blur-xl p-4 sm:p-6 flex flex-col space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    Switch Screening for Everyone
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowMovieSwitcher(false)}
                    className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2.5 bg-white/[0.06] border border-white/15 rounded-xl px-3.5 h-10">
                  <Search className="w-4 h-4 text-white/50" />
                  <input
                    type="text"
                    value={switcherQuery}
                    onChange={(e) => setSwitcherQuery(e.target.value)}
                    placeholder="Search any movie or series..."
                    autoFocus
                    className="bg-transparent flex-1 text-sm text-white placeholder:text-white/40 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 overflow-y-auto flex-1 pr-1">
                  {switcherFilteredMovies.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSwitchMovie(m)}
                      className="text-left rounded-xl overflow-hidden bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 hover:border-white/30 transition flex flex-col"
                    >
                      <div className="aspect-[2/3] bg-zinc-900 overflow-hidden">
                        <img
                          src={m.thumbnail || m.poster || FALLBACK_POSTER}
                          alt={m.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = FALLBACK_POSTER;
                          }}
                        />
                      </div>
                      <div className="p-2">
                        <p className="text-xs font-semibold text-white truncate">{m.title}</p>
                        <p className="text-[10px] text-white/50">
                          {m.year} · {m.isTv ? 'Series' : 'Movie'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Viewers & Party Chat Sidebar */}
          {showSidebar && (
            <aside className="w-full lg:w-80 xl:w-96 h-[42vh] lg:h-auto border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0d0e15] flex flex-col shrink-0">
              {/* Active Viewers Strip */}
              <div className="px-4 py-3 border-b border-white/10 space-y-2 shrink-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white/80">
                    Watching Now ({participants.length || 1})
                  </span>
                  <span className="text-[11px] text-white/45">
                    {room.allowGuestControl ? 'Shared Controls' : 'Host Control'}
                  </span>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {participants.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.06] border border-white/10 shrink-0"
                    >
                      <img
                        src={
                          p.avatar ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=27272a&color=fff`
                        }
                        alt={p.name}
                        className="w-4 h-4 rounded-full object-cover"
                      />
                      <span className="text-[11px] font-medium text-white/85 max-w-[90px] truncate">
                        {p.name}
                      </span>
                      {p.isHost && (
                        <span className="text-[9px] font-bold text-amber-300 uppercase">Host</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Chat / Polls Segmented Switch */}
              <div className="px-3 py-2 border-b border-white/10 bg-[#0b0c12] flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSidebarTab('chat')}
                  className={`flex-1 h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    sidebarTab === 'chat'
                      ? 'bg-white text-black'
                      : 'bg-white/[0.05] text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Party Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('polls')}
                  className={`flex-1 h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition relative ${
                    sidebarTab === 'polls'
                      ? 'bg-white text-black'
                      : 'bg-white/[0.05] text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Vote Next</span>
                  {activePoll?.status === 'open' && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                        sidebarTab === 'polls' ? 'bg-red-600 text-white' : 'bg-red-600/90 text-white'
                      }`}
                    >
                      Live
                    </span>
                  )}
                </button>
              </div>

              {sidebarTab === 'chat' ? (
                <>
                  {/* Compact Active Poll Banner inside Chat */}
                  {activePoll && activePoll.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => setSidebarTab('polls')}
                      className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/35 text-left flex items-center justify-between gap-2 transition shrink-0"
                    >
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold text-red-300 uppercase tracking-wider">
                          Live Poll · {activePollVotes.length} {activePollVotes.length === 1 ? 'vote' : 'votes'}
                        </p>
                        <p className="text-xs font-semibold text-white truncate">{activePoll.question}</p>
                      </div>
                      <span className="text-[11px] font-bold text-white bg-red-600 px-2.5 py-1 rounded-lg shrink-0">
                        Vote
                      </span>
                    </button>
                  )}

                  {/* Chat Feed */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {messages.map((msg) => {
                      if (msg.isSystem) {
                        return (
                          <div
                            key={msg.id}
                            className="text-center text-[11px] text-white/50 py-1 px-2 bg-white/[0.03] rounded-lg"
                          >
                            {msg.text}
                          </div>
                        );
                      }
                      const isMine = msg.senderId === actor.id;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <span className="text-[10px] text-white/45 mb-0.5 px-1">
                            {msg.senderName}
                          </span>
                          <div
                            className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                              isMine
                                ? 'bg-red-600 text-white rounded-br-sm'
                                : 'bg-white/[0.08] text-white/90 rounded-bl-sm'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Chat Composer */}
                  <form
                    onSubmit={handleSendChat}
                    className="p-3 border-t border-white/10 bg-[#0b0c12] flex items-center gap-2 shrink-0"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Say something to the room..."
                      maxLength={500}
                      className="flex-1 h-10 px-3.5 rounded-xl bg-white/[0.07] border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      className="w-10 h-10 rounded-xl bg-white hover:bg-zinc-200 text-black flex items-center justify-center disabled:opacity-40 transition shrink-0"
                      aria-label="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              ) : (
                /* Polls Panel ("Vote Next Movie") */
                <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                  {/* Launch New Poll CTA / Form */}
                  {canControl && (
                    <div className="space-y-2.5">
                      {!showCreatePoll ? (
                        <button
                          type="button"
                          onClick={() => setShowCreatePoll(true)}
                          className="w-full h-9 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Next-Movie Poll</span>
                        </button>
                      ) : (
                        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/15 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-white">Create Movie Poll</span>
                            <button
                              type="button"
                              onClick={() => setShowCreatePoll(false)}
                              className="text-white/50 hover:text-white"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <input
                            type="text"
                            value={pollQuestion}
                            onChange={(e) => setPollQuestion(e.target.value)}
                            maxLength={140}
                            placeholder="Poll question..."
                            className="w-full h-9 px-3 rounded-lg bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                          />

                          {/* Selected Options (2-4) */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-white/60">
                              <span>Options ({pollDraftMovies.length}/4)</span>
                              <button
                                type="button"
                                onClick={handleAutoPickPollMovies}
                                className="text-red-400 hover:text-red-300 font-semibold flex items-center gap-1"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>Auto-Pick 3</span>
                              </button>
                            </div>
                            {pollDraftMovies.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white/[0.06] border border-white/10 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <img
                                    src={m.thumbnail || m.poster || FALLBACK_POSTER}
                                    alt={m.title}
                                    className="w-6 h-8 rounded object-cover shrink-0"
                                    referrerPolicy="no-referrer"
                                  />
                                  <span className="truncate text-white font-medium">{m.title}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPollDraftMovies((prev) => prev.filter((x) => x.id !== m.id))
                                  }
                                  className="text-white/50 hover:text-red-400 shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          {/* Search catalog to add options */}
                          {pollDraftMovies.length < 4 && (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={pollMovieSearch}
                                onChange={(e) => setPollMovieSearch(e.target.value)}
                                placeholder="Search title to add..."
                                className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
                              />
                              <div className="max-h-32 overflow-y-auto space-y-1 pr-0.5">
                                {pollSearchMatches.map((m) => (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setPollDraftMovies((prev) => [...prev, m].slice(0, 4))}
                                    className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white/10 text-left text-[11px] text-white/85 transition"
                                  >
                                    <span className="truncate">{m.title}</span>
                                    <span className="text-[10px] text-white/45 shrink-0">+ Add</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={isLaunchingPoll || pollDraftMovies.length < 2}
                            onClick={handleLaunchPoll}
                            className="w-full h-9 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-bold disabled:opacity-40 transition"
                          >
                            {isLaunchingPoll ? 'Launching...' : 'Start Live Poll'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Active / Latest Poll Card */}
                  {activePoll ? (
                    (() => {
                      const totalVotes = activePollVotes.length;
                      const myVote = activePollVotes.find((v) => v.voterId === actor.id)?.optionId;
                      const counts = new Map<string, number>();
                      for (const v of activePollVotes) {
                        counts.set(v.optionId, (counts.get(v.optionId) || 0) + 1);
                      }
                      const leadingCount = Math.max(0, ...activePoll.options.map((o) => counts.get(o.id) || 0));

                      return (
                        <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/15 space-y-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-white/55">
                              <span>{activePoll.creatorName}</span>
                              <span className="tabular-nums">
                                {activePoll.status === 'open' ? 'Open' : 'Closed'} · {totalVotes}{' '}
                                {totalVotes === 1 ? 'vote' : 'votes'}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-white leading-snug">
                              {activePoll.question}
                            </h4>
                          </div>

                          <div className="space-y-2">
                            {activePoll.options.map((opt) => {
                              const count = counts.get(opt.id) || 0;
                              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                              const isMine = myVote === opt.id;
                              const isLeader = totalVotes > 0 && count === leadingCount;
                              const isWinner = activePoll.winnerOptionId === opt.id;

                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={activePoll.status !== 'open'}
                                  onClick={() => handleVotePoll(activePoll.id, opt.id)}
                                  className={`relative w-full overflow-hidden rounded-xl border p-2 text-left transition ${
                                    isMine
                                      ? 'border-red-500 bg-red-600/15'
                                      : isWinner
                                        ? 'border-emerald-400/60 bg-emerald-500/10'
                                        : 'border-white/10 bg-black/40 hover:border-white/30'
                                  }`}
                                >
                                  <div
                                    className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                      isMine ? 'bg-red-500/20' : 'bg-white/[0.07]'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                  <div className="relative z-10 flex items-center gap-2.5">
                                    <img
                                      src={opt.poster || FALLBACK_POSTER}
                                      alt={opt.title}
                                      className="w-8 h-11 rounded-md object-cover shrink-0 border border-white/10"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        e.currentTarget.src = FALLBACK_POSTER;
                                      }}
                                    />
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-semibold text-white truncate flex items-center gap-1">
                                        <span className="truncate">{opt.title}</span>
                                        {isWinner && <Trophy className="w-3 h-3 text-amber-400 shrink-0" />}
                                      </p>
                                      <p className="text-[10px] text-white/55 tabular-nums">
                                        {opt.year || 2024} · {count} {count === 1 ? 'vote' : 'votes'}
                                        {isLeader && totalVotes > 0 ? ' · Leading' : ''}
                                      </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <span className="text-xs font-bold text-white tabular-nums">
                                        {pct}%
                                      </span>
                                      {isMine && (
                                        <Check className="w-3.5 h-3.5 text-red-400 ml-auto mt-0.5" />
                                      )}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {canControl && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handlePlayPollWinner(activePoll)}
                                className="flex-1 h-9 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center justify-center gap-1.5 transition"
                              >
                                <Play className="w-3.5 h-3.5 fill-black" />
                                <span>Play Winner Now</span>
                              </button>
                              {activePoll.status === 'open' && (
                                <button
                                  type="button"
                                  onClick={() => closeWatchPartyPoll(room.roomCode, activePoll.id)}
                                  className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/80 transition"
                                >
                                  Close
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="py-10 text-center space-y-2 text-white/50">
                      <BarChart3 className="w-7 h-7 mx-auto text-white/30" />
                      <p className="text-xs font-semibold text-white/75">No active poll yet</p>
                      <p className="text-[11px] leading-relaxed">
                        Launch a quick poll so everyone in the room can vote on what to watch next.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    );
  }

  // ── MODE B: WATCH PARTY LOBBY (CREATE OR JOIN) ──
  return (
    <div
      className="fixed inset-0 z-[170] bg-black/85 backdrop-blur-xl flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-[#0e0f15] border border-white/15 rounded-2xl shadow-[0_32px_100px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#12131c] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400">
              <Users className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">Watch Party</h2>
              <p className="text-xs text-white/50">
                Watch movies &amp; series together with synced servers, episodes, live chat, and reactions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
            aria-label="Close Watch Party"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Lobby Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {lobbyError && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200">
              {lobbyError}
            </div>
          )}

          {/* Join Existing Room Card */}
          <form
            onSubmit={handleJoinRoom}
            className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-col sm:flex-row sm:items-center gap-3"
          >
            <div className="flex-1 min-w-0">
              <label htmlFor="join-party-code" className="block text-xs font-semibold text-white/80 mb-1">
                Join a Friend&apos;s Watch Party
              </label>
              <input
                id="join-party-code"
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="Enter room code (e.g. PARTY-K9X4M2) or paste invite link"
                className="w-full h-10 px-3.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/40"
              />
            </div>
            <button
              type="submit"
              disabled={isBusy || !joinCodeInput.trim()}
              className="h-10 px-5 sm:mt-5 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-bold disabled:opacity-50 transition flex items-center justify-center gap-2 shrink-0"
            >
              {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-black" />}
              <span>Join Room</span>
            </button>
          </form>

          {/* Create New Watch Party Section */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">Host a New Watch Party</h3>
                <p className="text-xs text-white/50">Pick any title below and share the room link</p>
              </div>
              <button
                type="button"
                onClick={() => setAllowGuestControl((p) => !p)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition ${
                  allowGuestControl
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    : 'bg-white/[0.05] border-white/10 text-white/65'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Guest Controls: {allowGuestControl ? 'Allowed' : 'Host Only'}</span>
              </button>
            </div>

            {/* Selected Movie Preview & Launch CTA */}
            {selectedMovie && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-red-950/35 via-white/[0.04] to-transparent border border-white/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={selectedMovie.thumbnail || selectedMovie.poster || FALLBACK_POSTER}
                    alt={selectedMovie.title}
                    className="w-14 h-20 rounded-xl object-cover border border-white/15 shrink-0"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_POSTER;
                    }}
                  />
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-semibold text-red-400 uppercase tracking-wider">
                      Ready to Host
                    </p>
                    <h4 className="text-base font-bold text-white truncate">{selectedMovie.title}</h4>
                    <p className="text-xs text-white/55">
                      {selectedMovie.year || 2024} · {selectedMovie.isTv || isTvOrSeries(selectedMovie) ? 'TV Series' : 'Movie'}
                    </p>
                    {(selectedMovie.isTv || isTvOrSeries(selectedMovie)) && (
                      <div className="flex items-center gap-2 pt-1">
                        <label className="text-[11px] text-white/60 flex items-center gap-1">
                          <Tv className="w-3 h-3" />
                          <span>Season</span>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={lobbySeason}
                            onChange={(e) => setLobbySeason(Math.max(1, Number(e.target.value) || 1))}
                            className="w-12 px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-xs text-white text-center"
                          />
                        </label>
                        <label className="text-[11px] text-white/60 flex items-center gap-1">
                          <span>Episode</span>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={lobbyEpisode}
                            onChange={(e) => setLobbyEpisode(Math.max(1, Number(e.target.value) || 1))}
                            className="w-12 px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-xs text-white text-center"
                          />
                        </label>
                      </div>
                    )}
                    {/* Preferred Starting Server */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                      {(
                        [
                          { id: 'ghuri-direct', label: 'Ghuri Direct HD' },
                          { id: 'fsplus-direct', label: 'Plus Direct HD' },
                          { id: 'thugtv-primary', label: 'ThugTV 4K' },
                        ] as const
                      ).map((srv) => (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => setLobbyServerId(srv.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition whitespace-nowrap ${
                            lobbyServerId === srv.id
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                              : 'bg-white/[0.05] border-white/10 text-white/60 hover:text-white'
                          }`}
                        >
                          {srv.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleCreateRoom}
                  className="w-full sm:w-auto px-6 h-11 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition active:scale-95 disabled:opacity-50 shrink-0"
                >
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                  <span>Create Watch Party</span>
                </button>
              </div>
            )}

            {/* Quick Movie Picker */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 bg-white/[0.05] border border-white/10 rounded-xl px-3.5 h-10">
                <Search className="w-4 h-4 text-white/50 shrink-0" />
                <input
                  type="text"
                  value={lobbySearch}
                  onChange={(e) => setLobbySearch(e.target.value)}
                  placeholder="Pick a different movie or series..."
                  className="bg-transparent flex-1 text-sm text-white placeholder:text-white/40 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {lobbyFilteredMovies.map((m) => {
                  const active = selectedMovie?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedMovie(m);
                        setLobbySeason(m.initialSeason || 1);
                        setLobbyEpisode(m.initialEpisode || 1);
                      }}
                      className={`group text-left rounded-xl overflow-hidden border transition ${
                        active
                          ? 'border-red-500 ring-2 ring-red-500/40 bg-red-500/10'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                      }`}
                    >
                      <div className="aspect-[2/3] bg-zinc-900 overflow-hidden">
                        <img
                          src={m.thumbnail || m.poster || FALLBACK_POSTER}
                          alt={m.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = FALLBACK_POSTER;
                          }}
                        />
                      </div>
                      <p className="p-1.5 text-[11px] font-medium text-white truncate">{m.title}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WatchPartyModal;
