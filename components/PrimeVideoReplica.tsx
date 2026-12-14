import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Plus,
  Check,
  Info,
  Search,
  Cast,
  Home,
  Store,
  Tv,
  Download,
  X,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Bookmark,
  ExternalLink
} from 'lucide-react';
import { Movie, ContinueWatchingItem } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import {
  getPlatformTop10,
  initTop10AutoRefresh,
  PRIME_FLIXPATROL_SNAPSHOT,
  Top10PlatformData
} from '../services/top10Service.ts';
import {
  getContinueWatchingList,
  removeContinueWatching,
  subscribeToContinueWatching
} from '../services/continueWatchingService.ts';
import { toggleSaveMovie, getSavedMovieIdSet } from '../services/userLibraryService.ts';
import {
  searchWatchmode,
  WatchmodeSearchResult,
  fetchTmdbFullMovieDetails,
  TmdbFullMovieDetails,
  fetchSeasonEpisodes,
  TvEpisode,
  getUniqueEpisodeThumbnail
} from '../services/watchmodeService.ts';
import { isTvOrSeries } from '../services/streamService.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';
import {
  NetflixLogo,
  DisneyPlusLogo,
  AppleTvLogo,
  MaxLogo,
  HuluLogo,
  CrunchyrollLogo,
  SonyLivLogo,
  Zee5Logo
} from './PlatformLogos.tsx';

interface PrimeVideoReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

type PrimeTopFilter = 'All' | 'Movies' | 'Series';
type PrimeBottomTab = 'home' | 'store' | 'livetv' | 'watchlist' | 'search';

const FALLBACK_BACKDROP =
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?q=80&w=1280&auto=format&fit=crop';

const RELEVANT_CHIPS = [
  'Action',
  'Recent releases',
  'Top Rated',
  'Anime',
  'Sci-Fi',
  'Crime',
  'Trendy',
  'Recommended',
  'Surprise me'
];

const GENRE_CARDS = [
  {
    name: 'Action and adventures',
    match: /action|adventure|hero|boys|reacher|war/i,
    img: 'https://images.unsplash.com/photo-1509347528160-9a9e33742cdb?q=80&w=700&auto=format&fit=crop',
    tint: 'from-emerald-950/75 via-emerald-900/45 to-black/75'
  },
  {
    name: 'Comedy',
    match: /comedy|funny|family|sitcom/i,
    img: 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=700&auto=format&fit=crop',
    tint: 'from-fuchsia-950/70 via-pink-900/45 to-black/75'
  },
  {
    name: 'Documentary film',
    match: /documentary|history|biography|true/i,
    img: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=700&auto=format&fit=crop',
    tint: 'from-sky-950/75 via-blue-900/45 to-black/75'
  },
  {
    name: 'Drama',
    match: /drama|biopic|family/i,
    img: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?q=80&w=700&auto=format&fit=crop',
    tint: 'from-amber-950/75 via-yellow-900/45 to-black/75'
  },
  {
    name: 'Fantasy',
    match: /fantasy|magic|rings|lord|dragon|myth/i,
    img: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=700&auto=format&fit=crop',
    tint: 'from-indigo-950/80 via-purple-900/45 to-black/75'
  },
  {
    name: 'Horror',
    match: /horror|scary|monster|zombie|dark/i,
    img: 'https://images.unsplash.com/photo-1505635552518-3448ff116af3?q=80&w=700&auto=format&fit=crop',
    tint: 'from-zinc-950/85 via-zinc-900/60 to-black/85'
  },
  {
    name: 'Mystery and suspense',
    match: /mystery|thriller|crime|suspense|noir/i,
    img: 'https://images.unsplash.com/photo-1478720568477-152d9b164e26?q=80&w=700&auto=format&fit=crop',
    tint: 'from-red-950/80 via-stone-900/50 to-black/80'
  },
  {
    name: 'Romance',
    match: /romance|romantic|love/i,
    img: 'https://images.unsplash.com/photo-1518676590629-3dcbd9c5a5c9?q=80&w=700&auto=format&fit=crop',
    tint: 'from-rose-950/80 via-red-900/50 to-black/75'
  },
  {
    name: 'Science fiction',
    match: /sci-fi|science|space|alien|fallout|future|cosmic|dune/i,
    img: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?q=80&w=700&auto=format&fit=crop',
    tint: 'from-teal-950/80 via-cyan-900/45 to-black/75'
  },
  {
    name: 'Kids',
    match: /animation|anime|family|kids/i,
    img: 'https://images.unsplash.com/photo-1513106580091-1d82408b8cd6?q=80&w=700&auto=format&fit=crop',
    tint: 'from-cyan-950/75 via-sky-800/45 to-black/75'
  }
];

// Clean crisp white Prime Video wordmark with signature smile curve
const PrimeWordmarkWhite: React.FC<{ className?: string }> = ({ className = 'h-7' }) => (
  <svg viewBox="0 0 180 54" className={`${className} w-auto`} fill="none" xmlns="http://www.w3.org/2000/svg">
    <text
      x="2"
      y="28"
      fill="#FFFFFF"
      fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
      fontSize="26"
      fontWeight="700"
      letterSpacing="-0.5"
    >
      prime video
    </text>
    <path
      d="M44 37C66 47.5 102 47.5 126 36.5"
      stroke="#FFFFFF"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M119 33.8L128 35.8L123.5 43.2"
      stroke="#FFFFFF"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// Prime Blue Circular Checkmark Badge (Included with Prime)
const PrimeCheckBadge: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'sm' }) => (
  <span
    className={`inline-flex items-center justify-center rounded-full bg-[#1a98ff] text-white shrink-0 ${
      size === 'md' ? 'w-6 h-6' : 'w-4 h-4'
    }`}
  >
    <Check className={size === 'md' ? 'w-3.5 h-3.5 stroke-[3]' : 'w-2.5 h-2.5 stroke-[3]'} />
  </span>
);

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

export const PrimeVideoReplica: React.FC<PrimeVideoReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie
}) => {
  const [topFilter, setTopFilter] = useState<PrimeTopFilter>('All');
  const [bottomTab, setBottomTab] = useState<PrimeBottomTab>('home');
  const [heroIndex, setHeroIndex] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => getSavedMovieIdSet());
  const [top10Data, setTop10Data] = useState<Top10PlatformData | null>(null);
  const [continueWatchingItems, setContinueWatchingItems] = useState<ContinueWatchingItem[]>(() =>
    getContinueWatchingList()
  );

  // Prime in-app Details view (matches Moonfall screen in mockup!)
  const [primeDetailMovie, setPrimeDetailMovie] = useState<Movie | null>(null);
  const [detailTab, setDetailTab] = useState<'episodes' | 'related' | 'info'>('related');
  const [detailTmdbInfo, setDetailTmdbInfo] = useState<TmdbFullMovieDetails | null>(null);
  const [detailSeason, setDetailSeason] = useState<number>(1);
  const [detailEpisodes, setDetailEpisodes] = useState<TvEpisode[]>([]);
  const [isLoadingDetailEpisodes, setIsLoadingDetailEpisodes] = useState(false);

  // Search & Genres discovery screen (matches right column of mockup!)
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGenreFilter, setActiveGenreFilter] = useState<string | null>(null);
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const [showHubModal, setShowHubModal] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const searchSeqRef = useRef(0);
  const touchStartX = useRef<number | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncSaved = () => setSavedIds(getSavedMovieIdSet());
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, []);

  useEffect(() => {
    let active = true;
    getPlatformTop10('prime').then((data) => {
      if (active) setTop10Data(data);
    });
    const cleanup = initTop10AutoRefresh((platform, data) => {
      if (active && platform === 'prime' && data.movies.length > 0) {
        setTop10Data(data);
      }
    });
    return () => {
      active = false;
      cleanup();
    };
  }, []);

  useEffect(() => {
    return subscribeToContinueWatching((items) => setContinueWatchingItems(items));
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false);
        setShowHubModal(false);
        if (primeDetailMovie) setPrimeDetailMovie(null);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [primeDetailMovie]);

  // Real-time search when user types in Prime Search screen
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

  // Build rich Prime Video pool
  const primePool = useMemo(() => {
    const verifiedPrime = movies.filter((m) => isMovieOnPlatform(m, 'prime'));
    const top10List =
      top10Data && top10Data.movies.length > 0 ? top10Data.movies : PRIME_FLIXPATROL_SNAPSHOT;
    return dedupeMovies([...top10List, ...verifiedPrime, ...movies.slice(0, 36)]);
  }, [movies, top10Data]);

  const filteredPool = useMemo(() => {
    if (topFilter === 'Movies') {
      return primePool.filter((m) => !m.isTv && !/tv|series|show/i.test(m.genre || ''));
    }
    if (topFilter === 'Series') {
      return primePool.filter((m) => Boolean(m.isTv) || /tv|series|show/i.test(m.genre || ''));
    }
    return primePool;
  }, [primePool, topFilter]);

  // Hero Carousel Playlist (8 featured items matching the blue dot bar in mockup)
  const heroPlaylist = useMemo(() => {
    const withBackdrops = filteredPool.filter((m) => m.backdrop || m.thumbnail);
    const list = (withBackdrops.length > 0 ? withBackdrops : primePool).slice(0, 8);
    return list;
  }, [filteredPool, primePool]);

  const activeHero = heroPlaylist[heroIndex % Math.max(1, heroPlaylist.length)] || primePool[0];

  // Auto-advance hero every 8 seconds on home view
  useEffect(() => {
    if (bottomTab !== 'home' || primeDetailMovie || heroPlaylist.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroPlaylist.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [bottomTab, primeDetailMovie, heroPlaylist.length]);

  const primeContinueWatching = useMemo(() => {
    const matched = continueWatchingItems.filter((item) => isMovieOnPlatform(item.movie, 'prime'));
    return matched.length > 0 ? matched : continueWatchingItems.slice(0, 6);
  }, [continueWatchingItems]);

  const top10Prime = useMemo(() => {
    const list =
      top10Data && top10Data.movies.length > 0 ? top10Data.movies : PRIME_FLIXPATROL_SNAPSHOT;
    return dedupeMovies([...list, ...primePool]).slice(0, 10);
  }, [top10Data, primePool]);

  const mostViewedPrime = useMemo(() => {
    return [...filteredPool].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 14);
  }, [filteredPool]);

  const amazonOriginals = useMemo(() => {
    const series = filteredPool.filter(
      (m) => Boolean(m.isTv) || /boys|reacher|fallout|rings|invincible|series|drama/i.test(`${m.title} ${m.genre}`)
    );
    return dedupeMovies([...series, ...filteredPool.slice(4, 16)]).slice(0, 14);
  }, [filteredPool]);

  const actionSciFi = useMemo(() => {
    const list = filteredPool.filter((m) =>
      /action|sci-fi|adventure|thriller|space|cosmic/i.test(`${m.genre} ${m.title}`)
    );
    return dedupeMovies([...list, ...filteredPool.slice(8, 20)]).slice(0, 14);
  }, [filteredPool]);

  const topRatedPrime = useMemo(() => {
    return [...filteredPool]
      .sort((a, b) => (b.userRating || 0) - (a.userRating || 0))
      .slice(0, 14);
  }, [filteredPool]);

  const watchlistMovies = useMemo(() => {
    return dedupeMovies([...primePool, ...movies]).filter((m) => savedIds.has(m.id));
  }, [primePool, movies, savedIds]);

  const relatedMovies = useMemo(() => {
    if (!primeDetailMovie) return [];
    const primaryGenre = (primeDetailMovie.genre || '').split(/[,/|]+/)[0]?.trim().toLowerCase();
    const matched = primePool.filter(
      (m) =>
        m.id !== primeDetailMovie.id &&
        primaryGenre &&
        (m.genre || '').toLowerCase().includes(primaryGenre)
    );
    return dedupeMovies([...matched, ...primePool.filter((m) => m.id !== primeDetailMovie.id)]).slice(
      0,
      12
    );
  }, [primeDetailMovie, primePool]);

  const detailIsTv = useMemo(
    () => (primeDetailMovie ? isTvOrSeries(primeDetailMovie) || !!primeDetailMovie.isTv : false),
    [primeDetailMovie]
  );

  // Fetch TMDb full details (seasons list) when primeDetailMovie opens
  useEffect(() => {
    if (!primeDetailMovie) {
      setDetailTmdbInfo(null);
      setDetailEpisodes([]);
      return;
    }
    let active = true;
    setDetailTmdbInfo(null);
    fetchTmdbFullMovieDetails({ ...primeDetailMovie, isTv: detailIsTv })
      .then((info) => {
        if (active && info) setDetailTmdbInfo(info);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [primeDetailMovie?.id, detailIsTv]);

  const detailSeasonsList = useMemo(() => {
    if (!detailIsTv) return [];
    if (detailTmdbInfo?.seasons && detailTmdbInfo.seasons.length > 0) {
      return detailTmdbInfo.seasons.map((s) => ({
        number: s.season_number,
        name: s.name || `Season ${s.season_number}`,
        episodeCount: s.episode_count
      }));
    }
    const fallbackCount = Math.max(detailSeason, 4);
    return Array.from({ length: fallbackCount }, (_, idx) => ({
      number: idx + 1,
      name: `Season ${idx + 1}`,
      episodeCount: 8
    }));
  }, [detailIsTv, detailTmdbInfo?.seasons, detailSeason]);

  // Fetch episodes for the active season in Prime detail view
  useEffect(() => {
    if (!primeDetailMovie || !detailIsTv) {
      setDetailEpisodes([]);
      return;
    }
    let active = true;
    setIsLoadingDetailEpisodes(true);
    fetchSeasonEpisodes({ ...primeDetailMovie, isTv: true }, detailSeason)
      .then((eps) => {
        if (!active) return;
        if (eps.length > 0) {
          setDetailEpisodes(eps);
        } else {
          setDetailEpisodes(
            Array.from({ length: 8 }, (_, i) => ({
              number: i + 1,
              title: `Episode ${i + 1}`,
              duration: `${45 + ((i * 3) % 15)}m`,
              overview: `Season ${detailSeason}, Episode ${i + 1} of ${primeDetailMovie.title}.`,
              thumbnail: getUniqueEpisodeThumbnail(primeDetailMovie.title, detailSeason, i + 1)
            }))
          );
        }
        setIsLoadingDetailEpisodes(false);
      })
      .catch(() => {
        if (active) setIsLoadingDetailEpisodes(false);
      });
    return () => {
      active = false;
    };
  }, [primeDetailMovie?.id, primeDetailMovie?.title, detailIsTv, detailSeason]);

  const openPrimeDetails = (movie: Movie) => {
    const isSeries = isTvOrSeries(movie) || !!movie.isTv;
    setPrimeDetailMovie(movie);
    setDetailSeason(movie.initialSeason || 1);
    setDetailTab(isSeries ? 'episodes' : 'related');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleWatchlist = (movie: Movie, e?: React.MouseEvent) => {
    e?.stopPropagation();
    toggleSaveMovie(movie);
  };

  const handleHeroTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleHeroTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || heroPlaylist.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 40) {
      if (delta < 0) setHeroIndex((prev) => (prev + 1) % heroPlaylist.length);
      else setHeroIndex((prev) => (prev - 1 + heroPlaylist.length) % heroPlaylist.length);
    }
  };

  const handleRelevantChipClick = (chip: string) => {
    if (chip === 'Surprise me') {
      const rand = primePool[Math.floor(Math.random() * primePool.length)];
      if (rand) openPrimeDetails(rand);
      return;
    }
    setActiveGenreFilter(null);
    setSearchQuery(chip === 'Recent releases' ? '2024' : chip === 'Top Rated' ? 'action' : chip);
  };

  const genreFilteredMovies = useMemo(() => {
    if (!activeGenreFilter) return [];
    const card = GENRE_CARDS.find((g) => g.name === activeGenreFilter);
    if (!card) return [];
    const matched = dedupeMovies([...primePool, ...movies]).filter((m) =>
      card.match.test(`${m.genre} ${m.title} ${m.description}`)
    );
    return matched.length > 0 ? matched.slice(0, 24) : primePool.slice(0, 18);
  }, [activeGenreFilter, primePool, movies]);

  const otherOttHubs: { id: PlatformId; name: string; logo: React.ReactNode }[] = [
    { id: 'netflix', name: 'Netflix', logo: <NetflixLogo className="h-4" /> },
    { id: 'disney', name: 'JioHotstar', logo: <DisneyPlusLogo className="h-4" /> },
    { id: 'appletv', name: 'Apple TV+', logo: <AppleTvLogo className="h-4" /> },
    { id: 'max', name: 'Max', logo: <MaxLogo className="h-4" /> },
    { id: 'hulu', name: 'Hulu', logo: <HuluLogo className="h-4" /> },
    { id: 'crunchyroll', name: 'Crunchyroll', logo: <CrunchyrollLogo className="h-4" /> },
    { id: 'sonyliv', name: 'SonyLIV', logo: <SonyLivLogo className="h-4" /> },
    { id: 'zee5', name: 'ZEE5', logo: <Zee5Logo className="h-4" /> }
  ];

  // Reusable 16:9 Prime Video Landscape Card Row (Exact match to mockup!)
  const renderPrimeLandscapeRow = (
    title: string,
    list: Movie[],
    options?: { showPrimeBadge?: boolean; showRanks?: boolean }
  ) => {
    if (!list || list.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="px-4 sm:px-8 md:px-12 flex items-center gap-2">
          {options?.showPrimeBadge && <PrimeCheckBadge size="md" />}
          <h2 className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-white">
            {title}
          </h2>
        </div>

        <div
          className="flex items-start gap-3 sm:gap-4 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {list.map((movie, idx) => {
            const saved = savedIds.has(movie.id);
            return (
              <div
                key={`${title}-${movie.id}-${idx}`}
                onClick={() => openPrimeDetails(movie)}
                className="relative flex-none w-[212px] sm:w-[252px] md:w-[276px] aspect-video rounded-xl overflow-hidden bg-[#0e1726] ring-1 ring-white/10 hover:ring-[#1a98ff]/60 cursor-pointer group transition-all duration-300 shadow-[0_10px_28px_rgba(0,0,0,0.6)]"
              >
                <img
                  src={movie.backdrop || movie.thumbnail || movie.poster || FALLBACK_BACKDROP}
                  alt={movie.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (movie.thumbnail && img.src !== movie.thumbnail) {
                      img.src = movie.thumbnail;
                    } else {
                      img.src = FALLBACK_BACKDROP;
                    }
                  }}
                />

                {/* Smooth dark vignette */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#060912]/90 via-black/20 to-transparent pointer-events-none" />

                {/* Optional Rank Badge for Top 10 */}
                {options?.showRanks && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#060912]/80 backdrop-blur-md border border-white/15 text-[11px] font-extrabold text-[#1a98ff]">
                    #{idx + 1}
                  </span>
                )}

                {/* Bottom Overlay: White Play Icon + Watchlist Plus + Title (Exact match to mockup!) */}
                <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-end justify-between gap-2">
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(movie);
                      }}
                      className="w-7 h-7 rounded-full bg-white hover:bg-[#1a98ff] hover:text-white text-[#060912] flex items-center justify-center shadow-lg active:scale-90 transition"
                      aria-label={`Play ${movie.title}`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleToggleWatchlist(movie, e)}
                      className={`w-7 h-7 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition ${
                        saved
                          ? 'bg-[#1a98ff] border-[#1a98ff] text-white'
                          : 'bg-black/45 border-white/25 text-white hover:bg-white/20'
                      }`}
                      aria-label={saved ? 'Remove from Watchlist' : 'Add to Watchlist'}
                    >
                      {saved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <p className="text-xs font-bold text-white/95 truncate text-right drop-shadow">
                    {movie.title}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-[#060912] text-white pb-24 select-none relative overflow-x-clip">
      {/* Sticky Prime Video Top Header Bar */}
      <header
        className={`sticky top-0 z-40 px-4 sm:px-8 md:px-12 py-3.5 flex items-center justify-between gap-3 transition-colors duration-200 ${
          scrolled || bottomTab === 'search' || primeDetailMovie
            ? 'bg-[#060912]/94 backdrop-blur-xl border-b border-white/[0.06]'
            : 'bg-gradient-to-b from-[#060912]/90 via-[#060912]/50 to-transparent'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {primeDetailMovie && (
            <button
              type="button"
              onClick={() => setPrimeDetailMovie(null)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition active:scale-90 shrink-0"
              aria-label="Back to Prime Video"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setPrimeDetailMovie(null);
              setBottomTab('home');
              setTopFilter('All');
              setActiveGenreFilter(null);
              setSearchQuery('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="focus:outline-none active:scale-95 transition-transform shrink-0"
            aria-label="Prime Video Home"
          >
            <PrimeWordmarkWhite className="h-6 sm:h-7" />
          </button>

          <button
            type="button"
            onClick={onExit}
            className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-white/60 hover:text-white px-3 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 transition ml-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>GeminiStream</span>
          </button>
        </div>

        {/* Right Controls: Search + Cast/Switch Hub + Circular Avatar */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPrimeDetailMovie(null);
              setBottomTab((prev) => (prev === 'search' ? 'home' : 'search'));
            }}
            className={`p-1.5 rounded-full transition active:scale-90 ${
              bottomTab === 'search'
                ? 'text-[#1a98ff] bg-[#1a98ff]/15'
                : 'text-white/90 hover:text-white hover:bg-white/10'
            }`}
            aria-label="Search Prime Video"
          >
            <Search className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowHubModal(true)}
            className="p-1.5 rounded-full text-white/90 hover:text-white hover:bg-white/10 transition active:scale-90"
            aria-label="Switch OTT Hub"
            title="Switch OTT Platform"
          >
            <Cast className="w-5 h-5" />
          </button>

          {/* Circular Profile Avatar */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setShowProfileMenu((prev) => !prev)}
              className="w-8 h-8 rounded-full overflow-hidden border border-white/25 hover:border-[#1a98ff] transition active:scale-95 bg-gradient-to-br from-[#1a98ff] to-indigo-700 flex items-center justify-center text-xs font-bold text-white"
              aria-label="Prime profile menu"
            >
              P
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2.5 w-56 bg-[#0e1726]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl p-1.5 z-50 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setPrimeDetailMovie(null);
                    setBottomTab('watchlist');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-white hover:bg-white/10 transition flex items-center gap-2.5"
                >
                  <Bookmark className="w-4 h-4 text-[#1a98ff]" />
                  <span>Watchlist ({watchlistMovies.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setShowHubModal(true);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-white hover:bg-white/10 transition flex items-center gap-2.5"
                >
                  <ExternalLink className="w-4 h-4 text-white/75" />
                  <span>Switch OTT Platform</span>
                </button>

                <div className="my-1 border-t border-white/10" />

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    onExit();
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold text-[#1a98ff] hover:bg-[#1a98ff]/15 transition flex items-center gap-2.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to GeminiStream</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 1. PRIME VIDEO TITLE DETAILS VIEW (Matches Moonfall screen in mockup!) */}
      {primeDetailMovie ? (
        <main className="relative z-10 max-w-4xl mx-auto pb-12">
          {/* Top Atmospheric Backdrop */}
          <div className="relative w-full h-56 sm:h-80 md:h-96 overflow-hidden">
            <img
              src={
                primeDetailMovie.backdrop ||
                primeDetailMovie.thumbnail ||
                primeDetailMovie.poster ||
                FALLBACK_BACKDROP
              }
              alt={primeDetailMovie.title}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060912] via-[#060912]/45 to-transparent" />
          </div>

          {/* Details Content Block */}
          <div className="px-4 sm:px-8 -mt-10 relative z-20 space-y-4">
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
                  {primeDetailMovie.title}
                </h1>
                <span className="text-xs sm:text-sm font-medium text-white/50">
                  #{Math.max(1, (primePool.findIndex((m) => m.id === primeDetailMovie.id) % 10) + 1)} on Top
                </span>
              </div>

              <div className="mt-1.5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white/90">
                <PrimeCheckBadge size="sm" />
                <span>Included with Prime</span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-white/75 leading-relaxed max-w-2xl">
              {primeDetailMovie.description ||
                'Stream in stunning Ultra HD with multi-language audio and seamless direct servers.'}
            </p>

            {/* Signature 4-Column Dark Navy Spec Card (Exact match to Moonfall screen!) */}
            <div className="grid grid-cols-4 gap-2 bg-[#0e1726] border border-white/[0.08] rounded-xl px-3 py-3.5 text-center">
              <div>
                <p className="text-[10px] text-white/45 font-medium">Qualification</p>
                <p className="text-xs sm:text-sm font-bold text-white mt-0.5">
                  IMDb {typeof primeDetailMovie.userRating === 'number' ? primeDetailMovie.userRating.toFixed(1) : '8.2'}
                </p>
              </div>
              <div className="border-l border-white/[0.08]">
                <p className="text-[10px] text-white/45 font-medium">Release year</p>
                <p className="text-xs sm:text-sm font-bold text-white mt-0.5">
                  {primeDetailMovie.year || '2024'}
                </p>
              </div>
              <div className="border-l border-white/[0.08]">
                <p className="text-[10px] text-white/45 font-medium">{detailIsTv ? 'Seasons' : 'Duration'}</p>
                <p className="text-xs sm:text-sm font-bold text-white mt-0.5">
                  {detailIsTv
                    ? `${detailSeasonsList.length} ${detailSeasonsList.length === 1 ? 'Season' : 'Seasons'}`
                    : detailTmdbInfo?.runtimeFormatted || '128 min'}
                </p>
              </div>
              <div className="border-l border-white/[0.08]">
                <p className="text-[10px] text-white/45 font-medium">Languages</p>
                <div className="flex items-center justify-center gap-2.5 mt-0.5 text-xs font-bold text-white">
                  <span>7</span>
                  <span className="text-white/30">·</span>
                  <span>2</span>
                </div>
              </div>
            </div>

            {/* Genre + Technical Badges (X-RAY, HDR, UHD, Rating, CC) */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-white/75">
                {primeDetailMovie.genre || 'Action · Adventure'}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {['X-RAY', 'HDR', 'UHD', primeDetailMovie.rating || '13+', 'CC'].map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded bg-white/[0.1] border border-white/15 text-[10px] font-bold text-white/90 tracking-wide"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Signature Side-by-Side Buttons: Prime Blue Play + Slate Watchlist / Servers */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  onPlay(
                    detailIsTv
                      ? {
                          ...primeDetailMovie,
                          isTv: true,
                          initialSeason: detailSeason,
                          initialEpisode: 1
                        }
                      : primeDetailMovie
                  )
                }
                className="h-11 sm:px-10 rounded-lg bg-[#1a98ff] hover:bg-[#36a6ff] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(26,152,255,0.35)] active:scale-[0.98] transition"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{detailIsTv ? `Play S${detailSeason} E1` : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => handleToggleWatchlist(primeDetailMovie, e)}
                className="h-11 sm:px-8 rounded-lg bg-[#242e40] hover:bg-[#2f3b52] text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
              >
                {savedIds.has(primeDetailMovie.id) ? (
                  <>
                    <Check className="w-4 h-4 text-[#1a98ff]" />
                    <span>In Watchlist</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Watchlist</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  onSelectMovie(
                    detailIsTv
                      ? { ...primeDetailMovie, isTv: true, initialSeason: detailSeason }
                      : primeDetailMovie
                  )
                }
                className="col-span-2 sm:col-span-1 h-10 sm:h-11 sm:px-5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/85 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Servers & Info</span>
              </button>
            </div>

            {/* Episodes / Related / More Information Tabs */}
            <div className="pt-3">
              <div className="flex items-center gap-2 mb-4 overflow-x-auto no-scrollbar">
                {detailIsTv && (
                  <button
                    type="button"
                    onClick={() => setDetailTab('episodes')}
                    className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                      detailTab === 'episodes'
                        ? 'bg-[#121e33] text-white border border-[#1a98ff]/40'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    Episodes
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailTab('related')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                    detailTab === 'related'
                      ? 'bg-[#121e33] text-white border border-white/10'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  Related
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('info')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                    detailTab === 'info'
                      ? 'bg-[#121e33] text-white border border-white/10'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  More information
                </button>
              </div>

              {detailTab === 'episodes' && detailIsTv ? (
                <div className="space-y-4">
                  {/* Prime Video Season Selector Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative">
                      <select
                        aria-label="Select Season"
                        value={detailSeason}
                        onChange={(e) => setDetailSeason(Number(e.target.value))}
                        className="appearance-none bg-[#0e1726] hover:bg-[#15233a] text-white text-xs sm:text-sm font-bold pl-3.5 pr-9 py-2 rounded-lg border border-[#1a98ff]/45 focus:outline-none focus:border-[#1a98ff] cursor-pointer transition shadow-md"
                      >
                        {detailSeasonsList.map((s) => (
                          <option key={s.number} value={s.number} className="bg-[#0b121e] text-white">
                            {s.name}{s.episodeCount ? ` (${s.episodeCount} Eps)` : ''}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-[#1a98ff] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                    </div>

                    <span className="text-xs text-white/55 font-medium">
                      {isLoadingDetailEpisodes ? 'Loading episodes...' : `${detailEpisodes.length} Episodes`}
                    </span>
                  </div>

                  {/* Quick Season Pills */}
                  {detailSeasonsList.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {detailSeasonsList.map((s) => (
                        <button
                          key={s.number}
                          type="button"
                          onClick={() => setDetailSeason(s.number)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                            detailSeason === s.number
                              ? 'bg-[#1a98ff] text-[#04101d] shadow-md shadow-[#1a98ff]/30'
                              : 'bg-[#0e1726] hover:bg-[#16233a] text-white/75 border border-white/10'
                          }`}
                        >
                          Season {s.number}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Prime Episodes List */}
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 gap-3 transition-opacity duration-200 ${
                      isLoadingDetailEpisodes ? 'opacity-60' : 'opacity-100'
                    }`}
                  >
                    {detailEpisodes.map((ep) => (
                      <div
                        key={`${detailSeason}-${ep.number}`}
                        onClick={() =>
                          onPlay({
                            ...primeDetailMovie,
                            isTv: true,
                            initialSeason: detailSeason,
                            initialEpisode: ep.number
                          })
                        }
                        className="flex p-3 rounded-xl bg-[#0e1726] hover:bg-[#15233a] border border-white/[0.08] hover:border-[#1a98ff]/40 transition cursor-pointer group"
                      >
                        <div className="relative w-28 sm:w-32 aspect-video rounded-lg overflow-hidden shrink-0 bg-black mr-3">
                          <img
                            src={
                              ep.thumbnail ||
                              primeDetailMovie.backdrop ||
                              primeDetailMovie.thumbnail ||
                              FALLBACK_BACKDROP
                            }
                            alt={ep.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                            <Play className="w-5 h-5 fill-white text-white" />
                          </div>
                          <span className="absolute bottom-1 right-1 bg-black/80 text-[10px] px-1.5 py-0.5 rounded text-white/85 font-mono">
                            {ep.duration}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs sm:text-sm font-bold text-white group-hover:text-[#1a98ff] transition truncate">
                            S{detailSeason} E{ep.number} · {ep.title}
                          </h4>
                          <p className="text-[11px] text-white/60 line-clamp-2 mt-1 leading-relaxed">
                            {ep.overview}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : detailTab === 'related' ? (
                <div className="-mx-4 sm:-mx-8">
                  {renderPrimeLandscapeRow('Other customers also viewed', relatedMovies)}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#0e1726] border border-white/[0.08] rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-white/45">Genres</p>
                    <p className="text-xs font-medium text-white/90 mt-1">
                      {primeDetailMovie.genre || 'Action, Adventure, Drama'}
                    </p>
                  </div>
                  <div className="bg-[#0e1726] border border-white/[0.08] rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-white/45">Release</p>
                    <p className="text-xs font-medium text-white/90 mt-1">
                      {primeDetailMovie.year || '2024'} · {detailIsTv ? 'TV Series' : 'Feature Film'}
                    </p>
                  </div>
                  <div className="bg-[#0e1726] border border-white/[0.08] rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-white/45">Classification</p>
                    <p className="text-xs font-medium text-white/90 mt-1">
                      {primeDetailMovie.rating || '13+'}
                    </p>
                  </div>
                  <div className="bg-[#0e1726] border border-white/[0.08] rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-white/45">Video Quality</p>
                    <p className="text-xs font-medium text-white/90 mt-1">
                      4K Ultra HD · HDR10 · Multi-Audio
                    </p>
                  </div>
                  <div className="col-span-2 bg-[#0e1726] border border-white/[0.08] rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-white/45">Availability</p>
                    <p className="text-xs font-medium text-white/90 mt-1">
                      Included with Prime · Instant streaming via Ghuri Hindi/HD & Plus Direct servers
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      ) : bottomTab === 'search' ? (
        /* 2. PRIME SEARCH & GENRES DISCOVERY SCREEN (Exact match to right column of mockup!) */
        <main className="px-4 sm:px-8 md:px-12 pt-4 pb-12 max-w-5xl mx-auto space-y-6">
          {/* Dark Navy Search Input */}
          <div className="flex items-center h-12 px-4 rounded-xl bg-[#0e1726] border border-white/10 focus-within:border-[#1a98ff] transition">
            <Search className="w-4 h-4 text-white/50 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveGenreFilter(null);
              }}
              placeholder="Search by actor, title..."
              autoFocus
              className="bg-transparent border-none focus:outline-none text-sm text-white placeholder:text-white/40 ml-3 w-full"
            />
            {(searchQuery || activeGenreFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveGenreFilter(null);
                }}
                className="p-1 text-white/50 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchQuery.trim().length > 0 ? (
            <SearchBoxResults
              searchTerm={searchQuery}
              catalogMovies={movies}
              apiSearchResults={apiSearchResults}
              isSearchingApi={isSearchingApi}
              onSelectMovie={openPrimeDetails}
              onPlay={onPlay}
              onClose={() => setSearchQuery('')}
              isDropdown={false}
              onSelectQuery={(q) => setSearchQuery(q)}
            />
          ) : activeGenreFilter ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">{activeGenreFilter}</h2>
                <button
                  type="button"
                  onClick={() => setActiveGenreFilter(null)}
                  className="text-xs font-semibold text-[#1a98ff] hover:underline"
                >
                  All Genres
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {genreFilteredMovies.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => openPrimeDetails(movie)}
                    className="relative aspect-video rounded-xl overflow-hidden bg-[#0e1726] ring-1 ring-white/10 hover:ring-[#1a98ff]/60 cursor-pointer group"
                  >
                    <img
                      src={movie.backdrop || movie.thumbnail || FALLBACK_BACKDROP}
                      alt={movie.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-3 flex items-center justify-between">
                      <span className="text-xs font-bold text-white truncate">{movie.title}</span>
                      <span className="text-[10px] font-semibold text-[#1a98ff] shrink-0 ml-2">
                        Prime
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Most Relevant Quick Chips */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-white/60">Most relevant</h3>
                <div className="flex flex-wrap gap-2">
                  {RELEVANT_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleRelevantChipClick(chip)}
                      className="px-3.5 py-2 rounded-lg bg-[#0e1726] hover:bg-[#17253d] border border-white/[0.07] text-xs font-semibold text-white/90 transition active:scale-95"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Vibrant 2-Col / 4-Col Genres Grid (Exact match to right screen of mockup!) */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-white/60">Genres</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {GENRE_CARDS.map((genre) => (
                    <button
                      key={genre.name}
                      type="button"
                      onClick={() => setActiveGenreFilter(genre.name)}
                      className="relative h-24 sm:h-28 rounded-xl overflow-hidden border border-white/10 hover:border-[#1a98ff]/60 group text-center flex items-center justify-center p-3 active:scale-[0.98] transition"
                    >
                      <img
                        src={genre.img}
                        alt={genre.name}
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                      <div className={`absolute inset-0 bg-gradient-to-br ${genre.tint}`} />
                      <span className="relative z-10 text-sm sm:text-base font-bold text-white drop-shadow-lg">
                        {genre.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </main>
      ) : bottomTab === 'watchlist' ? (
        /* 3. PRIME WATCHLIST / DOWNLOADS TAB */
        <main className="px-4 sm:px-8 md:px-12 pt-4 pb-12 max-w-6xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-white">Your Watchlist</h1>
              <p className="text-xs text-white/50 mt-0.5">
                Saved Prime titles ready to stream anytime
              </p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>GeminiStream</span>
            </button>
          </div>

          {watchlistMovies.length === 0 ? (
            <div className="py-16 text-center bg-[#0e1726]/60 border border-white/[0.07] rounded-2xl space-y-3">
              <Bookmark className="w-8 h-8 text-[#1a98ff] mx-auto" />
              <p className="text-sm font-semibold text-white">Your Watchlist is empty</p>
              <p className="text-xs text-white/50 max-w-xs mx-auto">
                Tap the + button on any Prime title to save it here for quick playback.
              </p>
              <button
                type="button"
                onClick={() => setBottomTab('home')}
                className="px-5 py-2 rounded-lg bg-[#1a98ff] text-[#04101d] text-xs font-bold"
              >
                Explore Prime Video
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {watchlistMovies.map((movie) => (
                <div
                  key={movie.id}
                  onClick={() => openPrimeDetails(movie)}
                  className="relative aspect-video rounded-xl overflow-hidden bg-[#0e1726] ring-1 ring-white/10 hover:ring-[#1a98ff] cursor-pointer group"
                >
                  <img
                    src={movie.backdrop || movie.thumbnail || FALLBACK_BACKDROP}
                    alt={movie.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(movie);
                      }}
                      className="w-7 h-7 rounded-full bg-white text-[#060912] flex items-center justify-center shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </button>
                    <span className="text-xs font-bold text-white truncate flex-1">
                      {movie.title}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleToggleWatchlist(movie, e)}
                      className="p-1 text-white/60 hover:text-white"
                      aria-label="Remove from watchlist"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      ) : (
        /* 4. MAIN PRIME VIDEO HOME / STORE / LIVE TV FEED (Exact match to center mockup!) */
        <main className="relative z-10">
          {/* Top Pill Filter Bar: All | Movies | Series (Overlaid cleanly at top of hero) */}
          <div className="px-4 sm:px-8 md:px-12 pt-1 pb-2 flex items-center gap-2 relative z-30">
            {(['All', 'Movies', 'Series'] as PrimeTopFilter[]).map((pill) => {
              const active = topFilter === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => {
                    setTopFilter(pill);
                    setHeroIndex(0);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition active:scale-95 ${
                    active
                      ? 'bg-white text-[#060912] font-bold shadow'
                      : 'text-white/75 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {pill}
                </button>
              );
            })}
          </div>

          {/* Full-Bleed Prime Video Hero Banner with Carousel Dots (Exact match to mockup!) */}
          {activeHero && (
            <section
              onTouchStart={handleHeroTouchStart}
              onTouchEnd={handleHeroTouchEnd}
              className="relative w-full"
            >
              <div
                onClick={() => openPrimeDetails(activeHero)}
                className="relative w-full h-[50vh] sm:h-[58vh] lg:h-[64vh] min-h-[380px] max-h-[600px] overflow-hidden cursor-pointer group"
              >
                <img
                  key={`prime-hero-${activeHero.id}`}
                  src={activeHero.backdrop || activeHero.thumbnail || activeHero.poster || FALLBACK_BACKDROP}
                  alt={activeHero.title}
                  loading="eager"
                  fetchPriority="high"
                  className="w-full h-full object-cover object-center sm:object-[center_20%] transition-opacity duration-500 animate-in fade-in"
                />

                {/* Smooth Midnight Navy Scrims */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#060912] via-[#060912]/40 to-transparent pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#060912]/80 via-transparent to-transparent pointer-events-none" />

                {/* Subtle Desktop Prev/Next Arrows */}
                {heroPlaylist.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHeroIndex((prev) => (prev - 1 + heroPlaylist.length) % heroPlaylist.length);
                      }}
                      className="hidden md:flex absolute left-5 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white opacity-0 group-hover:opacity-100 transition"
                      aria-label="Previous slide"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHeroIndex((prev) => (prev + 1) % heroPlaylist.length);
                      }}
                      className="hidden md:flex absolute right-5 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white opacity-0 group-hover:opacity-100 transition"
                      aria-label="Next slide"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                {/* Bottom Overlay inside Hero: Eyebrow + Title + Included with Prime + (+) (i) */}
                <div className="absolute inset-x-0 bottom-0 z-20 px-4 sm:px-8 md:px-12 pb-6 sm:pb-8 flex flex-col justify-end">
                  <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] text-white/80 mb-1">
                    {activeHero.isTv ? 'AMAZON ORIGINAL' : 'PRIME FEATURED'}
                  </span>

                  <h1 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white uppercase drop-shadow-[0_8px_28px_rgba(0,0,0,0.95)] max-w-2xl leading-[0.98] line-clamp-2">
                    {activeHero.title}
                  </h1>

                  <div className="mt-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <PrimeCheckBadge size="sm" />
                      <span className="text-xs sm:text-sm font-semibold text-white">
                        Included with prime
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlay(activeHero);
                        }}
                        className="hidden sm:inline-flex items-center gap-2 px-5 h-9 rounded-lg bg-[#1a98ff] hover:bg-[#38a7ff] text-[#04101d] font-bold text-xs active:scale-95 transition shadow-lg"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleToggleWatchlist(activeHero, e)}
                        className={`w-9 h-9 rounded-full border flex items-center justify-center transition active:scale-90 ${
                          savedIds.has(activeHero.id)
                            ? 'bg-[#1a98ff] border-[#1a98ff] text-white'
                            : 'bg-black/45 border-white/25 text-white hover:bg-white/15'
                        }`}
                        aria-label="Toggle Watchlist"
                        title="Add to Watchlist"
                      >
                        {savedIds.has(activeHero.id) ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4.5 h-4.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openPrimeDetails(activeHero);
                        }}
                        className="w-9 h-9 rounded-full bg-black/45 hover:bg-white/15 border border-white/25 text-white flex items-center justify-center transition active:scale-90"
                        aria-label="Title information"
                        title="More Information"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Centered Prime Blue Carousel Pagination Dots (Exact match to mockup!) */}
              {heroPlaylist.length > 1 && (
                <div className="flex items-center justify-center gap-1.5 py-3">
                  {heroPlaylist.map((item, idx) => {
                    const active = idx === heroIndex % heroPlaylist.length;
                    return (
                      <button
                        key={item.id || idx}
                        type="button"
                        onClick={() => setHeroIndex(idx)}
                        aria-label={`Slide ${idx + 1}`}
                        className="py-1 focus:outline-none"
                      >
                        <span
                          className={`block h-1.5 rounded-full transition-all duration-300 ${
                            active ? 'w-5 bg-[#1a98ff]' : 'w-1.5 bg-white/30 hover:bg-white/55'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Main Rows Stack */}
          <div className="space-y-7 pt-2">
            {/* Keep Watching Row with Blue Progress Bars (Exact match to mockup!) */}
            {primeContinueWatching.length > 0 && (
              <section className="space-y-3">
                <h2 className="px-4 sm:px-8 md:px-12 text-sm sm:text-base md:text-lg font-bold text-white">
                  Keep watching
                </h2>
                <div
                  className="flex items-start gap-3 sm:gap-4 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
                  style={{ WebkitOverflowScrolling: 'touch' }}
                >
                  {primeContinueWatching.map((item) => (
                    <div
                      key={item.movie.id}
                      onClick={() =>
                        onPlay({
                          ...item.movie,
                          initialSeason: item.season ?? item.movie.initialSeason,
                          initialEpisode: item.episode ?? item.movie.initialEpisode
                        })
                      }
                      className="relative flex-none w-[212px] sm:w-[252px] md:w-[276px] aspect-video rounded-xl overflow-hidden bg-[#0e1726] ring-1 ring-white/10 hover:ring-[#1a98ff]/60 cursor-pointer group shadow-xl"
                    >
                      <img
                        src={
                          item.movie.backdrop ||
                          item.movie.thumbnail ||
                          item.movie.poster ||
                          FALLBACK_BACKDROP
                        }
                        alt={item.movie.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                      {/* Top-left white circular play button (exact match to mockup!) */}
                      <span className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-white text-[#060912] flex items-center justify-center shadow-lg">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeContinueWatching(item.movie.id);
                        }}
                        className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 text-white/75 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                        aria-label="Remove from Keep watching"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>

                      <p className="absolute bottom-3 left-3 right-3 text-xs font-bold text-white truncate drop-shadow">
                        {item.movie.title}
                      </p>

                      {/* Prime Blue Bottom Progress Bar */}
                      <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
                        <div
                          className="h-full bg-[#1a98ff]"
                          style={{ width: `${Math.min(100, Math.max(12, item.progress || 35))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Centered "My subscriptions" Section Divider (Exact match to mockup!) */}
            <div className="pt-1 text-center">
              <span className="text-xs font-bold tracking-wide text-white/90">
                My subscriptions
              </span>
            </div>

            {renderPrimeLandscapeRow('Prime · Most viewed', mostViewedPrime, {
              showPrimeBadge: true
            })}

            {renderPrimeLandscapeRow('Prime · Top 10 Today', top10Prime, {
              showPrimeBadge: true,
              showRanks: true
            })}

            {renderPrimeLandscapeRow('Amazon Originals & Series', amazonOriginals, {
              showPrimeBadge: true
            })}

            {renderPrimeLandscapeRow('Action & Sci-Fi Blockbusters', actionSciFi, {
              showPrimeBadge: true
            })}

            {renderPrimeLandscapeRow('Top Rated on Prime', topRatedPrime, {
              showPrimeBadge: true
            })}
          </div>
        </main>
      )}

      {/* Fixed Prime Video Bottom Navigation Bar Portaled to Body (Never affected by scroll or transforms) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <nav
            aria-label="Prime Video navigation"
            className="fixed bottom-0 left-0 right-0 z-[70] min-h-16 bg-[#070b14]/95 backdrop-blur-2xl border-t border-white/10"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="max-w-lg mx-auto h-16 grid grid-cols-4 items-center px-2">
              <button
                type="button"
                onClick={() => {
                  setPrimeDetailMovie(null);
                  setBottomTab('home');
                  setTopFilter('All');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  bottomTab === 'home' && !primeDetailMovie
                    ? 'text-white'
                    : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Home className={`w-5 h-5 ${bottomTab === 'home' ? 'fill-white text-white' : ''}`} />
                <span className="text-[11px] font-semibold leading-none">Home</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimeDetailMovie(null);
                  setBottomTab('store');
                  setTopFilter('Movies');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  bottomTab === 'store' ? 'text-white' : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Store className="w-5 h-5" />
                <span className="text-[11px] font-semibold leading-none">Store</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimeDetailMovie(null);
                  setBottomTab('livetv');
                  setTopFilter('Series');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  bottomTab === 'livetv' ? 'text-white' : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Tv className="w-5 h-5" />
                <span className="text-[11px] font-semibold leading-none">Live TV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimeDetailMovie(null);
                  setBottomTab('watchlist');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 h-full transition ${
                  bottomTab === 'watchlist' ? 'text-white' : 'text-white/50 hover:text-white/85'
                }`}
              >
                <Download className="w-5 h-5" />
                <span className="text-[11px] font-semibold leading-none">Downloads</span>
              </button>
            </div>
          </nav>,
          document.body
        )}

      {/* Switch OTT Platform / Cast Sheet */}
      {showHubModal && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowHubModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-[#0e1726] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-2xl p-5 pb-8 sm:pb-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <PrimeWordmarkWhite className="h-6" />
              <button
                type="button"
                onClick={() => setShowHubModal(false)}
                className="p-1.5 rounded-full bg-white/10 text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowHubModal(false);
                onExit();
              }}
              className="w-full px-4 py-3 rounded-xl bg-[#1a98ff] hover:bg-[#38a7ff] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to GeminiStream Home</span>
            </button>

            <div>
              <p className="text-xs font-semibold text-white/50 mb-2.5">Switch OTT Hub</p>
              <div className="grid grid-cols-3 gap-2">
                {otherOttHubs.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setShowHubModal(false);
                      onSelectPlatform(hub.id);
                    }}
                    className="h-12 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center px-2 transition"
                  >
                    <div className="scale-90">{hub.logo}</div>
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

export default PrimeVideoReplica;
