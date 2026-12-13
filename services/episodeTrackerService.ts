import { doc, setDoc, getDocs, collection, query, limit } from 'firebase/firestore';
import { auth, db } from '../firebase.ts';
import { Movie, ShowEpisodeProgress } from '../types.ts';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler.ts';

const EPISODE_PROGRESS_STORAGE_KEY = 'geministream_episode_tracker_v1';
const AUTO_NEXT_PREF_KEY = 'geministream_auto_next_enabled_v1';
const EPISODE_TRACKER_EVENT = 'geministream_episode_tracker_updated';

type ProgressStore = Record<string, ShowEpisodeProgress>;

let memoryCache: ProgressStore | null = null;

export const makeEpisodeKey = (season: number, episode: number): string =>
  `S${Math.max(1, Math.floor(season))}E${Math.max(1, Math.floor(episode))}`;

export const sanitizeShowDocId = (rawId: string): string => {
  const cleaned = String(rawId || 'show').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || 'show';
};

const readLocalStore = (): ProgressStore => {
  if (memoryCache) return memoryCache;
  try {
    const raw = localStorage.getItem(EPISODE_PROGRESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memoryCache = parsed;
        return memoryCache!;
      }
    }
  } catch {
    // ignore storage errors
  }
  memoryCache = {};
  return memoryCache;
};

const writeLocalStore = (store: ProgressStore) => {
  memoryCache = store;
  try {
    localStorage.setItem(EPISODE_PROGRESS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
  try {
    window.dispatchEvent(new CustomEvent(EPISODE_TRACKER_EVENT, { detail: store }));
  } catch {
    // ignore
  }
};

const syncShowToFirestore = async (entry: ShowEpisodeProgress) => {
  const fbUser = auth.currentUser;
  if (!fbUser?.uid) return;

  const docId = sanitizeShowDocId(entry.showId);
  const path = `users/${fbUser.uid}/episodeProgress/${docId}`;
  try {
    const payload = {
      showId: docId,
      showTitle: (entry.showTitle || 'Series').slice(0, 200),
      ...(entry.poster ? { poster: entry.poster.slice(0, 1000) } : {}),
      watchedKeys: Array.from(new Set(entry.watchedKeys)).slice(0, 1000),
      lastSeason: Math.max(1, Math.min(100, Math.floor(entry.lastSeason || 1))),
      lastEpisode: Math.max(1, Math.min(2000, Math.floor(entry.lastEpisode || 1))),
      ...(entry.totalSeasons ? { totalSeasons: Math.max(1, Math.min(100, entry.totalSeasons)) } : {}),
      updatedAt: entry.updatedAt || Date.now(),
    };
    await setDoc(doc(db, 'users', fbUser.uid, 'episodeProgress', docId), payload, { merge: true });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Keep local tracking responsive even if offline or guest
    }
  }
};

export const hydrateEpisodeProgressFromCloud = async (): Promise<void> => {
  const fbUser = auth.currentUser;
  if (!fbUser?.uid) return;
  const path = `users/${fbUser.uid}/episodeProgress`;
  try {
    const snap = await getDocs(query(collection(db, 'users', fbUser.uid, 'episodeProgress'), limit(100)));
    if (snap.empty) return;
    const local = { ...readLocalStore() };
    let changed = false;
    snap.forEach((d) => {
      const data = d.data() as ShowEpisodeProgress;
      if (!data?.showId) return;
      const existing = local[data.showId];
      if (!existing || (data.updatedAt || 0) >= (existing.updatedAt || 0)) {
        const mergedKeys = Array.from(
          new Set([...(existing?.watchedKeys || []), ...(data.watchedKeys || [])])
        );
        local[data.showId] = {
          ...data,
          watchedKeys: mergedKeys,
        };
        changed = true;
      }
    });
    if (changed) {
      writeLocalStore(local);
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch {
      // ignore offline
    }
  }
};

export const getShowProgress = (showId: string): ShowEpisodeProgress | null => {
  if (!showId) return null;
  const store = readLocalStore();
  return store[showId] || store[sanitizeShowDocId(showId)] || null;
};

export const getAllTrackedShows = (): ShowEpisodeProgress[] => {
  const store = readLocalStore();
  return Object.values(store).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
};

export const isEpisodeWatched = (showId: string, season: number, episode: number): boolean => {
  const prog = getShowProgress(showId);
  if (!prog) return false;
  return prog.watchedKeys.includes(makeEpisodeKey(season, episode));
};

export const getSeasonWatchedCount = (
  showId: string,
  season: number,
  totalEpisodesInSeason: number
): { watched: number; total: number; percent: number } => {
  const prog = getShowProgress(showId);
  const total = Math.max(1, totalEpisodesInSeason);
  if (!prog) return { watched: 0, total, percent: 0 };
  const prefix = `S${Math.max(1, Math.floor(season))}E`;
  const watched = prog.watchedKeys.filter((k) => k.startsWith(prefix)).length;
  return {
    watched,
    total,
    percent: Math.min(100, Math.round((watched / total) * 100)),
  };
};

export const getNextUnwatchedEpisode = (
  showId: string,
  season: number,
  episodeCount: number
): { season: number; episode: number } => {
  const prog = getShowProgress(showId);
  if (!prog) return { season, episode: 1 };
  for (let ep = 1; ep <= Math.max(1, episodeCount); ep++) {
    if (!prog.watchedKeys.includes(makeEpisodeKey(season, ep))) {
      return { season, episode: ep };
    }
  }
  return { season, episode: Math.max(1, prog.lastEpisode || 1) };
};

export const markEpisodeWatched = (
  movie: Pick<Movie, 'id' | 'title' | 'thumbnail' | 'poster'>,
  season: number,
  episode: number,
  totalSeasons?: number
): ShowEpisodeProgress => {
  const store = { ...readLocalStore() };
  const key = makeEpisodeKey(season, episode);
  const existing = store[movie.id] || store[sanitizeShowDocId(movie.id)];
  const watchedKeys = existing
    ? Array.from(new Set([...existing.watchedKeys, key]))
    : [key];

  const entry: ShowEpisodeProgress = {
    showId: movie.id,
    showTitle: movie.title,
    poster: movie.thumbnail || movie.poster || existing?.poster,
    watchedKeys,
    lastSeason: season,
    lastEpisode: episode,
    totalSeasons: totalSeasons ?? existing?.totalSeasons,
    updatedAt: Date.now(),
  };

  store[movie.id] = entry;
  writeLocalStore(store);
  void syncShowToFirestore(entry);
  return entry;
};

export const toggleEpisodeWatched = (
  movie: Pick<Movie, 'id' | 'title' | 'thumbnail' | 'poster'>,
  season: number,
  episode: number
): boolean => {
  const store = { ...readLocalStore() };
  const key = makeEpisodeKey(season, episode);
  const existing = store[movie.id] || store[sanitizeShowDocId(movie.id)];
  const alreadyWatched = Boolean(existing?.watchedKeys.includes(key));

  const nextKeys = alreadyWatched
    ? (existing?.watchedKeys || []).filter((k) => k !== key)
    : Array.from(new Set([...(existing?.watchedKeys || []), key]));

  const entry: ShowEpisodeProgress = {
    showId: movie.id,
    showTitle: movie.title,
    poster: movie.thumbnail || movie.poster || existing?.poster,
    watchedKeys: nextKeys,
    lastSeason: alreadyWatched ? existing?.lastSeason || season : season,
    lastEpisode: alreadyWatched ? existing?.lastEpisode || episode : episode,
    totalSeasons: existing?.totalSeasons,
    updatedAt: Date.now(),
  };

  store[movie.id] = entry;
  writeLocalStore(store);
  void syncShowToFirestore(entry);
  return !alreadyWatched;
};

export const markSeasonWatched = (
  movie: Pick<Movie, 'id' | 'title' | 'thumbnail' | 'poster'>,
  season: number,
  episodeNumbers: number[],
  watched: boolean = true
): ShowEpisodeProgress => {
  const store = { ...readLocalStore() };
  const existing = store[movie.id] || store[sanitizeShowDocId(movie.id)];
  const seasonKeys = new Set(episodeNumbers.map((ep) => makeEpisodeKey(season, ep)));

  const currentKeys = existing?.watchedKeys || [];
  const nextKeys = watched
    ? Array.from(new Set([...currentKeys, ...seasonKeys]))
    : currentKeys.filter((k) => !seasonKeys.has(k));

  const entry: ShowEpisodeProgress = {
    showId: movie.id,
    showTitle: movie.title,
    poster: movie.thumbnail || movie.poster || existing?.poster,
    watchedKeys: nextKeys,
    lastSeason: season,
    lastEpisode: watched ? episodeNumbers[episodeNumbers.length - 1] || 1 : 1,
    totalSeasons: existing?.totalSeasons,
    updatedAt: Date.now(),
  };

  store[movie.id] = entry;
  writeLocalStore(store);
  void syncShowToFirestore(entry);
  return entry;
};

export const getAutoNextEnabled = (): boolean => {
  try {
    const raw = localStorage.getItem(AUTO_NEXT_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
};

export const setAutoNextEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(AUTO_NEXT_PREF_KEY, String(enabled));
  } catch {
    // ignore
  }
};

export const subscribeToEpisodeTracker = (callback: () => void): (() => void) => {
  const handler = () => callback();
  window.addEventListener(EPISODE_TRACKER_EVENT, handler);
  return () => window.removeEventListener(EPISODE_TRACKER_EVENT, handler);
};
