// Vercel Serverless Function for /api/top10?platform={netflix|prime|hotstar}
// Also supports /api/top10/{platform} via vercel.json rewrite.
// Uses only standard Web Fetch APIs so Vercel's Node.js runtime builds it cleanly in ESM.

type Top10Platform = 'netflix' | 'prime' | 'hotstar';

interface Top10CacheEntry {
  lastUpdated: number;
  nextRefreshAt: number;
  sourceUrl: string;
  movies: any[];
}

const TMDB_API_KEY =
  process.env.TMDB_API_KEY ||
  process.env.VITE_TMDB_API_KEY ||
  '4851d8a03fc01a4f1f27857cd0a20793';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w780';
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280';
const HOTSTAR_IMG_POSTER = 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/';
const HOTSTAR_IMG_BACKDROP = 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/';
const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1080&auto=format&fit=crop';

const CACHE_TTL_MS = 30 * 60 * 1000; // Refresh every 30 minutes
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const top10Cache: Record<string, Top10CacheEntry> = {};

function sendJson(res: any, statusCode: number, payload: unknown) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function getPlatformDisplayName(platform: Top10Platform): string {
  if (platform === 'netflix') return 'Netflix';
  if (platform === 'prime') return 'Prime Video';
  return 'JioHotstar';
}

function getPlatformSourceUrl(platform: Top10Platform): string {
  if (platform === 'netflix') return 'https://www.netflix.com/tudum/top10/india';
  if (platform === 'prime') return 'https://flixpatrol.com/top10/amazon-prime/india/';
  return 'https://www.hotstar.com/in/home';
}

async function enrichTop10Item(opts: {
  title: string;
  rank: number;
  platform: Top10Platform;
  isTvHint?: boolean;
  posterOverride?: string;
  backdropOverride?: string;
  descriptionOverride?: string;
  yearOverride?: number;
  genreOverride?: string;
  weeksInTop10?: number;
  tmdbIdHint?: number | string | null;
  languages?: string[];
}) {
  const {
    title,
    rank,
    platform,
    isTvHint,
    posterOverride,
    backdropOverride,
    descriptionOverride,
    yearOverride,
    genreOverride,
    weeksInTop10,
    tmdbIdHint,
    languages
  } = opts;

  const clean = title
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/<[^>]+>/g, '')
    .trim();
  const displayName = getPlatformDisplayName(platform);
  const searchType = isTvHint ? 'tv' : 'multi';

  try {
    let hit: any = null;
    const numericTmdbId = tmdbIdHint ? parseInt(String(tmdbIdHint), 10) : NaN;
    if (!Number.isNaN(numericTmdbId) && numericTmdbId > 0) {
      const directType = isTvHint ? 'tv' : 'movie';
      const directRes = await fetch(
        `${TMDB_BASE_URL}/${directType}/${numericTmdbId}?api_key=${TMDB_API_KEY}`
      );
      if (directRes.ok) {
        const directData: any = await directRes.json();
        if (directData && directData.id) {
          hit = { ...directData, media_type: directType };
        }
      }
    }

    if (!hit) {
      const searchRes = await fetch(
        `${TMDB_BASE_URL}/search/${searchType}?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(clean)}`
      );
      if (searchRes.ok) {
        const data: any = await searchRes.json();
        hit = data?.results?.[0] || null;
      }
      // Retry with shorter title before colon/dash if subtitle prevented a TMDb match
      if (!hit && /[:\-–]/.test(clean)) {
        const baseTitle = clean.split(/[:\-–]/)[0].trim();
        if (baseTitle.length >= 3) {
          const retryRes = await fetch(
            `${TMDB_BASE_URL}/search/${searchType}?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(baseTitle)}`
          );
          if (retryRes.ok) {
            const retryData: any = await retryRes.json();
            hit = retryData?.results?.[0] || null;
          }
        }
      }
      if (!hit && searchType === 'tv') {
        const multiRes = await fetch(
          `${TMDB_BASE_URL}/search/multi?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(clean)}`
        );
        if (multiRes.ok) {
          const multiData: any = await multiRes.json();
          hit = multiData?.results?.[0] || null;
        }
      }
    }

    if (hit) {
      const isTv = isTvHint !== undefined ? Boolean(isTvHint) : hit.media_type === 'tv';
      const resolvedThumb =
        posterOverride && posterOverride.startsWith('http')
          ? posterOverride
          : hit.poster_path
            ? `${TMDB_IMG_POSTER}${hit.poster_path}`
            : FALLBACK_POSTER;
      const resolvedBackdrop =
        backdropOverride && backdropOverride.startsWith('http')
          ? backdropOverride
          : hit.backdrop_path
            ? `${TMDB_IMG_BACKDROP}${hit.backdrop_path}`
            : resolvedThumb;

      return {
        id: `${platform}-top10-${rank}-${hit.id}`,
        rank,
        title: platform === 'hotstar' ? clean : hit.title || hit.name || clean,
        description:
          descriptionOverride ||
          hit.overview ||
          `Rank #${rank} in Top 10 on ${displayName} India today.`,
        thumbnail: resolvedThumb,
        poster: resolvedThumb,
        backdrop: resolvedBackdrop,
        genre: genreOverride || (isTv ? 'TV Series' : 'Feature Film'),
        year:
          yearOverride ||
          parseInt((hit.release_date || hit.first_air_date || '2026').slice(0, 4), 10) ||
          2026,
        rating: hit.adult ? '18+' : 'PG-13',
        views: 3500000 - rank * 150000,
        userRating: hit.vote_average ? Math.round(hit.vote_average * 10) / 10 : 8.0,
        criticScore: hit.vote_average ? Math.round(hit.vote_average * 10) : 80,
        tmdbId: hit.id,
        watchmodeId: hit.id,
        isTv,
        weeksInTop10: weeksInTop10 || undefined,
        languages: languages && languages.length > 0 ? languages : undefined,
        videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
      };
    }
  } catch {
    // fall through to direct metadata object
  }

  const fallbackThumb =
    posterOverride && posterOverride.startsWith('http') ? posterOverride : FALLBACK_POSTER;
  return {
    id: `${platform}-top10-${rank}`,
    rank,
    title: clean,
    description:
      descriptionOverride || `Rank #${rank} in Top 10 on ${displayName} India today.`,
    thumbnail: fallbackThumb,
    poster: fallbackThumb,
    backdrop:
      backdropOverride && backdropOverride.startsWith('http') ? backdropOverride : fallbackThumb,
    genre: genreOverride || (isTvHint ? 'TV Series' : 'Feature Film'),
    year: yearOverride || 2026,
    rating: 'PG-13',
    views: 3500000 - rank * 150000,
    userRating: 7.8,
    criticScore: 78,
    isTv: Boolean(isTvHint),
    weeksInTop10: weeksInTop10 || undefined,
    languages: languages && languages.length > 0 ? languages : undefined,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  };
}

async function fetchJustWatchIndia(packages: string[], platform: Top10Platform): Promise<any[]> {
  try {
    const jwQuery = {
      operationName: 'GetPopularTitles',
      variables: {
        country: 'IN',
        first: 15,
        language: 'en',
        popularTitlesFilter: { packages },
        sortBy: 'TRENDING',
        sortRandomSeed: 0
      },
      query: `query GetPopularTitles($country: Country!, $first: Int!, $language: Language!, $popularTitlesFilter: TitleFilter, $sortBy: PopularTitlesSorting!) {
        popularTitles(country: $country, first: $first, filter: $popularTitlesFilter, sortBy: $sortBy) {
          edges {
            node {
              objectType
              content(country: $country, language: $language) {
                title
                originalReleaseYear
                externalIds { imdbId tmdbId }
              }
            }
          }
        }
      }`
    };

    const jwRes = await fetch('https://apis.justwatch.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA
      },
      body: JSON.stringify(jwQuery)
    });

    if (jwRes.ok) {
      const jwData: any = await jwRes.json();
      const edges = jwData?.data?.popularTitles?.edges || [];
      const liveItems = edges
        .map((e: any) => ({
          title: e?.node?.content?.title,
          isTv: e?.node?.objectType === 'SHOW',
          tmdbId: e?.node?.content?.externalIds?.tmdbId || null,
          year: e?.node?.content?.originalReleaseYear || undefined
        }))
        .filter((item: any) => Boolean(item.title));

      if (liveItems.length >= 6) {
        return Promise.all(
          liveItems.slice(0, 10).map((item: any, idx: number) =>
            enrichTop10Item({
              title: item.title,
              rank: idx + 1,
              platform,
              isTvHint: item.isTv,
              yearOverride: item.year,
              tmdbIdHint: item.tmdbId
            })
          )
        );
      }
    }
  } catch {
    // ignore and let next fallback run
  }
  return [];
}

async function fetchTmdbProviderIndia(providerQuery: string, platform: Top10Platform): Promise<any[]> {
  try {
    const minYear = new Date().getFullYear() - 2;
    const [movieRes, tvRes] = await Promise.allSettled([
      fetch(
        `${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_watch_providers=${encodeURIComponent(providerQuery)}&watch_region=IN&sort_by=popularity.desc&primary_release_date.gte=${minYear}-01-01&page=1`
      ).then((r) => r.json()),
      fetch(
        `${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_API_KEY}&with_watch_providers=${encodeURIComponent(providerQuery)}&watch_region=IN&sort_by=popularity.desc&first_air_date.gte=${minYear}-01-01&page=1`
      ).then((r) => r.json())
    ]);

    const combined: any[] = [];
    if (movieRes.status === 'fulfilled' && Array.isArray((movieRes.value as any)?.results)) {
      for (const m of (movieRes.value as any).results) {
        if (m?.poster_path && m?.title) combined.push({ ...m, media_type: 'movie' });
      }
    }
    if (tvRes.status === 'fulfilled' && Array.isArray((tvRes.value as any)?.results)) {
      for (const t of (tvRes.value as any).results) {
        if (t?.poster_path && t?.name) combined.push({ ...t, media_type: 'tv' });
      }
    }

    combined.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const seen = new Set<number>();
    const out: any[] = [];
    for (const hit of combined) {
      if (seen.has(hit.id)) continue;
      seen.add(hit.id);
      const rank = out.length + 1;
      const isTv = hit.media_type === 'tv';
      const poster = `${TMDB_IMG_POSTER}${hit.poster_path}`;
      const backdrop = hit.backdrop_path ? `${TMDB_IMG_BACKDROP}${hit.backdrop_path}` : poster;
      out.push({
        id: `${platform}-top10-${rank}-${hit.id}`,
        rank,
        title: hit.title || hit.name,
        description:
          hit.overview || `Rank #${rank} trending on ${getPlatformDisplayName(platform)} India today.`,
        thumbnail: poster,
        poster,
        backdrop,
        genre: isTv ? 'TV Series' : 'Feature Film',
        year: parseInt((hit.release_date || hit.first_air_date || '2026').slice(0, 4), 10) || 2026,
        rating: hit.adult ? '18+' : 'PG-13',
        views: 3500000 - rank * 150000,
        userRating: hit.vote_average ? Math.round(hit.vote_average * 10) / 10 : 8.0,
        criticScore: hit.vote_average ? Math.round(hit.vote_average * 10) : 80,
        tmdbId: hit.id,
        watchmodeId: hit.id,
        isTv,
        videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
      });
      if (out.length >= 10) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function scrapeNetflixTop10(): Promise<any[]> {
  try {
    const resp = await fetch('https://www.netflix.com/tudum/top10/india', {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Cache-Control': 'no-cache'
      }
    });
    if (resp.ok) {
      const html = await resp.text();
      const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
      let m: RegExpExecArray | null;
      const scraped: Array<{ rank: number; title: string; poster?: string; weeks?: number }> = [];
      while ((m = rowRegex.exec(html)) !== null) {
        const row = m[1];
        const rankMatch = row.match(/<span class="rank">\s*(\d+)\s*<\/span>/i);
        const titleMatch = row.match(/<button[^>]*>([\s\S]*?)<\/button>/i);
        const imgMatch = row.match(/<img[^>]*src="([^"]+)"[^>]*>/i);
        const weeksMatch = row.match(/<td data-uia="top10-table-row-weeks">\s*(\d+)\s*<\/td>/i);
        if (rankMatch && titleMatch) {
          const rank = parseInt(rankMatch[1], 10);
          const title = titleMatch[1]
            .replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&#x27;/g, "'")
            .replace(/&quot;/g, '"')
            .trim();
          scraped.push({
            rank,
            title,
            poster: imgMatch ? imgMatch[1] : undefined,
            weeks: weeksMatch ? parseInt(weeksMatch[1], 10) : undefined
          });
        }
      }
      if (scraped.length >= 6) {
        return Promise.all(
          scraped.slice(0, 10).map((item) =>
            enrichTop10Item({
              title: item.title,
              rank: item.rank,
              platform: 'netflix',
              posterOverride: item.poster,
              weeksInTop10: item.weeks
            })
          )
        );
      }
    }
  } catch {
    // fall through
  }

  const jw = await fetchJustWatchIndia(['nfx'], 'netflix');
  if (jw.length >= 6) return jw;
  return fetchTmdbProviderIndia('8', 'netflix');
}

async function scrapePrimeTop10(): Promise<any[]> {
  const jw = await fetchJustWatchIndia(['prv'], 'prime');
  if (jw.length >= 6) return jw;
  return fetchTmdbProviderIndia('119', 'prime');
}

function extractHotstarTop10Items(nextData: any): Array<{
  title: string;
  poster?: string;
  backdrop?: string;
  description?: string;
  isTv: boolean;
  year?: number;
  genre?: string;
  languages: string[];
}> {
  let trayItems: any[] = [];

  const findTray = (obj: any) => {
    if (!obj || typeof obj !== 'object' || trayItems.length >= 10) return;
    if (Array.isArray(obj)) {
      for (const v of obj) findTray(v);
      return;
    }
    if (obj.header && Array.isArray(obj.items) && obj.items.length >= 5) {
      const headerStr = JSON.stringify(obj.header).toLowerCase();
      if (headerStr.includes('top 10')) {
        trayItems = obj.items;
        return;
      }
    }
    for (const v of Object.values(obj)) findTray(v);
  };

  findTray(nextData);

  const parsed: Array<{
    title: string;
    poster?: string;
    backdrop?: string;
    description?: string;
    isTv: boolean;
    year?: number;
    genre?: string;
    languages: string[];
  }> = [];

  for (const rawItem of trayItems.slice(0, 10)) {
    const d = rawItem?.vertical_content_poster?.data || rawItem?.horizontal_content_card?.data || rawItem;
    const info = d?.expanded_content_poster?.content_info || {};
    const title = String(info?.title || d?.image?.alt || '').trim();
    if (!title) continue;

    const imgSrc = d?.image?.src ? String(d.image.src).replace(/^\/+/, '') : '';
    const expandedSrc = d?.expanded_content_poster?.image?.src
      ? String(d.expanded_content_poster.image.src).replace(/^\/+/, '')
      : '';
    const poster = imgSrc
      ? imgSrc.startsWith('http')
        ? imgSrc
        : `${HOTSTAR_IMG_POSTER}${imgSrc}`
      : undefined;
    const backdrop = expandedSrc
      ? expandedSrc.startsWith('http')
        ? expandedSrc
        : `${HOTSTAR_IMG_BACKDROP}${expandedSrc}`
      : poster;

    const actionJson = JSON.stringify(d?.actions || info?.primary_cta || '').toLowerCase();
    const isTv =
      actionJson.includes('/shows/') ||
      actionJson.includes('content_type%3dshow') ||
      actionJson.includes('content_type=show') ||
      actionJson.includes('episode');

    const tags: string[] = Array.isArray(info?.tags)
      ? info.tags.map((t: any) => String(t?.value || '').trim()).filter(Boolean)
      : [];
    const yearTag = tags.find((t) => /^(19|20)\d{2}$/.test(t));
    const genreTag = tags.find(
      (t) =>
        !/^(19|20)\d{2}$/.test(t) &&
        !/^\d+h|\d+m|season|language|u\/a|pg|nc16|18\+|16\+|13\+/i.test(t)
    );

    const languages: string[] = Array.isArray(info?.content_language_selector?.languages)
      ? info.content_language_selector.languages
          .map((l: any) => String(l?.language?.name || '').trim())
          .filter(Boolean)
      : [];

    parsed.push({
      title,
      poster,
      backdrop,
      description: info?.description ? String(info.description).trim() : undefined,
      isTv,
      year: yearTag ? parseInt(yearTag, 10) : undefined,
      genre: genreTag || undefined,
      languages
    });
  }

  return parsed;
}

async function scrapeHotstarTop10(): Promise<any[]> {
  try {
    const resp = await fetch('https://www.hotstar.com/in/home', {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9',
        'Cache-Control': 'no-cache'
      }
    });
    if (resp.ok) {
      const html = await resp.text();
      const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      if (match && match[1]) {
        const nextData = JSON.parse(match[1]);
        const items = extractHotstarTop10Items(nextData);
        if (items.length >= 6) {
          return Promise.all(
            items.slice(0, 10).map((item, idx) =>
              enrichTop10Item({
                title: item.title,
                rank: idx + 1,
                platform: 'hotstar',
                isTvHint: item.isTv,
                posterOverride: item.poster,
                backdropOverride: item.backdrop,
                descriptionOverride: item.description,
                yearOverride: item.year,
                genreOverride: item.genre,
                languages: item.languages
              })
            )
          );
        }
      }
    }
  } catch {
    // fall through to JustWatch India JioHotstar
  }

  const jw = await fetchJustWatchIndia(['jhs'], 'hotstar');
  if (jw.length >= 6) return jw;
  return fetchTmdbProviderIndia('2336|122', 'hotstar');
}

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.statusCode = 204;
    return res.end();
  }

  const rawPlatform = String(req.query?.platform || '').toLowerCase().trim();
  const platform: Top10Platform | null =
    rawPlatform === 'netflix' || rawPlatform === 'prime' || rawPlatform === 'hotstar'
      ? rawPlatform
      : rawPlatform === 'disney' || rawPlatform === 'jiohotstar'
        ? 'hotstar'
        : null;

  if (!platform) {
    return sendJson(res, 400, {
      success: false,
      error: "Supported platforms are 'netflix', 'prime', or 'hotstar'"
    });
  }

  const forceRefresh = req.query?.refresh === 'true';
  const now = Date.now();
  const cached = top10Cache[platform];

  if (cached && !forceRefresh && now - cached.lastUpdated < CACHE_TTL_MS && cached.movies.length > 0) {
    return sendJson(res, 200, {
      success: true,
      platform,
      sourceUrl: cached.sourceUrl,
      lastUpdated: cached.lastUpdated,
      nextRefreshAt: cached.nextRefreshAt,
      refreshInMs: Math.max(0, cached.nextRefreshAt - now),
      movies: cached.movies
    });
  }

  try {
    const movies =
      platform === 'netflix'
        ? await scrapeNetflixTop10()
        : platform === 'prime'
          ? await scrapePrimeTop10()
          : await scrapeHotstarTop10();

    const entry: Top10CacheEntry = {
      lastUpdated: now,
      nextRefreshAt: now + CACHE_TTL_MS,
      sourceUrl: getPlatformSourceUrl(platform),
      movies
    };

    if (movies.length > 0) {
      top10Cache[platform] = entry;
    }

    return sendJson(res, 200, {
      success: true,
      platform,
      sourceUrl: entry.sourceUrl,
      lastUpdated: entry.lastUpdated,
      nextRefreshAt: entry.nextRefreshAt,
      refreshInMs: CACHE_TTL_MS,
      movies: entry.movies
    });
  } catch (err: any) {
    return sendJson(res, 500, {
      success: false,
      error: err?.message || `Failed to load Top 10 for ${platform}`
    });
  }
}
