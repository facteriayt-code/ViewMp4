import { Movie } from '../types.ts';
import { getMovieOverride } from './streamFixService.ts';

export const CODESPECTERS_API_KEY = 
  (import.meta as any).env?.VITE_CODESPECTERS_API_KEY || 
  (import.meta as any).env?.VITE_STREAMING_API_KEY || 
  (import.meta as any).env?.VITE_NEXUS_API_KEY || 
  "nx_f3ccddc8595f92a260f141adc7a7ec50";

/**
 * Known TMDb ID dictionary for reliable resolution of popular movies & shows.
 * Exact and longer keys take precedence to prevent sequel/prequel ID mismatch.
 */
export const KNOWN_TMDB_MAP: Record<string, number> = {
  // Blockbuster sequels and titles with common prefixes
  'spider-man: across the spider-verse': 569094,
  'spider-man: into the spider-verse': 324857,
  'spider-man: no way home': 634649,
  'spider-man: homecoming': 315635,
  'spider-man: far from home': 429617,
  'the amazing spider-man 2': 102382,
  'the amazing spider-man': 1930,
  'spider-man 3': 559,
  'spider-man 2': 558,
  'spider-man': 557,

  'deadpool & wolverine': 533535,
  'deadpool 2': 383498,
  'deadpool': 293660,

  'avengers: endgame': 299534,
  'avengers: infinity war': 299536,
  'avengers: age of ultron': 99861,
  'the avengers': 24428,

  'the dark knight rises': 49026,
  'the dark knight': 155,
  'batman begins': 272,
  'the batman': 414906,

  'dune: part two': 693134,
  'dune': 438631,

  'iron man 3': 68721,
  'iron man 2': 10138,
  'iron man': 1726,

  'avatar: the way of water': 76600,
  'avatar': 19995,

  'gladiator ii': 558449,
  'gladiator': 98,

  'john wick: chapter 4': 603692,
  'john wick: chapter 3 - parabellum': 458156,
  'john wick: chapter 2': 324552,
  'john wick': 245891,

  'top gun: maverick': 361743,
  'top gun': 744,

  'alien: romulus': 945961,
  'alien: covenant': 126889,
  'alien': 348,

  'inside out 2': 1022789,
  'inside out': 150540,

  'moana 2': 1241982,
  'moana': 277834,

  'twisters': 718821,
  'twister': 664,

  'blade runner 2049': 335984,
  'blade runner': 78,

  'the lord of the rings: the return of the king': 122,
  'the lord of the rings: the two towers': 121,
  'the lord of the rings: the fellowship of the ring': 120,

  'the godfather part ii': 240,
  'the godfather': 238,

  'resident evil: welcome to raccoon city': 460458,
  'resident evil: the final chapter': 173897,
  'resident evil: retribution': 93837,
  'resident evil: afterlife': 35791,
  'resident evil: extinction': 77,
  'resident evil: apocalypse': 1577,
  'resident evil': 1576,

  // Standalone blockbusters
  'oppenheimer': 872585,
  'barbie': 346698,
  'interstellar': 157336,
  'inception': 27205,
  'the matrix': 603,
  'fight club': 550,
  'the shawshank redemption': 278,
  'pulp fiction': 680,
  'forrest gump': 13,
  'titanic': 597,
  'parasite': 496243,
  'the wild robot': 1184918,
  'beetlejuice beetlejuice': 917496,
  'wicked': 402431,
  'jurassic world': 135397,
  'jurassic park': 329,

  // TV Series
  'breaking bad': 1396,
  'better call saul': 60059,
  'stranger things': 66732,
  'house of the dragon': 94997,
  'game of thrones': 1399,
  'the boys': 76479,
  'fallout': 106379,
  'shogun': 126308,
  'shōgun': 126308,
  'loki': 84958,
  'the last of us': 100088,
  'wednesday': 119051,
  'squid game': 93405,
  'the bear': 136283,
  'arcane': 94605,
  'peaky blinders': 60574,
  'money heist': 71446,
  'vikings': 44217,
  'the witcher': 71912,
  'friends': 1668,
  'the office': 2316,
  'sherlock': 19885,
  'narcos': 63351,
  'dark': 70523,
  'black mirror': 42009,
  'westworld': 63247,
  'fargo': 57243,
  'dexter': 1405,
  'prison break': 2288,
  'supernatural': 1622,

  // Indian Cinema Blockbusters (strictly mapped to prevent mismatch)
  'rrr': 579974,
  'jawan': 872906,
  'animal': 781732,
  'dangal': 360814,
  'k.g.f: chapter 2': 587412,
  'kgf chapter 2': 587412,
  'k.g.f: chapter 1': 564147,
  'kgf chapter 1': 564147,
  'baahubali 2: the conclusion': 350312,
  'bahubali 2': 350312,
  'baahubali: the beginning': 256040,
  'bahubali': 256040,
  'kalki 2898 ad': 801688,
  'kalki 2898-ad': 801688,
  'stree 2': 1112426,
  'stree': 534444,
  'pushpa: the rise': 690957,
  'pushpa the rise': 690957,
  'pushpa 2 - the rule': 857598,
  'pushpa 2': 857598,
  'pathaan': 864692,
  'dunki': 960876,
  '3 idiots': 20453,
  'sholay': 12259,
  'lagaan': 19666,
  'bajrangi bhaijaan': 348892,
  'dilwale dulhania le jayenge': 19404,
  'salaar: part 1 - ceasefire': 770906,
  'salaar': 770906,
  'vikram': 743563,
  'leo': 949229,
  'jailer': 937020,
  'kantara': 858485
};

// Sort known title keys from longest to shortest so specific sequels match before generic titles
const SORTED_KNOWN_KEYS = Object.keys(KNOWN_TMDB_MAP).sort((a, b) => b.length - a.length);

/**
 * Known IMDb IDs for top titles to assist servers that prefer IMDb 'tt...' parameter
 */
export const KNOWN_IMDB_MAP: Record<string, string> = {
  'breaking bad': 'tt0903747',
  'stranger things': 'tt4574334',
  'house of the dragon': 'tt11198330',
  'game of thrones': 'tt0944947',
  'the boys': 'tt1190634',
  'fallout': 'tt12637874',
  'shogun': 'tt2788316',
  'shōgun': 'tt2788316',
  'loki': 'tt9140554',
  'the last of us': 'tt3581920',
  'wednesday': 'tt13443470',
  'squid game': 'tt10919420',
  'arcane': 'tt11126994',
  'dark': 'tt5753856',
  'deadpool & wolverine': 'tt6263850',
  'avengers: endgame': 'tt4154796',
  'the dark knight': 'tt0468569',
  'interstellar': 'tt0816692',
  'dune: part two': 'tt15239678',
  'oppenheimer': 'tt15398776',
  'gladiator': 'tt0172495',
  'fight club': 'tt0137523',
  'the matrix': 'tt0133093',
  'inception': 'tt1375666',
  'the shawshank redemption': 'tt0111161',
  'pulp fiction': 'tt0110912',
  'iron man': 'tt0371746',
  'titanic': 'tt0120338'
};

/**
 * Extracts a valid numeric TMDb ID from a Movie object with strict matching
 * to prevent sequel/prequel or incorrect ID mismatch.
 */
export function getMovieTmdbId(movie: Movie): number {
  if (!movie) return 533535;

  const titleLower = (movie.title || '').toLowerCase().trim();
  const cleanTitle = titleLower.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

  // SPECIAL PROTECTION: TV Show "Dark" must ALWAYS resolve to 70523 (TV Series)
  // and NEVER to The Dark Knight (155) or The Dark Knight Rises (49026)
  if (cleanTitle === 'dark' || movie.id === 'tmdb_70523') {
    return 70523;
  }

  // 0. Check verified user report fix override first
  if (movie.id) {
    const override = getMovieOverride(movie.id);
    if (override && override.tmdbId && !isNaN(Number(override.tmdbId)) && Number(override.tmdbId) > 0) {
      // Prevent corrupted override mapping Dark to Batman / Dark Knight
      if (cleanTitle === 'dark' && (Number(override.tmdbId) === 155 || Number(override.tmdbId) === 49026)) {
        return 70523;
      }
      return Number(override.tmdbId);
    }
  }

  // 1. Direct numeric tmdbId if provided
  if (movie.tmdbId && !isNaN(Number(movie.tmdbId)) && Number(movie.tmdbId) > 0) {
    return Number(movie.tmdbId);
  }

  // 2. Direct numeric watchmodeId (in our dataset watchmodeId holds TMDb ID)
  if (movie.watchmodeId && !isNaN(Number(movie.watchmodeId)) && Number(movie.watchmodeId) > 0) {
    return Number(movie.watchmodeId);
  }

  // 3. Direct format tmdb_12345 on movie.id
  if (movie.id && String(movie.id).startsWith('tmdb_')) {
    const rawNum = parseInt(String(movie.id).replace('tmdb_', ''), 10);
    if (!isNaN(rawNum) && rawNum > 0) return rawNum;
  }

  // 4. Exact match in KNOWN_TMDB_MAP
  if (KNOWN_TMDB_MAP[titleLower]) {
    return KNOWN_TMDB_MAP[titleLower];
  }

  // 5. Clean normalized title exact match in KNOWN_TMDB_MAP (strict equality to prevent mismatches)
  for (const key of SORTED_KNOWN_KEYS) {
    const cleanKey = key.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanTitle === cleanKey) {
      return KNOWN_TMDB_MAP[key];
    }
  }

  // 6. Numeric digits from id if valid length (e.g. "597", "tmdb-597")
  if (movie.id) {
    const digits = String(movie.id).replace(/\D/g, '');
    if (digits && digits.length >= 2 && digits.length <= 9) {
      const parsed = parseInt(digits, 10);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
  }

  // Fallback to Deadpool & Wolverine (533535) if no ID could be resolved
  return 533535;
}

/**
 * Resolves IMDb ID (with tt prefix) if available for mirrors that require it
 */
export function getMovieImdbId(movie: Movie): string | null {
  if (movie.imdbId && movie.imdbId.startsWith('tt')) {
    return movie.imdbId;
  }
  const titleLower = (movie.title || '').toLowerCase().trim();
  const cleanTitle = titleLower.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

  if (KNOWN_IMDB_MAP[titleLower]) {
    return KNOWN_IMDB_MAP[titleLower];
  }
  for (const [key, imdb] of Object.entries(KNOWN_IMDB_MAP)) {
    const cleanKey = key.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanTitle === cleanKey) {
      return imdb;
    }
  }
  return null;
}

export interface MovieVerificationStatus {
  isAlreadyCorrect: boolean;
  verifiedTitle: string;
  verifiedTmdbId: number;
  reason: string;
}

/**
 * Checks whether a movie's metadata and stream mapping are already confirmed correct.
 * For movies that are already correct:
 * - We do NOT change their TMDb ID or stream mapping.
 * - We show the user that it is already correct.
 * - If the user selects "not correct", we do NOT change it, and show "we will fix soon".
 */
export function checkMovieVerification(movie: Movie): MovieVerificationStatus {
  if (!movie) {
    return { isAlreadyCorrect: false, verifiedTitle: '', verifiedTmdbId: 0, reason: '' };
  }

  const titleLower = (movie.title || '').toLowerCase().trim();
  const cleanTitle = titleLower.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  const tmdbId = getMovieTmdbId(movie);

  // TV Series "Dark" is permanently verified as TMDb 70523 (never The Dark Knight 155)
  if (cleanTitle === 'dark' || movie.id === 'tmdb_70523') {
    return {
      isAlreadyCorrect: true,
      verifiedTitle: 'Dark',
      verifiedTmdbId: 70523,
      reason: 'Official Netflix sci-fi TV series (2017) with verified multi-season streaming'
    };
  }

  // 1. Direct match in KNOWN_TMDB_MAP
  if (KNOWN_TMDB_MAP[titleLower] && KNOWN_TMDB_MAP[titleLower] === tmdbId) {
    return {
      isAlreadyCorrect: true,
      verifiedTitle: movie.title,
      verifiedTmdbId: tmdbId,
      reason: 'Official verified title in blockbuster cinema registry'
    };
  }

  for (const key of SORTED_KNOWN_KEYS) {
    const cleanKey = key.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanTitle === cleanKey && KNOWN_TMDB_MAP[key] === tmdbId) {
      return {
        isAlreadyCorrect: true,
        verifiedTitle: movie.title,
        verifiedTmdbId: tmdbId,
        reason: 'Official verified title in blockbuster cinema registry'
      };
    }
  }

  // 2. Direct format tmdb_12345 with matching valid tmdbId and confirmed release year
  if (movie.id && String(movie.id).startsWith('tmdb_')) {
    const rawId = parseInt(String(movie.id).replace('tmdb_', ''), 10);
    if (rawId === tmdbId && tmdbId > 0 && movie.year && movie.year >= 1970) {
      return {
        isAlreadyCorrect: true,
        verifiedTitle: movie.title,
        verifiedTmdbId: tmdbId,
        reason: 'Direct verified TMDb catalog mapping with confirmed release year'
      };
    }
  }

  // 3. Verified platform title or explicitly marked verified
  if ((movie as any).isVerified || (movie as any).verified) {
    return {
      isAlreadyCorrect: true,
      verifiedTitle: movie.title,
      verifiedTmdbId: tmdbId,
      reason: 'Studio verified metadata with authentic streaming sources'
    };
  }

  // 4. Identical valid watchmodeId and tmdbId
  if (movie.watchmodeId && movie.tmdbId && Number(movie.watchmodeId) === Number(movie.tmdbId) && Number(movie.tmdbId) > 0) {
    return {
      isAlreadyCorrect: true,
      verifiedTitle: movie.title,
      verifiedTmdbId: tmdbId,
      reason: 'Cross-verified database match between TMDb and provider'
    };
  }

  return {
    isAlreadyCorrect: false,
    verifiedTitle: movie.title,
    verifiedTmdbId: tmdbId,
    reason: ''
  };
}

/**
 * Checks if a movie/title represents a TV Series.
 * Strictly respects movie.isTv to prevent movies from getting TV endpoints.
 */
export function isTvOrSeries(movie: Movie): boolean {
  if (!movie) return false;

  const titleLower = (movie.title || '').toLowerCase().trim();
  const cleanTitle = titleLower.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

  // TV Series "Dark" is always TV
  if (cleanTitle === 'dark' || movie.id === 'tmdb_70523') {
    return true;
  }

  // 1. Explicit boolean on isTv property
  if (movie.isTv !== undefined) {
    return Boolean(movie.isTv);
  }

  // 2. Initial season / episode explicitly set
  if (movie.initialSeason !== undefined || movie.initialEpisode !== undefined) {
    return true;
  }

  const genreLower = (movie.genre || '').toLowerCase().trim();
  if (genreLower.includes('tv') || genreLower.includes('series') || genreLower.includes('show')) {
    return true;
  }

  // 3. Exact match only with known TV titles (never use loose .includes() to avoid classifying movies like The Dark Knight as TV)
  const tvTitles = [
    'house of the dragon',
    'game of thrones',
    'breaking bad',
    'better call saul',
    'stranger things',
    'the last of us',
    'the boys',
    'shogun',
    'shōgun',
    'fallout',
    'loki',
    'squid game',
    'wednesday',
    'the bear',
    'arcane',
    'succession',
    'renegade immortal',
    'peaky blinders',
    'money heist',
    'vikings',
    'the witcher',
    'friends',
    'the office',
    'sherlock',
    'narcos',
    'dark',
    'black mirror',
    'westworld',
    'fargo',
    'dexter',
    'prison break',
    'supernatural',
    'attack on titan',
    'demon slayer',
    'jujutsu kaisen',
    'one piece',
    'naruto',
    'solo leveling',
    'ted lasso',
    'severance',
    'slow horses',
    'silo',
    'foundation',
    'for all mankind',
    'the morning show',
    'presumed innocent',
    'masters of the air',
    'reacher',
    'invincible',
    'the lord of the rings: the rings of power',
    'the mandalorian',
    'wandavision',
    'andor',
    'ahsoka',
    'x-men 97',
    'the sopranos',
    'the wire',
    'euphoria',
    'true detective',
    'chernobyl',
    'the penguin',
    'the white lotus',
    'only murders in the building',
    'the handmaids tale'
  ];

  if (tvTitles.some(t => {
    const cleanT = t.replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
    return titleLower === t || cleanTitle === cleanT;
  })) {
    return true;
  }

  return false;
}

/**
 * Filter movies by media type: 'all' | 'movie' | 'tv'
 */
export function matchesMediaType(movie: Movie, type: 'all' | 'movie' | 'tv'): boolean {
  if (type === 'all') return true;
  const isTv = isTvOrSeries(movie);
  if (type === 'tv') return isTv;
  if (type === 'movie') return !isTv;
  return true;
}

/**
 * Filter movies by category / genre name
 */
export function matchesCategory(movie: Movie, category: string): boolean {
  if (!category) return true;
  const target = category.toLowerCase().trim();
  if (
    target === 'all' || 
    target === 'all genres' || 
    target === 'all categories' || 
    target === 'all movies' || 
    target === 'all shows' ||
    target === ''
  ) {
    return true;
  }
  const genre = (movie.genre || '').toLowerCase();
  const title = (movie.title || '').toLowerCase();
  
  if (target === 'animation' || target === 'anime') {
    return genre.includes('anim') || /anime|animation|manga/i.test(`${genre} ${title}`);
  }
  if (target === 'sci-fi' || target === 'scifi') {
    return genre.includes('sci-fi') || genre.includes('science fiction') || /space|alien|interstellar|inception|dune|matrix|avatar/i.test(`${genre} ${title}`);
  }
  return genre.includes(target) || title.includes(target);
}

export interface StreamServer {
  id: string;
  name: string;
  badge: string;
  url: string;
  type: 'iframe' | 'video';
  quality: string;
  description: string;
  isHindi?: boolean;
  language?: 'Hindi' | 'English' | 'Multi';
  isFilmu?: boolean;
  isCineSrc?: boolean;
  isAutoEmbed?: boolean;
  isVidSrc?: boolean;
  isThugTv?: boolean;
  isTv?: boolean;
  isAnime?: boolean;
  isDirectDirectory?: boolean;
  isGhuriDirect?: boolean;
  ghuriVideoPath?: string;
  ghuriCategory?: string;
  ghuriDownloadUrl?: string;
  ghuriAudioTracks?: { index: number; codec: string; channels: number; language: string; label: string }[];
  subtitleUrl?: string;
  rawDirectUrl?: string;
  directoryHref?: string;
  isMkv?: boolean;
  needsAudioFix?: boolean;
  canTranscodeMkv?: boolean;
  durationSeconds?: number | null;
}

/**
 * Determines whether a title is of Indian origin (Bollywood, Tollywood, regional cinema, Hindi/Tamil/Telugu/etc.)
 * Accurately prevents false positives on Hollywood/Western movies (e.g. War, Animal, Star Wars, Dark Knight).
 */
export function isIndianContent(movie: Movie): boolean {
  if (!movie) return false;

  const anyMovie = movie as any;
  // 1. Language code check
  const lang = String(anyMovie.original_language || anyMovie.language || '').toLowerCase().trim();
  if (['hi', 'ta', 'te', 'ml', 'kn', 'pa', 'bn', 'mr', 'gu', 'ur', 'or'].includes(lang)) {
    return true;
  }

  // 2. Country check
  if (Array.isArray(anyMovie.origin_country) && anyMovie.origin_country.some((c: string) => String(c).toUpperCase() === 'IN')) {
    return true;
  }
  if (anyMovie.country && String(anyMovie.country).toUpperCase() === 'IN') {
    return true;
  }

  // 3. Indian genres (avoid generic single English words)
  const genreLower = (movie.genre || '').toLowerCase();
  if (/\b(bollywood|tollywood|kollywood|mollywood|sandalwood|hindi cinema|indian cinema)\b/i.test(genreLower)) {
    return true;
  }

  // 4. Normalized title match against known Indian titles
  const cleanTitle = (movie.title || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  const EXACT_INDIAN_TITLES = new Set([
    'rrr', 'jawan', 'pathaan', 'animal', 'dangal', 'pk', '3 idiots', 'sholay', 'lagaan',
    'baahubali the beginning', 'baahubali 2 the conclusion', 'bahubali', 'bahubali 2',
    'k g f chapter 1', 'k g f chapter 2', 'kgf', 'kgf 1', 'kgf 2', 'kalki 2898 ad',
    'stree', 'stree 2', 'salaar', 'pushpa', 'pushpa the rise', 'pushpa 2', 'pushpa 2 the rule',
    'dunki', 'brahmastra', 'brahmastra part one shiva', 'kabir singh', 'bajrangi bhaijaan',
    'chennai express', 'om shanti om', 'dilwale dulhania le jayenge', 'drishyam', 'drishyam 2',
    'kantara', 'vikram', 'jailer', 'chhaava', 'devara', 'devara part 1', 'leo', 'master',
    'tiger 3', 'tiger zinda hai', 'ek tha tiger', 'fighter', 'bhool bhulaiyaa 2',
    'bhool bhulaiyaa 3', 'singham', 'singham again', 'gadar 2', 'sooryavanshi', 'simmba',
    'ramayana', 'ramayana rise of a legend'
  ]);

  if (EXACT_INDIAN_TITLES.has(cleanTitle)) {
    return true;
  }

  // Title starting with specific multi-word Indian franchises
  const INDIAN_TITLE_PREFIXES = [
    'baahubali', 'k g f', 'kgf', 'pushpa', 'stree', 'drishyam', 'bhool bhulaiyaa',
    'singham', 'kalki 2898', 'dilwale dulhania', 'chennai express', 'bajrangi bhaijaan'
  ];
  if (INDIAN_TITLE_PREFIXES.some(prefix => cleanTitle.startsWith(prefix))) {
    return true;
  }

  // 5. Explicit Indian stars or industry terms in description (NO single words like "war" or "animal")
  const text = `${movie.description || ''} ${genreLower}`.toLowerCase();
  const indianKeywords = /\b(bollywood|tollywood|kollywood|mollywood|hindi film|hindi movie|tamil film|tamil movie|telugu film|telugu movie|malayalam cinema|kannada cinema|indian cinema|shah rukh khan|salman khan|aamir khan|deepika padukone|ranbir kapoor|amitabh bachchan|hrithik roshan|allu arjun|ram charan|rajinikanth|kamal haasan|prabhas|thalapathy vijay|ajith kumar|junior ntr|jr ntr|sanjay dutt|ranveer singh)\b/i;
  if (indianKeywords.test(text)) {
    return true;
  }

  // 6. Known Indian TMDb IDs
  const INDIAN_TMDB_IDS = new Set<number>([
    19404,  // Dilwale Dulhania Le Jayenge
    579974, // RRR
    564147, // K.G.F: Chapter 1
    587412, // K.G.F: Chapter 2
    256040, // Bāhubali: The Beginning
    350312, // Bāhubali 2: The Conclusion
    872906, // Jawan
    864692, // Pathaan
    360814, // Dangal
    656908, // Ramayana: Rise of a Legend
    20453,  // 3 Idiots
    12259,  // Sholay
    19666,  // Lagaan
    297222, // PK
    348892, // Bajrangi Bhaijaan
    581388, // Kabir Singh
    781732, // Animal
    770906, // Salaar
    801688, // Kalki 2898 AD
    1112426,// Stree 2
    493529, // Brahmāstra
    690957, // Pushpa: The Rise
    857598, // Pushpa 2: The Rule
    960876, // Dunki
    849869, // Tiger 3
    850165, // Fighter
    949229, // Leo
    671039, // Master
    743563, // Vikram
    937020, // Jailer
    858485  // Kantara
  ]);

  const id = movie.watchmodeId || movie.tmdbId;
  if (id && INDIAN_TMDB_IDS.has(Number(id))) {
    return true;
  }

  return false;
}

/**
 * Extracts AniList ID from a Movie object if available.
 * Handles both anilistId and anist_ids parameter variations,
 * as well as IDs prefixed with 'anilist-'.
 */
export function getMovieAnilistId(movie: Movie): number | null {
  if (!movie) return null;
  const anyMovie = movie as any;
  if (anyMovie.anilistId && !isNaN(Number(anyMovie.anilistId)) && Number(anyMovie.anilistId) > 0) {
    return Number(anyMovie.anilistId);
  }
  if (anyMovie.anist_ids && !isNaN(Number(anyMovie.anist_ids)) && Number(anyMovie.anist_ids) > 0) {
    return Number(anyMovie.anist_ids);
  }
  if (movie.id && String(movie.id).startsWith('anilist-')) {
    const parsed = parseInt(String(movie.id).replace('anilist-', ''), 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return null;
}

/**
 * Generates stream servers for a movie, TV show, or Anime.
 * 
 * Embed anime episodes with AniList IDs:
 * URL format: https://embed.filmu.in/anime/{anist_ids}/{season}/{episode}
 * Use just the ID to auto-detect season and start from episode 1, season and episode are optional.
 * 
 * Order logic:
 * - Anime with AniList ID: Filmu Anime Server (embed.filmu.in/anime/{id}/{s}/{e}) prioritized as Server #1
 * - Foreign films: Filmy Server (embed.filmu.in) prioritized as Server #1
 * - Indian films: AutoEmbed Server (player.autoembed.co) prioritized as Server #1
 */
export function getMovieStreamServers(movie: Movie, season: number = 1, episode: number = 1): StreamServer[] {
  if (movie.liveStreamUrl && movie.liveStreamUrl.startsWith('http')) {
    return [
      {
        id: 'live-stream-embed',
        name: 'JioHotstar Live HD (Hindi)',
        badge: 'LIVE • Hindi Stream',
        url: movie.liveStreamUrl,
        type: 'iframe',
        quality: '1080p LIVE',
        description: `Live broadcast stream for ${movie.title}`,
        isHindi: true,
        language: 'Hindi',
        isTv: false,
      },
    ];
  }

  const anilistId = getMovieAnilistId(movie);
  const tmdbId = getMovieTmdbId(movie);
  const imdbId = getMovieImdbId(movie);
  const key = CODESPECTERS_API_KEY;
  const isSeries = isTvOrSeries(movie);
  const isIndian = isIndianContent(movie);

  // AutoEmbed Official Embed Player (https://autoembed.co)
  // - Movies: https://autoembed.co/movie/tmdb/{tmdb_id} or /movie/imdb/{imdb_id}
  // - TV Shows: https://autoembed.co/tv/tmdb/{tmdb_id}-{season}-{episode} or /tv/imdb/{imdb_id}-{season}-{episode}
  const autoembedOfficialUrl = isSeries
    ? (tmdbId 
        ? `https://autoembed.co/tv/tmdb/${tmdbId}-${season}-${episode}`
        : `https://autoembed.co/tv/imdb/${imdbId}-${season}-${episode}`)
    : (tmdbId
        ? `https://autoembed.co/movie/tmdb/${tmdbId}`
        : `https://autoembed.co/movie/imdb/${imdbId}`);

  const autoembedServer: StreamServer = {
    id: 'autoembed-mirror',
    name: 'AutoEmbed 4K VIP',
    badge: isIndian ? 'Indian Priority (Fast)' : 'Multi-Server 4K',
    url: autoembedOfficialUrl,
    type: 'iframe',
    quality: '1080p / 4K',
    description: isIndian
      ? 'AutoEmbed VIP - Multi-server fallback engine with Hindi, regional & global streams'
      : (isSeries 
          ? `AutoEmbed VIP Player (Season ${season} Episode ${episode}) with multi-server failover`
          : 'AutoEmbed 4K - High-speed embed player with internal multi-server fallback'),
    isAutoEmbed: true,
    isTv: isSeries
  };

  // Direct AutoEmbed Player Mirror (player.autoembed.co)
  const autoembedDirectUrl = isSeries
    ? `https://player.autoembed.co/embed/tv/${tmdbId || imdbId}/${season}/${episode}`
    : `https://player.autoembed.co/embed/movie/${tmdbId || imdbId}`;

  const autoembedDirectServer: StreamServer = {
    id: 'autoembed-direct',
    name: 'AutoEmbed Direct Player',
    badge: 'Direct Stream',
    url: autoembedDirectUrl,
    type: 'iframe',
    quality: '1080p HD',
    description: 'Direct player node for AutoEmbed stream cluster',
    isAutoEmbed: true,
    isTv: isSeries
  };

  // Filmu / Vidly standard movie / tv URL (Direct vidly.pro prevents 301 cross-origin redirect that breaks iframe fullscreen)
  const standardFilmuUrl = isSeries 
    ? `https://vidly.pro/tv/${tmdbId}/${season}/${episode}`
    : `https://vidly.pro/movie/${tmdbId}`;

  // Filmu Anime URL using AniList ID: https://vidly.pro/anime/{anist_ids}/{season}/{episode}
  const filmuAnimeUrl = anilistId 
    ? (season && episode 
        ? `https://vidly.pro/anime/${anilistId}/${season}/${episode}`
        : `https://vidly.pro/anime/${anilistId}`)
    : standardFilmuUrl;

  const filmuUrl = anilistId ? filmuAnimeUrl : standardFilmuUrl;

  const filmuServer: StreamServer = {
    id: anilistId ? 'filmu-anime' : 'filmu-primary',
    name: anilistId ? 'Filmu Anime VIP' : 'Filmu Hindi 4K',
    badge: anilistId ? 'AniList 4K' : 'Hindi Dub + Multi',
    url: filmuUrl,
    type: 'iframe',
    quality: '4K Ultra HD',
    description: anilistId 
      ? `Filmu Anime Player - Powered by AniList ID (${anilistId}) with multi-audio, Japanese subs & dubs`
      : 'Filmu Server - Verified Active & Working (Multi-Audio: Hindi Dub, English & South Indian Languages)',
    isHindi: !anilistId,
    language: !anilistId ? 'Hindi' : 'Multi',
    isFilmu: true,
    isTv: isSeries,
    isAnime: Boolean(anilistId)
  };

  // CodeSpecters VIP Server
  const codespectersUrl = isSeries
    ? `https://api.codespecters.com/embed/tv/${tmdbId}/${season}/${episode}?apikey=${key}`
    : `https://api.codespecters.com/embed/movie/${tmdbId}?apikey=${key}`;

  const codespectersServer: StreamServer = {
    id: 'codespecters-primary',
    name: 'CodeSpecters VIP',
    badge: 'Verified API',
    url: codespectersUrl,
    type: 'iframe',
    quality: '4K Ultra HD',
    description: 'Direct high-speed verified stream with your official API key',
    isTv: isSeries,
    language: 'Multi'
  };

  // 8Stream / Vercel Multi-Audio Stream (Direct HLS with Hindi, English, Tamil, Telugu, Bengali)
  const streamApiServer: StreamServer = {
    id: 'streamapi-hls',
    name: '8Stream VIP (Multi-Audio HLS)',
    badge: 'Hindi + 5 Audio',
    url: `/api/v1/stream-hls?id=${imdbId || tmdbId}`,
    type: 'video',
    quality: '1080p / 4K Direct',
    description: 'Direct bufferless HLS .m3u8 stream with Hindi, English, Bengali, Tamil & Telugu audio tracks',
    isHindi: true,
    language: 'Hindi',
    isTv: isSeries
  };

  // VidRock HD Server (https://vidrock.to/movie/{tmdb_id} or imdb_id)
  const vidrockId = tmdbId || imdbId;
  const vidrockUrl = isSeries
    ? `https://vidrock.to/tv/${vidrockId}/${season}/${episode}`
    : `https://vidrock.to/movie/${vidrockId}`;

  const vidrockServer: StreamServer = {
    id: 'vidrock-stream',
    name: 'VidRock HD',
    badge: 'Fast HD',
    url: vidrockUrl,
    type: 'iframe',
    quality: '1080p Full HD',
    description: isSeries
      ? `VidRock Stream (Season ${season} Episode ${episode})`
      : 'VidRock Fast Player - Direct stream with zero lag & instant load',
    isTv: isSeries
  };

  // StreamRip Server (https://streamrip.fun)
  // - Movie: https://streamrip.fun/movie/{tmdb_id} (e.g. /movie/603)
  // - TV Show: https://streamrip.fun/tv/{tmdb_id}/{season}/{episode} (e.g. /tv/1399/1/1)
  // - Anime: https://streamrip.fun/anime/{anilist_id}/{episode} (e.g. /anime/16498/1)
  const streamripUrl = anilistId
    ? `https://streamrip.fun/anime/${anilistId}/${episode || 1}`
    : isSeries
      ? `https://streamrip.fun/tv/${tmdbId}/${season || 1}/${episode || 1}`
      : `https://streamrip.fun/movie/${tmdbId}`;

  const streamripServer: StreamServer = {
    id: anilistId ? 'streamrip-anime' : 'streamrip-primary',
    name: anilistId ? 'StreamRip Anime' : 'StreamRip 4K',
    badge: anilistId ? 'AniList 4K' : 'Instant 4K',
    url: streamripUrl,
    type: 'iframe',
    quality: '1080p / 4K Ultra HD',
    description: anilistId
      ? `StreamRip Anime Player - Direct embed with AniList ID (${anilistId}) Ep ${episode || 1}`
      : isSeries
        ? `StreamRip TV Server (Season ${season || 1} Episode ${episode || 1}) - Zero buffering`
        : 'StreamRip HD Player - Instant 4K movie streaming with fast direct download link',
    isTv: isSeries,
    isAnime: Boolean(anilistId)
  };

  // ThugTV Embed Server (https://embed.thugtv.cc)
  // - Movie: https://embed.thugtv.cc/movie/{tmdbId}
  // - TV Episode: https://embed.thugtv.cc/tv/{tmdbId}/{season}/{episode}
  const thugtvUrl = isSeries
    ? `https://embed.thugtv.cc/tv/${tmdbId}/${season || 1}/${episode || 1}`
    : `https://embed.thugtv.cc/movie/${tmdbId}`;

  const thugtvServer: StreamServer = {
    id: 'thugtv-primary',
    name: 'ThugTV 4K',
    badge: 'New • Fast HD',
    url: thugtvUrl,
    type: 'iframe',
    quality: '1080p / 4K',
    description: isSeries
      ? `ThugTV Player (Season ${season || 1} Episode ${episode || 1}) — Fast direct TMDb embed`
      : 'ThugTV 4K — Fast TMDb embed server with instant load & fullscreen support',
    language: 'Multi',
    isThugTv: true,
    isTv: isSeries
  };

  // Vidy Embed Server (https://vidy.st)
  // - Movie: https://vidy.st/movie/{tmdbId}?color=DC2626
  // - TV Show: https://vidy.st/tv/{tmdbId}/{season}/{episode}?color=DC2626
  // - Anime: https://vidy.st/anime/{anilistId}/{episode}?color=DC2626
  const safeSeason = season || 1;
  const safeEpisode = episode || 1;
  const vidyId = tmdbId || imdbId;
  const vidyUrl = anilistId
    ? `https://vidy.st/anime/${anilistId}/${safeEpisode}?color=DC2626`
    : isSeries
      ? `https://vidy.st/tv/${vidyId}/${safeSeason}/${safeEpisode}?color=DC2626`
      : `https://vidy.st/movie/${vidyId}?color=DC2626`;

  const isRamayana = movie.id === 'ramayana-2026' || tmdbId === 656908;

  const vidyServer: StreamServer = {
    id: 'vidy-primary',
    name: 'Vidy 4K',
    badge: isRamayana ? 'Priority #1 • Vidy' : 'Fast HD',
    url: vidyUrl,
    type: 'iframe',
    quality: '1080p / 4K',
    description: anilistId
      ? `Vidy Anime Player — AniList ID (${anilistId}) Ep ${safeEpisode}`
      : isSeries
        ? `Vidy Server (Season ${safeSeason} Episode ${safeEpisode}) — Fast direct embed`
        : 'Vidy 4K — Fast embed player with encrypted-media, autoplay & fullscreen support',
    isHindi: isRamayana || isIndian,
    language: isRamayana || isIndian ? 'Hindi' : 'Multi',
    isTv: isSeries,
    isAnime: Boolean(anilistId)
  };

  // Stream Servers Priority Order:
  // - Ramayana only: Vidy 4K prioritized as Server #1
  // - Anime with AniList ID: Filmu Anime & StreamRip Anime first, followed by ThugTV & Vidy
  // - Indian content: ThugTV 4K, AutoEmbed VIP, Filmu Hindi 4K, StreamRip 4K, Vidy 4K
  // - General/International: ThugTV 4K prioritized as Server #1, Vidy 4K available in list
  let orderedServers: StreamServer[] = [];
  if (isRamayana) {
    orderedServers = [
      vidyServer,
      thugtvServer,
      autoembedServer,
      autoembedDirectServer,
      filmuServer,
      streamripServer,
      vidrockServer,
      streamApiServer,
      codespectersServer
    ];
  } else if (anilistId) {
    orderedServers = [
      filmuServer,
      streamripServer,
      thugtvServer,
      vidyServer,
      autoembedServer,
      autoembedDirectServer,
      vidrockServer,
      codespectersServer,
      streamApiServer
    ];
  } else if (isIndian) {
    orderedServers = [
      thugtvServer,
      autoembedServer,
      autoembedDirectServer,
      filmuServer,
      streamripServer,
      vidyServer,
      vidrockServer,
      streamApiServer,
      codespectersServer
    ];
  } else {
    orderedServers = [
      thugtvServer,
      filmuServer,
      streamripServer,
      vidyServer,
      autoembedServer,
      autoembedDirectServer,
      vidrockServer,
      streamApiServer,
      codespectersServer
    ];
  }

  const servers: StreamServer[] = [...orderedServers];

  // If user reported an issue and streamFixService fixed it with a preferred server, prioritize it immediately
  if (movie.id) {
    const override = getMovieOverride(movie.id);
    if (override && override.preferredServer) {
      const preferredIdx = servers.findIndex(s => s.id === override.preferredServer);
      if (preferredIdx > 0) {
        const [promoted] = servers.splice(preferredIdx, 1);
        servers.unshift({
          ...promoted,
          badge: 'Fixed & Verified (Fast)'
        });
      }
    }
  }

  // ============================================================
  // SERVER 9: Direct Movie Directory (fs.plus.net.bd) or User Upload / MP4
  // ============================================================
  if (movie.videoUrl && movie.videoUrl.startsWith('http')) {
    const isFsPlusDirect =
      movie.directorySource === 'fs.plus.net.bd' ||
      movie.videoUrl.startsWith('https://fs.plus.net.bd/');

    const directServer: StreamServer = {
      id: isFsPlusDirect ? 'fsplus-direct' : 'direct-video',
      name: isFsPlusDirect ? 'Plus.net.bd Direct' : 'Direct Video Stream',
      badge: isFsPlusDirect ? 'Direct FTP / Zero Ads' : 'MP4 / UGC',
      url: movie.videoUrl,
      type: 'video',
      quality: movie.rating || 'Original HD',
      description: isFsPlusDirect
        ? 'Direct HTTP range stream from fs.plus.net.bd with instant seeking & zero ads'
        : 'Zero ads, direct uploaded video stream',
      isHindi: isIndian,
      language: isIndian ? 'Hindi' : 'Multi',
      isTv: isSeries
    };

    if (isFsPlusDirect) {
      servers.unshift(directServer);
    } else {
      servers.push(directServer);
    }
  }

  // ============================================================
  // SERVER 10: Official Trailer Embed (if available)
  // ============================================================
  if (movie.trailer && movie.trailer.startsWith('http')) {
    let trailerEmbed = movie.trailer;
    if (trailerEmbed.includes('youtube.com/watch?v=')) {
      const vid = trailerEmbed.split('watch?v=')[1]?.split('&')[0];
      trailerEmbed = `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0`;
    } else if (trailerEmbed.includes('youtu.be/')) {
      const vid = trailerEmbed.split('youtu.be/')[1]?.split('?')[0];
      trailerEmbed = `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0`;
    }

    servers.push({
      id: 'trailer-stream',
      name: 'Official 4K Trailer',
      badge: 'Cinema Preview',
      url: trailerEmbed,
      type: 'iframe',
      quality: '4K HDR',
      description: 'Official studio trailer in 4K'
    });
  }

  return servers;
}

/**
 * Returns the direct StreamRip URL for a Movie, TV Show, or Anime
 * - Movie: https://streamrip.fun/movie/{tmdb_id}
 * - TV: https://streamrip.fun/tv/{tmdb_id}/{season}/{episode}
 * - Anime: https://streamrip.fun/anime/{anilist_id}/{episode}
 */
export function getStreamRipUrl(movie: Movie, season: number = 1, episode: number = 1): string {
  if (!movie) return 'https://streamrip.fun';
  const anilistId = getMovieAnilistId(movie);
  const tmdbId = getMovieTmdbId(movie);
  const isSeries = isTvOrSeries(movie);

  if (anilistId) {
    return `https://streamrip.fun/anime/${anilistId}/${episode || 1}`;
  }
  if (isSeries) {
    return `https://streamrip.fun/tv/${tmdbId}/${season || 1}/${episode || 1}`;
  }
  return `https://streamrip.fun/movie/${tmdbId}`;
}

/**
 * Returns the direct ThugTV embed URL for a Movie or TV Episode
 * - Movie: https://embed.thugtv.cc/movie/{tmdbId}
 * - TV Episode: https://embed.thugtv.cc/tv/{tmdbId}/{season}/{episode}
 */
export function getThugTvUrl(movie: Movie, season: number = 1, episode: number = 1): string {
  if (!movie) return 'https://embed.thugtv.cc';
  const tmdbId = getMovieTmdbId(movie);
  const isSeries = isTvOrSeries(movie);

  if (isSeries) {
    return `https://embed.thugtv.cc/tv/${tmdbId}/${season || 1}/${episode || 1}`;
  }
  return `https://embed.thugtv.cc/movie/${tmdbId}`;
}
