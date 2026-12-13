import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { auth, db } from '../firebase.ts';
import { CustomPlaylist, Movie, PlaylistMovieItem, User } from '../types.ts';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler.ts';

const PLAYLISTS_STORAGE_KEY = 'geministream_custom_playlists_v1';
const PLAYLISTS_UPDATED_EVENT = 'geministream_playlists_updated';

export const PLAYLIST_ACCENT_COLORS = [
  { id: 'crimson', label: 'Crimson', hex: '#E50914' },
  { id: 'ocean', label: 'Ocean', hex: '#00A8E1' },
  { id: 'emerald', label: 'Emerald', hex: '#10B981' },
  { id: 'amber', label: 'Amber', hex: '#F59E0B' },
  { id: 'violet', label: 'Violet', hex: '#8B5CF6' },
  { id: 'rose', label: 'Rose', hex: '#E11D74' },
];

let cachedLocalPlaylists: CustomPlaylist[] | null = null;

const generatePlaylistId = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PL-${Date.now().toString(36).toUpperCase()}-${suffix}`;
};

const getActorIdentity = (user?: User | null): { id: string; name: string } => {
  if (auth.currentUser?.uid) {
    return {
      id: auth.currentUser.uid,
      name: (auth.currentUser.displayName || user?.name || 'Streamer').slice(0, 80),
    };
  }
  if (user?.id) {
    return {
      id: user.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120),
      name: (user.name || 'Guest Curator').slice(0, 80),
    };
  }
  let guestId = 'guest-curator';
  try {
    const existing = localStorage.getItem('geministream_guest_id_v1');
    if (existing) {
      guestId = existing;
    } else {
      guestId = `guest-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('geministream_guest_id_v1', guestId);
    }
  } catch {
    // ignore
  }
  return { id: guestId, name: 'Guest Curator' };
};

export const movieToPlaylistItem = (movie: Movie): PlaylistMovieItem => ({
  id: String(movie.id).slice(0, 128),
  title: String(movie.title || 'Untitled').slice(0, 200),
  thumbnail: String(movie.thumbnail || movie.poster || movie.backdrop || '').slice(0, 1000),
  backdrop: String(movie.backdrop || movie.thumbnail || '').slice(0, 1000),
  year: Number(movie.year) || 2024,
  genre: String(movie.genre || 'Cinema').slice(0, 120),
  isTv: Boolean(movie.isTv),
  ...(typeof movie.tmdbId === 'number' ? { tmdbId: movie.tmdbId } : {}),
  ...(typeof movie.userRating === 'number' ? { userRating: movie.userRating } : {}),
  addedAt: Date.now(),
});

export const playlistItemToMovie = (item: PlaylistMovieItem): Movie => ({
  id: item.id,
  title: item.title,
  description: '',
  thumbnail: item.thumbnail,
  backdrop: item.backdrop || item.thumbnail,
  year: item.year || 2024,
  genre: item.genre || 'Cinema',
  rating: item.isTv ? 'TV-14' : 'PG-13',
  views: 100000,
  isTv: Boolean(item.isTv),
  tmdbId: item.tmdbId,
  watchmodeId: item.tmdbId,
  userRating: item.userRating,
});

const readLocalPlaylists = (): CustomPlaylist[] => {
  if (cachedLocalPlaylists) return cachedLocalPlaylists;
  try {
    const raw = localStorage.getItem(PLAYLISTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cachedLocalPlaylists = parsed;
        return cachedLocalPlaylists;
      }
    }
  } catch {
    // ignore
  }
  cachedLocalPlaylists = [];
  return cachedLocalPlaylists;
};

const writeLocalPlaylists = (lists: CustomPlaylist[]) => {
  cachedLocalPlaylists = lists;
  try {
    localStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(lists));
  } catch {
    // ignore
  }
  try {
    window.dispatchEvent(new CustomEvent(PLAYLISTS_UPDATED_EVENT, { detail: lists }));
  } catch {
    // ignore
  }
};

export const getLocalPlaylists = (): CustomPlaylist[] => {
  return [...readLocalPlaylists()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
};

export const subscribeToPlaylists = (callback: (lists: CustomPlaylist[]) => void): (() => void) => {
  const handler = () => callback(getLocalPlaylists());
  window.addEventListener(PLAYLISTS_UPDATED_EVENT, handler);
  return () => window.removeEventListener(PLAYLISTS_UPDATED_EVENT, handler);
};

const serializePlaylistForFirestore = (playlist: CustomPlaylist) => ({
  title: playlist.title.trim().slice(0, 100) || 'Untitled Collection',
  description: (playlist.description || '').trim().slice(0, 400),
  creatorId: playlist.creatorId.slice(0, 128),
  creatorName: playlist.creatorName.slice(0, 80),
  isPublic: Boolean(playlist.isPublic),
  accentColor: (playlist.accentColor || '#E50914').slice(0, 32),
  coverPoster: (playlist.coverPoster || playlist.items[0]?.backdrop || playlist.items[0]?.thumbnail || '').slice(0, 1000),
  items: playlist.items.slice(0, 50),
  createdAt: playlist.createdAt,
  updatedAt: playlist.updatedAt,
});

export const createPlaylist = async (
  input: {
    title: string;
    description?: string;
    isPublic?: boolean;
    accentColor?: string;
    initialMovie?: Movie;
  },
  user?: User | null
): Promise<CustomPlaylist> => {
  const actor = getActorIdentity(user);
  const now = Date.now();
  const id = generatePlaylistId();
  const items = input.initialMovie ? [movieToPlaylistItem(input.initialMovie)] : [];

  const playlist: CustomPlaylist = {
    id,
    title: input.title.trim().slice(0, 100) || 'My Collection',
    description: (input.description || '').trim().slice(0, 400),
    creatorId: actor.id,
    creatorName: actor.name,
    isPublic: input.isPublic !== undefined ? input.isPublic : true,
    accentColor: input.accentColor || '#E50914',
    coverPoster: items[0]?.backdrop || items[0]?.thumbnail || '',
    items,
    createdAt: now,
    updatedAt: now,
  };

  const current = readLocalPlaylists();
  writeLocalPlaylists([playlist, ...current]);

  const path = `playlists/${id}`;
  try {
    await setDoc(doc(db, 'playlists', id), serializePlaylistForFirestore(playlist));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      // Keep local playlist working even offline
    }
  }

  return playlist;
};

export const updatePlaylist = async (
  playlistId: string,
  updates: Partial<Pick<CustomPlaylist, 'title' | 'description' | 'isPublic' | 'accentColor' | 'items' | 'coverPoster'>>
): Promise<CustomPlaylist | null> => {
  const current = readLocalPlaylists();
  const target = current.find((p) => p.id === playlistId);
  if (!target) return null;

  const updated: CustomPlaylist = {
    ...target,
    ...updates,
    title: (updates.title ?? target.title).trim().slice(0, 100) || target.title,
    description: (updates.description ?? target.description).trim().slice(0, 400),
    items: (updates.items ?? target.items).slice(0, 50),
    coverPoster:
      updates.coverPoster ??
      (updates.items ?? target.items)[0]?.backdrop ??
      (updates.items ?? target.items)[0]?.thumbnail ??
      target.coverPoster ??
      '',
    updatedAt: Date.now(),
  };

  writeLocalPlaylists(current.map((p) => (p.id === playlistId ? updated : p)));

  const path = `playlists/${playlistId}`;
  try {
    await updateDoc(doc(db, 'playlists', playlistId), {
      title: updated.title,
      description: updated.description,
      isPublic: updated.isPublic,
      accentColor: updated.accentColor,
      coverPoster: updated.coverPoster || '',
      items: updated.items,
      updatedAt: updated.updatedAt,
    });
  } catch (err) {
    try {
      // Fallback: if doc wasn't created in cloud yet, create it
      await setDoc(doc(db, 'playlists', playlistId), serializePlaylistForFirestore(updated));
    } catch (innerErr) {
      try {
        handleFirestoreError(innerErr, OperationType.UPDATE, path);
      } catch {
        // Offline-safe
      }
    }
  }

  return updated;
};

export const toggleMovieInPlaylist = async (
  playlistId: string,
  movie: Movie
): Promise<{ added: boolean; playlist: CustomPlaylist | null }> => {
  const current = readLocalPlaylists();
  const target = current.find((p) => p.id === playlistId);
  if (!target) return { added: false, playlist: null };

  const exists = target.items.some((item) => item.id === movie.id);
  const nextItems = exists
    ? target.items.filter((item) => item.id !== movie.id)
    : [movieToPlaylistItem(movie), ...target.items].slice(0, 50);

  const updated = await updatePlaylist(playlistId, { items: nextItems });
  return { added: !exists, playlist: updated };
};

export const deletePlaylist = async (playlistId: string): Promise<void> => {
  const current = readLocalPlaylists();
  writeLocalPlaylists(current.filter((p) => p.id !== playlistId));

  const path = `playlists/${playlistId}`;
  try {
    await deleteDoc(doc(db, 'playlists', playlistId));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, path);
    } catch {
      // ignore if guest/local-only
    }
  }
};

export const hydrateUserPlaylistsFromCloud = async (): Promise<CustomPlaylist[]> => {
  const uid = auth.currentUser?.uid;
  if (!uid) return getLocalPlaylists();
  const path = 'playlists';
  try {
    const q = query(collection(db, 'playlists'), where('creatorId', '==', uid), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) return getLocalPlaylists();

    const local = readLocalPlaylists();
    const mergedMap = new Map<string, CustomPlaylist>();
    for (const p of local) mergedMap.set(p.id, p);
    snap.forEach((d) => {
      const data = d.data() as Omit<CustomPlaylist, 'id'>;
      const existing = mergedMap.get(d.id);
      if (!existing || (data.updatedAt || 0) >= (existing.updatedAt || 0)) {
        mergedMap.set(d.id, { id: d.id, ...data });
      }
    });
    const merged = Array.from(mergedMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    writeLocalPlaylists(merged);
    return merged;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch {
      // ignore offline
    }
    return getLocalPlaylists();
  }
};

export const fetchPublicPlaylists = async (): Promise<CustomPlaylist[]> => {
  const path = 'playlists';
  try {
    const q = query(collection(db, 'playlists'), where('isPublic', '==', true), limit(24));
    const snap = await getDocs(q);
    const list: CustomPlaylist[] = [];
    snap.forEach((d) => {
      const data = d.data() as Omit<CustomPlaylist, 'id'>;
      if (data?.title && Array.isArray(data.items) && data.items.length > 0) {
        list.push({ id: d.id, ...data });
      }
    });
    return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch {
      // ignore
    }
    return [];
  }
};

export const fetchSharedPlaylistById = async (playlistId: string): Promise<CustomPlaylist | null> => {
  const cleanId = playlistId.trim();
  if (!cleanId) return null;

  const localMatch = readLocalPlaylists().find((p) => p.id === cleanId);
  const path = `playlists/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'playlists', cleanId));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<CustomPlaylist, 'id'>) };
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, path);
    } catch {
      // fallback to local
    }
  }
  return localMatch || null;
};

export const getPlaylistShareUrl = (playlistId: string): string => {
  try {
    const url = new URL(window.location.href);
    if (/^ais-dev-/i.test(url.hostname)) {
      url.hostname = url.hostname.replace(/^ais-dev-/i, 'ais-pre-');
    }
    url.search = '';
    url.hash = '';
    url.searchParams.set('playlist', playlistId);
    return url.toString();
  } catch {
    return `${window.location.origin}/?playlist=${encodeURIComponent(playlistId)}`;
  }
};
