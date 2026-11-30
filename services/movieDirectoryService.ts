import { Movie } from '../types.ts';

export type DirectoryItemType = 'folder' | 'video' | 'subtitle' | 'image' | 'other';

export interface DirectoryItem {
  name: string;
  displayName: string;
  href: string;
  type: DirectoryItemType;
  size: number | null;
  sizeFormatted: string;
  modifiedAt: number | null;
  directUrl: string | null;
  extension: string;
  year: number | null;
  tmdbId: number | null;
  quality: string | null;
  category?: string;
}

export interface DirectoryBrowseResponse {
  success: boolean;
  source: string;
  path: string;
  parentPath: string | null;
  breadcrumbs: { label: string; path: string }[];
  items: DirectoryItem[];
  totalCount: number;
  cached?: boolean;
  error?: string;
}

export interface DirectoryResolveResponse {
  success: boolean;
  path: string;
  title: string;
  year: number | null;
  tmdbId: number | null;
  videos: DirectoryItem[];
  subtitles: DirectoryItem[];
  folders: DirectoryItem[];
  error?: string;
}

export interface DirectorySearchResponse {
  success: boolean;
  query: string;
  results: DirectoryItem[];
  indexedCount: number;
  error?: string;
}

export const DIRECTORY_QUICK_SECTIONS = [
  { id: 'movies-hindi', label: 'Hindi Movies', path: '/Movies/Hindi/', group: 'Movies' },
  { id: 'movies-english', label: 'English Movies', path: '/Movies/English/', group: 'Movies' },
  { id: 'movies-south', label: 'South Indian', path: '/Movies/South-Indian/', group: 'Movies' },
  { id: 'movies-bangla', label: 'Indian Bangla', path: '/Movies/Indian-Bangla/', group: 'Movies' },
  { id: 'movies-asian', label: 'Asian Movies', path: '/Movies/Asian/', group: 'Movies' },
  { id: 'movies-foreign', label: 'Foreign', path: '/Movies/Foreign/', group: 'Movies' },
  { id: 'tv-english', label: 'English Series', path: '/TV-Series/English/', group: 'TV Series' },
  { id: 'tv-indian', label: 'Indian Web Shows', path: '/TV-Series/Indian-Web-Shows/', group: 'TV Series' },
  { id: 'tv-korean', label: 'Korean Series', path: '/TV-Series/Korean/', group: 'TV Series' },
  { id: 'tv-anime', label: 'Anime', path: '/TV-Series/Japanese-Anime-Animated/', group: 'TV Series' },
  { id: 'docs', label: 'Documentaries', path: '/Video%20%26%20Documentary/', group: 'More' },
] as const;

const browseCache = new Map<string, { data: DirectoryBrowseResponse; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function browseMovieDirectory(
  dirPath: string = '/Movies/',
  forceRefresh: boolean = false
): Promise<DirectoryBrowseResponse> {
  const cacheKey = dirPath;
  if (!forceRefresh) {
    const cached = browseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const url = `/api/directory/browse?path=${encodeURIComponent(dirPath)}${forceRefresh ? '&refresh=true' : ''}`;
  const resp = await fetch(url);
  const data = (await resp.json()) as DirectoryBrowseResponse;

  if (!resp.ok || !data.success) {
    throw new Error(data.error || `Failed to load directory (${resp.status})`);
  }

  browseCache.set(cacheKey, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return data;
}

export async function resolveDirectoryFolder(folderPath: string): Promise<DirectoryResolveResponse> {
  const url = `/api/directory/resolve?path=${encodeURIComponent(folderPath)}`;
  const resp = await fetch(url);
  const data = (await resp.json()) as DirectoryResolveResponse;

  if (!resp.ok || !data.success) {
    throw new Error(data.error || `Failed to inspect folder (${resp.status})`);
  }

  return data;
}

export async function searchMovieDirectory(query: string): Promise<DirectorySearchResponse> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { success: true, query: trimmed, results: [], indexedCount: 0 };
  }

  const url = `/api/directory/search?q=${encodeURIComponent(trimmed)}`;
  const resp = await fetch(url);
  const data = (await resp.json()) as DirectorySearchResponse;

  if (!resp.ok || !data.success) {
    throw new Error(data.error || `Search failed (${resp.status})`);
  }

  return data;
}

export function getSubtitleProxyUrl(subtitleHref: string): string {
  return `/api/directory/subtitle?path=${encodeURIComponent(subtitleHref)}`;
}

export function directoryVideoToMovie(
  video: DirectoryItem,
  options?: {
    titleOverride?: string;
    yearOverride?: number | null;
    tmdbIdOverride?: number | null;
    subtitleHref?: string | null;
    genreLabel?: string;
    isTv?: boolean;
  }
): Movie {
  const cleanTitle = (options?.titleOverride || video.displayName || video.name)
    .replace(/\.(mp4|mkv|webm|mov|avi|m4v)$/i, '')
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const year = options?.yearOverride || video.year || new Date().getFullYear();
  const tmdbId = options?.tmdbIdOverride || video.tmdbId || undefined;
  const isTv = options?.isTv ?? video.href.startsWith('/TV-Series/');
  const safeId = `fsplus_${btoa(unescape(encodeURIComponent(video.href))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 28)}`;

  const genreFromPath = (() => {
    if (options?.genreLabel) return options.genreLabel;
    if (video.href.includes('/Hindi/')) return 'Hindi Cinema';
    if (video.href.includes('/South-Indian/')) return 'South Indian';
    if (video.href.includes('/Indian-Bangla/')) return 'Indian Bangla';
    if (video.href.includes('/Indian-Web-Shows/')) return 'Indian Web Series';
    if (video.href.includes('/Korean/')) return 'Korean Series';
    if (video.href.includes('/Japanese-Anime-Animated/')) return 'Anime';
    if (video.href.includes('/TV-Series/')) return 'TV Series';
    if (video.href.includes('/Asian/')) return 'Asian Cinema';
    if (video.href.includes('/Documentary/')) return 'Documentary';
    return 'Direct Movie Directory';
  })();

  const qualityLabel = video.quality || (video.extension ? video.extension.toUpperCase() : 'HD');

  return {
    id: safeId,
    title: cleanTitle,
    description: `Direct stream from Plus.net.bd Movie Directory (${video.sizeFormatted || qualityLabel}).`,
    thumbnail: '',
    videoUrl: video.directUrl || undefined,
    genre: genreFromPath,
    year,
    rating: qualityLabel,
    views: 0,
    isTv,
    tmdbId,
    subtitleUrl: options?.subtitleHref ? getSubtitleProxyUrl(options.subtitleHref) : undefined,
    directorySource: 'fs.plus.net.bd',
  };
}
