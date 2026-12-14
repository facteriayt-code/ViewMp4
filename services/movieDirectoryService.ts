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

const FS_PLUS_ORIGIN = 'https://fs.plus.net.bd';
const FS_PLUS_ALLOWED_ROOTS = [
  '/Movies/',
  '/TV-Series/',
  '/Video%20%26%20Documentary/',
];
const VIDEO_EXTENSIONS = new Set(['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'ts']);
const SUBTITLE_EXTENSIONS = new Set(['srt', 'vtt']);
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

const CLIENT_SEARCH_PATHS: { path: string; category: string }[] = [
  { path: '/Movies/Hindi/2026/', category: 'Hindi (2026)' },
  { path: '/Movies/Hindi/2025/', category: 'Hindi (2025)' },
  { path: '/Movies/English/2026/', category: 'English (2026)' },
  { path: '/Movies/English/2025/', category: 'English (2025)' },
  { path: '/Movies/South-Indian/2026/', category: 'South Indian (2026)' },
  { path: '/Movies/South-Indian/2025/', category: 'South Indian (2025)' },
  { path: '/Movies/Asian/2026/', category: 'Asian (2026)' },
  { path: '/Movies/Indian-Bangla/2026/', category: 'Indian Bangla (2026)' },
  { path: '/TV-Series/English/', category: 'English TV Series' },
  { path: '/TV-Series/Indian-Web-Shows/', category: 'Indian Web Shows' },
  { path: '/TV-Series/Korean/', category: 'Korean Series' },
  { path: '/TV-Series/Japanese-Anime-Animated/', category: 'Anime' },
];

const browseCache = new Map<string, { data: DirectoryBrowseResponse; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;
let clientSearchIndexCache: { items: DirectoryItem[]; expiresAt: number } | null = null;
let backendApiAvailable: boolean | null = null;

function sanitizeClientDirPath(rawPath: string): string | null {
  const input = String(rawPath || '/Movies/').trim();
  if (!input || input.length > 512) return null;
  if (input.includes('\\') || input.includes('\0') || /[\r\n]/.test(input)) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) || input.startsWith('//')) return null;

  let decoded = input;
  try {
    decoded = decodeURIComponent(input);
  } catch {
    return null;
  }

  if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('@')) return null;

  const isDir = input.endsWith('/');
  const segments = decoded.split('/').filter(Boolean);
  const rfc3986Encode = (seg: string) =>
    encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const encodedPath =
    '/' + segments.map(rfc3986Encode).join('/') + (segments.length > 0 && isDir ? '/' : '');

  if (encodedPath === '/') return '/';

  const allowed = FS_PLUS_ALLOWED_ROOTS.some(
    (root) => encodedPath === root || encodedPath.startsWith(root) || encodedPath + '/' === root
  );
  if (!allowed) return null;

  const verifiedUrl = new URL(encodedPath, FS_PLUS_ORIGIN);
  if (verifiedUrl.origin !== FS_PLUS_ORIGIN) return null;

  return encodedPath;
}

function formatBytesClient(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

function parseClientEntry(
  href: string,
  size: number | null,
  time: number | null,
  category?: string
): DirectoryItem {
  const isFolder = href.endsWith('/');
  const trimmed = href.replace(/\/$/, '');
  const rawSegment = trimmed.split('/').pop() || '';
  let name = rawSegment;
  try {
    name = decodeURIComponent(rawSegment);
  } catch {
    name = rawSegment;
  }

  const extMatch = !isFolder ? name.match(/\.([a-zA-Z0-9]{2,5})$/) : null;
  const extension = extMatch ? extMatch[1].toLowerCase() : '';

  let type: DirectoryItemType = 'other';
  if (isFolder) type = 'folder';
  else if (VIDEO_EXTENSIONS.has(extension)) type = 'video';
  else if (SUBTITLE_EXTENSIONS.has(extension)) type = 'subtitle';
  else if (IMAGE_EXTENSIONS.has(extension)) type = 'image';

  const yearMatch = name.match(/(?:\(|\[|\b)(19\d{2}|20\d{2})(?:\)|\]|\b)/);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

  const tmdbMatch = name.match(/\[tmdb-(\d+)\]/i);
  const tmdbId = tmdbMatch ? parseInt(tmdbMatch[1], 10) : null;

  const qualityMatch = name.match(
    /\b(2160p|4K|1080p|720p|480p|HDR|WEB-DL|WEBRip|BluRay|HEVC|x265|Camrip)\b/i
  );
  const quality = qualityMatch ? qualityMatch[1].toUpperCase() : null;

  const displayName = name
    .replace(/\s*\[tmdb-\d+\]\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    name,
    displayName: displayName || name,
    href,
    type,
    size: typeof size === 'number' ? size : null,
    sizeFormatted: formatBytesClient(typeof size === 'number' ? size : null),
    modifiedAt: typeof time === 'number' ? time : null,
    directUrl: isFolder ? null : `${FS_PLUS_ORIGIN}${href}`,
    extension,
    year,
    tmdbId,
    quality,
    ...(category ? { category } : {}),
  };
}

function buildClientBreadcrumbs(dirPath: string): { label: string; path: string }[] {
  const crumbs: { label: string; path: string }[] = [{ label: 'Directory', path: '/' }];
  const parts = dirPath.split('/').filter(Boolean);
  let acc = '';
  for (const part of parts) {
    acc += `/${part}`;
    let label = part;
    try {
      label = decodeURIComponent(part);
    } catch {
      label = part;
    }
    crumbs.push({ label, path: `${acc}/` });
  }
  return crumbs;
}

function getClientParentPath(dirPath: string): string | null {
  if (dirPath === '/') return null;
  const parts = dirPath.split('/').filter(Boolean);
  if (parts.length <= 1) return '/';
  parts.pop();
  return '/' + parts.join('/') + '/';
}

async function fetchViaBrowserRelay(targetUrl: string): Promise<string> {
  const relays = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`,
    `https://api.cors.lol/?url=${encodeURIComponent(targetUrl)}`,
  ];

  const attemptRelay = async (relayUrl: string): Promise<string> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const resp = await fetch(relayUrl, { signal: controller.signal });
      if (!resp.ok) throw new Error(`Relay HTTP ${resp.status}`);
      const html = await resp.text();
      if (html && (html.includes('id="fallback"') || html.includes('fb-n'))) {
        return html;
      }
      throw new Error('Relay did not return directory HTML');
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await Promise.any(relays.map(attemptRelay));
  } catch {
    throw new Error('Directory server could not be reached. Please redeploy or try again.');
  }
}

function parseH5aiFallbackHtml(html: string, normalizedDir: string): DirectoryItem[] {
  const decodedDir = decodeURIComponent(normalizedDir);
  const rowRegex =
    /<tr[^>]*>[\s\S]*?<td class="fb-n"><a href="([^"]+)">([^<]+)<\/a><\/td><td class="fb-d">([^<]*)<\/td><td class="fb-s">([^<]*)<\/td>[\s\S]*?<\/tr>/gi;
  const items: DirectoryItem[] = [];
  let match: RegExpExecArray | null;

  while ((match = rowRegex.exec(html)) !== null) {
    const href = match[1];
    if (!href || href === '..') continue;
    let decodedHref = href;
    try {
      decodedHref = decodeURIComponent(href);
    } catch {
      decodedHref = href;
    }
    if (decodedHref === decodedDir || !decodedHref.startsWith(decodedDir)) continue;

    const dateStr = match[3]?.trim();
    const sizeStr = match[4]?.trim();
    let sizeBytes: number | null = null;
    if (sizeStr) {
      const kbMatch = sizeStr.match(/([\d.]+)\s*KB/i);
      const mbMatch = sizeStr.match(/([\d.]+)\s*MB/i);
      const gbMatch = sizeStr.match(/([\d.]+)\s*GB/i);
      if (gbMatch) sizeBytes = Math.round(parseFloat(gbMatch[1]) * 1024 * 1024 * 1024);
      else if (mbMatch) sizeBytes = Math.round(parseFloat(mbMatch[1]) * 1024 * 1024);
      else if (kbMatch) sizeBytes = Math.round(parseFloat(kbMatch[1]) * 1024);
    }
    const timestamp = dateStr ? Date.parse(dateStr.replace(' ', 'T') + 'Z') : null;
    items.push(parseClientEntry(href, sizeBytes, Number.isFinite(timestamp) ? timestamp : null));
  }

  return items;
}

async function fetchFsPlusItemsBrowserFallback(dirPath: string): Promise<DirectoryItem[]> {
  const normalizedDir = sanitizeClientDirPath(dirPath.endsWith('/') ? dirPath : `${dirPath}/`);
  if (!normalizedDir) {
    throw new Error('Invalid or restricted directory path.');
  }
  if (normalizedDir === '/') {
    return [
      parseClientEntry('/Movies/', null, null),
      parseClientEntry('/TV-Series/', null, null),
      parseClientEntry('/Video%20%26%20Documentary/', null, null),
    ];
  }

  const targetUrl = new URL(normalizedDir, FS_PLUS_ORIGIN).toString();
  const html = await fetchViaBrowserRelay(targetUrl);
  const items = parseH5aiFallbackHtml(html, normalizedDir);

  const isYearDirectory =
    items.length > 0 && items.every((i) => i.type === 'folder' && /^(19|20)\d{2}/.test(i.name));
  items.sort((a, b) => {
    if (a.type === 'folder' && b.type !== 'folder') return -1;
    if (a.type !== 'folder' && b.type === 'folder') return 1;
    if (isYearDirectory) return b.name.localeCompare(a.name, undefined, { numeric: true });
    if (a.type === 'video' && b.type !== 'video') return -1;
    if (a.type !== 'video' && b.type === 'video') return 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  return items;
}

async function tryFetchJsonApi<T>(url: string): Promise<T | null> {
  try {
    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    // Guard against Vercel/static host returning HTML or plain-text 404 ("The page could not be found")
    if (!contentType.includes('application/json')) {
      if (resp.status === 404) {
        backendApiAvailable = false;
      }
      return null;
    }
    const data = (await resp.json()) as any;
    if (resp.ok && data?.success) {
      backendApiAvailable = true;
      return data as T;
    }
    return null;
  } catch {
    return null;
  }
}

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

  // 1. Primary: First-party API (/api/directory.ts on Vercel OR Express /api/directory in preview/Cloud Run)
  const primaryUrl = `/api/directory?action=browse&path=${encodeURIComponent(dirPath)}${forceRefresh ? '&refresh=true' : ''}`;
  const apiData =
    (await tryFetchJsonApi<DirectoryBrowseResponse>(primaryUrl)) ||
    (await tryFetchJsonApi<DirectoryBrowseResponse>(
      `/api/directory/browse?path=${encodeURIComponent(dirPath)}${forceRefresh ? '&refresh=true' : ''}`
    ));
  if (apiData) {
    browseCache.set(cacheKey, { data: apiData, expiresAt: Date.now() + CACHE_TTL_MS });
    return apiData;
  }

  // 2. Fallback: Direct browser relay + h5ai HTML parser (works even on pure static hosts without /api)
  const normalized = sanitizeClientDirPath(dirPath.endsWith('/') ? dirPath : `${dirPath}/`) || '/Movies/';
  const items = await fetchFsPlusItemsBrowserFallback(normalized);
  const fallbackData: DirectoryBrowseResponse = {
    success: true,
    source: FS_PLUS_ORIGIN,
    path: normalized,
    parentPath: getClientParentPath(normalized),
    breadcrumbs: buildClientBreadcrumbs(normalized),
    items,
    totalCount: items.length,
    cached: false,
  };

  browseCache.set(cacheKey, { data: fallbackData, expiresAt: Date.now() + CACHE_TTL_MS });
  return fallbackData;
}

export async function resolveDirectoryFolder(folderPath: string): Promise<DirectoryResolveResponse> {
  // 1. Primary: First-party API
  const apiData =
    (await tryFetchJsonApi<DirectoryResolveResponse>(
      `/api/directory?action=resolve&path=${encodeURIComponent(folderPath)}`
    )) ||
    (await tryFetchJsonApi<DirectoryResolveResponse>(
      `/api/directory/resolve?path=${encodeURIComponent(folderPath)}`
    ));
  if (apiData) return apiData;

  // 2. Fallback: Browser relay + HTML parser
  const normalized = sanitizeClientDirPath(folderPath.endsWith('/') ? folderPath : `${folderPath}/`);
  if (!normalized || normalized === '/') {
    throw new Error('Invalid folder path.');
  }

  const items = await fetchFsPlusItemsBrowserFallback(normalized);
  const videos = items
    .filter((i) => i.type === 'video')
    .sort((a, b) => {
      if (a.extension === 'mp4' && b.extension !== 'mp4') return -1;
      if (a.extension !== 'mp4' && b.extension === 'mp4') return 1;
      return (b.size || 0) - (a.size || 0);
    });
  const subtitles = items.filter((i) => i.type === 'subtitle');
  const folders = items.filter((i) => i.type === 'folder');
  const meta = parseClientEntry(normalized, null, null);

  return {
    success: true,
    path: normalized,
    title: meta.displayName,
    year: meta.year,
    tmdbId: meta.tmdbId,
    videos,
    subtitles,
    folders,
  };
}

export async function searchMovieDirectory(query: string): Promise<DirectorySearchResponse> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { success: true, query: trimmed, results: [], indexedCount: 0 };
  }

  // 1. Primary: First-party API
  const apiData =
    (await tryFetchJsonApi<DirectorySearchResponse>(
      `/api/directory?action=search&q=${encodeURIComponent(trimmed)}`
    )) ||
    (await tryFetchJsonApi<DirectorySearchResponse>(
      `/api/directory/search?q=${encodeURIComponent(trimmed)}`
    ));
  if (apiData) return apiData;

  // 2. Fallback: Build cached client search index via browser relay
  let indexItems: DirectoryItem[] = [];
  if (clientSearchIndexCache && clientSearchIndexCache.expiresAt > Date.now()) {
    indexItems = clientSearchIndexCache.items;
  } else {
    const settled = await Promise.allSettled(
      CLIENT_SEARCH_PATHS.map(async (entry) => {
        const items = await fetchFsPlusItemsBrowserFallback(entry.path);
        return items.map((item) => ({ ...item, category: entry.category }));
      })
    );
    for (const r of settled) {
      if (r.status === 'fulfilled') indexItems.push(...r.value);
    }
    if (indexItems.length > 0) {
      clientSearchIndexCache = {
        items: indexItems,
        expiresAt: Date.now() + 15 * 60 * 1000,
      };
    }
  }

  const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = indexItems
    .filter((item) => {
      const hay = `${item.displayName} ${item.name} ${item.category || ''}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    })
    .slice(0, 80);

  return {
    success: true,
    query: trimmed,
    results: matches,
    indexedCount: indexItems.length,
  };
}

export function getSubtitleProxyUrl(subtitleHref: string): string {
  // Only point to /api/directory?action=subtitle when the backend API is available
  if (backendApiAvailable === false) {
    return '';
  }
  return `/api/directory?action=subtitle&path=${encodeURIComponent(subtitleHref)}`;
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
  const subtitleUrl = options?.subtitleHref ? getSubtitleProxyUrl(options.subtitleHref) : undefined;

  return {
    id: safeId,
    title: cleanTitle,
    description: `Direct stream from Plus.net.bd Movie Directory (${video.sizeFormatted || qualityLabel}).`,
    thumbnail: 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1080&auto=format&fit=crop',
    backdrop: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1400&auto=format&fit=crop',
    videoUrl: video.directUrl || undefined,
    genre: genreFromPath,
    year,
    rating: qualityLabel,
    views: 0,
    isTv,
    tmdbId,
    subtitleUrl: subtitleUrl || undefined,
    directorySource: 'fs.plus.net.bd',
  };
}

export interface DirectoryMatchResponse {
  success: boolean;
  found: boolean;
  score?: number;
  matchedFolder?: string;
  video?: DirectoryItem;
  alternates?: DirectoryItem[];
  subtitleUrl?: string | null;
  isMkv?: boolean;
  needsAudioFix?: boolean;
  canTranscodeMkv?: boolean;
  chromeStreamUrl?: string | null;
  durationSeconds?: number | null;
  cached?: boolean;
  error?: string;
}

const matchCache = new Map<string, { data: DirectoryMatchResponse; expiresAt: number }>();

export async function matchMovieInDirectory(params: {
  title: string;
  year?: number | string | null;
  tmdbId?: number | string | null;
  isTv?: boolean;
  isIndian?: boolean;
  season?: number;
  episode?: number;
}): Promise<DirectoryMatchResponse> {
  const title = (params.title || '').trim();
  const yearNum = params.year ? parseInt(String(params.year), 10) : NaN;
  const year = Number.isFinite(yearNum) ? yearNum : undefined;
  const tmdbNum = params.tmdbId ? parseInt(String(params.tmdbId), 10) : NaN;
  const tmdbId = Number.isFinite(tmdbNum) && tmdbNum > 0 ? tmdbNum : undefined;
  const isTv = Boolean(params.isTv);
  const season = params.season || 1;
  const episode = params.episode || 1;

  if (!title && !tmdbId) {
    return { success: true, found: false };
  }

  const cacheKey = `${isTv ? 'tv' : 'mv'}:${tmdbId || 0}:${title.toLowerCase()}:${year || 0}:s${season}e${episode}`;
  const cached = matchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const qs = new URLSearchParams();
  qs.set('action', 'match');
  if (title) qs.set('title', title);
  if (year) qs.set('year', String(year));
  if (tmdbId) qs.set('tmdbId', String(tmdbId));
  qs.set('isTv', isTv ? 'true' : 'false');
  if (params.isIndian) qs.set('isIndian', 'true');
  if (isTv) {
    qs.set('season', String(season));
    qs.set('episode', String(episode));
  }

  const res =
    (await tryFetchJsonApi<DirectoryMatchResponse>(`/api/directory?${qs.toString()}`)) ||
    (await tryFetchJsonApi<DirectoryMatchResponse>(`/api/directory/match?${qs.toString()}`));

  const finalRes: DirectoryMatchResponse = res || { success: false, found: false };
  matchCache.set(cacheKey, {
    data: finalRes,
    expiresAt: Date.now() + (finalRes.found ? 10 * 60 * 1000 : 3 * 60 * 1000),
  });
  return finalRes;
}

export function isVerifiedFsPlusUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.origin === FS_PLUS_ORIGIN;
  } catch {
    return false;
  }
}

export function getVlcPlayerUrl(directUrl: string): string | null {
  if (!isVerifiedFsPlusUrl(directUrl)) return null;
  return `vlc://${directUrl}`;
}

export function getAndroidIntentPlayerUrl(directUrl: string, title?: string): string | null {
  if (!isVerifiedFsPlusUrl(directUrl)) return null;
  const withoutScheme = directUrl.replace(/^https?:\/\//i, '');
  const titleParam = title ? `;S.title=${encodeURIComponent(title)}` : '';
  return `intent://${withoutScheme}#Intent;scheme=https;type=video/*${titleParam};end`;
}

export type DirectStreamQuality = 'auto' | '1080p' | '720p' | '480p' | '360p';

export const DIRECT_QUALITY_OPTIONS: {
  id: DirectStreamQuality;
  label: string;
  shortLabel: string;
  hint: string;
}[] = [
  { id: 'auto', label: 'Original', shortLabel: 'Auto', hint: 'Source HD' },
  { id: '1080p', label: '1080p', shortLabel: '1080p', hint: 'Full HD' },
  { id: '720p', label: '720p', shortLabel: '720p', hint: 'HD' },
  { id: '480p', label: '480p', shortLabel: '480p', hint: 'SD' },
  { id: '360p', label: '360p', shortLabel: '360p', hint: 'Data Saver' },
];

export function getChromeMkvStreamUrl(
  videoHref: string,
  startSec: number = 0,
  transcodeVideo: boolean = false,
  quality: DirectStreamQuality = 'auto'
): string {
  const qs = new URLSearchParams();
  qs.set('path', videoHref);
  if (startSec > 0) qs.set('start', String(Math.floor(startSec)));
  if (transcodeVideo) qs.set('transcodeVideo', 'true');
  if (quality && quality !== 'auto') qs.set('quality', quality);
  return `/api/directory/stream?${qs.toString()}`;
}

export function getDirectoryDownloadUrl(
  videoHref: string,
  options?: {
    quality?: DirectStreamQuality;
    filename?: string;
  }
): string {
  const qs = new URLSearchParams();
  qs.set('path', videoHref);
  qs.set('download', '1');
  if (options?.quality && options.quality !== 'auto') {
    qs.set('quality', options.quality);
  }
  if (options?.filename && options.filename.trim()) {
    qs.set('filename', options.filename.trim().slice(0, 110));
  }
  return `/api/directory/stream?${qs.toString()}`;
}

export function buildDownloadTitle(
  title: string,
  options?: { year?: number | string | null; isTv?: boolean; season?: number; episode?: number }
): string {
  const cleanTitle = (title || 'Video').replace(/[^a-zA-Z0-9 ._\-()]/g, '').trim() || 'Video';
  if (options?.isTv && options.season && options.episode) {
    const s = String(options.season).padStart(2, '0');
    const e = String(options.episode).padStart(2, '0');
    return `${cleanTitle} S${s}E${e}`;
  }
  if (options?.year) {
    return `${cleanTitle} (${options.year})`;
  }
  return cleanTitle;
}

// ============================================================
// GHURI HINDI/HD DIRECT SERVER (http://103.96.104.6)
// ============================================================
export interface GhuriAudioTrack {
  index: number;
  codec: string;
  channels: number;
  language: string;
  label: string;
}

export interface GhuriSearchItem {
  type: 'movie' | 'tv';
  title: string;
  year: number | null;
  category: string;
  quality: string;
  imdbid?: string;
  tvid?: string;
  isHindiDub: boolean;
}

export interface GhuriMatchResponse {
  success: boolean;
  found: boolean;
  source?: string;
  title?: string;
  category?: string;
  quality?: string;
  isHindiDub?: boolean;
  imdbid?: string;
  tvid?: string;
  videoPath?: string;
  fileName?: string;
  extension?: string;
  sizeBytes?: number | null;
  sizeFormatted?: string;
  durationSeconds?: number | null;
  isMkv?: boolean;
  needsAudioFix?: boolean;
  needsVideoTranscode?: boolean;
  canTranscodeMkv?: boolean;
  audioTracks?: GhuriAudioTrack[];
  defaultAudioTrack?: number;
  streamUrl?: string;
  transcodeStreamUrl?: string | null;
  downloadUrl?: string;
  cached?: boolean;
  error?: string;
}

const ghuriMatchCache = new Map<string, { data: GhuriMatchResponse; expiresAt: number }>();

export async function matchMovieInGhuri(params: {
  title: string;
  year?: number | string | null;
  tmdbId?: number | string | null;
  imdbId?: string | null;
  isTv?: boolean;
  isIndian?: boolean;
  season?: number;
  episode?: number;
}): Promise<GhuriMatchResponse> {
  const title = (params.title || '').trim();
  const yearNum = params.year ? parseInt(String(params.year), 10) : NaN;
  const year = Number.isFinite(yearNum) ? yearNum : undefined;
  const tmdbNum = params.tmdbId ? parseInt(String(params.tmdbId), 10) : NaN;
  const tmdbId = Number.isFinite(tmdbNum) && tmdbNum > 0 ? tmdbNum : undefined;
  const imdbId = params.imdbId && /^tt\d{5,12}$/i.test(params.imdbId) ? params.imdbId : undefined;
  const isTv = Boolean(params.isTv);
  const season = params.season || 1;
  const episode = params.episode || 1;

  if (!title && !tmdbId && !imdbId) {
    return { success: true, found: false };
  }

  const cacheKey = `${isTv ? 'tv' : 'mv'}:${tmdbId || 0}:${imdbId || ''}:${title.toLowerCase()}:${year || 0}:s${season}e${episode}`;
  const cached = ghuriMatchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const qs = new URLSearchParams();
  qs.set('action', 'match');
  if (title) qs.set('title', title);
  if (year) qs.set('year', String(year));
  if (tmdbId) qs.set('tmdbId', String(tmdbId));
  if (imdbId) qs.set('imdbId', imdbId);
  qs.set('isTv', isTv ? 'true' : 'false');
  if (params.isIndian) qs.set('isIndian', 'true');
  if (isTv) {
    qs.set('season', String(season));
    qs.set('episode', String(episode));
  }

  const res =
    (await tryFetchJsonApi<GhuriMatchResponse>(`/api/ghuri?${qs.toString()}`)) ||
    (await tryFetchJsonApi<GhuriMatchResponse>(`/api/ghuri/match?${qs.toString()}`));
  const finalRes: GhuriMatchResponse = res || { success: false, found: false };
  ghuriMatchCache.set(cacheKey, {
    data: finalRes,
    expiresAt: Date.now() + (finalRes.found ? 10 * 60 * 1000 : 3 * 60 * 1000),
  });
  return finalRes;
}

export async function searchGhuriServer(query: string): Promise<{ success: boolean; results: GhuriSearchItem[] }> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return { success: true, results: [] };
  const res =
    (await tryFetchJsonApi<{ success: boolean; results: GhuriSearchItem[] }>(
      `/api/ghuri?action=search&q=${encodeURIComponent(trimmed)}`
    )) ||
    (await tryFetchJsonApi<{ success: boolean; results: GhuriSearchItem[] }>(
      `/api/ghuri/search?q=${encodeURIComponent(trimmed)}`
    ));
  return res || { success: false, results: [] };
}

export async function resolveGhuriItem(
  item: GhuriSearchItem,
  season: number = 1,
  episode: number = 1
): Promise<GhuriMatchResponse> {
  const qs = new URLSearchParams();
  qs.set('action', 'resolve');
  qs.set('type', item.type);
  qs.set('title', item.title);
  qs.set('cat', item.category);
  qs.set('quality', item.quality);
  if (item.type === 'movie' && item.imdbid) {
    qs.set('imdbid', item.imdbid);
  } else if (item.type === 'tv' && item.tvid) {
    qs.set('tvid', item.tvid);
    qs.set('season', String(season));
    qs.set('episode', String(episode));
  }
  const res =
    (await tryFetchJsonApi<GhuriMatchResponse>(`/api/ghuri?${qs.toString()}`)) ||
    (await tryFetchJsonApi<GhuriMatchResponse>(`/api/ghuri/resolve?${qs.toString()}`));
  return res || { success: false, found: false };
}

export function getGhuriStreamUrl(
  videoPath: string,
  options?: {
    transcode?: boolean;
    audioTrack?: number;
    startSec?: number;
    transcodeVideo?: boolean;
    download?: boolean;
    quality?: DirectStreamQuality;
    filename?: string;
  }
): string {
  const qs = new URLSearchParams();
  qs.set('action', 'stream');
  qs.set('path', videoPath);
  const hasQuality = Boolean(options?.quality && options.quality !== 'auto');
  if (options?.transcode || hasQuality) qs.set('transcode', '1');
  if (hasQuality && options?.quality) qs.set('quality', options.quality);
  if (typeof options?.audioTrack === 'number' && options.audioTrack >= 0) {
    qs.set('audioTrack', String(Math.floor(options.audioTrack)));
  }
  if (options?.startSec && options.startSec > 0) qs.set('start', String(Math.floor(options.startSec)));
  if (options?.transcodeVideo) qs.set('transcodeVideo', 'true');
  if (options?.download) qs.set('download', '1');
  if (options?.filename && options.filename.trim()) {
    qs.set('filename', options.filename.trim().slice(0, 110));
  }
  return `/api/ghuri?${qs.toString()}`;
}


