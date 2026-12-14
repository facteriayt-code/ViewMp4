import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Plus,
  Check,
  Search,
  X,
  Home,
  Tv,
  Clapperboard,
  Moon,
  ArrowLeft,
  ChevronDown,
  Bookmark,
  ExternalLink
} from 'lucide-react';
import { Movie, ContinueWatchingItem } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import {
  PrimeVideoLogo,
  DisneyPlusLogo,
  AppleTvLogo,
  MaxLogo,
  HuluLogo,
  CrunchyrollLogo,
  SonyLivLogo,
  Zee5Logo
} from './PlatformLogos.tsx';
import {
  getPlatformTop10,
  initTop10AutoRefresh,
  NETFLIX_TUDUM_SNAPSHOT,
  Top10PlatformData
} from '../services/top10Service.ts';
import {
  CURATED_INDIAN_BLOCKBUSTERS,
  getCachedIndianBlockbusters
} from '../services/indianMoviesService.ts';
import {
  getContinueWatchingList,
  removeContinueWatching,
  subscribeToContinueWatching
} from '../services/continueWatchingService.ts';
import { toggleSaveMovie, getSavedMovieIdSet } from '../services/userLibraryService.ts';
import { searchWatchmode, WatchmodeSearchResult } from '../services/watchmodeService.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';
import { ContinueWatchingRow } from './ContinueWatchingRow.tsx';

interface NetflixReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

type NetflixTab = 'home' | 'series' | 'movies';

const NETFLIX_CATEGORIES = [
  'All Categories',
  'My List',
  'Action & Adventure',
  'Thrillers & Crime',
  'Romantic Movies',
  'South Indian Cinema',
  'Asian Movies & TV',
  'TV Comedies',
  'Sci-Fi & Fantasy',
  'Dramas',
  'Anime'
];

// Authentic curved red ribbon N mark matching the reference screenshots
const CurvedNetflixN: React.FC<{ className?: string }> = ({ className = 'w-7 h-8' }) => (
  <svg viewBox="0 0 40 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="nfRedLeft" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#B80610" />
        <stop offset="100%" stopColor="#E50914" />
      </linearGradient>
      <linearGradient id="nfRedDiag" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FF1F2B" />
        <stop offset="55%" stopColor="#E50914" />
        <stop offset="100%" stopColor="#A5050D" />
      </linearGradient>
    </defs>
    <path
      d="M5 42C5 42 5.2 14.5 5.4 10.5C5.7 5.2 11.2 4.5 14.2 9.2L14 42C10.8 43.2 7.5 43.4 5 42Z"
      fill="url(#nfRedLeft)"
    />
    <path
      d="M26 6.2C29.2 5 32.5 5.2 35 6.8V38.2C35 43.2 29.4 44.2 26.2 39.2L26 6.2Z"
      fill="url(#nfRedLeft)"
    />
    <path
      d="M6.8 11.2C8.5 5.2 14.8 5.2 17.5 11.4L33.4 36.8C31.5 43 25.4 43.2 22.5 37.2L6.8 11.2Z"
      fill="url(#nfRedDiag)"
    />
  </svg>
);

// Classic Red Netflix Smiley Profile Icon matching the reference screenshots
const NetflixSmileyAvatar: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <div
    className={`${className} rounded-[5px] bg-[#E50914] flex items-center justify-center shadow-md overflow-hidden`}
  >
    <svg viewBox="0 0 32 32" className="w-full h-full" fill="none">
      <circle cx="10.5" cy="12" r="2.2" fill="#FFFFFF" />
      <circle cx="21.5" cy="12" r="2.2" fill="#FFFFFF" />
      <path
        d="M9.5 18.8C12 21.8 19.5 22.2 23 18.6"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  </div>
);

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1080&auto=format&fit=crop';

function dedupeMovies(list: Movie[]): Movie[] {
  const seen = new Set<string>();
  const out: Movie[] = [];
  for (const m of list) {
    if (!m || !m.id) continue;
    const key = `${m.id}::${(m.title || '').toLowerCase()}`;
    if (seen.has(m.id) || seen.has(key)) continue;
    seen.add(m.id);
    seen.add(key);
    out.push(m);
  }
  return out;
}

function getHeroGenreTags(movie: Movie): string[] {
  const raw = (movie.genre || 'Thriller, Drama, Mystery')
    .split(/[,/|•·]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const defaults = ['Suspenseful', 'Dark', 'Mystery', 'Thriller'];
  const merged = [...raw];
  for (const d of defaults) {
    if (merged.length >= 4) break;
    if (!merged.some((x) => x.toLowerCase() === d.toLowerCase())) {
      merged.push(d);
    }
  }
  return merged.slice(0, 4);
}

export const NetflixReplica: React.FC<NetflixReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie
}) => {
  const [activeTab, setActiveTab] = useState<NetflixTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Categories');
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => getSavedMovieIdSet());
  const [top10Data, setTop10Data] = useState<Top10PlatformData | null>(null);
  const [continueWatchingItems, setContinueWatchingItems] = useState<ContinueWatchingItem[]>(() =>
    getContinueWatchingList()
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const searchSeqRef = useRef(0);

  // Sync saved My List state
  useEffect(() => {
    const syncSaved = () => setSavedIds(getSavedMovieIdSet());
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, []);

  // Fetch & auto-refresh live Netflix Tudum Top 10
  useEffect(() => {
    let active = true;
    getPlatformTop10('netflix').then((data) => {
      if (active) setTop10Data(data);
    });
    const cleanup = initTop10AutoRefresh((platform, data) => {
      if (active && platform === 'netflix' && data.movies.length > 0) {
        setTop10Data(data);
      }
    });
    return () => {
      active = false;
      cleanup();
    };
  }, []);

  // Sync continue watching
  useEffect(() => {
    return subscribeToContinueWatching((items) => setContinueWatchingItems(items));
  }, []);

  // Track scroll for sticky black top bar
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close profile menu on outside click / Escape
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false);
        setShowCategoriesModal(false);
        setShowSettingsSheet(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Real-time search inside Netflix replica
  useEffect(() => {
    const term = searchQuery.trim();
    if (!term) {
      setApiSearchResults([]);
      setIsSearchingApi(false);
      return;
    }

    const lower = term.toLowerCase();
    const instantLocal: WatchmodeSearchResult[] = movies
      .filter(
        (m) =>
          (m.title || '').toLowerCase().includes(lower) ||
          (m.genre || '').toLowerCase().includes(lower)
      )
      .slice(0, 24)
      .map((m) => ({
        id:
          typeof m.watchmodeId === 'number'
            ? m.watchmodeId
            : parseInt(m.id.replace(/\D/g, '') || '1', 10),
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

    const seq = ++searchSeqRef.current;
    if (instantLocal.length > 0) setApiSearchResults(instantLocal);

    setIsSearchingApi(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchWatchmode(term);
        if (seq === searchSeqRef.current) {
          setApiSearchResults(res && res.length > 0 ? res : instantLocal);
        }
      } catch {
        // fallback already set
      } finally {
        if (seq === searchSeqRef.current) setIsSearchingApi(false);
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [searchQuery, movies]);

  // Build rich Netflix catalog pool (verified Netflix titles + Tudum Top 10 + curated Indian cinema)
  const netflixBasePool = useMemo(() => {
    const verifiedNetflix = movies.filter((m) => isMovieOnPlatform(m, 'netflix'));
    const top10List =
      top10Data && top10Data.movies.length > 0 ? top10Data.movies : NETFLIX_TUDUM_SNAPSHOT;
    const indianPool = getCachedIndianBlockbusters().length
      ? getCachedIndianBlockbusters()
      : CURATED_INDIAN_BLOCKBUSTERS;
    return dedupeMovies([...top10List, ...verifiedNetflix, ...indianPool, ...movies.slice(0, 40)]);
  }, [movies, top10Data]);

  // Filtered pool based on active tab & selected category
  const activePool = useMemo(() => {
    let list = netflixBasePool;
    if (activeTab === 'series') {
      list = list.filter((m) => Boolean(m.isTv) || /tv|series|show/i.test(m.genre || ''));
    } else if (activeTab === 'movies') {
      list = list.filter((m) => !m.isTv && !/tv|series|show/i.test(m.genre || ''));
    }

    if (selectedCategory === 'My List') {
      return list.filter((m) => savedIds.has(m.id));
    }
    if (selectedCategory !== 'All Categories') {
      const cat = selectedCategory.toLowerCase();
      const filtered = list.filter((m) => {
        const hay = `${m.title} ${m.genre} ${m.description}`.toLowerCase();
        if (cat.includes('action')) return /action|adventure|war|fight|hero/.test(hay);
        if (cat.includes('thriller')) return /thriller|crime|mystery|dark|killer|noir/.test(hay);
        if (cat.includes('romantic')) return /romance|romantic|love|drama/.test(hay);
        if (cat.includes('south indian'))
          return /rrr|bahubali|kgf|kalki|pushpa|kantara|salaar|jailer|vikram|leo|jawan|drishyam|og|thunivu/.test(
            hay
          );
        if (cat.includes('asian'))
          return /anime|korean|squid|alice|parasite|tokyo|seoul|japan|asia|demon|naruto|one piece|attack/.test(
            hay
          );
        if (cat.includes('comed')) return /comedy|comedies|funny|family|sitcom/.test(hay);
        if (cat.includes('sci-fi')) return /sci-fi|science|fantasy|space|alien|future|dune|matrix|stranger/.test(hay);
        if (cat.includes('drama')) return /drama|biopic|history/.test(hay);
        if (cat.includes('anime')) return Boolean(m.anilistId) || /anime|animation/.test(hay);
        return true;
      });
      return filtered.length > 0 ? filtered : list.slice(0, 18);
    }

    return list;
  }, [netflixBasePool, activeTab, selectedCategory, savedIds]);

  const heroMovie = useMemo(() => {
    const withGoodPoster = activePool.find((m) => m.thumbnail || m.poster);
    return withGoodPoster || activePool[0] || netflixBasePool[0] || movies[0];
  }, [activePool, netflixBasePool, movies]);

  // Authentic rows matching Screenshots 1, 2 & 3
  const newOnNetflix = useMemo(() => {
    return dedupeMovies([
      ...(top10Data?.movies || NETFLIX_TUDUM_SNAPSHOT),
      ...activePool.filter((m) => (m.year || 0) >= 2023)
    ]).slice(0, 14);
  }, [activePool, top10Data]);

  const top10Series = useMemo(() => {
    const fromTop10 = (top10Data?.movies || NETFLIX_TUDUM_SNAPSHOT).filter(
      (m) => Boolean(m.isTv) || /tv|series/i.test(m.genre || '')
    );
    const allSeries = netflixBasePool.filter(
      (m) => Boolean(m.isTv) || /tv|series/i.test(m.genre || '')
    );
    return dedupeMovies([...fromTop10, ...allSeries]).slice(0, 10);
  }, [top10Data, netflixBasePool]);

  const top10Movies = useMemo(() => {
    const fromTop10 = (top10Data?.movies || NETFLIX_TUDUM_SNAPSHOT).filter(
      (m) => !m.isTv && !/tv|series/i.test(m.genre || '')
    );
    const allFilms = netflixBasePool.filter(
      (m) => !m.isTv && !/tv|series/i.test(m.genre || '')
    );
    return dedupeMovies([...fromTop10, ...allFilms]).slice(0, 10);
  }, [top10Data, netflixBasePool]);

  const asianMoviesAndTv = useMemo(() => {
    const matched = netflixBasePool.filter((m) =>
      Boolean(m.anilistId) ||
      /anime|korean|squid|alice|parasite|tokyo|seoul|japan|asia|demon|one piece|naruto|all of us|glory|signal/i.test(
        `${m.title} ${m.genre} ${m.description}`
      )
    );
    return dedupeMovies([...matched, ...netflixBasePool.slice(8, 20)]).slice(0, 14);
  }, [netflixBasePool]);

  const romanticMovies = useMemo(() => {
    const matched = netflixBasePool.filter((m) =>
      /romance|romantic|love|drama|heart/i.test(`${m.genre} ${m.title} ${m.description}`)
    );
    return dedupeMovies([...matched, ...netflixBasePool.slice(12, 24)]).slice(0, 14);
  }, [netflixBasePool]);

  const southIndianCinema = useMemo(() => {
    const indian = getCachedIndianBlockbusters().length
      ? getCachedIndianBlockbusters()
      : CURATED_INDIAN_BLOCKBUSTERS;
    return dedupeMovies(indian).slice(0, 14);
  }, []);

  const tvComedies = useMemo(() => {
    const matched = netflixBasePool.filter((m) =>
      /comedy|family|animation|sitcom|fun|adventure/i.test(`${m.genre} ${m.title}`)
    );
    return dedupeMovies([...matched, ...top10Series]).slice(0, 14);
  }, [netflixBasePool, top10Series]);

  const netflixContinueWatching = useMemo(() => {
    return continueWatchingItems.filter((item) => isMovieOnPlatform(item.movie, 'netflix'));
  }, [continueWatchingItems]);

  const isHeroSaved = heroMovie ? savedIds.has(heroMovie.id) : false;

  const handleToggleHeroList = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (heroMovie) toggleSaveMovie(heroMovie);
  };

  const handleOpenSearch = () => {
    setIsSearchOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 40);
  };

  const handleResetHome = () => {
    setActiveTab('home');
    setSelectedCategory('All Categories');
    setSearchQuery('');
    setIsSearchOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const ottApps: { id: PlatformId; name: string; accent: string; logo: React.ReactNode }[] = [
    { id: 'prime', name: 'Prime Video', accent: 'from-[#00A8E1]/50 to-transparent', logo: <PrimeVideoLogo className="h-5" /> },
    { id: 'disney', name: 'JioHotstar', accent: 'from-[#E11D74]/55 to-transparent', logo: <DisneyPlusLogo className="h-5" /> },
    { id: 'appletv', name: 'Apple TV+', accent: 'from-white/40 to-transparent', logo: <AppleTvLogo className="h-5" /> },
    { id: 'max', name: 'Max', accent: 'from-[#7B2CBF]/60 to-transparent', logo: <MaxLogo className="h-5" /> },
    { id: 'hulu', name: 'Hulu', accent: 'from-[#1CE783]/50 to-transparent', logo: <HuluLogo className="h-5" /> },
    { id: 'crunchyroll', name: 'Crunchyroll', accent: 'from-[#F47521]/55 to-transparent', logo: <CrunchyrollLogo className="h-5" /> },
    { id: 'sonyliv', name: 'SonyLIV', accent: 'from-[#FF9E00]/55 to-transparent', logo: <SonyLivLogo className="h-5" /> },
    { id: 'zee5', name: 'ZEE5', accent: 'from-[#8230C6]/60 to-transparent', logo: <Zee5Logo className="h-5" /> }
  ];

  // Helper to render standard Netflix poster row (matches Screenshots 1 & 3)
  const renderPosterRow = (
    title: string,
    list: Movie[],
    badgeMode: 'mixed' | 'recent' | 'none' = 'mixed'
  ) => {
    if (!list || list.length === 0) return null;
    return (
      <section className="space-y-2.5">
        <h2 className="px-4 sm:px-8 md:px-12 text-[19px] sm:text-xl font-bold tracking-tight text-white">
          {title}
        </h2>
        <div
          className="flex items-start gap-2 sm:gap-3 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {list.map((movie, idx) => {
            const isSeriesItem = Boolean(movie.isTv) || /tv|series/i.test(movie.genre || '');
            const showNewEpisodeBadge =
              badgeMode === 'mixed' && (isSeriesItem || idx % 4 === 1);
            const showRecentlyAdded =
              badgeMode === 'recent'
                ? idx % 3 !== 2
                : badgeMode === 'mixed' && !showNewEpisodeBadge && idx % 3 !== 2;

            return (
              <div
                key={`${title}-${movie.id}-${idx}`}
                onClick={() => onSelectMovie(movie)}
                className="relative flex-none w-[112px] sm:w-[144px] md:w-[166px] aspect-[2/3] rounded-[6px] overflow-hidden bg-zinc-900 cursor-pointer group active:scale-[0.97] transition-transform"
              >
                <img
                  src={movie.thumbnail || movie.poster || movie.backdrop || FALLBACK_POSTER}
                  alt={movie.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (movie.backdrop && img.src !== movie.backdrop) {
                      img.src = movie.backdrop;
                    } else {
                      img.src = FALLBACK_POSTER;
                    }
                  }}
                />

                {/* Subtle bottom gradient for badge legibility */}
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />

                {/* Authentic Netflix Bottom-Centered Red / White Badges */}
                {showNewEpisodeBadge && (
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
                    <span className="bg-[#E50914] text-white text-[9px] sm:text-[10px] font-bold px-2 py-[2px] rounded-t-[3px] whitespace-nowrap leading-tight shadow">
                      New Episode
                    </span>
                    <span className="bg-white text-black text-[9px] sm:text-[10px] font-extrabold px-2.5 py-[2px] whitespace-nowrap leading-tight shadow">
                      Watch Now
                    </span>
                  </div>
                )}

                {showRecentlyAdded && (
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 pointer-events-none">
                    <span className="inline-block bg-[#E50914] text-white text-[9px] sm:text-[10px] font-bold px-2 py-[2.5px] rounded-t-[3px] whitespace-nowrap leading-tight shadow">
                      Recently added
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  // Helper to render iconic Netflix Top 10 Outlined Numbered Row (matches Screenshots 1 & 3)
  const renderTop10Row = (title: string, list: Movie[]) => {
    if (!list || list.length === 0) return null;
    return (
      <section className="space-y-2.5">
        <h2 className="px-4 sm:px-8 md:px-12 text-[19px] sm:text-xl font-bold tracking-tight text-white">
          {title}
        </h2>
        <div
          className="flex items-end gap-2 sm:gap-4 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {list.slice(0, 10).map((movie, idx) => {
            const rank = idx + 1;
            const isDoubleDigit = rank >= 10;

            return (
              <div
                key={`${title}-${movie.id}-${rank}`}
                onClick={() => onSelectMovie(movie)}
                className="relative flex-none flex items-end cursor-pointer group active:scale-[0.97] transition-transform"
              >
                {/* Giant Outlined Hollow Number Matching Screenshots 1 & 3 */}
                <div
                  className={`flex items-end justify-end shrink-0 z-10 pointer-events-none select-none ${
                    isDoubleDigit
                      ? 'w-[76px] sm:w-[98px] -mr-4 sm:-mr-5'
                      : 'w-[54px] sm:w-[70px] -mr-3 sm:-mr-4'
                  }`}
                >
                  <span
                    className="font-black leading-none select-none"
                    style={{
                      fontSize: isDoubleDigit
                        ? 'clamp(5.4rem, 13vw, 7.6rem)'
                        : 'clamp(6.6rem, 16vw, 8.8rem)',
                      WebkitTextStroke: '2.2px #8a8a8a',
                      color: '#000000',
                      lineHeight: '0.74',
                      letterSpacing: '-0.08em'
                    }}
                  >
                    {rank}
                  </span>
                </div>

                {/* 2:3 Poster Card with Recently added red tag */}
                <div className="relative z-20 w-[114px] sm:w-[144px] md:w-[164px] aspect-[2/3] rounded-[6px] overflow-hidden bg-zinc-900 shadow-2xl shrink-0">
                  <img
                    src={movie.thumbnail || movie.poster || movie.backdrop || FALLBACK_POSTER}
                    alt={movie.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (movie.backdrop && img.src !== movie.backdrop) {
                        img.src = movie.backdrop;
                      } else {
                        img.src = FALLBACK_POSTER;
                      }
                    }}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 pointer-events-none">
                    <span className="inline-block bg-[#E50914] text-white text-[9px] sm:text-[10px] font-bold px-2 py-[2.5px] rounded-t-[3px] whitespace-nowrap leading-tight shadow">
                      Recently added
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white pb-24 select-none relative overflow-x-clip">
      {/* Subtle Top Warm Ambient Wash Behind Hero Card (Matches Screenshot 2) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] opacity-55"
        style={{
          background:
            'radial-gradient(ellipse 90% 55% at 50% 0%, rgba(110, 62, 42, 0.55) 0%, rgba(28, 16, 12, 0.3) 55%, rgba(0, 0, 0, 0) 100%)'
        }}
      />

      {/* Sticky Authentic Netflix Top Header */}
      <header
        className={`sticky top-0 z-40 px-4 sm:px-8 md:px-12 py-3 flex items-center justify-between gap-3 transition-colors duration-200 ${
          scrolled || isSearchOpen
            ? 'bg-[#000000]/92 backdrop-blur-xl'
            : 'bg-gradient-to-b from-black/85 to-transparent'
        }`}
      >
        {/* Left: Curved Red N Icon */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleResetHome}
            className="flex items-center active:scale-95 transition-transform focus:outline-none"
            aria-label="Netflix Home"
          >
            <CurvedNetflixN className="w-7 h-8 sm:w-8 sm:h-9" />
          </button>

          {/* Desktop Quick Back Link (subtle, unobtrusive) */}
          <button
            type="button"
            onClick={onExit}
            className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-white/60 hover:text-white px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>GeminiStream</span>
          </button>
        </div>

        {/* Right: Search + Red Smiley Profile Avatar */}
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          {isSearchOpen ? (
            <div className="flex items-center h-9 px-3 bg-zinc-900/95 border border-white/25 rounded-full w-48 sm:w-72">
              <Search className="w-4 h-4 text-white/65 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shows, movies..."
                className="bg-transparent border-none focus:outline-none text-xs sm:text-sm text-white placeholder:text-white/45 ml-2 w-full min-w-0"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchOpen(false);
                }}
                className="p-0.5 text-white/60 hover:text-white"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleOpenSearch}
              className="p-1.5 text-white hover:text-white/80 active:scale-90 transition"
              aria-label="Search Netflix"
            >
              <Search className="w-6 h-6 stroke-[2.2]" />
            </button>
          )}

          {/* Classic Red Netflix Smiley Profile Button */}
          <div ref={profileRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowProfileMenu((prev) => !prev)}
              className="block active:scale-90 transition-transform focus:outline-none"
              aria-label="Profile and hub menu"
            >
              <NetflixSmileyAvatar className="w-7 h-7 sm:w-8 sm:h-8" />
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2.5 w-56 bg-[#141418]/98 backdrop-blur-2xl border border-white/15 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setSelectedCategory('My List');
                    setActiveTab('home');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-xs font-semibold text-white hover:bg-white/10 transition flex items-center gap-2.5"
                >
                  <Bookmark className="w-4 h-4 text-white/80" />
                  <span>My List ({savedIds.size})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setShowSettingsSheet(true);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-xs font-semibold text-white hover:bg-white/10 transition flex items-center gap-2.5"
                >
                  <ExternalLink className="w-4 h-4 text-white/80" />
                  <span>Switch OTT App</span>
                </button>

                <div className="my-1 border-t border-white/10" />

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    onExit();
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-xs font-bold text-[#E50914] hover:bg-[#E50914]/15 transition flex items-center gap-2.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to GeminiStream</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Search Results Overlay View */}
      {searchQuery.trim().length > 0 ? (
        <main className="px-3 sm:px-8 md:px-12 pt-4 pb-16 min-h-screen relative z-20">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
            <span className="text-xs font-semibold text-white/60">
              Results for &ldquo;{searchQuery}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setIsSearchOpen(false);
              }}
              className="text-xs font-semibold text-white hover:text-[#E50914] transition"
            >
              Clear
            </button>
          </div>

          <SearchBoxResults
            searchTerm={searchQuery}
            catalogMovies={movies}
            apiSearchResults={apiSearchResults}
            isSearchingApi={isSearchingApi}
            onSelectMovie={onSelectMovie}
            onPlay={onPlay}
            onClose={() => {
              setSearchQuery('');
              setIsSearchOpen(false);
            }}
            isDropdown={false}
            onSelectQuery={(q) => setSearchQuery(q)}
          />
        </main>
      ) : (
        <main className="relative z-10">
          {/* 3 Rounded Translucent Top Filter Pills: TV Shows | Movies | Categories */}
          <div className="px-4 sm:px-8 md:px-12 pt-1 pb-4 flex items-center justify-center sm:justify-start gap-2.5 flex-wrap">
            {(activeTab !== 'home' || selectedCategory !== 'All Categories') && (
              <button
                type="button"
                onClick={handleResetHome}
                className="w-8 h-8 rounded-full border border-white/35 bg-white/[0.08] flex items-center justify-center text-white hover:bg-white/20 transition active:scale-95"
                aria-label="Reset filters"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab((prev) => (prev === 'series' ? 'home' : 'series'))}
              className={`px-4 py-1.5 rounded-full border text-sm font-medium transition active:scale-95 ${
                activeTab === 'series'
                  ? 'bg-white text-black border-white font-semibold'
                  : 'border-white/35 bg-white/[0.06] text-white/95 hover:bg-white/[0.14]'
              }`}
            >
              TV Shows
            </button>

            <button
              type="button"
              onClick={() => setActiveTab((prev) => (prev === 'movies' ? 'home' : 'movies'))}
              className={`px-4 py-1.5 rounded-full border text-sm font-medium transition active:scale-95 ${
                activeTab === 'movies'
                  ? 'bg-white text-black border-white font-semibold'
                  : 'border-white/35 bg-white/[0.06] text-white/95 hover:bg-white/[0.14]'
              }`}
            >
              Movies
            </button>

            <button
              type="button"
              onClick={() => setShowCategoriesModal(true)}
              className={`px-4 py-1.5 rounded-full border text-sm font-medium flex items-center gap-1 transition active:scale-95 ${
                selectedCategory !== 'All Categories'
                  ? 'bg-white text-black border-white font-semibold'
                  : 'border-white/35 bg-white/[0.06] text-white/95 hover:bg-white/[0.14]'
              }`}
            >
              <span>
                {selectedCategory === 'All Categories' ? 'Categories' : selectedCategory}
              </span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Framed Featured Hero Poster Card (Exact Match to Screenshot 2) */}
          {heroMovie && (
            <section className="px-4 sm:px-8 md:px-12 mb-7">
              <div
                onClick={() => onSelectMovie(heroMovie)}
                className="relative mx-auto w-full max-w-[420px] sm:max-w-[520px] md:max-w-[640px] aspect-[2/3] sm:aspect-[4/4.4] md:aspect-[16/11] max-h-[68vh] rounded-2xl overflow-hidden border border-white/20 bg-zinc-950 shadow-[0_24px_65px_rgba(0,0,0,0.92)] cursor-pointer group"
              >
                <img
                  src={heroMovie.thumbnail || heroMovie.poster || heroMovie.backdrop || FALLBACK_POSTER}
                  alt={heroMovie.title}
                  loading="eager"
                  fetchPriority="high"
                  className="w-full h-full object-cover object-top sm:object-center group-hover:scale-[1.02] transition-transform duration-500"
                />

                {/* Smooth Dark Vignette Fade at Bottom */}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-[#050507] via-black/75 to-transparent pointer-events-none" />

                {/* Bottom Overlay Inside Framed Card */}
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex flex-col items-center text-center">
                  {/* Prominent Movie Title */}
                  <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight uppercase text-white leading-[1.02] drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)] line-clamp-2 max-w-lg">
                    {heroMovie.title}
                  </h1>

                  {/* Signature Aqua/Cyan Multi-Language Subtitle Line */}
                  <p className="mt-2.5 text-sm sm:text-base font-bold text-[#2ee6f2] tracking-tight drop-shadow">
                    Watch in Hindi, English, Tamil
                  </p>

                  {/* Genres Separated by Small Red Dots (#E50914) */}
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-sm font-medium text-white/90">
                    {getHeroGenreTags(heroMovie).map((tag, idx, arr) => (
                      <React.Fragment key={tag}>
                        <span>{tag}</span>
                        {idx < arr.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="inline-block w-1.5 h-1.5 rounded-full bg-[#E50914]"
                          />
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  {/* Equal-Width Side-by-Side [▶ Play] and [+ My List] Buttons */}
                  <div className="mt-4 w-full grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(heroMovie);
                      }}
                      className="h-11 sm:h-12 rounded-[6px] bg-white hover:bg-zinc-200 text-black font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition"
                    >
                      <Play className="w-4.5 h-4.5 fill-black text-black" />
                      <span>Play</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleHeroList}
                      className="h-11 sm:h-12 rounded-[6px] bg-[#2a2a2e]/90 hover:bg-[#38383d] backdrop-blur-md text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition"
                    >
                      {isHeroSaved ? (
                        <Check className="w-4.5 h-4.5 text-white" />
                      ) : (
                        <Plus className="w-5 h-5 text-white" />
                      )}
                      <span>My List</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* More OTT Apps Section Directly Under Featured Card (Matches Screenshot 2) */}
          <section className="mb-8">
            <h2 className="px-4 sm:px-8 md:px-12 text-[19px] sm:text-xl font-bold tracking-tight text-white mb-3">
              More OTT Apps
            </h2>
            <div
              className="flex items-center gap-3 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {ottApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onSelectPlatform(app.id)}
                  className="relative flex-none w-28 sm:w-36 h-16 sm:h-20 rounded-xl bg-[#111116] border border-white/15 hover:border-white/35 overflow-hidden flex items-center justify-center transition active:scale-95 group"
                  title={`Open ${app.name}`}
                >
                  <div
                    className={`absolute inset-x-0 top-0 h-8 bg-gradient-to-b ${app.accent} opacity-75 pointer-events-none`}
                  />
                  <div className="relative z-10 scale-90 group-hover:scale-100 transition-transform">
                    {app.logo}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* If Filtered by Category or Tab (Non-Home View), Show Filtered Grid + Matching Rows */}
          {selectedCategory !== 'All Categories' ? (
            <section className="px-4 sm:px-8 md:px-12 mb-10 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-white">{selectedCategory}</h2>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All Categories')}
                  className="text-xs font-semibold text-white/60 hover:text-white"
                >
                  Show All
                </button>
              </div>
              {activePool.length === 0 ? (
                <div className="py-12 text-center text-sm text-white/55">
                  No titles saved in {selectedCategory} yet.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
                  {activePool.map((movie) => (
                    <div
                      key={movie.id}
                      onClick={() => onSelectMovie(movie)}
                      className="relative aspect-[2/3] rounded-[6px] overflow-hidden bg-zinc-900 cursor-pointer group active:scale-[0.97] transition-transform"
                    >
                      <img
                        src={movie.thumbnail || movie.poster || movie.backdrop || FALLBACK_POSTER}
                        alt={movie.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
            /* Main Netflix Rows Matching Screenshots 1 & 3 */
            <div className="space-y-7 sm:space-y-9">
              {netflixContinueWatching.length > 0 && (
                <ContinueWatchingRow
                  userName="You"
                  items={netflixContinueWatching}
                  onPlay={(movie, season, episode) =>
                    onPlay({
                      ...movie,
                      initialSeason: season ?? movie.initialSeason,
                      initialEpisode: episode ?? movie.initialEpisode
                    })
                  }
                  onSelectMovie={onSelectMovie}
                  onRemove={(id) => removeContinueWatching(id)}
                />
              )}

              {renderPosterRow('New on Netflix', newOnNetflix, 'mixed')}

              {activeTab !== 'movies' &&
                renderTop10Row('Top 10 Series in Netflix Today', top10Series)}

              {renderPosterRow('Asian Movies & TV', asianMoviesAndTv, 'mixed')}

              {activeTab !== 'series' &&
                renderPosterRow('Romantic Movies', romanticMovies, 'recent')}

              {activeTab !== 'series' &&
                renderTop10Row('Top 10 Movies in Netflix Today', top10Movies)}

              {activeTab !== 'series' &&
                renderPosterRow('South Indian Cinema', southIndianCinema, 'none')}

              {renderPosterRow('TV Comedies', tvComedies, 'mixed')}
            </div>
          )}
        </main>
      )}

      {/* Fixed Bottom Navigation Bar Portaled to Body (Never affected by scroll or transforms) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <nav
            aria-label="Netflix navigation"
            className="fixed bottom-0 left-0 right-0 z-[70] min-h-16 bg-[#0a0b10]/96 backdrop-blur-xl border-t border-white/10"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="max-w-xl mx-auto h-16 grid grid-cols-5 items-center px-1">
              <button
                type="button"
                onClick={handleResetHome}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  activeTab === 'home' && selectedCategory === 'All Categories'
                    ? 'text-white'
                    : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Home
                  className={`w-5 h-5 ${
                    activeTab === 'home' && selectedCategory === 'All Categories'
                      ? 'fill-white text-white'
                      : ''
                  }`}
                />
                <span className="text-[11px] font-medium leading-none">Home</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All Categories');
                  setActiveTab('series');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  activeTab === 'series' ? 'text-white' : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Tv className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none">Series</span>
              </button>

              {/* Center Prominent Curved Red N Button */}
              <button
                type="button"
                onClick={handleResetHome}
                className="flex items-center justify-center h-full active:scale-90 transition-transform"
                aria-label="Netflix Center Home"
              >
                <CurvedNetflixN className="w-9 h-10" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All Categories');
                  setActiveTab('movies');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  activeTab === 'movies' ? 'text-white' : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Clapperboard className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none">Movies</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettingsSheet(true)}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  showSettingsSheet ? 'text-white' : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Moon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none">Setting</span>
              </button>
            </div>
          </nav>,
          document.body
        )}

      {/* Full-Screen Netflix Categories Modal */}
      {showCategoriesModal && (
        <div className="fixed inset-0 z-[80] bg-black/92 backdrop-blur-xl flex flex-col items-center justify-center p-6 animate-in fade-in">
          <div className="w-full max-w-sm max-h-[75vh] overflow-y-auto no-scrollbar space-y-5 text-center py-6">
            {NETFLIX_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setShowCategoriesModal(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`block w-full text-lg sm:text-xl transition ${
                    active
                      ? 'text-white font-bold scale-105'
                      : 'text-white/60 hover:text-white font-medium'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowCategoriesModal(false)}
            className="mt-6 w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-2xl active:scale-95 transition"
            aria-label="Close categories"
          >
            <X className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* Netflix Settings & Hub Switcher Bottom Sheet */}
      {showSettingsSheet && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowSettingsSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-[#121218] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-2xl p-5 pb-8 sm:pb-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <CurvedNetflixN className="w-6 h-7" />
                <span className="text-base font-bold text-white">Netflix Hub Settings</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(false)}
                className="p-1.5 rounded-full bg-white/10 text-white/80 hover:text-white"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowSettingsSheet(false);
                  setSelectedCategory('My List');
                  setActiveTab('home');
                }}
                className="w-full px-4 py-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-left text-sm font-semibold text-white flex items-center justify-between transition"
              >
                <span className="flex items-center gap-2.5">
                  <Bookmark className="w-4 h-4 text-white/80" />
                  <span>My Saved List</span>
                </span>
                <span className="text-xs text-white/50">{savedIds.size} titles</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowSettingsSheet(false);
                  onExit();
                }}
                className="w-full px-4 py-3 rounded-xl bg-[#E50914] hover:bg-[#c80811] text-left text-sm font-bold text-white flex items-center justify-between transition"
              >
                <span className="flex items-center gap-2.5">
                  <ArrowLeft className="w-4 h-4" />
                  <span>Return to GeminiStream Home</span>
                </span>
              </button>
            </div>

            <div className="pt-2">
              <p className="text-xs font-semibold text-white/50 mb-2.5">Switch OTT Platform</p>
              <div className="grid grid-cols-3 gap-2">
                {ottApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setShowSettingsSheet(false);
                      onSelectPlatform(app.id);
                    }}
                    className="h-12 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center px-2 transition"
                  >
                    <div className="scale-75">{app.logo}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
};

export default NetflixReplica;
