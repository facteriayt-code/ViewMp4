// Vercel Serverless Function for /api/ghuri?action={search|match|resolve|stream}
// Also supports /api/ghuri/{action} via vercel.json rewrite.
// Uses only Node.js built-ins so Vercel's Node.js runtime builds it cleanly in ESM.
import http from 'node:http';

const GHURI_ORIGIN = 'http://103.96.104.6';
const GHURI_HOST = '103.96.104.6';
const GHURI_ALLOWED_PREFIX = '/data_content/';
const VIDEO_EXTENSIONS = new Set(['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'ts']);
// Keep each Range response safely below Vercel's 4.5 MB serverless response limit
// so HTML5 <video> streams multi-GB movies smoothly with instant seeking.
const MAX_SERVERLESS_CHUNK_BYTES = 3 * 1024 * 1024; // 3 MB

const GHURI_FETCH_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  Referer: `${GHURI_ORIGIN}/`,
};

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

function sendText(res: any, statusCode: number, body: string) {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (typeof res.status === 'function' && typeof res.send === 'function') {
    return res.status(statusCode).send(body);
  }
  res.statusCode = statusCode;
  res.end(body);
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

function decodeHtmlEntities(str: string): string {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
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

function isLikelyIncompatibleChromeAudio(filename: string): boolean {
  const lower = filename.toLowerCase();
  return (
    /\b(ddp|e-?ac-?3|ac3|dd5\.?1|dts|truehd|atmos|flac)\b/i.test(lower) ||
    /\b(hevc|x265|h\.?265)\b/i.test(lower)
  );
}

// Strictly sanitize client-provided Ghuri video path (no traversal, schemes, or off-origin access)
function sanitizeGhuriVideoPath(rawPath: string): string | null {
  const input = String(rawPath || '').trim();
  if (!input || input.length > 768) return null;
  if (input.includes('\\') || input.includes('\0') || /[\r\n]/.test(input)) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) || input.startsWith('//')) return null;

  let decoded = input;
  try {
    decoded = decodeURIComponent(input);
  } catch {
    return null;
  }
  if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('@')) return null;

  const segments = decoded.split('/').filter(Boolean);
  if (segments.length < 2 || segments[0] !== 'data_content') return null;

  const rfc3986Encode = (seg: string) =>
    encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const encodedPath = '/' + segments.map(rfc3986Encode).join('/');
  if (!encodedPath.startsWith(GHURI_ALLOWED_PREFIX)) return null;

  const extMatch = encodedPath.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  if (!VIDEO_EXTENSIONS.has(ext)) return null;

  const verified = new URL(encodedPath, GHURI_ORIGIN);
  if (verified.origin !== GHURI_ORIGIN || !verified.pathname.startsWith(GHURI_ALLOWED_PREFIX)) return null;
  return encodedPath;
}

function extractGhuriVideoPathFromSource(rawSrc: string): string | null {
  const cleaned = decodeHtmlEntities(rawSrc || '').trim();
  if (!cleaned) return null;
  let candidate = cleaned;
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned.replace(/\s/g, '%20'));
      if (parsed.origin !== GHURI_ORIGIN) return null;
      candidate = parsed.pathname;
    } catch {
      return null;
    }
  } else {
    const idx = cleaned.indexOf('data_content/');
    if (idx === -1) return null;
    candidate = '/' + cleaned.slice(idx);
  }
  candidate = candidate.replace(/\/{2,}/g, '/');
  return sanitizeGhuriVideoPath(candidate);
}

interface GhuriSearchItem {
  type: 'movie' | 'tv';
  title: string;
  year: number | null;
  category: string;
  quality: string;
  imdbid?: string;
  tvid?: string;
  isHindiDub: boolean;
}

async function searchGhuriCatalog(query: string): Promise<GhuriSearchItem[]> {
  const cleanQ = String(query || '').trim().slice(0, 80);
  if (cleanQ.length < 2) return [];

  const cacheKey = `ghuri_search:${cleanQ.toLowerCase()}`;
  const cached = getCache<GhuriSearchItem[]>(cacheKey);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(`${GHURI_ORIGIN}/rpc.php`, {
      method: 'POST',
      headers: {
        ...GHURI_FETCH_HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: new URLSearchParams({ queryString: cleanQ }).toString(),
      signal: controller.signal,
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const results: GhuriSearchItem[] = [];
    const anchorRegex = /<a\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;

    while ((match = anchorRegex.exec(html)) !== null) {
      const href = decodeHtmlEntities(match[1]);
      const inner = match[2];
      const headingMatch = inner.match(/<div class="searchheading"[^>]*>([\s\S]*?)<\/div>/i);
      const detailsMatch = inner.match(/<div class="details"[^>]*>([\s\S]*?)<\/div>/i);
      const rawTitle = decodeHtmlEntities((headingMatch?.[1] || '').replace(/<[^>]+>/g, ''));
      const rawDetails = decodeHtmlEntities((detailsMatch?.[1] || '').replace(/<[^>]+>/g, ' '));
      if (!rawTitle) continue;

      const yearMatch = rawTitle.match(/\((19\d{2}|20\d{2})\)/);
      const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

      if (href.includes('movie.php')) {
        const imdbMatch = href.match(/imdbid=(tt\d{5,12})/i);
        const catMatch = href.match(/cat=([^&]+)/i);
        if (!imdbMatch) continue;
        const cat = catMatch
          ? decodeHtmlEntities(decodeURIComponent(catMatch[1].replace(/\+/g, ' ')))
          : 'Hollywood';
        const detailParts = rawDetails.split('||').map((s) => s.trim());
        const quality = detailParts[1] || 'HD 1080p';
        const isHindiDub = /hindi|bollywood|south hindi|dubbed/i.test(`${cat} ${rawTitle} ${rawDetails}`);
        results.push({
          type: 'movie',
          title: rawTitle,
          year,
          category: cat,
          quality,
          imdbid: imdbMatch[1],
          isHindiDub,
        });
      } else if (href.includes('single-tvseries.php')) {
        const tvidMatch = href.match(/tvid=(\d{1,12})/i);
        if (!tvidMatch) continue;
        const catMatch = rawDetails.match(/Category\s*:\s*([^<\n]+?)(?:\s+filesize|$)/i);
        const cat = catMatch ? catMatch[1].trim() : 'TV Series';
        const isHindiDub = /hindi|indian|dubbed/i.test(`${cat} ${rawTitle}`);
        results.push({
          type: 'tv',
          title: rawTitle,
          year,
          category: cat,
          quality: 'HD',
          tvid: tvidMatch[1],
          isHindiDub,
        });
      }
    }

    setCache(cacheKey, results, 600);
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function verifyGhuriVideoReachable(
  videoPath: string
): Promise<{ ok: boolean; sizeBytes: number | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const targetUrl = new URL(videoPath, GHURI_ORIGIN).toString();
    const headRes = await fetch(targetUrl, {
      method: 'HEAD',
      headers: GHURI_FETCH_HEADERS,
      signal: controller.signal,
    });
    if (headRes.ok || headRes.status === 206) {
      const len = parseInt(headRes.headers.get('content-length') || '', 10);
      return { ok: true, sizeBytes: Number.isFinite(len) && len > 0 ? len : null };
    }
    return { ok: false, sizeBytes: null };
  } catch {
    return { ok: false, sizeBytes: null };
  } finally {
    clearTimeout(timer);
  }
}

async function buildGhuriResolvedPayload(params: {
  videoPath: string;
  title: string;
  category: string;
  quality: string;
  isHindiDub: boolean;
  imdbid?: string;
  tvid?: string;
}) {
  const reach = await verifyGhuriVideoReachable(params.videoPath);
  if (!reach.ok) return null;

  const decodedName = decodeURIComponent(params.videoPath.split('/').pop() || 'video.mp4');
  const extMatch = decodedName.match(/\.([a-zA-Z0-9]{2,5})$/);
  const extension = extMatch ? extMatch[1].toLowerCase() : 'mp4';
  const isMkv = extension === 'mkv';
  const needsAudioFix = isMkv && isLikelyIncompatibleChromeAudio(decodedName);
  const directProxyUrl = `/api/ghuri?action=stream&path=${encodeURIComponent(params.videoPath)}`;

  return {
    success: true,
    found: true,
    source: GHURI_ORIGIN,
    title: params.title,
    category: params.category,
    quality: params.quality || extension.toUpperCase(),
    isHindiDub: params.isHindiDub,
    imdbid: params.imdbid,
    tvid: params.tvid,
    videoPath: params.videoPath,
    fileName: decodedName,
    extension,
    sizeBytes: reach.sizeBytes,
    sizeFormatted: formatBytes(reach.sizeBytes),
    durationSeconds: null,
    isMkv,
    needsAudioFix,
    needsVideoTranscode: false,
    canTranscodeMkv: false,
    audioTracks: [],
    defaultAudioTrack: 0,
    streamUrl: directProxyUrl,
    transcodeStreamUrl: null,
    downloadUrl: `${directProxyUrl}&download=1`,
  };
}

async function resolveGhuriMoviePage(
  imdbid: string,
  category: string,
  fallbackTitle: string,
  quality: string,
  isHindiDub: boolean
) {
  if (!/^tt\d{5,12}$/i.test(imdbid)) return null;
  const cleanCat = String(category || 'Hollywood').trim();
  if (!/^[a-zA-Z0-9\s\-&]{1,40}$/.test(cleanCat)) return null;

  const url = `${GHURI_ORIGIN}/movie.php?imdbid=${encodeURIComponent(imdbid)}&cat=${encodeURIComponent(cleanCat)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(url, { headers: GHURI_FETCH_HEADERS, signal: controller.signal });
    if (!resp.ok) return null;
    const html = await resp.text();

    const sourceMatches = Array.from(html.matchAll(/<source\s+[^>]*src="([^"]+)"/gi));
    let videoPath: string | null = null;
    for (const m of sourceMatches) {
      const extracted = extractGhuriVideoPathFromSource(m[1]);
      if (extracted) {
        videoPath = extracted;
        break;
      }
    }
    if (!videoPath) {
      const dlMatch = html.match(
        /href="(http:\/\/103\.96\.104\.6\/data_content\/[^"]+\.(?:mp4|mkv|webm|m4v))"/i
      );
      if (dlMatch) videoPath = extractGhuriVideoPathFromSource(dlMatch[1]);
    }
    if (!videoPath) return null;

    return buildGhuriResolvedPayload({
      videoPath,
      title: fallbackTitle,
      category: cleanCat,
      quality,
      isHindiDub,
      imdbid,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveGhuriTvEpisode(
  tvid: string,
  season: number,
  episode: number,
  fallbackTitle: string,
  category: string,
  isHindiDub: boolean
) {
  if (!/^\d{1,12}$/.test(tvid)) return null;
  const showUrl = `${GHURI_ORIGIN}/single-tvseries.php?epiid=000&tvid=${encodeURIComponent(tvid)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const showResp = await fetch(showUrl, { headers: GHURI_FETCH_HEADERS, signal: controller.signal });
    if (!showResp.ok) return null;
    const showHtml = await showResp.text();

    const paneMarker = `id="tabs_i2-pane${season}"`;
    const paneStart = showHtml.indexOf(paneMarker);
    if (paneStart === -1) return null;

    const nextPaneStart = showHtml.indexOf('id="tabs_i2-pane', paneStart + paneMarker.length);
    const paneHtml =
      nextPaneStart > paneStart
        ? showHtml.slice(paneStart, nextPaneStart)
        : showHtml.slice(paneStart, paneStart + 18000);

    const epRegex = /<a\s+href="single-tvseries\.php\?epiid=(\d+)&(?:amp;)?tvid=\d+"[^>]*>\s*(\d+)\s*<\/a>/gi;
    let targetEpiId: string | null = null;
    let firstEpiId: string | null = null;
    let epMatch: RegExpExecArray | null;
    while ((epMatch = epRegex.exec(paneHtml)) !== null) {
      if (!firstEpiId) firstEpiId = epMatch[1];
      if (parseInt(epMatch[2], 10) === episode) {
        targetEpiId = epMatch[1];
        break;
      }
    }
    if (!targetEpiId && episode === 1) targetEpiId = firstEpiId;
    if (!targetEpiId) return null;

    const epResp = await fetch(
      `${GHURI_ORIGIN}/single-tvseries.php?epiid=${encodeURIComponent(targetEpiId)}&tvid=${encodeURIComponent(tvid)}`,
      { headers: GHURI_FETCH_HEADERS, signal: controller.signal }
    );
    if (!epResp.ok) return null;
    const epHtml = await epResp.text();

    const sourceMatches = Array.from(epHtml.matchAll(/<source\s+[^>]*src="([^"]+)"/gi));
    let videoPath: string | null = null;
    for (const m of sourceMatches) {
      const extracted = extractGhuriVideoPathFromSource(m[1]);
      if (extracted) {
        videoPath = extracted;
        break;
      }
    }
    if (!videoPath) return null;

    return buildGhuriResolvedPayload({
      videoPath,
      title: `${fallbackTitle} S${season}E${episode}`,
      category,
      quality: 'HD',
      isHindiDub,
      tvid,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function scoreGhuriCandidate(
  cand: GhuriSearchItem,
  normQuery: string,
  queryTokens: string[],
  targetYear: number | null,
  targetImdbId: string | null,
  targetTmdbId: number | null,
  preferHindi: boolean
): number {
  if (targetImdbId && cand.imdbid && cand.imdbid.toLowerCase() === targetImdbId.toLowerCase()) {
    return 1000 + (cand.isHindiDub ? 40 : 0);
  }
  if (targetTmdbId && cand.tvid && parseInt(cand.tvid, 10) === targetTmdbId) {
    return 1000 + (cand.isHindiDub ? 40 : 0);
  }

  const normCand = normalizeTitleForMatch(cand.title);
  if (!normCand || !normQuery) return 0;

  const stripArticle = (s: string) => s.replace(/^(the|a|an)\s+/, '');
  const candNoArt = stripArticle(normCand);
  const queryNoArt = stripArticle(normQuery);

  let score = 0;
  if (normCand === normQuery) score = 880;
  else if (candNoArt && candNoArt === queryNoArt) score = 850;
  else if (normCand.startsWith(`${normQuery} `) || normQuery.startsWith(`${normCand} `)) {
    const minLen = Math.min(normCand.length, normQuery.length);
    const maxLen = Math.max(normCand.length, normQuery.length);
    if (minLen >= 4 && minLen / maxLen >= 0.6) score = 780;
    else if (minLen >= 5 && targetYear && cand.year && Math.abs(targetYear - cand.year) <= 1) score = 720;
  } else if (queryTokens.length >= 2) {
    const candTokens = normCand.split(' ').filter(Boolean);
    const candSet = new Set(candTokens);
    const matchedCount = queryTokens.filter((t) => candSet.has(t)).length;
    const precision = matchedCount / Math.max(candTokens.length, 1);
    const recall = matchedCount / queryTokens.length;
    if (recall === 1 && precision >= 0.65) score = 750;
    else if (recall === 1 && targetYear && cand.year && Math.abs(targetYear - cand.year) <= 1 && precision >= 0.4)
      score = 710;
    else if (recall >= 0.85 && precision >= 0.78) score = 700;
  }

  if (score === 0) return 0;

  if (targetYear && cand.year) {
    const diff = Math.abs(targetYear - cand.year);
    if (diff === 0) score += 80;
    else if (diff === 1) score += 35;
    else score -= 240;
  }

  if (cand.isHindiDub) {
    score += preferHindi ? 45 : 25;
  }
  if (/1080p|bluray|web-dl/i.test(cand.quality)) score += 10;
  if (/cam|hdts/i.test(cand.quality)) score -= 15;

  return score;
}

// Clamp incoming Range requests to MAX_SERVERLESS_CHUNK_BYTES (3 MB) so Vercel Serverless
// never exceeds its 4.5 MB payload cap while preserving exact Content-Range & seeking.
function buildCappedRangeHeader(rawRangeHeader: string | undefined): string {
  const defaultRange = `bytes=0-${MAX_SERVERLESS_CHUNK_BYTES - 1}`;
  if (!rawRangeHeader || typeof rawRangeHeader !== 'string') {
    return defaultRange;
  }
  const trimmed = rawRangeHeader.trim();
  const suffixMatch = trimmed.match(/^bytes=-(\d+)$/);
  if (suffixMatch) {
    const suffixLen = Math.min(parseInt(suffixMatch[1], 10) || MAX_SERVERLESS_CHUNK_BYTES, MAX_SERVERLESS_CHUNK_BYTES);
    return `bytes=-${suffixLen}`;
  }
  const rangeMatch = trimmed.match(/^bytes=(\d+)-(\d*)$/);
  if (!rangeMatch) {
    return defaultRange;
  }
  const start = parseInt(rangeMatch[1], 10);
  if (!Number.isFinite(start) || start < 0) return defaultRange;

  if (rangeMatch[2]) {
    const requestedEnd = parseInt(rangeMatch[2], 10);
    if (Number.isFinite(requestedEnd) && requestedEnd >= start) {
      const clampedEnd = Math.min(requestedEnd, start + MAX_SERVERLESS_CHUNK_BYTES - 1);
      return `bytes=${start}-${clampedEnd}`;
    }
  }
  return `bytes=${start}-${start + MAX_SERVERLESS_CHUNK_BYTES - 1}`;
}

function streamGhuriChunk(req: any, res: any, normalizedPath: string, wantDownload: boolean): Promise<void> {
  const targetUrl = new URL(normalizedPath, GHURI_ORIGIN);
  if (targetUrl.origin !== GHURI_ORIGIN || !targetUrl.pathname.startsWith(GHURI_ALLOWED_PREFIX)) {
    sendText(res, 400, 'Disallowed stream origin.');
    return Promise.resolve();
  }

  // Multi-GB direct downloads exceed serverless payload caps; redirect cleanly to the verified file.
  if (wantDownload) {
    res.setHeader('Location', targetUrl.toString());
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 302;
    res.end();
    return Promise.resolve();
  }

  const extMatch = normalizedPath.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';
  const mimeType =
    ext === 'mp4' || ext === 'm4v'
      ? 'video/mp4'
      : ext === 'mkv' || ext === 'webm'
        ? 'video/webm'
        : 'application/octet-stream';

  const cappedRange = buildCappedRangeHeader(req.headers?.range);

  return new Promise<void>((resolve) => {
    const upstreamReq = http.get(
      {
        hostname: GHURI_HOST,
        port: 80,
        path: targetUrl.pathname,
        headers: {
          'User-Agent': GHURI_FETCH_HEADERS['User-Agent'],
          Referer: `${GHURI_ORIGIN}/`,
          Range: cappedRange,
        },
      },
      (upstreamRes) => {
        const status = upstreamRes.statusCode || 502;
        if (status >= 400) {
          upstreamRes.resume();
          if (!res.headersSent) sendText(res, status, 'Upstream Ghuri video unavailable.');
          resolve();
          return;
        }

        res.statusCode = status;
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Accept-Ranges', upstreamRes.headers['accept-ranges'] || 'bytes');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-transform');
        if (upstreamRes.headers['content-length']) {
          res.setHeader('Content-Length', upstreamRes.headers['content-length']);
        }
        if (upstreamRes.headers['content-range']) {
          res.setHeader('Content-Range', upstreamRes.headers['content-range']);
        }

        upstreamRes.on('end', () => resolve());
        upstreamRes.on('error', () => {
          if (!res.writableEnded) res.end();
          resolve();
        });
        req.on('close', () => {
          try {
            upstreamRes.destroy();
          } catch {}
          resolve();
        });

        upstreamRes.pipe(res);
      }
    );

    upstreamReq.setTimeout(9000, () => {
      upstreamReq.destroy();
      if (!res.headersSent) sendText(res, 504, 'Ghuri stream timed out.');
      resolve();
    });

    upstreamReq.on('error', () => {
      if (!res.headersSent) sendText(res, 502, 'Could not connect to Ghuri server.');
      resolve();
    });
  });
}

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    return res.end();
  }

  let action = getQueryParam(req, 'action').trim().toLowerCase();
  if (!action && typeof req.url === 'string') {
    const match = req.url.match(/\/api\/ghuri\/([a-z]+)/i);
    if (match) action = match[1].toLowerCase();
  }

  try {
    if (action === 'search') {
      const q = getQueryParam(req, 'q').trim().slice(0, 80);
      if (q.length < 2) {
        return sendJson(res, 200, { success: true, query: q, results: [] });
      }
      const results = await searchGhuriCatalog(q);
      return sendJson(
        res,
        200,
        { success: true, query: q, results },
        'public, s-maxage=300, stale-while-revalidate=600'
      );
    }

    if (action === 'match') {
      const title = getQueryParam(req, 'title').trim().slice(0, 200);
      const yearRaw = parseInt(getQueryParam(req, 'year'), 10);
      const year = Number.isFinite(yearRaw) && yearRaw >= 1900 && yearRaw <= 2035 ? yearRaw : null;
      const tmdbRaw = parseInt(getQueryParam(req, 'tmdbId'), 10);
      const tmdbId = Number.isFinite(tmdbRaw) && tmdbRaw > 0 ? tmdbRaw : null;
      const imdbRaw = getQueryParam(req, 'imdbId').trim();
      const imdbId = /^tt\d{5,12}$/i.test(imdbRaw) ? imdbRaw : null;
      const isTv = getQueryParam(req, 'isTv') === 'true' || getQueryParam(req, 'isTv') === '1';
      const isIndian = getQueryParam(req, 'isIndian') === 'true' || getQueryParam(req, 'isIndian') === '1';
      const seasonRaw = parseInt(getQueryParam(req, 'season'), 10);
      const episodeRaw = parseInt(getQueryParam(req, 'episode'), 10);
      const season = Number.isFinite(seasonRaw) && seasonRaw >= 1 && seasonRaw <= 100 ? seasonRaw : 1;
      const episode = Number.isFinite(episodeRaw) && episodeRaw >= 1 && episodeRaw <= 500 ? episodeRaw : 1;

      if (!title && !imdbId && !tmdbId) {
        return sendJson(res, 400, {
          success: false,
          found: false,
          error: 'Title, IMDb ID, or TMDb ID required.',
        });
      }

      const normQuery = normalizeTitleForMatch(title);
      const queryTokens = normQuery.split(' ').filter(Boolean);
      const cacheKey = `ghuri_match:${isTv ? 'tv' : 'mv'}:${tmdbId || 0}:${imdbId || ''}:${normQuery}:${year || 0}:s${season}e${episode}`;
      const cached = getCache<any>(cacheKey);
      if (cached) {
        return sendJson(
          res,
          200,
          { ...cached, cached: true },
          'public, s-maxage=300, stale-while-revalidate=600'
        );
      }

      if (isTv && tmdbId) {
        const directTv = await resolveGhuriTvEpisode(
          String(tmdbId),
          season,
          episode,
          title || `Series ${tmdbId}`,
          'TV Series',
          isIndian
        );
        if (directTv) {
          setCache(cacheKey, directTv, 900);
          return sendJson(res, 200, directTv, 'public, s-maxage=300, stale-while-revalidate=600');
        }
      }

      let candidates = title ? await searchGhuriCatalog(title) : [];
      if (candidates.length === 0 && title) {
        const shortTitle = title.split(/[:–—-]/)[0].trim();
        if (shortTitle.length >= 3 && shortTitle.toLowerCase() !== title.toLowerCase()) {
          candidates = await searchGhuriCatalog(shortTitle);
        }
      }

      const scored = candidates
        .map((cand) => ({
          cand,
          score:
            scoreGhuriCandidate(cand, normQuery, queryTokens, year, imdbId, tmdbId, true) +
            ((isTv && cand.type === 'tv') || (!isTv && cand.type === 'movie') ? 40 : -80),
        }))
        .filter((entry) => entry.score >= 680)
        .sort((a, b) => b.score - a.score);

      for (const entry of scored.slice(0, 3)) {
        const { cand } = entry;
        let resolved = null;
        if (cand.type === 'movie' && cand.imdbid) {
          resolved = await resolveGhuriMoviePage(
            cand.imdbid,
            cand.category,
            cand.title,
            cand.quality,
            cand.isHindiDub
          );
        } else if (cand.type === 'tv' && cand.tvid) {
          resolved = await resolveGhuriTvEpisode(
            cand.tvid,
            season,
            episode,
            cand.title,
            cand.category,
            cand.isHindiDub
          );
        }
        if (resolved) {
          setCache(cacheKey, resolved, 900);
          return sendJson(res, 200, resolved, 'public, s-maxage=300, stale-while-revalidate=600');
        }
      }

      const missPayload = { success: true, found: false, canTranscodeMkv: false };
      setCache(cacheKey, missPayload, 300);
      return sendJson(res, 200, missPayload, 'public, s-maxage=180, stale-while-revalidate=300');
    }

    if (action === 'resolve') {
      const type = getQueryParam(req, 'type') === 'tv' ? 'tv' : 'movie';
      const title = getQueryParam(req, 'title').trim().slice(0, 200) || 'Ghuri Video';
      const category = getQueryParam(req, 'cat').trim().slice(0, 40) || 'Hollywood';
      const quality = getQueryParam(req, 'quality').trim().slice(0, 30) || 'HD 1080p';
      const isHindiDub = /hindi|bollywood|south hindi|dubbed/i.test(`${category} ${title}`);

      if (type === 'movie') {
        const imdbid = getQueryParam(req, 'imdbid').trim();
        if (!/^tt\d{5,12}$/i.test(imdbid)) {
          return sendJson(res, 400, { success: false, found: false, error: 'Invalid IMDb ID.' });
        }
        const resolved = await resolveGhuriMoviePage(imdbid, category, title, quality, isHindiDub);
        if (!resolved) {
          return sendJson(res, 404, {
            success: false,
            found: false,
            error: 'Playable video file not found on this Ghuri page.',
          });
        }
        return sendJson(res, 200, resolved, 'public, s-maxage=300, stale-while-revalidate=600');
      } else {
        const tvid = getQueryParam(req, 'tvid').trim();
        if (!/^\d{1,12}$/.test(tvid)) {
          return sendJson(res, 400, { success: false, found: false, error: 'Invalid TV ID.' });
        }
        const season = Math.max(1, Math.min(100, parseInt(getQueryParam(req, 'season') || '1', 10) || 1));
        const episode = Math.max(1, Math.min(500, parseInt(getQueryParam(req, 'episode') || '1', 10) || 1));
        const resolved = await resolveGhuriTvEpisode(tvid, season, episode, title, category, isHindiDub);
        if (!resolved) {
          return sendJson(res, 404, {
            success: false,
            found: false,
            error: `Episode S${season}:E${episode} not found on Ghuri.`,
          });
        }
        return sendJson(res, 200, resolved, 'public, s-maxage=300, stale-while-revalidate=600');
      }
    }

    if (action === 'stream') {
      const rawPath = getQueryParam(req, 'path');
      const normalized = sanitizeGhuriVideoPath(rawPath);
      if (!normalized) {
        return sendText(res, 400, 'Invalid or restricted Ghuri video path.');
      }
      const wantDownload = getQueryParam(req, 'download') === '1';
      await streamGhuriChunk(req, res, normalized, wantDownload);
      return;
    }

    return sendJson(res, 404, { success: false, error: 'Unknown Ghuri action.' });
  } catch {
    return sendJson(res, 502, {
      success: false,
      found: false,
      error: 'Could not reach Ghuri server right now.',
    });
  }
}
