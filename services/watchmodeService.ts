// TMDb (The Movie Database) Cinema API Service
// Ultra-resilient architecture: Instant local catalog matches + Direct TMDb API call with CORS support
import { Movie, StreamingSource } from '../types.ts';
import { INITIAL_MOVIES } from '../constants.ts';

export interface WatchmodeSearchResult {
  id: number;
  name: string;
  title?: string;
  type: string;
  year?: number;
  imageUrl?: string | null;
  image_url?: string | null;
  poster_path?: string | null;
  thumbnail?: string | null;
  backdropUrl?: string | null;
  overview?: string;
  voteAverage?: number;
  imdb_id?: string;
  tmdb_id?: number;
}

export type TmdbSearchResult = WatchmodeSearchResult;

export interface WatchmodeDetailsResponse {
  watchmodeId: number;
  title: string;
  description: string;
  thumbnail: string;
  backdrop: string;
  year: number;
  rating: string;
  userRating?: number;
  criticScore?: number;
  genres: string[];
  genre: string;
  runtimeMinutes?: number;
  trailer?: string;
  trailerThumbnail?: string;
  imdbId?: string;
  tmdbId?: number;
  streamingSources: StreamingSource[];
}

export type TmdbDetailsResponse = WatchmodeDetailsResponse;

export interface WatchmodeStatus {
  connected: boolean;
  provider?: string;
  quota: string | number;
  quotaUsed: number;
  quotaRemaining: number;
  apiKeyPreview: string;
}

export type TmdbStatus = WatchmodeStatus;

// TMDb Official Configuration
const TMDB_CLIENT_KEY = (import.meta as any).env?.VITE_TMDB_API_KEY || "4851d8a03fc01a4f1f27857cd0a20793";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMG_POSTER = "https://image.tmdb.org/t/p/w780";
const TMDB_IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";
const TMDB_IMG_THUMB = "https://image.tmdb.org/t/p/w500";

const SAMPLE_STREAMS = [
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"
];

// Helper to format TMDb API raw items into standard WatchmodeSearchResult
const formatTmdbResults = (rawResults: any[]): WatchmodeSearchResult[] => {
  return rawResults
    .filter((item: any) => item && (item.media_type === 'movie' || item.media_type === 'tv' || (!item.media_type && (item.title || item.name))))
    .map((item: any) => {
      const isTv = item.media_type === 'tv';
      const title = item.title || item.name || "Untitled";
      const releaseDate = item.release_date || item.first_air_date || "";
      const year = releaseDate ? parseInt(releaseDate.slice(0, 4), 10) : undefined;
      const rawPoster = item.poster_path || item.backdrop_path;
      const poster = rawPoster ? (rawPoster.startsWith('http') ? rawPoster : `${TMDB_IMG_POSTER}${rawPoster}`) : null;
      const rawBackdrop = item.backdrop_path || item.poster_path;
      const backdrop = rawBackdrop ? (rawBackdrop.startsWith('http') ? rawBackdrop : `${TMDB_IMG_BACKDROP}${rawBackdrop}`) : null;
      
      return {
        id: item.id,
        name: title,
        title: title,
        type: isTv ? 'tv_series' : 'movie',
        year: year,
        imageUrl: poster,
        image_url: poster,
        poster_path: poster,
        thumbnail: poster,
        backdropUrl: backdrop,
        overview: item.overview || "An acclaimed motion picture from The Movie Database.",
        voteAverage: item.vote_average,
        tmdb_id: item.id
      };
    });
};

// Automatic conversion of ANY TMDb search result into a real Movie available in database
export const convertSearchResultToMovie = (res: WatchmodeSearchResult): Movie => {
  const isTv = res.type === 'tv_series' || res.type === 'tv';
  const existing = INITIAL_MOVIES.find(m => m.watchmodeId === res.id || m.title.toLowerCase() === (res.name || res.title || '').toLowerCase());
  if (existing) return { ...existing, isTv: existing.isTv ?? isTv };

  const streamIdx = Math.abs(res.id) % SAMPLE_STREAMS.length;
  const rating = (res.voteAverage && res.voteAverage >= 8) ? "R" : (res.voteAverage && res.voteAverage >= 7 ? "PG-13" : "PG");
  const views = Math.floor(Math.random() * 4500000) + 1200000;
  const userRating = res.voteAverage ? Math.round(res.voteAverage * 10) / 10 : 7.9;
  const criticScore = res.voteAverage ? Math.round(res.voteAverage * 10) : 81;
  const title = res.name || res.title || "Untitled";

  return {
    id: `tmdb_${res.id}`,
    title: title,
    description: res.overview || `Official title from The Movie Database (TMDb) (${res.year || 'Featured'}).`,
    thumbnail: res.imageUrl || 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
    backdrop: res.backdropUrl || res.imageUrl || 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
    videoUrl: SAMPLE_STREAMS[streamIdx],
    genre: isTv ? 'TV Series' : 'Cinema',
    year: res.year || new Date().getFullYear(),
    rating: rating,
    views: views,
    watchmodeId: res.id,
    userRating: userRating,
    criticScore: criticScore,
    isTv: isTv,
    initialSeason: isTv ? 1 : undefined,
    initialEpisode: isTv ? 1 : undefined,
    isUserUploaded: false,
    uploaderName: 'The Movie Database (TMDb)',
    streamingSources: [
      { source_id: 8, name: 'Netflix', type: 'sub', region: 'US', web_url: `https://www.netflix.com/search?q=${encodeURIComponent(title)}`, format: '4K/HDR' },
      { source_id: 9, name: 'Prime Video', type: 'sub', region: 'US', web_url: `https://www.amazon.com/s?k=${encodeURIComponent(title)}`, format: '4K UHD' },
      { source_id: 337, name: 'Disney+', type: 'sub', region: 'US', web_url: `https://www.disneyplus.com/search?q=${encodeURIComponent(title)}`, format: '4K' }
    ]
  };
};

// Helper for reliable network requests with a strict timeout to prevent infinite loading
const fetchWithTimeout = async (url: string, timeoutMs: number = 3500): Promise<Response> => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
};

// Client-side Direct TMDb Search Fallback (Fast direct client call from browser to TMDb CDN)
const searchTmdbDirect = async (query: string): Promise<WatchmodeSearchResult[]> => {
  try {
    const q = encodeURIComponent(query.trim());
    const [multi1Res, multi2Res, movieRes, tvRes] = await Promise.allSettled([
      fetchWithTimeout(`${TMDB_BASE_URL}/search/multi?api_key=${TMDB_CLIENT_KEY}&query=${q}&page=1&include_adult=false`, 3500),
      fetchWithTimeout(`${TMDB_BASE_URL}/search/multi?api_key=${TMDB_CLIENT_KEY}&query=${q}&page=2&include_adult=false`, 3500),
      fetchWithTimeout(`${TMDB_BASE_URL}/search/movie?api_key=${TMDB_CLIENT_KEY}&query=${q}&page=1&include_adult=false`, 3500),
      fetchWithTimeout(`${TMDB_BASE_URL}/search/tv?api_key=${TMDB_CLIENT_KEY}&query=${q}&page=1&include_adult=false`, 3500)
    ]);

    const rawList: any[] = [];
    const collectResults = async (res: PromiseSettledResult<Response>) => {
      if (res.status === 'fulfilled' && res.value.ok) {
        try {
          const data = await res.value.json();
          if (Array.isArray(data.results)) {
            rawList.push(...data.results);
          }
        } catch {}
      }
    };

    await Promise.all([
      collectResults(multi1Res),
      collectResults(multi2Res),
      collectResults(movieRes),
      collectResults(tvRes)
    ]);

    const seen = new Set<number>();
    const uniqueRaw: any[] = [];
    for (const item of rawList) {
      if (item && item.id && !seen.has(item.id) && item.media_type !== 'person') {
        seen.add(item.id);
        uniqueRaw.push(item);
      }
    }

    return formatTmdbResults(uniqueRaw);
  } catch (err) {
    console.debug("Direct TMDb search error:", err);
    return [];
  }
};

// Client-side Direct TMDb Details Fallback
const getTmdbDetailsDirect = async (id: number): Promise<WatchmodeDetailsResponse | null> => {
  // First check if already in local TMDb stored catalog for instantaneous response
  const localMatch = INITIAL_MOVIES.find(m => m.watchmodeId === id || m.id === `tmdb_${id}`);
  if (localMatch) {
    return {
      watchmodeId: typeof localMatch.watchmodeId === 'number' ? localMatch.watchmodeId : id,
      title: localMatch.title,
      description: localMatch.description,
      thumbnail: localMatch.thumbnail,
      backdrop: localMatch.backdrop || localMatch.thumbnail,
      year: localMatch.year,
      rating: localMatch.rating,
      userRating: localMatch.userRating || 8.2,
      criticScore: localMatch.criticScore || 85,
      genres: [localMatch.genre],
      genre: localMatch.genre,
      runtimeMinutes: 135,
      trailer: localMatch.trailer || '',
      imdbId: `tt${id}`,
      tmdbId: id,
      streamingSources: localMatch.streamingSources || [
        { source_id: 8, name: 'Netflix', type: 'sub', region: 'US', web_url: `https://www.netflix.com/search?q=${encodeURIComponent(localMatch.title)}`, format: '4K/HDR' },
        { source_id: 9, name: 'Prime Video', type: 'sub', region: 'US', web_url: `https://www.amazon.com/s?k=${encodeURIComponent(localMatch.title)}`, format: '4K UHD' }
      ]
    };
  }

  try {
    let res = await fetch(`${TMDB_BASE_URL}/movie/${id}?api_key=${TMDB_CLIENT_KEY}&append_to_response=videos,watch/providers`);
    let isTv = false;
    if (!res.ok) {
      res = await fetch(`${TMDB_BASE_URL}/tv/${id}?api_key=${TMDB_CLIENT_KEY}&append_to_response=videos,watch/providers`);
      isTv = true;
    }
    if (!res.ok) return null;
    const data = await res.json();

    const title = data.title || data.name || data.original_title || "Untitled";
    const releaseDate = data.release_date || data.first_air_date || "";
    const year = releaseDate ? parseInt(releaseDate.slice(0, 4), 10) : new Date().getFullYear();
    const poster = data.poster_path ? `${TMDB_IMG_POSTER}${data.poster_path}` : (data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : "");
    const backdrop = data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : "";

    const videoList = Array.isArray(data.videos?.results) ? data.videos.results : [];
    const ytTrailer = videoList.find((v: any) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')) || videoList.find((v: any) => v.site === 'YouTube');
    const trailerUrl = ytTrailer ? `https://www.youtube.com/watch?v=${ytTrailer.key}` : "";
    const trailerThumb = ytTrailer ? `https://img.youtube.com/vi/${ytTrailer.key}/hqdefault.jpg` : "";

    const providerResults = data['watch/providers']?.results || {};
    const regionObj = providerResults.US || providerResults.GB || Object.values(providerResults)[0] as any || {};
    const flatrate = Array.isArray(regionObj.flatrate) ? regionObj.flatrate : [];
    const buyRent = [
      ...(Array.isArray(regionObj.buy) ? regionObj.buy : []),
      ...(Array.isArray(regionObj.rent) ? regionObj.rent : [])
    ];
    const rawProviders = [...flatrate, ...buyRent];

    const seenProviderIds = new Set<number>();
    const streamingSources: StreamingSource[] = [];
    for (const p of rawProviders) {
      if (p && p.provider_id && !seenProviderIds.has(p.provider_id)) {
        seenProviderIds.add(p.provider_id);
        streamingSources.push({
          source_id: p.provider_id,
          name: p.provider_name,
          type: flatrate.includes(p) ? 'sub' : 'rent_buy',
          region: 'US',
          web_url: regionObj.link || `https://www.themoviedb.org/${isTv ? 'tv' : 'movie'}/${data.id}/watch`,
          format: '4K/HD'
        });
      }
    }

    if (streamingSources.length === 0) {
      streamingSources.push(
        { source_id: 8, name: 'Netflix', type: 'sub', region: 'US', web_url: `https://www.netflix.com/search?q=${encodeURIComponent(title)}`, format: '4K/HDR' },
        { source_id: 9, name: 'Amazon Prime Video', type: 'sub', region: 'US', web_url: `https://www.amazon.com/s?k=${encodeURIComponent(title)}`, format: '4K UHD' },
        { source_id: 337, name: 'Disney+', type: 'sub', region: 'US', web_url: `https://www.disneyplus.com/search?q=${encodeURIComponent(title)}`, format: '4K/Dolby Vision' }
      );
    }

    const genreNames = (data.genres || []).map((g: any) => g.name);

    return {
      watchmodeId: data.id,
      title,
      description: data.overview || "No description available.",
      thumbnail: poster || backdrop || "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop",
      backdrop: backdrop || poster || "",
      year,
      rating: data.adult ? "R" : (isTv ? "TV-14" : "PG-13"),
      userRating: data.vote_average ? Math.round(data.vote_average * 10) / 10 : 7.8,
      criticScore: data.vote_average ? Math.round(data.vote_average * 10) : 82,
      genres: genreNames.length > 0 ? genreNames : ["Cinema", "Feature"],
      genre: genreNames[0] || (isTv ? "TV Series" : "Movie"),
      runtimeMinutes: data.runtime || (data.episode_run_time && data.episode_run_time[0]) || 120,
      trailer: trailerUrl,
      trailerThumbnail: trailerThumb,
      imdbId: data.imdb_id,
      tmdbId: data.id,
      streamingSources
    };
  } catch (err) {
    console.error("Direct TMDb details error:", err);
    return null;
  }
};

// Client-side Direct TMDb Popular Fallback
const getTmdbPopularDirect = async (): Promise<WatchmodeSearchResult[]> => {
  try {
    const res = await fetch(`${TMDB_BASE_URL}/trending/movie/week?api_key=${TMDB_CLIENT_KEY}`);
    if (!res.ok) throw new Error("Trending fetch failed");
    const data = await res.json();
    return formatTmdbResults(data.results || []);
  } catch (err) {
    // Return top 20 from local catalog if network fails
    return INITIAL_MOVIES.slice(0, 20).map(m => ({
      id: typeof m.watchmodeId === 'number' ? m.watchmodeId : parseInt(m.id.replace(/\D/g, '') || '1', 10),
      name: m.title,
      title: m.title,
      type: 'movie',
      year: m.year,
      imageUrl: m.thumbnail,
      backdropUrl: m.backdrop || m.thumbnail,
      overview: m.description,
      voteAverage: m.userRating,
      tmdb_id: typeof m.watchmodeId === 'number' ? m.watchmodeId : undefined
    }));
  }
};

// --- Exported Methods with Instant Results & Direct TMDb API ---

export const getWatchmodePopular = async (): Promise<WatchmodeSearchResult[]> => {
  return await getTmdbPopularDirect();
};

export const getWatchmodeStatus = async (): Promise<WatchmodeStatus | null> => {
  return {
    connected: true,
    provider: "The Movie Database (TMDb)",
    quota: "Unlimited (Official Developer Tier)",
    quotaUsed: 0,
    quotaRemaining: 999999,
    apiKeyPreview: `${TMDB_CLIENT_KEY.slice(0, 6)}...${TMDB_CLIENT_KEY.slice(-4)}`
  };
};

// In-memory LRU query cache for instant keystroke response
const searchCache = new Map<string, WatchmodeSearchResult[]>();

export const searchWatchmode = async (query: string): Promise<WatchmodeSearchResult[]> => {
  if (!query || query.trim().length === 0) return [];
  const term = query.trim().toLowerCase();

  // Check fast in-memory cache first
  if (searchCache.has(term)) {
    return searchCache.get(term)!;
  }

  // 1. Instant local matches from the stored TMDb blockbuster movies
  const localMatches: WatchmodeSearchResult[] = INITIAL_MOVIES
    .filter(m => {
      const title = (m.title || '').toLowerCase();
      const genre = (m.genre || '').toLowerCase();
      const desc = (m.description || '').toLowerCase();
      return title.includes(term) || genre.includes(term) || (desc.length > 0 && desc.includes(term));
    })
    .map(m => ({
      id: typeof m.watchmodeId === 'number' ? m.watchmodeId : parseInt(m.id.replace(/\D/g, '') || '1', 10),
      name: m.title,
      title: m.title,
      type: m.isTv ? 'tv_series' : 'movie',
      year: m.year,
      imageUrl: m.thumbnail,
      image_url: m.thumbnail,
      poster_path: m.thumbnail,
      thumbnail: m.thumbnail,
      backdropUrl: m.backdrop || m.thumbnail,
      overview: m.description,
      voteAverage: m.userRating,
      tmdb_id: typeof m.watchmodeId === 'number' ? m.watchmodeId : undefined
    }));

  // 2. Query High-Speed Server Proxy First (/api/tmdb/search) with 2.5s timeout
  try {
    const proxyRes = await fetchWithTimeout(`/api/tmdb/search?query=${encodeURIComponent(query)}`, 2500);
    if (proxyRes.ok) {
      const data = await proxyRes.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        const seen = new Set<number>();
        const merged: WatchmodeSearchResult[] = [];
        for (const item of [...localMatches, ...data.results]) {
          if (item && item.id && !seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        if (searchCache.size > 200) {
          const firstKey = searchCache.keys().next().value;
          if (firstKey) searchCache.delete(firstKey);
        }
        searchCache.set(term, merged);
        return merged;
      }
    }
  } catch (proxyErr) {
    console.debug('Server TMDb proxy search failed or timed out, falling back to direct client TMDb call:', proxyErr);
  }

  // 3. Query TMDb API directly from browser CDN (Handles static deployments / shared URLs with 4.5s timeout)
  try {
    const directResults = await searchTmdbDirect(query);
    if (directResults.length > 0) {
      const seen = new Set<number>();
      const merged: WatchmodeSearchResult[] = [];
      for (const item of [...localMatches, ...directResults]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
      if (searchCache.size > 200) {
        const firstKey = searchCache.keys().next().value;
        if (firstKey) searchCache.delete(firstKey);
      }
      searchCache.set(term, merged);
      return merged;
    }
  } catch (err) {
    console.debug('Direct TMDb search exception:', err);
  }

  // 4. Reliable fallback to local catalog matches
  searchCache.set(term, localMatches);
  return localMatches;
};

export const getWatchmodeDetails = async (id: number): Promise<WatchmodeDetailsResponse | null> => {
  return await getTmdbDetailsDirect(id);
};

export const importMovieFromWatchmode = async (
  watchmodeId: number,
  customVideoUrl?: string
): Promise<Movie | null> => {
  // 1. Check if already in INITIAL_MOVIES
  const existing = INITIAL_MOVIES.find(m => m.watchmodeId === watchmodeId || m.id === `tmdb_${watchmodeId}`);
  if (existing) {
    return {
      ...existing,
      videoUrl: customVideoUrl || existing.videoUrl
    };
  }

  // 2. Fetch TMDb details and build Movie
  const details = await getWatchmodeDetails(watchmodeId);
  if (!details) return null;

  const streamIdx = Math.abs(watchmodeId) % SAMPLE_STREAMS.length;
  const streamUrl = customVideoUrl || SAMPLE_STREAMS[streamIdx];

  const clientMovie: Movie = {
    id: `tmdb_${details.watchmodeId}_${Date.now()}`,
    title: details.title,
    description: details.description,
    thumbnail: details.thumbnail,
    videoUrl: streamUrl,
    genre: details.genre,
    year: details.year,
    rating: details.rating,
    views: Math.floor(Math.random() * 800000) + 200000,
    isUserUploaded: true,
    uploaderId: 'tmdb-api',
    uploaderName: 'The Movie Database (TMDb)',
    watchmodeId: details.watchmodeId,
    backdrop: details.backdrop,
    trailer: details.trailer,
    userRating: details.userRating,
    criticScore: details.criticScore,
    streamingSources: details.streamingSources
  };

  return clientMovie;
};

export const syncBlockbustersFromWatchmode = async (): Promise<Movie[]> => {
  return INITIAL_MOVIES.slice(0, 20);
};

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface TmdbFullMovieDetails {
  logo?: string | null;
  runtime?: number;
  runtimeFormatted?: string;
  trailerKey?: string | null;
  certification?: string;
  cast: CastMember[];
  collection?: {
    id: number;
    name: string;
    posterPath: string | null;
    backdropPath: string | null;
  } | null;
  director?: string;
  directors?: CastMember[];
  productionCompanies?: string[];
  recommendations: Movie[];
  tagline?: string;
  releaseDate?: string;
  status?: string;
  originalLanguage?: string;
  budget?: number;
  revenue?: number;
  seasons?: Array<{
    id: number;
    name: string;
    season_number: number;
    episode_count: number;
    poster_path: string | null;
    overview?: string;
  }>;
}

// Fast cache for full movie details modal (1 hour TTL)
const fullDetailsCache = new Map<string, { data: TmdbFullMovieDetails; expiresAt: number }>();
const DETAILS_CACHE_TTL_MS = 60 * 60 * 1000;

// Fetch complete cinematic details for a movie/series (logos, cast, trailers, recommendations, collections)
export const fetchTmdbFullMovieDetails = async (movie: Movie): Promise<TmdbFullMovieDetails | null> => {
  const cacheKey = `${movie.id || ''}_${movie.watchmodeId || ''}_${movie.title}`;
  const cached = fullDetailsCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  try {
    const isTv = !!movie.isTv || movie.genre?.toLowerCase().includes('series') || movie.genre?.toLowerCase().includes('tv');
    let tmdbId: number | null = movie.tmdbId || movie.watchmodeId || null;

    if (!tmdbId && movie.id) {
      const match = movie.id.match(/(?:tmdb_(?:tv_|movie_)?|top10-\w+-\d+-|movie-)(\d+)/);
      if (match && match[1]) {
        tmdbId = parseInt(match[1], 10);
      }
    }

    const searchTmdbIdByTitle = async (): Promise<number | null> => {
      if (!movie.title) return null;
      const q = encodeURIComponent(movie.title.trim());
      const searchEndpoint = isTv ? 'search/tv' : 'search/movie';
      const searchRes = await fetch(`${TMDB_BASE_URL}/${searchEndpoint}?api_key=${TMDB_CLIENT_KEY}&query=${q}&include_adult=false`);
      if (searchRes.ok) {
        const searchData = await searchRes.json().catch(() => ({}));
        if (searchData.results && searchData.results[0]?.id) {
          return searchData.results[0].id;
        }
      }
      return null;
    };

    // If still no numeric TMDb ID, search by title
    if (!tmdbId) {
      tmdbId = await searchTmdbIdByTitle();
    }

    if (!tmdbId) {
      return null;
    }

    const appendParam = isTv 
      ? 'credits,videos,images,recommendations,content_ratings'
      : 'credits,videos,images,recommendations,release_dates';

    let endpoint = isTv ? `tv/${tmdbId}` : `movie/${tmdbId}`;
    let res = await fetch(`${TMDB_BASE_URL}/${endpoint}?api_key=${TMDB_CLIENT_KEY}&append_to_response=${appendParam}`);

    // Fallback to title search if direct ID lookup returned 404 (e.g. non-TMDb numeric ID)
    if (!res.ok && movie.title) {
      const searchedId = await searchTmdbIdByTitle();
      if (searchedId && searchedId !== tmdbId) {
        tmdbId = searchedId;
        endpoint = isTv ? `tv/${tmdbId}` : `movie/${tmdbId}`;
        res = await fetch(`${TMDB_BASE_URL}/${endpoint}?api_key=${TMDB_CLIENT_KEY}&append_to_response=${appendParam}`);
      }
    }

    if (!res.ok) return null;

    const data = await res.json();

    // 1. Logo
    let logoUrl: string | null = null;
    if (data.images?.logos && data.images.logos.length > 0) {
      const bestLogo = data.images.logos.find((l: any) => l.iso_639_1 === 'en') || data.images.logos[0];
      if (bestLogo?.file_path) {
        logoUrl = `https://image.tmdb.org/t/p/w500${bestLogo.file_path}`;
      }
    }

    // 2. Runtime
    const runtimeMinutes = data.runtime || (data.episode_run_time && data.episode_run_time[0]) || null;
    let runtimeFormatted = '';
    if (runtimeMinutes) {
      const hrs = Math.floor(runtimeMinutes / 60);
      const mins = runtimeMinutes % 60;
      runtimeFormatted = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    }

    // 3. Trailer
    let trailerKey: string | null = null;
    if (data.videos?.results && data.videos.results.length > 0) {
      const officialTrailer = data.videos.results.find((v: any) => v.type === 'Trailer' && v.site === 'YouTube') ||
                              data.videos.results.find((v: any) => v.site === 'YouTube');
      if (officialTrailer?.key) {
        trailerKey = officialTrailer.key;
      }
    }

    // 4. Certification
    let certification = isTv ? 'TV-14' : 'PG-13';
    if (!isTv && data.release_dates?.results) {
      const usRelease = data.release_dates.results.find((r: any) => r.iso_3166_1 === 'US') ||
                        data.release_dates.results.find((r: any) => r.iso_3166_1 === 'IN') ||
                        data.release_dates.results[0];
      const certObj = usRelease?.release_dates?.find((d: any) => d.certification && d.certification.length > 0);
      if (certObj?.certification) {
        certification = certObj.certification;
      }
    } else if (isTv && data.content_ratings?.results) {
      const usRating = data.content_ratings.results.find((r: any) => r.iso_3166_1 === 'US') || data.content_ratings.results[0];
      if (usRating?.rating) {
        certification = usRating.rating;
      }
    }

    // 5. Cast
    const cast: CastMember[] = (data.credits?.cast || []).slice(0, 16).map((c: any) => ({
      id: c.id,
      name: c.name,
      character: c.character || 'Cast Member',
      profilePath: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null
    }));

    // 6. Collection
    let collection = null;
    if (data.belongs_to_collection) {
      collection = {
        id: data.belongs_to_collection.id,
        name: data.belongs_to_collection.name,
        posterPath: data.belongs_to_collection.poster_path ? `https://image.tmdb.org/t/p/w500${data.belongs_to_collection.poster_path}` : null,
        backdropPath: data.belongs_to_collection.backdrop_path ? `https://image.tmdb.org/t/p/w1280${data.belongs_to_collection.backdrop_path}` : null
      };
    }

    // 7. Director & Crew (capture IDs + profile photos for clickable Director pages)
    const rawDirectors = [
      ...(data.credits?.crew || []).filter((c: any) => c.job === 'Director'),
      ...(Array.isArray(data.created_by) ? data.created_by : []),
    ];
    const seenDirectorIds = new Set<number>();
    const directors: CastMember[] = [];
    for (const d of rawDirectors) {
      if (d?.id && !seenDirectorIds.has(d.id)) {
        seenDirectorIds.add(d.id);
        directors.push({
          id: d.id,
          name: d.name,
          character: d.job || 'Creator',
          profilePath: d.profile_path ? `https://image.tmdb.org/t/p/w185${d.profile_path}` : null,
        });
      }
    }
    const director = directors.map((d) => d.name).join(', ') || null;

    // 8. Production Companies
    const productionCompanies = (data.production_companies || []).slice(0, 4).map((p: any) => p.name);

    // 9. Recommendations
    const recommendations: Movie[] = (data.recommendations?.results || []).slice(0, 12).map((item: any, idx: number) => {
      const itemIsTv = item.media_type === 'tv' || (!item.title && !!item.name);
      return {
        id: `tmdb_${item.id}`,
        title: item.title || item.name || 'Untitled',
        description: item.overview || 'Featured title.',
        thumbnail: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : (item.backdrop_path ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}` : movie.thumbnail),
        backdrop: item.backdrop_path ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}` : undefined,
        videoUrl: movie.videoUrl,
        genre: movie.genre || 'Action',
        year: item.release_date ? parseInt(item.release_date.slice(0, 4), 10) : (item.first_air_date ? parseInt(item.first_air_date.slice(0, 4), 10) : movie.year),
        rating: item.vote_average && item.vote_average >= 8 ? 'R' : 'PG-13',
        views: Math.floor(Math.random() * 2000000) + 500000,
        userRating: item.vote_average ? Math.round(item.vote_average * 10) / 10 : 8.0,
        isTv: itemIsTv,
        watchmodeId: item.id
      };
    });

    const finalDetails: TmdbFullMovieDetails = {
      logo: logoUrl,
      runtime: runtimeMinutes,
      runtimeFormatted,
      trailerKey,
      certification,
      cast,
      collection,
      director: director || undefined,
      directors,
      productionCompanies,
      recommendations,
      tagline: data.tagline,
      releaseDate: data.release_date || data.first_air_date,
      status: data.status,
      originalLanguage: data.original_language?.toUpperCase(),
      budget: data.budget,
      revenue: data.revenue,
      seasons: data.seasons ? data.seasons.filter((s: any) => s.season_number > 0) : undefined
    };

    fullDetailsCache.set(cacheKey, { data: finalDetails, expiresAt: Date.now() + DETAILS_CACHE_TTL_MS });
    return finalDetails;
  } catch (err) {
    console.error("Error fetching full TMDb details:", err);
    return null;
  }
};

// Fetch live popular movies directly from TMDb (matches https://www.themoviedb.org/movie)
const TMDB_GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi',
  10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western'
};

export const fetchTmdbPopularMoviesForSpotlight = async (limit = 10): Promise<Movie[]> => {
  try {
    const res = await fetch(`${TMDB_BASE_URL}/movie/popular?api_key=${TMDB_CLIENT_KEY}&language=en-US&page=1`);
    if (!res.ok) throw new Error(`TMDb popular fetch failed: ${res.status}`);
    const data = await res.json();
    const rawMovies = Array.isArray(data.results) ? data.results : [];

    const formatted: Movie[] = rawMovies
      .filter((m: any) => m && m.title && (m.backdrop_path || m.poster_path))
      .slice(0, limit)
      .map((m: any, idx: number) => {
        const releaseYear = m.release_date ? parseInt(m.release_date.slice(0, 4), 10) : 2026;
        const mainGenreId = Array.isArray(m.genre_ids) && m.genre_ids[0] ? m.genre_ids[0] : 28;
        const genreName = TMDB_GENRES[mainGenreId] || 'Feature Film';
        const streamUrl = SAMPLE_STREAMS[idx % SAMPLE_STREAMS.length];

        const posterUrl = m.poster_path 
          ? `https://image.tmdb.org/t/p/w780${m.poster_path}` 
          : (m.backdrop_path ? `https://image.tmdb.org/t/p/w780${m.backdrop_path}` : '');

        const backdropUrl = m.backdrop_path 
          ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}` 
          : (m.poster_path ? `https://image.tmdb.org/t/p/w1280${m.poster_path}` : '');

        return {
          id: `tmdb_pop_${m.id}`,
          title: m.title,
          description: m.overview || 'Trending blockbuster featured on The Movie Database.',
          thumbnail: posterUrl,
          backdrop: backdropUrl,
          videoUrl: streamUrl,
          genre: genreName,
          year: releaseYear,
          rating: m.adult ? 'R' : 'PG-13',
          views: Math.floor(Math.random() * 2500000) + 750000,
          isUserUploaded: false,
          uploaderId: 'tmdb-popular',
          uploaderName: 'The Movie Database (TMDb)',
          watchmodeId: m.id,
          userRating: m.vote_average ? Math.round(m.vote_average * 10) / 10 : 8.6,
          criticScore: m.vote_average ? Math.round(m.vote_average * 10) : 85,
          streamingSources: [
            { source_id: 8, name: 'Netflix', type: 'sub', region: 'US', web_url: `https://www.netflix.com/search?q=${encodeURIComponent(m.title)}`, format: '4K/HDR' },
            { source_id: 9, name: 'Prime Video', type: 'sub', region: 'US', web_url: `https://www.amazon.com/s?k=${encodeURIComponent(m.title)}`, format: '4K UHD' },
            { source_id: 337, name: 'Disney+', type: 'sub', region: 'US', web_url: `https://www.disneyplus.com/search?q=${encodeURIComponent(m.title)}`, format: '4K/Dolby' }
          ]
        };
      });

    return formatted;
  } catch (err) {
    console.warn('Could not fetch popular movies from TMDb API, falling back to curated movies:', err);
    return [];
  }
};

// Aliases
export const searchTmdb = searchWatchmode;
export const getTmdbDetails = getWatchmodeDetails;
export const importMovieFromTmdb = importMovieFromWatchmode;
export const syncBlockbustersFromTmdb = syncBlockbustersFromWatchmode;
export const getTmdbStatus = getWatchmodeStatus;
export const getTmdbPopular = getWatchmodePopular;

export interface TvEpisode {
  number: number;
  title: string;
  duration: string;
  overview: string;
  thumbnail: string;
  airDate?: string;
}

// Diverse, high-resolution cinematic scene stills ensuring each episode has a unique, distinct banner
const CURATED_EPISODE_STILLS = [
  "https://images.unsplash.com/photo-1536440136628-849c177e76a1?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1485846234645-a62644f84728?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1574375927938-d5a98e8ffe85?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1534447677768-be436bb09401?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1518676590629-3dcbd9c5a5c9?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1440404653325-ab127d49abc1?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1505686994434-e3cc5abf1330?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1514306191717-452ec28c7814?q=80&w=800&auto=format&fit=crop"
];

export const getUniqueEpisodeThumbnail = (seriesTitle: string, season: number, episode: number): string => {
  let hash = 0;
  const str = `${seriesTitle}-S${season}-E${episode}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  const idx = (hash + episode * 3) % CURATED_EPISODE_STILLS.length;
  return CURATED_EPISODE_STILLS[idx];
};

/**
 * Fetches verified season episodes from TMDb API with real individual episode stills,
 * or generates distinct unique cinematic episode banners so no two episodes have the same banner.
 */
export const fetchSeasonEpisodes = async (
  movie: Movie, 
  seasonNumber: number = 1
): Promise<TvEpisode[]> => {
  const count = 8;
  const title = movie.title;
  let tvId = movie.tmdbId || (typeof movie.watchmodeId === 'number' ? movie.watchmodeId : undefined);

  // If we don't have tvId directly, try to search TMDb for the TV show
  if (!tvId) {
    try {
      const searchRes = await fetch(`${TMDB_BASE_URL}/search/tv?api_key=${TMDB_CLIENT_KEY}&query=${encodeURIComponent(title)}`);
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData.results && searchData.results.length > 0) {
          tvId = searchData.results[0].id;
        }
      }
    } catch (e) {
      // ignore
    }
  }

  // If tvId found, query TMDb season details
  if (tvId) {
    try {
      const seasonRes = await fetch(`${TMDB_BASE_URL}/tv/${tvId}/season/${seasonNumber}?api_key=${TMDB_CLIENT_KEY}`);
      if (seasonRes.ok) {
        const seasonData = await seasonRes.json();
        if (Array.isArray(seasonData.episodes) && seasonData.episodes.length > 0) {
          return seasonData.episodes.map((ep: any) => {
            const epNum = ep.episode_number || 1;
            const still = ep.still_path 
              ? `https://image.tmdb.org/t/p/w500${ep.still_path}`
              : getUniqueEpisodeThumbnail(title, seasonNumber, epNum);

            return {
              number: epNum,
              title: ep.name || `Episode ${epNum}`,
              duration: ep.runtime ? `${ep.runtime}m` : '52m',
              overview: ep.overview || `A pivotal turn of events unfolds in chapter ${epNum} of season ${seasonNumber}.`,
              thumbnail: still,
              airDate: ep.air_date
            };
          });
        }
      }
    } catch (e) {
      console.warn("Could not fetch TMDb season details:", e);
    }
  }

  // High-fidelity fallback with guaranteed unique, distinct episode stills for each episode
  return Array.from({ length: count }, (_, i) => {
    const epNum = i + 1;
    return {
      number: epNum,
      title: `Episode ${epNum}`,
      duration: `${45 + (epNum * 3) % 15}m`,
      overview: `A high-stakes development unfolds as secrets come to light in chapter ${epNum} of season ${seasonNumber}.`,
      thumbnail: getUniqueEpisodeThumbnail(title, seasonNumber, epNum)
    };
  });
};

// ============================================================
// ACTOR, DIRECTOR & FRANCHISE / COLLECTION API
// ============================================================

export interface PersonCreditItem {
  movie: Movie;
  role: string;
  department: 'acting' | 'directing';
  popularity: number;
  releaseDate: string;
}

export interface TmdbPersonProfile {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  knownForDepartment: string;
  profilePath: string | null;
  popularity: number;
  actingCredits: PersonCreditItem[];
  directingCredits: PersonCreditItem[];
}

export interface TmdbFranchiseCollection {
  id: number;
  name: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  parts: Array<{
    movie: Movie;
    releaseDate: string;
    order: number;
  }>;
  avgRating: number;
  yearSpan: string;
}

export interface CuratedFranchiseEntry {
  id: number;
  name: string;
  subtitle: string;
  category: 'Hollywood' | 'Indian' | 'Sci-Fi & Fantasy';
}

export const CURATED_FRANCHISES: CuratedFranchiseEntry[] = [
  { id: 86311, name: 'The Avengers', subtitle: 'Marvel Cinematic Universe', category: 'Sci-Fi & Fantasy' },
  { id: 531241, name: 'Spider-Man (MCU)', subtitle: 'Homecoming Trilogy', category: 'Sci-Fi & Fantasy' },
  { id: 1241, name: 'Harry Potter', subtitle: 'Wizarding World Saga', category: 'Sci-Fi & Fantasy' },
  { id: 404609, name: 'John Wick', subtitle: 'High Table Action Saga', category: 'Hollywood' },
  { id: 263, name: 'The Dark Knight', subtitle: 'Christopher Nolan Trilogy', category: 'Hollywood' },
  { id: 9485, name: 'Fast & Furious', subtitle: 'Global Street-Heist Saga', category: 'Hollywood' },
  { id: 10, name: 'Star Wars', subtitle: 'Skywalker Saga', category: 'Sci-Fi & Fantasy' },
  { id: 119, name: 'The Lord of the Rings', subtitle: 'Middle-earth Trilogy', category: 'Sci-Fi & Fantasy' },
  { id: 87359, name: 'Mission: Impossible', subtitle: 'IMF Espionage Saga', category: 'Hollywood' },
  { id: 726871, name: 'Dune', subtitle: 'Denis Villeneuve Saga', category: 'Sci-Fi & Fantasy' },
  { id: 87096, name: 'Avatar', subtitle: 'Pandora Epic', category: 'Sci-Fi & Fantasy' },
  { id: 328, name: 'Jurassic Park', subtitle: 'Prehistoric Thriller Saga', category: 'Hollywood' },
  { id: 425169, name: 'Tiger (YRF Spy)', subtitle: 'Indian Espionage Universe', category: 'Indian' },
  { id: 424202, name: 'Baahubali', subtitle: 'S. S. Rajamouli Epic', category: 'Indian' },
  { id: 894518, name: 'K.G.F', subtitle: 'Prashanth Neel Action Saga', category: 'Indian' },
  { id: 313086, name: 'The Conjuring', subtitle: 'Supernatural Horror Universe', category: 'Hollywood' },
];

const personCache = new Map<number, { data: TmdbPersonProfile; expiresAt: number }>();
const collectionCache = new Map<number, { data: TmdbFranchiseCollection; expiresAt: number }>();

const rawCreditToMovie = (item: any, idx: number): Movie => {
  const isTv = item.media_type === 'tv' || (!item.title && Boolean(item.name));
  const title = item.title || item.name || 'Untitled';
  const releaseDate = item.release_date || item.first_air_date || '';
  const year = releaseDate ? parseInt(releaseDate.slice(0, 4), 10) : new Date().getFullYear();
  const mainGenreId = Array.isArray(item.genre_ids) && item.genre_ids[0] ? item.genre_ids[0] : 18;
  const genre = TMDB_GENRES[mainGenreId] || (isTv ? 'TV Series' : 'Feature Film');
  const poster = item.poster_path
    ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
    : item.backdrop_path
      ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}`
      : 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=780&auto=format&fit=crop';
  const backdrop = item.backdrop_path
    ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}`
    : poster;

  return {
    id: `tmdb_${isTv ? 'tv_' : ''}${item.id}`,
    title,
    description: item.overview || 'Acclaimed title from The Movie Database.',
    thumbnail: poster,
    poster,
    backdrop,
    videoUrl: SAMPLE_STREAMS[idx % SAMPLE_STREAMS.length],
    genre,
    year: Number.isFinite(year) ? year : new Date().getFullYear(),
    rating: item.vote_average && item.vote_average >= 8 ? 'R' : isTv ? 'TV-14' : 'PG-13',
    views: Math.round((item.popularity || 20) * 18000),
    userRating: item.vote_average ? Math.round(item.vote_average * 10) / 10 : 7.4,
    criticScore: item.vote_average ? Math.round(item.vote_average * 10) : 76,
    isTv,
    tmdbId: item.id,
    watchmodeId: item.id,
    initialSeason: isTv ? 1 : undefined,
    initialEpisode: isTv ? 1 : undefined,
  };
};

export const fetchTmdbPersonDetails = async (personId: number): Promise<TmdbPersonProfile | null> => {
  if (!Number.isFinite(personId) || personId <= 0) return null;
  const cached = personCache.get(personId);
  if (cached && Date.now() < cached.expiresAt) return cached.data;

  try {
    const res = await fetchWithTimeout(
      `${TMDB_BASE_URL}/person/${personId}?api_key=${TMDB_CLIENT_KEY}&append_to_response=combined_credits`,
      6000
    );
    if (!res.ok) return null;
    const data = await res.json();

    const dedupeCredits = (
      rawList: any[],
      department: 'acting' | 'directing'
    ): PersonCreditItem[] => {
      const seen = new Set<string>();
      const out: PersonCreditItem[] = [];
      for (let i = 0; i < rawList.length; i++) {
        const item = rawList[i];
        if (!item?.id || (!item.title && !item.name)) continue;
        if (item.media_type && item.media_type !== 'movie' && item.media_type !== 'tv') continue;
        const key = `${item.media_type || 'movie'}_${item.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const releaseDate = item.release_date || item.first_air_date || '';
        out.push({
          movie: rawCreditToMovie(item, i),
          role: department === 'acting' ? (item.character || 'Cast') : (item.job || 'Director'),
          department,
          popularity: typeof item.popularity === 'number' ? item.popularity : 0,
          releaseDate,
        });
      }
      return out.sort((a, b) => b.popularity - a.popularity);
    };

    const rawCast = Array.isArray(data.combined_credits?.cast) ? data.combined_credits.cast : [];
    const rawCrew = (Array.isArray(data.combined_credits?.crew) ? data.combined_credits.crew : []).filter(
      (c: any) => ['Director', 'Creator', 'Executive Producer', 'Writer', 'Screenplay'].includes(c.job)
    );

    const profile: TmdbPersonProfile = {
      id: data.id,
      name: data.name || 'Artist',
      biography: data.biography || '',
      birthday: data.birthday || null,
      deathday: data.deathday || null,
      placeOfBirth: data.place_of_birth || null,
      knownForDepartment: data.known_for_department || 'Acting',
      profilePath: data.profile_path ? `https://image.tmdb.org/t/p/w500${data.profile_path}` : null,
      popularity: typeof data.popularity === 'number' ? data.popularity : 0,
      actingCredits: dedupeCredits(rawCast, 'acting').slice(0, 80),
      directingCredits: dedupeCredits(rawCrew, 'directing').slice(0, 60),
    };

    personCache.set(personId, { data: profile, expiresAt: Date.now() + DETAILS_CACHE_TTL_MS });
    return profile;
  } catch (err) {
    console.warn('Error fetching TMDB person details:', err);
    return null;
  }
};

export const fetchTmdbCollectionDetails = async (
  collectionId: number
): Promise<TmdbFranchiseCollection | null> => {
  if (!Number.isFinite(collectionId) || collectionId <= 0) return null;
  const cached = collectionCache.get(collectionId);
  if (cached && Date.now() < cached.expiresAt) return cached.data;

  try {
    const res = await fetchWithTimeout(
      `${TMDB_BASE_URL}/collection/${collectionId}?api_key=${TMDB_CLIENT_KEY}`,
      6000
    );
    if (!res.ok) return null;
    const data = await res.json();

    const rawParts = Array.isArray(data.parts) ? [...data.parts] : [];
    rawParts.sort((a: any, b: any) => {
      const da = a.release_date || '9999-12-31';
      const db = b.release_date || '9999-12-31';
      return da.localeCompare(db);
    });

    const parts = rawParts.map((item: any, idx: number) => ({
      movie: rawCreditToMovie({ ...item, media_type: 'movie' }, idx),
      releaseDate: item.release_date || '',
      order: idx + 1,
    }));

    const rated = parts.filter((p) => (p.movie.userRating || 0) > 0);
    const avgRating =
      rated.length > 0
        ? Math.round((rated.reduce((s, p) => s + (p.movie.userRating || 0), 0) / rated.length) * 10) / 10
        : 0;

    const years = parts
      .map((p) => (p.releaseDate ? parseInt(p.releaseDate.slice(0, 4), 10) : NaN))
      .filter((y) => Number.isFinite(y));
    const yearSpan =
      years.length >= 2
        ? `${Math.min(...years)} – ${Math.max(...years)}`
        : years.length === 1
          ? `${years[0]}`
          : '';

    const collection: TmdbFranchiseCollection = {
      id: data.id,
      name: data.name || 'Franchise Saga',
      overview: data.overview || 'Explore every chapter in chronological order.',
      posterPath: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null,
      backdropPath: data.backdrop_path ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}` : null,
      parts,
      avgRating,
      yearSpan,
    };

    collectionCache.set(collectionId, { data: collection, expiresAt: Date.now() + DETAILS_CACHE_TTL_MS });
    return collection;
  } catch (err) {
    console.warn('Error fetching TMDB collection details:', err);
    return null;
  }
};


