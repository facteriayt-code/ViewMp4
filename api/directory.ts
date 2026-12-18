// Vercel Serverless Function for /api/directory?action={browse|resolve|search|subtitle}
// Also supports /api/directory/{action} via vercel.json rewrite.
// Zero external imports so Vercel's Node.js runtime builds it cleanly in ESM ("type": "module").

const FS_PLUS_ORIGIN = 'https://fs.plus.net.bd';
const FS_PLUS_ALLOWED_ROOTS = [
  '/Movies/',
  '/TV-Series/',
  '/Video%20%26%20Documentary/',
];
const VIDEO_EXTENSIONS = new Set(['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'ts']);
const SUBTITLE_EXTENSIONS = new Set(['srt', 'vtt']);
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

const FS_PLUS_INDEX_PATHS: { path: string; category: string }[] = [
  { path: '/Movies/Hindi/2026/', category: 'Hindi (2026)' },
  { path: '/Movies/Hindi/2025/', category: 'Hindi (2025)' },
  { path: '/Movies/Hindi/2024/', category: 'Hindi (2024)' },
  { path: '/Movies/English/2026/', category: 'English (2026)' },
  { path: '/Movies/English/2025/', category: 'English (2025)' },
  { path: '/Movies/English/2024/', category: 'English (2024)' },
  { path: '/Movies/South-Indian/2026/', category: 'South Indian (2026)' },
  { path: '/Movies/South-Indian/2025/', category: 'South Indian (2025)' },
  { path: '/Movies/South-Indian/2024/', category: 'South Indian (2024)' },
  { path: '/Movies/Asian/2026/', category: 'Asian (2026)' },
  { path: '/Movies/Asian/2025/', category: 'Asian (2025)' },
  { path: '/Movies/Indian-Bangla/2026/', category: 'Indian Bangla (2026)' },
  { path: '/Movies/Indian-Bangla/2025/', category: 'Indian Bangla (2025)' },
  { path: '/TV-Series/English/', category: 'English TV Series' },
  { path: '/TV-Series/Indian-Web-Shows/', category: 'Indian Web Shows' },
  { path: '/TV-Series/Korean/', category: 'Korean Series' },
  { path: '/TV-Series/Japanese-Anime-Animated/', category: 'Anime' },
];

// Warm-instance in-memory cache
const memoryCache = new Map<string, { data: any; expiresAt: number }>();

function getCache<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache(key: string, data: any, ttlSeconds: number) {
  if (memoryCache.size > 400) {
    const first = memoryCache.keys().next().value;
    if (first) memoryCache.delete(first);
  }
  memoryCache.set(key, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
}

function sendJson(res: any, statusCode: number, payload: unknown, cacheControl?: string) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (cacheControl) {
    res.setHeader('Cache-Control', cacheControl);
  }
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function sendText(res: any, statusCode: number, body: string, contentType: string, cacheControl?: string) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (cacheControl) {
    res.setHeader('Cache-Control', cacheControl);
  }
  if (typeof res.status === 'function' && typeof res.send === 'function') {
    return res.status(statusCode).send(body);
  }
  res.statusCode = statusCode;
  res.end(body);
}

function sanitizeDirectoryPath(rawPath: string | undefined): string | null {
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

function formatBytes(bytes: number | null): string {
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

function parseDirectoryEntry(href: string, size: number | null, time: number | null, category?: string) {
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

  let type: 'folder' | 'video' | 'subtitle' | 'image' | 'other' = 'other';
  if (isFolder) type = 'folder';
  else if (VIDEO_EXTENSIONS.has(extension)) type = 'video';
  else if (SUBTITLE_EXTENSIONS.has(extension)) type = 'subtitle';
  else if (IMAGE_EXTENSIONS.has(extension)) type = 'image';

  const yearMatch = name.match(/(?:\(|\[|\b)(19\d{2}|20\d{2})(?:\)|\]|\b)/);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

  const tmdbMatch = name.match(/\[tmdb-(\d+)\]/i);
  const tmdbId = tmdbMatch ? parseInt(tmdbMatch[1], 10) : null;

  const qualityMatch = name.match(/\b(2160p|4K|1080p|720p|480p|HDR|WEB-DL|WEBRip|BluRay|HEVC|x265|Camrip)\b/i);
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
    sizeFormatted: formatBytes(typeof size === 'number' ? size : null),
    modifiedAt: typeof time === 'number' ? time : null,
    directUrl: isFolder ? null : `${FS_PLUS_ORIGIN}${href}`,
    extension,
    year,
    tmdbId,
    quality,
    ...(category ? { category } : {}),
  };
}

async function fetchFsPlusItems(dirPath: string): Promise<ReturnType<typeof parseDirectoryEntry>[]> {
  const normalizedDir = dirPath.endsWith('/') ? dirPath : `${dirPath}/`;
  const decodedDir = decodeURIComponent(normalizedDir);

  if (normalizedDir === '/') {
    return [
      parseDirectoryEntry('/Movies/', null, null),
      parseDirectoryEntry('/TV-Series/', null, null),
      parseDirectoryEntry('/Video%20%26%20Documentary/', null, null),
    ];
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 11000);

  try {
    const jsonResp = await fetch(`${FS_PLUS_ORIGIN}/?`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; GeminiStream/2.0)',
      },
      body: JSON.stringify({
        action: 'get',
        items: { href: normalizedDir, what: 1 },
      }),
      signal: controller.signal,
    });

    if (jsonResp.ok) {
      const data: any = await jsonResp.json();
      if (data && Array.isArray(data.items)) {
        return data.items
          .filter((item: any) => {
            if (!item || typeof item.href !== 'string') return false;
            let decodedHref = item.href;
            try {
              decodedHref = decodeURIComponent(item.href);
            } catch {
              decodedHref = item.href;
            }
            if (decodedHref === decodedDir) return false;
            if (!decodedHref.startsWith(decodedDir)) return false;
            const remainder = decodedHref.slice(decodedDir.length);
            const parts = remainder.split('/').filter(Boolean);
            return parts.length === 1;
          })
          .map((item: any) =>
            parseDirectoryEntry(
              item.href,
              typeof item.size === 'number' ? item.size : null,
              typeof item.time === 'number' ? item.time : null
            )
          );
      }
    }

    const targetUrl = new URL(normalizedDir, FS_PLUS_ORIGIN);
    const htmlResp = await fetch(targetUrl.toString(), {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GeminiStream/2.0)' },
      signal: controller.signal,
    });
    if (!htmlResp.ok) {
      throw new Error(`Directory server returned HTTP ${htmlResp.status}`);
    }
    const html = await htmlResp.text();
    const rowRegex =
      /<tr[^>]*>[\s\S]*?<td class="fb-n"><a href="([^"]+)">([^<]+)<\/a><\/td><td class="fb-d">([^<]*)<\/td><td class="fb-s">([^<]*)<\/td>[\s\S]*?<\/tr>/gi;
    const items: ReturnType<typeof parseDirectoryEntry>[] = [];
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
      items.push(parseDirectoryEntry(href, sizeBytes, Number.isFinite(timestamp) ? timestamp : null));
    }
    return items;
  } finally {
    clearTimeout(timeout);
  }
}

function buildBreadcrumbs(dirPath: string): { label: string; path: string }[] {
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

function getParentPath(dirPath: string): string | null {
  if (dirPath === '/') return null;
  const parts = dirPath.split('/').filter(Boolean);
  if (parts.length <= 1) return '/';
  parts.pop();
  return '/' + parts.join('/') + '/';
}

let searchIndexPromise: Promise<ReturnType<typeof parseDirectoryEntry>[]> | null = null;

async function getSearchIndex(): Promise<ReturnType<typeof parseDirectoryEntry>[]> {
  const cached = getCache<ReturnType<typeof parseDirectoryEntry>[]>('search_index');
  if (cached && cached.length > 0) return cached;
  if (searchIndexPromise) return searchIndexPromise;

  searchIndexPromise = (async () => {
    const results: ReturnType<typeof parseDirectoryEntry>[] = [];
    const batchSize = 6;
    for (let i = 0; i < FS_PLUS_INDEX_PATHS.length; i += batchSize) {
      const batch = FS_PLUS_INDEX_PATHS.slice(i, i + batchSize);
      const settled = await Promise.allSettled(
        batch.map(async (entry) => {
          const items = await fetchFsPlusItems(entry.path);
          return items.map((item) => ({ ...item, category: entry.category }));
        })
      );
      for (const r of settled) {
        if (r.status === 'fulfilled') results.push(...r.value);
      }
    }
    if (results.length > 0) {
      setCache('search_index', results, 1800);
    }
    searchIndexPromise = null;
    return results;
  })().catch((err) => {
    searchIndexPromise = null;
    throw err;
  });

  return searchIndexPromise;
}

function getQueryParam(req: any, key: string): string {
  const raw = req?.query?.[key];
  if (Array.isArray(raw)) return String(raw[0] ?? '');
  if (typeof raw === 'string') return raw;
  try {
    const parsed = new URL(req.url || '', 'https://localhost');
    return parsed.searchParams.get(key) || '';
  } catch {
    return '';
  }
}

function normalizeTitleForMatch(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/\s*\[tmdb-\d+\]\s*/gi, ' ')
    .replace(/\s*\((?:19|20)\d{2}(?:-(?:19|20)\d{2})?\)\s*/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function scoreDirectoryMatch(
  item: ReturnType<typeof parseDirectoryEntry>,
  normQuery: string,
  queryTokens: string[],
  targetYear: number | null,
  targetTmdbId: number | null
): number {
  if (targetTmdbId && item.tmdbId && item.tmdbId === targetTmdbId) {
    return 1000;
  }

  const normCandidate = normalizeTitleForMatch(item.displayName || item.name);
  if (!normCandidate || !normQuery) return 0;

  let score = 0;
  const stripArticle = (s: string) => s.replace(/^(the|a|an)\s+/, '');
  const candNoArt = stripArticle(normCandidate);
  const queryNoArt = stripArticle(normQuery);

  if (normCandidate === normQuery) {
    score = 880;
  } else if (candNoArt && candNoArt === queryNoArt) {
    score = 850;
  } else if (
    normCandidate.startsWith(`${normQuery} `) ||
    normQuery.startsWith(`${normCandidate} `)
  ) {
    const minLen = Math.min(normCandidate.length, normQuery.length);
    const maxLen = Math.max(normCandidate.length, normQuery.length);
    if (minLen >= 4 && minLen / maxLen >= 0.6) {
      score = 780;
    } else if (
      minLen >= 5 &&
      targetYear &&
      item.year &&
      Math.abs(targetYear - item.year) <= 1
    ) {
      score = 720;
    }
  } else if (queryTokens.length >= 2) {
    const candTokens = normCandidate.split(' ').filter(Boolean);
    const candSet = new Set(candTokens);
    const matchedCount = queryTokens.filter((t) => candSet.has(t)).length;
    const precision = matchedCount / Math.max(candTokens.length, 1);
    const recall = matchedCount / queryTokens.length;
    if (recall === 1 && precision >= 0.65) {
      score = 750;
    } else if (
      recall === 1 &&
      targetYear &&
      item.year &&
      Math.abs(targetYear - item.year) <= 1 &&
      precision >= 0.4
    ) {
      score = 710;
    } else if (recall >= 0.85 && precision >= 0.78) {
      score = 700;
    }
  }

  if (score === 0) return 0;

  if (targetYear && item.year) {
    const diff = Math.abs(targetYear - item.year);
    if (diff === 0) score += 80;
    else if (diff === 1) score += 35;
    else score -= 240;
  }

  return score;
}

function isLikelyIncompatibleChromeAudio(filename: string): boolean {
  const lower = filename.toLowerCase();
  return (
    /\b(ddp|e-?ac-?3|ac3|dd5\.?1|dts|truehd|atmos|flac)\b/i.test(lower) ||
    /\b(hevc|x265|h\.?265)\b/i.test(lower)
  );
}

function rankPlayableVideos(videos: ReturnType<typeof parseDirectoryEntry>[]) {
  const filtered = videos.filter((v) => !/\bsample\b/i.test(v.name));
  const list = filtered.length > 0 ? filtered : videos;

  const qualityScore = (v: ReturnType<typeof parseDirectoryEntry>) => {
    let s = 0;
    if (v.extension === 'mp4') s += 500;
    else if (v.extension === 'webm') s += 400;
    else if (v.extension === 'mkv') s += 200;

    if (!isLikelyIncompatibleChromeAudio(v.name)) s += 120;
    if (/\b1080p\b/i.test(v.name)) s += 45;
    else if (/\b720p\b/i.test(v.name)) s += 35;
    else if (/\b2160p|4k\b/i.test(v.name)) s += 25;
    if (/\b(x264|h\.?264|avc)\b/i.test(v.name)) s += 20;
    if (/\b(aac|mp3|opus)\b/i.test(v.name)) s += 25;
    return s;
  };

  return [...list].sort((a, b) => qualityScore(b) - qualityScore(a));
}

function matchEpisodeFile(
  videos: ReturnType<typeof parseDirectoryEntry>[],
  seasonNum: number,
  episodeNum: number
) {
  const sPad = String(seasonNum).padStart(2, '0');
  const ePad = String(episodeNum).padStart(2, '0');
  const patterns = [
    new RegExp(`\\bS0*${seasonNum}[\\s._-]*E0*${episodeNum}(?!\\d)`, 'i'),
    new RegExp(`\\b${seasonNum}x0*${episodeNum}(?!\\d)`, 'i'),
    new RegExp(`(?:^|[\\s._-])S${sPad}E${ePad}(?!\\d)`, 'i'),
    new RegExp(`(?:^|[\\s._-])(?:ep?|episode)[\\s._-]*0*${episodeNum}(?!\\d)`, 'i'),
  ];
  const matches = videos.filter((v) => patterns.some((rx) => rx.test(v.name)));
  return rankPlayableVideos(matches);
}

async function fetchFsPlusItemsCached(dirPath: string): Promise<ReturnType<typeof parseDirectoryEntry>[]> {
  const cacheKey = `raw:${dirPath}`;
  const cached = getCache<ReturnType<typeof parseDirectoryEntry>[]>(cacheKey);
  if (cached) return cached;
  const items = await fetchFsPlusItems(dirPath);
  setCache(cacheKey, items, 900);
  return items;
}

function getMovieYearBuckets(year: number | null): string[] {
  if (!year || !Number.isFinite(year)) {
    return ['2026/', '2025/', '2024/'];
  }
  if (year >= 2011 && year <= 2026) {
    const buckets = [`${year}/`];
    if (year - 1 >= 2011) buckets.push(`${year - 1}/`);
    else if (year - 1 === 2010) buckets.push('2000-2010/');
    if (year + 1 <= 2026) buckets.push(`${year + 1}/`);
    return buckets;
  }
  if (year >= 2000 && year <= 2010) return ['2000-2010/'];
  if (year >= 1900 && year <= 1999) return ['1900-1999/'];
  return ['2026/', '2025/'];
}

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    return res.end();
  }

  let action = getQueryParam(req, 'action').trim().toLowerCase();
  if (!action && typeof req.url === 'string') {
    const match = req.url.match(/\/api\/directory\/([a-z]+)/i);
    if (match) action = match[1].toLowerCase();
  }
  if (!action) {
    action = 'browse';
  }

  try {
    if (action === 'match') {
      const title = getQueryParam(req, 'title').trim().slice(0, 200);
      const yearRaw = parseInt(getQueryParam(req, 'year'), 10);
      const year = Number.isFinite(yearRaw) && yearRaw >= 1900 && yearRaw <= 2035 ? yearRaw : null;
      const tmdbRaw = parseInt(getQueryParam(req, 'tmdbId'), 10);
      const tmdbId = Number.isFinite(tmdbRaw) && tmdbRaw > 0 ? tmdbRaw : null;
      const isTv = getQueryParam(req, 'isTv') === 'true' || getQueryParam(req, 'isTv') === '1';
      const isIndian = getQueryParam(req, 'isIndian') === 'true' || getQueryParam(req, 'isIndian') === '1';
      const seasonRaw = parseInt(getQueryParam(req, 'season'), 10);
      const episodeRaw = parseInt(getQueryParam(req, 'episode'), 10);
      const season = Number.isFinite(seasonRaw) && seasonRaw >= 1 && seasonRaw <= 100 ? seasonRaw : 1;
      const episode = Number.isFinite(episodeRaw) && episodeRaw >= 1 && episodeRaw <= 500 ? episodeRaw : 1;

      if (!title && !tmdbId) {
        return sendJson(res, 400, { success: false, found: false, error: 'Title or TMDb ID required.' });
      }

      const normQuery = normalizeTitleForMatch(title);
      const queryTokens = normQuery.split(' ').filter(Boolean);
      const cacheKey = `match:${isTv ? 'tv' : 'mv'}:${tmdbId || 0}:${normQuery}:${year || 0}:s${season}e${episode}`;
      const cachedMatch = getCache<any>(cacheKey);
      if (cachedMatch) {
        return sendJson(
          res,
          200,
          { ...cachedMatch, cached: true },
          'public, s-maxage=300, stale-while-revalidate=600'
        );
      }

      let bestFolder: ReturnType<typeof parseDirectoryEntry> | null = null;
      let bestScore = 0;
      let matchedAsTv = isTv;

      const searchTvRoots = async () => {
        const tvRoots = isIndian
          ? [
              '/TV-Series/Indian-Web-Shows/',
              '/TV-Series/English/',
              '/TV-Series/Korean/',
              '/TV-Series/Japanese-Anime-Animated/',
            ]
          : [
              '/TV-Series/English/',
              '/TV-Series/Indian-Web-Shows/',
              '/TV-Series/Korean/',
              '/TV-Series/Japanese-Anime-Animated/',
            ];
        const settled = await Promise.allSettled(tvRoots.map((root) => fetchFsPlusItemsCached(root)));
        for (const r of settled) {
          if (r.status !== 'fulfilled') continue;
          for (const item of r.value) {
            if (item.type !== 'folder') continue;
            const s = scoreDirectoryMatch(item, normQuery, queryTokens, year, tmdbId);
            if (s > bestScore) {
              bestScore = s;
              bestFolder = item;
              matchedAsTv = true;
            }
          }
        }
      };

      const searchMovieRoots = async () => {
        const movieCategories = isIndian
          ? [
              '/Movies/Hindi/',
              '/Movies/South-Indian/',
              '/Movies/Indian-Bangla/',
              '/Movies/English/',
              '/Movies/Asian/',
              '/Movies/Foreign/',
            ]
          : [
              '/Movies/English/',
              '/Movies/Hindi/',
              '/Movies/South-Indian/',
              '/Movies/Asian/',
              '/Movies/Foreign/',
              '/Movies/Indian-Bangla/',
            ];
        const yearBuckets = getMovieYearBuckets(year);

        for (const bucket of yearBuckets) {
          const targetDirs = movieCategories.map((cat) => `${cat}${bucket}`);
          const settled = await Promise.allSettled(targetDirs.map((dir) => fetchFsPlusItemsCached(dir)));
          for (const r of settled) {
            if (r.status !== 'fulfilled') continue;
            for (const item of r.value) {
              if (item.type !== 'folder' && item.type !== 'video') continue;
              const s = scoreDirectoryMatch(item, normQuery, queryTokens, year, tmdbId);
              if (s > bestScore) {
                bestScore = s;
                bestFolder = item;
                matchedAsTv = false;
              }
            }
          }
          if (bestScore >= 850) break;
        }
      };

      if (isTv) {
        await searchTvRoots();
        if (bestScore < 700) {
          await searchMovieRoots();
        }
      } else {
        await searchMovieRoots();
        if (bestScore < 700) {
          await searchTvRoots();
        }
      }

      if (!bestFolder || bestScore < 700) {
        const missPayload = { success: true, found: false, canTranscodeMkv: false };
        setCache(cacheKey, missPayload, 300);
        return sendJson(res, 200, missPayload, 'public, s-maxage=180, stale-while-revalidate=300');
      }

      let chosenVideo: ReturnType<typeof parseDirectoryEntry> | null = null;
      let chosenSubtitle: ReturnType<typeof parseDirectoryEntry> | null = null;
      let alternates: ReturnType<typeof parseDirectoryEntry>[] = [];

      if (bestFolder.type === 'video') {
        chosenVideo = bestFolder;
      } else if (matchedAsTv) {
        const showContents = await fetchFsPlusItemsCached(bestFolder.href);
        const seasonRx = new RegExp(`(?:season|s)[\\s._-]*0*${season}\\b`, 'i');
        const seasonFolder = showContents.find((i) => i.type === 'folder' && seasonRx.test(i.name));
        const targetItems = seasonFolder
          ? await fetchFsPlusItemsCached(seasonFolder.href)
          : showContents;

        const folderVideos = targetItems.filter((i) => i.type === 'video');
        const folderSubs = targetItems.filter((i) => i.type === 'subtitle');
        const matchedEps = matchEpisodeFile(folderVideos, season, episode);

        if (matchedEps.length > 0) {
          chosenVideo = matchedEps[0];
          alternates = matchedEps.slice(1, 4);
        } else if (episode === 1 && folderVideos.length > 0) {
          const rankedFallback = rankPlayableVideos(folderVideos);
          chosenVideo = rankedFallback[0];
          alternates = rankedFallback.slice(1, 4);
        }

        if (chosenVideo && folderSubs.length > 0) {
          const epBase = chosenVideo.name.replace(/\.[^.]+$/, '').toLowerCase();
          chosenSubtitle =
            folderSubs.find((s) => s.name.replace(/\.[^.]+$/, '').toLowerCase() === epBase) ||
            folderSubs.find((s) => new RegExp(`S0*${season}E0*${episode}(?!\\d)`, 'i').test(s.name)) ||
            null;
        }
      } else {
        const folderContents = await fetchFsPlusItemsCached(bestFolder.href);
        const ranked = rankPlayableVideos(folderContents.filter((i) => i.type === 'video'));
        const folderSubs = folderContents.filter((i) => i.type === 'subtitle');
        if (ranked.length > 0) {
          chosenVideo = ranked[0];
          alternates = ranked.slice(1, 4);
        }
        if (chosenVideo && folderSubs.length > 0) {
          const base = chosenVideo.name.replace(/\.[^.]+$/, '').toLowerCase();
          chosenSubtitle =
            folderSubs.find((s) => s.name.replace(/\.[^.]+$/, '').toLowerCase() === base) ||
            folderSubs[0];
        }
      }

      if (!chosenVideo || !chosenVideo.directUrl) {
        const missPayload = { success: true, found: false, canTranscodeMkv: false };
        setCache(cacheKey, missPayload, 300);
        return sendJson(res, 200, missPayload, 'public, s-maxage=180, stale-while-revalidate=300');
      }

      const isMkv = chosenVideo.extension === 'mkv';
      const needsAudioFix = isMkv && isLikelyIncompatibleChromeAudio(chosenVideo.name);

      const payload = {
        success: true,
        found: true,
        score: bestScore,
        matchedFolder: bestFolder.displayName,
        video: chosenVideo,
        alternates,
        subtitleUrl: chosenSubtitle
          ? `/api/directory?action=subtitle&path=${encodeURIComponent(chosenSubtitle.href)}`
          : null,
        isMkv,
        needsAudioFix,
        canTranscodeMkv: false,
        chromeStreamUrl: null,
      };

      setCache(cacheKey, payload, 900);
      return sendJson(res, 200, payload, 'public, s-maxage=300, stale-while-revalidate=600');
    }

    if (action === 'browse') {
      const rawPath = getQueryParam(req, 'path') || '/Movies/';
      const forceRefresh = getQueryParam(req, 'refresh') === 'true';
      const normalized = sanitizeDirectoryPath(rawPath.endsWith('/') ? rawPath : `${rawPath}/`);

      if (!normalized) {
        return sendJson(res, 400, { success: false, error: 'Invalid or restricted directory path.' });
      }

      const cacheKey = `browse:${normalized}`;
      if (!forceRefresh) {
        const cached = getCache<any>(cacheKey);
        if (cached) {
          return sendJson(
            res,
            200,
            { ...cached, cached: true },
            'public, s-maxage=300, stale-while-revalidate=600'
          );
        }
      }

      const items = await fetchFsPlusItems(normalized);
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

      const payload = {
        success: true,
        source: FS_PLUS_ORIGIN,
        path: normalized,
        parentPath: getParentPath(normalized),
        breadcrumbs: buildBreadcrumbs(normalized),
        items,
        totalCount: items.length,
        cached: false,
      };

      setCache(cacheKey, payload, 600);
      return sendJson(res, 200, payload, 'public, s-maxage=300, stale-while-revalidate=600');
    }

    if (action === 'resolve') {
      const rawPath = getQueryParam(req, 'path');
      const normalized = sanitizeDirectoryPath(rawPath.endsWith('/') ? rawPath : `${rawPath}/`);

      if (!normalized || normalized === '/') {
        return sendJson(res, 400, { success: false, error: 'Invalid folder path.' });
      }

      const cacheKey = `resolve:${normalized}`;
      const cached = getCache<any>(cacheKey);
      if (cached) {
        return sendJson(res, 200, cached, 'public, s-maxage=300, stale-while-revalidate=600');
      }

      const items = await fetchFsPlusItems(normalized);
      const videos = items
        .filter((i) => i.type === 'video')
        .sort((a, b) => {
          if (a.extension === 'mp4' && b.extension !== 'mp4') return -1;
          if (a.extension !== 'mp4' && b.extension === 'mp4') return 1;
          return (b.size || 0) - (a.size || 0);
        });
      const subtitles = items.filter((i) => i.type === 'subtitle');
      const folders = items.filter((i) => i.type === 'folder');

      const folderMeta = parseDirectoryEntry(normalized, null, null);
      const payload = {
        success: true,
        path: normalized,
        title: folderMeta.displayName,
        year: folderMeta.year,
        tmdbId: folderMeta.tmdbId,
        videos,
        subtitles,
        folders,
      };

      setCache(cacheKey, payload, 600);
      return sendJson(res, 200, payload, 'public, s-maxage=300, stale-while-revalidate=600');
    }

    if (action === 'search') {
      const q = getQueryParam(req, 'q').trim();
      if (q.length < 2 || q.length > 100) {
        return sendJson(res, 200, { success: true, query: q, results: [], indexedCount: 0 });
      }

      const index = await getSearchIndex();
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      const matches = index
        .filter((item) => {
          const hay = `${item.displayName} ${item.name} ${item.category || ''}`.toLowerCase();
          return terms.every((t) => hay.includes(t));
        })
        .slice(0, 80);

      return sendJson(
        res,
        200,
        {
          success: true,
          query: q,
          results: matches,
          indexedCount: index.length,
        },
        'public, s-maxage=300, stale-while-revalidate=600'
      );
    }

    if (action === 'subtitle') {
      const rawPath = getQueryParam(req, 'path');
      const normalized = sanitizeDirectoryPath(rawPath);
      if (!normalized || !/\.(srt|vtt)$/i.test(normalized)) {
        return sendText(res, 400, 'Invalid subtitle path.', 'text/plain; charset=utf-8');
      }

      const targetUrl = new URL(normalized, FS_PLUS_ORIGIN);
      if (targetUrl.origin !== FS_PLUS_ORIGIN) {
        return sendText(res, 400, 'Disallowed subtitle origin.', 'text/plain; charset=utf-8');
      }

      const upstream = await fetch(targetUrl.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GeminiStream/2.0)' },
      });

      if (!upstream.ok) {
        return sendText(res, upstream.status, 'Subtitle not found.', 'text/plain; charset=utf-8');
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > 2 * 1024 * 1024) {
        return sendText(res, 413, 'Subtitle file too large.', 'text/plain; charset=utf-8');
      }

      let text = await upstream.text();
      if (text.length > 2 * 1024 * 1024) {
        return sendText(res, 413, 'Subtitle file too large.', 'text/plain; charset=utf-8');
      }

      text = text.replace(/^\uFEFF/, '').replace(/<script[\s\S]*?<\/script>/gi, '');
      if (!text.trimStart().startsWith('WEBVTT')) {
        const vttBody = text
          .replace(/\r\n/g, '\n')
          .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
        text = `WEBVTT\n\n${vttBody}`;
      }

      return sendText(
        res,
        200,
        text,
        'text/vtt; charset=utf-8',
        'public, s-maxage=3600, max-age=3600'
      );
    }

    if (action === 'stream') {
      const rawPath = getQueryParam(req, 'path');
      const normalized = sanitizeDirectoryPath(rawPath);
      const extMatch = normalized ? normalized.match(/\.([a-zA-Z0-9]{2,5})$/) : null;
      const ext = extMatch ? extMatch[1].toLowerCase() : '';
      if (!normalized || !VIDEO_EXTENSIONS.has(ext)) {
        return sendText(res, 400, 'Invalid or restricted video path.', 'text/plain; charset=utf-8');
      }

      const targetUrl = new URL(normalized, FS_PLUS_ORIGIN);
      if (targetUrl.origin !== FS_PLUS_ORIGIN) {
        return sendText(res, 400, 'Disallowed stream origin.', 'text/plain; charset=utf-8');
      }

      const quality = getQueryParam(req, 'quality').trim().toLowerCase();
      const transcodeVideo = getQueryParam(req, 'transcodeVideo') === 'true';
      if ((quality && quality !== 'auto') || transcodeVideo) {
        return sendText(
          res,
          501,
          'Live quality scaling requires FFmpeg and is unavailable on serverless hosting.',
          'text/plain; charset=utf-8'
        );
      }

      res.setHeader('Location', targetUrl.toString());
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 302;
      return res.end();
    }

    return sendJson(res, 404, { success: false, error: 'Unknown directory action.' });
  } catch {
    return sendJson(res, 502, {
      success: false,
      error: 'Could not reach fs.plus.net.bd right now. Please try again.',
    });
  }
}
