import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Plus,
  Check,
  Search,
  Mic,
  Cast,
  ChevronUp,
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Settings,
  Pencil,
  Calendar,
  X,
  ArrowLeft,
  TrendingUp,
  ExternalLink,
  Bookmark,
  RefreshCw
} from 'lucide-react';
import { Movie, ContinueWatchingItem } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import {
  JioHotstarStarIcon,
  NetflixLogo,
  PrimeVideoLogo,
  AppleTvLogo,
  MaxLogo,
  HuluLogo,
  CrunchyrollLogo,
  SonyLivLogo,
  Zee5Logo
} from './PlatformLogos.tsx';
import {
  CURATED_INDIAN_BLOCKBUSTERS,
  getCachedIndianBlockbusters,
  RAMAYANA_FEATURED
} from '../services/indianMoviesService.ts';
import {
  getPlatformTop10,
  getInitialPlatformTop10,
  initTop10AutoRefresh,
  syncPlatformTop10
} from '../services/top10Service.ts';
import {
  getContinueWatchingList,
  removeContinueWatching,
  subscribeToContinueWatching
} from '../services/continueWatchingService.ts';
import { toggleSaveMovie, getSavedMovieIdSet } from '../services/userLibraryService.ts';
import { searchWatchmode, WatchmodeSearchResult } from '../services/watchmodeService.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';

interface JioHotstarReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

const IPL_AUCTION_FEATURED: Movie = {
  id: 'live-ipl-auction-2027',
  title: 'TATA IPL 2027 Player Auction',
  description:
    'Watch the TATA IPL 2027 Player Auction LIVE in Hindi on JioHotstar. Follow every bid, marquee signing, and squad strategy in real time.',
  thumbnail: '/assets/ipl-auction-poster.jpg',
  poster: '/assets/ipl-auction-poster.jpg',
  backdrop: '/assets/ipl-auction-poster.jpg',
  genre: 'Cricket • Live Sports',
  year: 2027,
  rating: 'LIVE',
  views: 50000000,
  isTv: false,
  isLive: true,
  liveStreamUrl: 'https://cricketarmy.pages.dev/?Hindi-2',
};

type JioTab = 'home' | 'search' | 'myspace';
type JioMode = 'jiohotstar' | 'tadka';
type JioContentFilter = 'All' | 'TV' | 'Movies' | 'Sports';
type Top10Language = 'Hindi' | 'Malayalam' | 'Telugu' | 'English' | 'Tamil';
type PopularSearchFilter = 'India' | 'Hot & New' | 'Movies' | 'Shows';

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1080&auto=format&fit=crop';
const FALLBACK_WIDE =
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1280&auto=format&fit=crop';

const TOP10_LANGUAGES: Top10Language[] = ['Hindi', 'Malayalam', 'Telugu', 'English', 'Tamil'];
const POPULAR_FILTERS: PopularSearchFilter[] = ['India', 'Hot & New', 'Movies', 'Shows'];

const RECENT_SEARCH_STORAGE_KEY = 'geministream_jiohotstar_recent_searches_v1';

// Signature Blue-to-Purple Smiley Avatar from JioHotstar My Space & Bottom Nav
const JioSmileyAvatar: React.FC<{
  size?: 'sm' | 'lg';
  selected?: boolean;
  showDot?: boolean;
  isKids?: boolean;
}> = ({ size = 'sm', selected = false, showDot = false, isKids = false }) => {
  const dims = size === 'lg' ? 'w-16 h-16' : 'w-6 h-6';
  return (
    <div
      className={`relative ${dims} rounded-full flex items-center justify-center shrink-0 transition-transform ${
        selected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0c0d11] scale-105' : ''
      }`}
      style={{
        background: isKids
          ? 'linear-gradient(135deg, #2563eb 0%, #9333ea 52%, #ec4899 100%)'
          : 'linear-gradient(135deg, #0095ff 0%, #3b82f6 42%, #8b5cf6 100%)'
      }}
    >
      {isKids ? (
        <span className="font-black text-white text-sm tracking-wider">KIDS</span>
      ) : (
        <svg viewBox="0 0 36 36" className="w-full h-full" fill="none">
          <circle cx="13" cy="14.5" r="2" fill="#E0F2FE" />
          <circle cx="23" cy="14.5" r="2" fill="#E0F2FE" />
          <path
            d="M15.5 22.5C18.5 23.8 22.2 22.8 24.5 20.2"
            stroke="#E0F2FE"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      )}
      {showDot && (
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#ff3b30] ring-2 ring-[#0b0c10]" />
      )}
    </div>
  );
};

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

export const JioHotstarReplica: React.FC<JioHotstarReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie
}) => {
  const [activeTab, setActiveTab] = useState<JioTab>('home');
  const [topMode, setTopMode] = useState<JioMode>('jiohotstar');
  const [contentFilter, setContentFilter] = useState<JioContentFilter>('All');
  const [heroIndex, setHeroIndex] = useState(0);
  const [top10Lang, setTop10Lang] = useState<Top10Language>('Hindi');
  const [popularFilter, setPopularFilter] = useState<PopularSearchFilter>('India');
  const [showFloatingDrawer, setShowFloatingDrawer] = useState(false);
  const [showHubModal, setShowHubModal] = useState(false);
  const [activeProfile, setActiveProfile] = useState('Anixh');

  const [savedIds, setSavedIds] = useState<Set<string>>(() => getSavedMovieIdSet());
  const [continueWatchingItems, setContinueWatchingItems] = useState<ContinueWatchingItem[]>(() =>
    getContinueWatchingList()
  );
  const [liveHotstarTop10, setLiveHotstarTop10] = useState<Movie[]>(() =>
    getInitialPlatformTop10('hotstar')
  );
  const [isSyncingTop10, setIsSyncingTop10] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const [recentSearchTerms, setRecentSearchTerms] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCH_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [];
  });

  const searchSeqRef = useRef(0);
  const heroTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    getPlatformTop10('hotstar').then((data) => {
      if (active && data.movies.length > 0) setLiveHotstarTop10(data.movies);
    });
    const cleanup = initTop10AutoRefresh((platform, data) => {
      if (active && platform === 'hotstar' && data.movies.length > 0) {
        setLiveHotstarTop10(data.movies);
      }
    });
    return () => {
      active = false;
      cleanup();
    };
  }, []);

  const handleSyncHotstarTop10 = async () => {
    setIsSyncingTop10(true);
    try {
      const fresh = await syncPlatformTop10('hotstar');
      if (fresh.movies.length > 0) setLiveHotstarTop10(fresh.movies);
    } finally {
      setIsSyncingTop10(false);
    }
  };

  useEffect(() => {
    const syncSaved = () => setSavedIds(getSavedMovieIdSet());
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, []);

  useEffect(() => {
    return subscribeToContinueWatching((items) => setContinueWatchingItems(items));
  }, []);

  // Real-time search inside JioHotstar Search tab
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
        // fallback already populated
      } finally {
        if (seq === searchSeqRef.current) setIsSearchingApi(false);
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [searchQuery, movies]);

  // Rich JioHotstar catalog pool (Indian blockbusters + Disney+/Marvel/Star Wars + Peacock/HBO + catalog)
  const jioBasePool = useMemo(() => {
    const indian = getCachedIndianBlockbusters().length
      ? getCachedIndianBlockbusters()
      : CURATED_INDIAN_BLOCKBUSTERS;
    const disneyMatched = movies.filter((m) => isMovieOnPlatform(m, 'disney'));
    return dedupeMovies([...indian, ...disneyMatched, ...movies.slice(0, 48)]);
  }, [movies]);

  const filteredPool = useMemo(() => {
    let list = jioBasePool;
    if (topMode === 'tadka') {
      const spicy = list.filter((m) =>
        /action|drama|thriller|comedy|hindi|pushpa|kgf|rrr|jawan|kalki|bahubali/i.test(
          `${m.title} ${m.genre}`
        )
      );
      if (spicy.length > 0) list = spicy;
    }
    if (contentFilter === 'TV') {
      const shows = list.filter((m) => Boolean(m.isTv) || /tv|series|show/i.test(m.genre || ''));
      if (shows.length > 0) return shows;
    }
    if (contentFilter === 'Movies') {
      const films = list.filter((m) => !m.isTv && !/tv|series|show/i.test(m.genre || ''));
      if (films.length > 0) return films;
    }
    if (contentFilter === 'Sports') {
      const sportsAction = list.filter((m) =>
        /sport|action|race|fight|adventure|war/i.test(`${m.genre} ${m.title}`)
      );
      if (sportsAction.length > 0) return sportsAction;
    }
    return list;
  }, [jioBasePool, topMode, contentFilter]);

  const heroCards = useMemo(() => {
    const rest = filteredPool
      .filter((m) => (m.thumbnail || m.poster) && m.id !== RAMAYANA_FEATURED.id)
      .slice(0, 5);
    if (contentFilter === 'TV') {
      return rest;
    }
    if (contentFilter === 'Sports') {
      return [IPL_AUCTION_FEATURED, ...rest];
    }
    if (contentFilter === 'Movies') {
      return [RAMAYANA_FEATURED, ...rest];
    }
    return [RAMAYANA_FEATURED, IPL_AUCTION_FEATURED, ...rest];
  }, [filteredPool, contentFilter]);

  const activeHero = heroCards[heroIndex % Math.max(1, heroCards.length)] || RAMAYANA_FEATURED;
  const nextHero = heroCards[(heroIndex + 1) % Math.max(1, heroCards.length)];

  const newOnJioHotstar = useMemo(() => {
    return filteredPool.slice(0, 14);
  }, [filteredPool]);

  // Top 10 in India Today — live from https://www.hotstar.com/in/home with auto-refresh & language filter
  const top10ByLanguage = useMemo(() => {
    const liveList = liveHotstarTop10.length > 0 ? liveHotstarTop10 : jioBasePool.slice(0, 10);
    if (top10Lang === 'Hindi') {
      return liveList.slice(0, 10);
    }
    const matchingLang = liveList.filter((m) => {
      const langs: string[] = Array.isArray((m as any).languages) ? (m as any).languages : [];
      return langs.some((l) => l.toLowerCase().includes(top10Lang.toLowerCase()));
    });
    if (matchingLang.length > 0) {
      return dedupeMovies([...matchingLang, ...liveList]).slice(0, 10);
    }
    if (top10Lang === 'English') {
      const eng = movies.filter(
        (m) => !/rrr|bahubali|kgf|kalki|pushpa|jawan|chhaava|bigg boss|mookuthi/i.test(m.title)
      );
      return dedupeMovies([...liveList.filter((m) => /english/i.test(`${m.genre}`)), ...eng, ...liveList]).slice(0, 10);
    }
    return liveList.slice(0, 10);
  }, [top10Lang, liveHotstarTop10, jioBasePool, movies]);

  // Featured horizontal 24 HRS Channel / Spotlight Promo Banner
  const promoBannerMovie = useMemo(() => {
    return jioBasePool[3] || jioBasePool[0];
  }, [jioBasePool]);

  // Non-Stop Sports / Live Action cards (16:9 landscape)
  const sportsAndLiveCards = useMemo(() => {
    const matched = jioBasePool.filter((m) =>
      /action|sport|adventure|war|thriller/i.test(`${m.genre} ${m.title}`)
    );
    return dedupeMovies([IPL_AUCTION_FEATURED, ...matched, ...jioBasePool]).slice(0, 10);
  }, [jioBasePool]);

  // Peacock's Finest / Disney+ Originals (2:3 vertical posters)
  const peacocksFinest = useMemo(() => {
    const matched = movies.filter(
      (m) =>
        isMovieOnPlatform(m, 'disney') ||
        /sci-fi|fantasy|drama|mystery|crime/i.test(`${m.genre} ${m.title}`)
    );
    return dedupeMovies([...matched, ...jioBasePool.slice(6)]).slice(0, 14);
  }, [movies, jioBasePool]);

  // Saved Downloads / Watchlist items
  const savedWatchlist = useMemo(() => {
    return dedupeMovies([...jioBasePool, ...movies]).filter((m) => savedIds.has(m.id));
  }, [jioBasePool, movies, savedIds]);

  // Popular Searches Masonry List (filters by India / Hot & New / Movies / Shows)
  const popularSearchMovies = useMemo(() => {
    if (popularFilter === 'Movies') {
      return jioBasePool.filter((m) => !m.isTv).slice(0, 12);
    }
    if (popularFilter === 'Shows') {
      const tv = jioBasePool.filter((m) => Boolean(m.isTv) || /tv|series/i.test(m.genre || ''));
      return (tv.length >= 5 ? tv : jioBasePool.slice(4)).slice(0, 12);
    }
    if (popularFilter === 'Hot & New') {
      return [...jioBasePool].sort((a, b) => (b.year || 0) - (a.year || 0)).slice(0, 12);
    }
    return jioBasePool.slice(0, 12);
  }, [popularFilter, jioBasePool]);

  // Recent searches preview cards
  const recentSearchMovies = useMemo(() => {
    if (recentSearchTerms.length > 0) {
      const matched = recentSearchTerms
        .map((q) => jioBasePool.find((m) => m.title.toLowerCase().includes(q.toLowerCase())))
        .filter(Boolean) as Movie[];
      if (matched.length > 0) return dedupeMovies(matched).slice(0, 6);
    }
    return jioBasePool.slice(1, 5);
  }, [recentSearchTerms, jioBasePool]);

  const handleHeroTouchStart = (e: React.TouchEvent) => {
    heroTouchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleHeroTouchEnd = (e: React.TouchEvent) => {
    if (heroTouchStartX.current === null || heroCards.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? heroTouchStartX.current;
    const delta = endX - heroTouchStartX.current;
    heroTouchStartX.current = null;
    if (Math.abs(delta) > 40) {
      if (delta < 0) setHeroIndex((prev) => (prev + 1) % heroCards.length);
      else setHeroIndex((prev) => (prev - 1 + heroCards.length) % heroCards.length);
    }
  };

  const recordSearch = (title: string) => {
    const next = [title, ...recentSearchTerms.filter((t) => t !== title)].slice(0, 6);
    setRecentSearchTerms(next);
    try {
      localStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const otherOttHubs: { id: PlatformId; name: string; logo: React.ReactNode }[] = [
    { id: 'netflix', name: 'Netflix', logo: <NetflixLogo className="h-4" /> },
    { id: 'prime', name: 'Prime Video', logo: <PrimeVideoLogo className="h-4" /> },
    { id: 'appletv', name: 'Apple TV+', logo: <AppleTvLogo className="h-4" /> },
    { id: 'max', name: 'Max', logo: <MaxLogo className="h-4" /> },
    { id: 'hulu', name: 'Hulu', logo: <HuluLogo className="h-4" /> },
    { id: 'crunchyroll', name: 'Crunchyroll', logo: <CrunchyrollLogo className="h-4" /> },
    { id: 'sonyliv', name: 'SonyLIV', logo: <SonyLivLogo className="h-4" /> },
    { id: 'zee5', name: 'ZEE5', logo: <Zee5Logo className="h-4" /> }
  ];

  const profiles = [
    { name: 'Anish Ma...', isKids: false },
    { name: 'Anixh', isKids: false },
    { name: 'Family', isKids: false },
    { name: 'Kids', isKids: true }
  ];

  return (
    <div className="min-h-screen bg-[#0c0d11] text-white pb-36 select-none relative overflow-x-clip">
      {/* Subtle Signature JioHotstar Blue-Magenta Top Ambient Glow */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[280px] opacity-55"
        style={{
          background:
            activeTab === 'myspace'
              ? 'radial-gradient(ellipse 90% 70% at 50% 0%, rgba(98, 22, 138, 0.55) 0%, rgba(12, 13, 17, 0) 100%)'
              : 'radial-gradient(ellipse 95% 60% at 35% 0%, rgba(14, 116, 255, 0.35) 0%, rgba(225, 29, 116, 0.22) 55%, rgba(12, 13, 17, 0) 100%)'
        }}
      />

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 1. HOME TAB (Matches Screenshots 2, 3, and 5)                   */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'home' && (
        <main className="relative z-10">
          {/* Top Dual Mode Pills: [✦ JioHotstar] & [✦ TADKA] (Exact match to Screenshot 5!) */}
          <header className="px-4 sm:px-8 md:px-12 pt-3.5 pb-3 flex items-center gap-3 max-w-5xl mx-auto">
            <button
              type="button"
              onClick={() => {
                setTopMode('jiohotstar');
                setContentFilter('All');
              }}
              className={`flex-1 h-12 rounded-2xl flex items-center justify-center gap-2 font-bold text-base sm:text-lg tracking-tight transition active:scale-[0.98] ${
                topMode === 'jiohotstar'
                  ? 'bg-gradient-to-r from-[#0c4aa6] via-[#4c2487] to-[#8f1866] border-2 border-[#3b82f6]/70 text-white shadow-[0_8px_24px_rgba(14,116,255,0.3)]'
                  : 'bg-white/[0.06] border border-white/15 text-white/70 hover:text-white'
              }`}
            >
              <JioHotstarStarIcon className="w-5 h-5 text-white" />
              <span>JioHotstar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTopMode('tadka');
                setHeroIndex(0);
              }}
              className={`flex-1 h-12 rounded-2xl flex items-center justify-center gap-2 font-black text-base sm:text-lg tracking-wider uppercase transition active:scale-[0.98] ${
                topMode === 'tadka'
                  ? 'bg-gradient-to-r from-[#ff006e] via-[#ff5e00] to-[#ffd000] text-white ring-2 ring-white shadow-[0_8px_24px_rgba(255,0,110,0.4)]'
                  : 'bg-gradient-to-r from-[#ff006e]/90 via-[#ff5e00]/90 to-[#ffd000]/90 text-white opacity-95 hover:opacity-100'
              }`}
            >
              <JioHotstarStarIcon className="w-5 h-5 text-white" />
              <span>TADKA</span>
            </button>
          </header>

          {/* Subheader: "For You" + Cast / Hub Switcher Icon */}
          <div className="px-4 sm:px-8 md:px-12 py-2 flex items-center justify-between max-w-5xl mx-auto">
            <div className="flex items-center gap-3">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                {topMode === 'tadka'
                  ? 'Tadka Trending'
                  : contentFilter === 'All'
                  ? 'For You'
                  : `${contentFilter} For You`}
              </h2>
              {contentFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setContentFilter('All')}
                  className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-white/80 hover:bg-white/20 flex items-center gap-1"
                >
                  <span>Clear</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onExit}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-white/65 hover:text-white px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>GeminiStream</span>
              </button>

              <button
                type="button"
                onClick={() => setShowHubModal(true)}
                className="p-2 rounded-full text-white/90 hover:text-white hover:bg-white/10 transition active:scale-90"
                aria-label="Switch OTT Hub"
                title="Switch OTT Hub / Back to GeminiStream"
              >
                <Cast className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Stacked Tall Rounded Vertical Featured Card Carousel (Exact match to Screenshot 5!) */}
          {activeHero && (
            <section
              onTouchStart={handleHeroTouchStart}
              onTouchEnd={handleHeroTouchEnd}
              className="px-4 sm:px-8 md:px-12 mt-1 mb-7 max-w-5xl mx-auto"
            >
              <div className="relative flex items-center justify-center sm:justify-start">
                {/* Main Active Vertical Card */}
                <div
                  onClick={() => onSelectMovie(activeHero)}
                  className="relative z-20 w-full max-w-[360px] sm:max-w-[440px] aspect-[3/4.1] sm:aspect-[4/4.6] max-h-[62vh] rounded-[26px] overflow-hidden bg-zinc-900 shadow-[0_22px_60px_rgba(0,0,0,0.88)] border border-white/12 cursor-pointer group"
                >
                  <img
                    key={`jio-hero-${activeHero.id}`}
                    src={activeHero.thumbnail || activeHero.poster || activeHero.backdrop || FALLBACK_POSTER}
                    alt={activeHero.title}
                    loading="eager"
                    fetchPriority="high"
                    className={`w-full h-full object-cover ${
                      activeHero.id === IPL_AUCTION_FEATURED.id || activeHero.id === RAMAYANA_FEATURED.id
                        ? 'object-center'
                        : 'object-top'
                    } group-hover:scale-[1.03] transition-transform duration-500`}
                  />

                  {activeHero.id === IPL_AUCTION_FEATURED.id || activeHero.id === RAMAYANA_FEATURED.id ? (
                    <>
                      {/* Subtle bottom edge vignette only so custom poster artwork & branding stay crisp */}
                      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/65 via-black/20 to-transparent pointer-events-none" />
                      <div className="absolute bottom-3.5 right-3.5 sm:bottom-4 sm:right-4 flex flex-col items-center gap-2.5 z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSaveMovie(activeHero);
                          }}
                          className={`w-10 h-10 rounded-full border backdrop-blur-md flex items-center justify-center transition active:scale-90 ${
                            savedIds.has(activeHero.id)
                              ? 'bg-gradient-to-r from-[#0e74ff] to-[#e11d74] border-white/40 text-white'
                              : 'bg-black/60 border-white/30 text-white hover:bg-black/80'
                          }`}
                          aria-label="Add to watchlist"
                        >
                          {savedIds.has(activeHero.id) ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Plus className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlay(activeHero);
                          }}
                          className="w-12 h-12 rounded-full bg-white hover:bg-zinc-200 text-black flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.65)] active:scale-90 transition"
                          aria-label={`Play ${activeHero.title}`}
                        >
                          <Play className="w-5 h-5 fill-black text-black ml-0.5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Smooth bottom dark fade */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent pointer-events-none" />
                      <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#08090d] via-black/75 to-transparent pointer-events-none" />

                      {/* Bottom Content Left + Stacked Circular Actions Right (Exact match to Screenshot 5!) */}
                      <div className="absolute inset-x-0 bottom-0 p-5 flex items-end justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-wide text-white leading-tight drop-shadow-lg line-clamp-2">
                            {activeHero.title}
                          </h1>

                          <p className="text-xs sm:text-sm font-medium text-white/85 truncate">
                            {activeHero.year || '2026'} • 8 Languages •{' '}
                            {(activeHero.genre || 'Drama').split(/[,/|]+/)[0].trim()}
                          </p>

                          <div className="flex items-center gap-1.5 pt-0.5 text-xs font-semibold text-white/95">
                            <span className="w-5 h-5 rounded-md bg-gradient-to-br from-[#0e74ff] to-[#e11d74] flex items-center justify-center shrink-0">
                              <Calendar className="w-3 h-3 text-white" />
                            </span>
                            <span>{activeHero.isTv ? 'New Episodes Daily' : 'Streaming in 4K UHD'}</span>
                          </div>
                        </div>

                        {/* Right Stacked Floating Circles: (+) Watchlist & (▶) Play */}
                        <div className="flex flex-col items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSaveMovie(activeHero);
                            }}
                            className={`w-12 h-12 rounded-full border backdrop-blur-md flex items-center justify-center transition active:scale-90 ${
                              savedIds.has(activeHero.id)
                                ? 'bg-gradient-to-r from-[#0e74ff] to-[#e11d74] border-white/40 text-white'
                                : 'bg-black/55 border-white/30 text-white hover:bg-black/75'
                            }`}
                            aria-label="Add to watchlist"
                          >
                            {savedIds.has(activeHero.id) ? (
                              <Check className="w-5 h-5" />
                            ) : (
                              <Plus className="w-5 h-5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPlay(activeHero);
                            }}
                            className="w-12 h-12 rounded-full bg-white hover:bg-zinc-200 text-black flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.6)] active:scale-90 transition"
                            aria-label={`Play ${activeHero.title}`}
                          >
                            <Play className="w-5 h-5 fill-black text-black ml-0.5" />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Peeking Stacked Next Card on the Right (Exact match to Screenshot 5!) */}
                {nextHero && (
                  <button
                    type="button"
                    onClick={() => setHeroIndex((prev) => (prev + 1) % heroCards.length)}
                    className="hidden xs:block sm:block relative -ml-4 z-10 w-16 sm:w-44 md:w-56 h-[50vh] max-h-[380px] rounded-r-3xl overflow-hidden opacity-60 hover:opacity-85 transition border border-white/10 shrink-0"
                    aria-label="Next featured title"
                  >
                    <img
                      src={nextHero.thumbnail || nextHero.poster || FALLBACK_POSTER}
                      alt={nextHero.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-l from-black/70 to-black/25" />
                  </button>
                )}
              </div>

              {/* Clean slide selector dots */}
              {heroCards.length > 1 && (
                <div className="flex items-center justify-center sm:justify-start gap-1.5 mt-3 pl-1">
                  {heroCards.map((c, idx) => (
                    <button
                      key={c.id || idx}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Featured ${idx + 1}`}
                      className="py-1"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all ${
                          idx === heroIndex % heroCards.length
                            ? 'w-5 bg-gradient-to-r from-[#0e74ff] to-[#e11d74]'
                            : 'w-1.5 bg-white/25'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Content Rows Stack */}
          <div className="space-y-8">
            {/* Continue Watching Row (Exact match to Screenshots 4 & 5!) */}
            {continueWatchingItems.length > 0 && (
              <section className="space-y-3">
                <h2 className="px-4 sm:px-8 md:px-12 text-lg sm:text-xl font-bold text-white">
                  Continue Watching for {activeProfile}
                </h2>
                <div
                  className="flex items-start gap-3 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
                  style={{ WebkitOverflowScrolling: 'touch' }}
                >
                  {continueWatchingItems.slice(0, 8).map((item) => (
                    <div
                      key={item.movie.id}
                      onClick={() =>
                        onPlay({
                          ...item.movie,
                          initialSeason: item.season ?? item.movie.initialSeason,
                          initialEpisode: item.episode ?? item.movie.initialEpisode
                        })
                      }
                      className="flex-none w-[195px] sm:w-[235px] cursor-pointer group"
                    >
                      <div className="relative aspect-video rounded-lg overflow-hidden bg-zinc-900">
                        <img
                          src={item.movie.backdrop || item.movie.thumbnail || FALLBACK_WIDE}
                          alt={item.movie.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <Play className="absolute bottom-2.5 left-2.5 w-4 h-4 fill-white text-white drop-shadow" />
                        {/* Electric Blue Progress Bar */}
                        <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/25">
                          <div
                            className="h-full bg-[#0e74ff]"
                            style={{ width: `${Math.min(100, Math.max(12, item.progress || 30))}%` }}
                          />
                        </div>
                      </div>
                      <div className="mt-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {item.movie.title}
                          </p>
                          <p className="text-xs text-white/50 mt-0.5">
                            {Math.max(10, 100 - (item.progress || 25))}m left
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeContinueWatching(item.movie.id);
                          }}
                          className="p-1 text-white/50 hover:text-white shrink-0"
                          title="Remove from Continue Watching"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* New on JioHotstar (Exact match to Screenshot 2!) */}
            <section className="space-y-3">
              <h2 className="px-4 sm:px-8 md:px-12 text-lg sm:text-xl font-bold text-white">
                New on JioHotstar
              </h2>
              <div
                className="flex items-start gap-2.5 sm:gap-3.5 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                {newOnJioHotstar.map((movie, idx) => (
                  <div
                    key={`new-jio-${movie.id}-${idx}`}
                    onClick={() => onSelectMovie(movie)}
                    className="flex-none w-[118px] sm:w-[152px] md:w-[172px] aspect-[2/3] rounded-lg overflow-hidden bg-zinc-900 cursor-pointer group active:scale-[0.97] transition-transform"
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
            </section>

            {/* Top 10 in India Today — Live from https://www.hotstar.com/in/home */}
            <section className="space-y-3.5">
              <div className="px-4 sm:px-8 md:px-12 flex items-center justify-between gap-3">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  Top 10 in India Today
                </h2>
                <button
                  type="button"
                  onClick={handleSyncHotstarTop10}
                  disabled={isSyncingTop10}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white/80 hover:text-white transition disabled:opacity-60"
                  title="Refresh live Top 10 from JioHotstar"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingTop10 ? 'animate-spin' : ''}`} />
                  <span>{isSyncingTop10 ? 'Syncing' : 'Refresh'}</span>
                </button>
              </div>

              {/* Language Tabs: Hindi | Malayalam | Telugu | English | Tamil */}
              <div className="flex items-center gap-2 overflow-x-auto px-4 sm:px-8 md:px-12 no-scrollbar">
                {TOP10_LANGUAGES.map((lang) => {
                  const active = top10Lang === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setTop10Lang(lang)}
                      className={`px-4 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition active:scale-95 ${
                        active
                          ? 'bg-white/[0.12] border border-white/80 text-white'
                          : 'bg-white/[0.05] border border-white/10 text-white/65 hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>

              {/* Solid Bold White Rank Numbers Overlapping Bottom-Left Corner */}
              <div
                className="flex items-end gap-3.5 sm:gap-5 overflow-x-auto px-4 sm:px-8 md:px-12 pb-2 no-scrollbar"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                {top10ByLanguage.map((movie, idx) => (
                  <div
                    key={`jio-top10-${top10Lang}-${movie.id}-${idx}`}
                    onClick={() => onSelectMovie(movie)}
                    className="relative flex-none pl-4 cursor-pointer group active:scale-[0.97] transition-transform"
                  >
                    <div className="w-[126px] sm:w-[158px] md:w-[176px] aspect-[2/3] rounded-lg overflow-hidden bg-zinc-900 shadow-xl">
                      <img
                        src={movie.thumbnail || movie.poster || movie.backdrop || FALLBACK_POSTER}
                        alt={movie.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                    </div>

                    {/* Solid White/Silver Gradient Number at Bottom-Left (Exact JioHotstar style!) */}
                    <span
                      className="absolute -bottom-2 left-0 z-20 font-black leading-none select-none pointer-events-none drop-shadow-[0_4px_14px_rgba(0,0,0,0.95)]"
                      style={{
                        fontSize: idx >= 9 ? '3.4rem' : '4.2rem',
                        background: 'linear-gradient(180deg, #FFFFFF 20%, #B8C2D6 100%)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent'
                      }}
                    >
                      {idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Full-Width Promotional Spotlight Channel Banner (Exact match to Screenshot 2!) */}
            {promoBannerMovie && (
              <section className="px-4 sm:px-8 md:px-12">
                <div
                  onClick={() => onPlay(promoBannerMovie)}
                  className="relative w-full h-28 sm:h-36 md:h-44 rounded-xl overflow-hidden bg-gradient-to-r from-[#581c87] via-[#9d174d] to-[#1e1b4b] border border-white/15 cursor-pointer group flex items-center justify-between px-5 sm:px-8 shadow-2xl"
                >
                  <img
                    src={promoBannerMovie.backdrop || promoBannerMovie.thumbnail || FALLBACK_WIDE}
                    alt={promoBannerMovie.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-45 group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#1a0b2e]/90 via-[#4a1045]/60 to-transparent" />

                  <div className="relative z-10 space-y-1.5 max-w-md">
                    <span className="inline-block px-2.5 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider">
                      24 HRS STREAMING
                    </span>
                    <h3 className="text-lg sm:text-2xl font-black text-white truncate">
                      {promoBannerMovie.title}
                    </h3>
                    <p className="text-xs text-white/80 line-clamp-1">
                      Watch nonstop HD streams on JioHotstar Direct
                    </p>
                  </div>

                  <span className="relative z-10 w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-xl shrink-0 group-hover:scale-110 transition-transform">
                    <Play className="w-5 h-5 fill-black ml-0.5" />
                  </span>
                </div>
              </section>
            )}

            {/* Non-Stop Sports & Live Action (16:9 Landscape Cards with LIVE badge — Exact match to Screenshot 3!) */}
            <section className="space-y-3">
              <h2 className="px-4 sm:px-8 md:px-12 text-lg sm:text-xl font-bold text-white">
                Non-Stop Sports &amp; Live Action
              </h2>
              <div
                className="flex items-start gap-3 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                {sportsAndLiveCards.map((movie, idx) => (
                  <div
                    key={`sports-${movie.id}-${idx}`}
                    onClick={() => onSelectMovie(movie)}
                    className="flex-none w-[205px] sm:w-[248px] cursor-pointer group"
                  >
                    <div className="relative aspect-video rounded-lg overflow-hidden bg-zinc-900">
                      <img
                        src={movie.backdrop || movie.thumbnail || FALLBACK_WIDE}
                        alt={movie.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <Play className="absolute bottom-2 left-2.5 w-4 h-4 fill-white text-white drop-shadow" />
                      {idx < 3 ? (
                        <span className="absolute bottom-2 right-2.5 flex items-center gap-1 text-[11px] font-extrabold text-white drop-shadow">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#ff2b2b]" />
                          LIVE
                        </span>
                      ) : (
                        <span className="absolute bottom-2 right-2.5 text-[11px] font-semibold text-white/90 drop-shadow">
                          1h 45m
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm font-medium text-white/90 line-clamp-2 leading-snug">
                      {movie.title}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Saved Downloads / Watchlist Row (Exact match to Screenshot 3!) */}
            {savedWatchlist.length > 0 && (
              <section className="space-y-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('myspace')}
                  className="w-full px-4 sm:px-8 md:px-12 flex items-center justify-between text-left"
                >
                  <h2 className="text-lg sm:text-xl font-bold text-white">Downloads &amp; Watchlist</h2>
                  <ChevronRight className="w-5 h-5 text-white/70" />
                </button>
                <div
                  className="flex items-start gap-3 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
                  style={{ WebkitOverflowScrolling: 'touch' }}
                >
                  {savedWatchlist.slice(0, 6).map((movie) => (
                    <div
                      key={`dl-${movie.id}`}
                      onClick={() => onPlay(movie)}
                      className="flex-none w-[205px] sm:w-[240px] cursor-pointer group"
                    >
                      <div className="relative aspect-video rounded-lg overflow-hidden bg-zinc-900">
                        <img
                          src={movie.backdrop || movie.thumbnail || FALLBACK_WIDE}
                          alt={movie.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <Play className="absolute bottom-2.5 left-2.5 w-4 h-4 fill-white text-white" />
                        <div className="absolute bottom-0 inset-x-0 h-[3px] bg-[#0e74ff]" />
                      </div>
                      <div className="mt-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{movie.title}</p>
                          <p className="text-xs text-white/50 mt-0.5">
                            {movie.year || '2025'} • 4K Ready
                          </p>
                        </div>
                        <MoreVertical className="w-4 h-4 text-white/50 shrink-0 mt-0.5" />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Peacock's Finest & Disney+ Originals (Exact match to Screenshot 3!) */}
            <section className="space-y-3">
              <h2 className="px-4 sm:px-8 md:px-12 text-lg sm:text-xl font-bold text-white">
                Peacock&apos;s Finest &amp; Disney+ Originals
              </h2>
              <div
                className="flex items-start gap-2.5 sm:gap-3.5 overflow-x-auto px-4 sm:px-8 md:px-12 pb-1 no-scrollbar"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                {peacocksFinest.map((movie, idx) => (
                  <div
                    key={`peacock-${movie.id}-${idx}`}
                    onClick={() => onSelectMovie(movie)}
                    className="flex-none w-[118px] sm:w-[152px] md:w-[172px] aspect-[2/3] rounded-lg overflow-hidden bg-zinc-900 cursor-pointer group active:scale-[0.97] transition-transform"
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
            </section>
          </div>
        </main>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 2. SEARCH TAB (Exact match to Screenshot 1!)                    */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'search' && (
        <main className="relative z-10 px-4 sm:px-8 md:px-12 pt-4 max-w-4xl mx-auto space-y-6">
          {/* Dark Search Bar with Mic Icon */}
          <div className="flex items-center h-12 px-4 rounded-xl bg-[#22242c] border border-white/15 focus-within:border-white/40 transition">
            <Search className="w-5 h-5 text-white/75 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for 'cricket', movies, shows..."
              autoFocus
              className="bg-transparent border-none focus:outline-none text-sm sm:text-base text-white placeholder:text-white/50 ml-3 w-full"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-white/60 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            ) : (
              <Mic className="w-5 h-5 text-white/75 shrink-0" />
            )}
          </div>

          {searchQuery.trim().length > 0 ? (
            <SearchBoxResults
              searchTerm={searchQuery}
              catalogMovies={movies}
              apiSearchResults={apiSearchResults}
              isSearchingApi={isSearchingApi}
              onSelectMovie={(m) => {
                recordSearch(m.title);
                onSelectMovie(m);
              }}
              onPlay={(m) => {
                recordSearch(m.title);
                onPlay(m);
              }}
              onClose={() => setSearchQuery('')}
              isDropdown={false}
              onSelectQuery={(q) => setSearchQuery(q)}
            />
          ) : (
            <>
              {/* Recent Searches Row */}
              {recentSearchMovies.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-white">Recent Searches</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentSearchTerms([]);
                        try {
                          localStorage.removeItem(RECENT_SEARCH_STORAGE_KEY);
                        } catch {}
                      }}
                      className="text-xs font-bold text-[#2582ff] hover:text-[#60a5fa]"
                    >
                      Clear All
                    </button>
                  </div>

                  <div className="flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar">
                    {recentSearchMovies.map((movie) => (
                      <div
                        key={`rec-${movie.id}`}
                        onClick={() => onSelectMovie(movie)}
                        className="flex-none w-36 sm:w-44 cursor-pointer group"
                      >
                        <div className="aspect-video rounded-lg overflow-hidden bg-zinc-900">
                          <img
                            src={movie.backdrop || movie.thumbnail || FALLBACK_WIDE}
                            alt={movie.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-white/85 truncate">
                          {movie.title}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Popular Searches in + Filter Pills */}
              <section className="space-y-3.5">
                <h2 className="text-lg font-bold text-white">Popular Searches in</h2>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {POPULAR_FILTERS.map((f) => {
                    const active = popularFilter === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setPopularFilter(f)}
                        className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap flex items-center gap-1.5 transition ${
                          active
                            ? 'bg-white/[0.12] border border-white/75 text-white'
                            : 'bg-white/[0.06] border border-white/10 text-white/65 hover:text-white'
                        }`}
                      >
                        {f === 'India' && <TrendingUp className="w-3.5 h-3.5" />}
                        <span>{f}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Signature Asymmetric Bento Masonry Grid (Exact match to Screenshot 1!) */}
                {popularSearchMovies.length >= 3 && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {/* Large Left Feature Tile spanning 2 cols & 2 rows */}
                    <div
                      onClick={() => onSelectMovie(popularSearchMovies[0])}
                      className="col-span-2 row-span-2 relative rounded-xl overflow-hidden bg-zinc-900 aspect-[3/4.2] cursor-pointer group"
                    >
                      <img
                        src={
                          popularSearchMovies[0].thumbnail ||
                          popularSearchMovies[0].poster ||
                          FALLBACK_POSTER
                        }
                        alt={popularSearchMovies[0].title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                      <div className="absolute inset-x-0 bottom-3 px-3 flex flex-col items-center text-center gap-1.5">
                        <p className="text-base sm:text-xl font-black text-white drop-shadow line-clamp-1">
                          {popularSearchMovies[0].title}
                        </p>
                        <span className="px-2.5 py-0.5 rounded bg-[#d9179b] text-[10px] font-black uppercase tracking-wider text-white">
                          NEW EPISODE DAILY
                        </span>
                      </div>
                    </div>

                    {/* Right Column: 2 Stacked Tiles */}
                    {popularSearchMovies.slice(1, 3).map((movie) => (
                      <div
                        key={`pop-side-${movie.id}`}
                        onClick={() => onSelectMovie(movie)}
                        className="relative rounded-xl overflow-hidden bg-zinc-900 cursor-pointer group"
                      >
                        <img
                          src={movie.thumbnail || movie.poster || FALLBACK_POSTER}
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <p className="absolute bottom-2 inset-x-2 text-xs font-bold text-white text-center truncate">
                          {movie.title}
                        </p>
                      </div>
                    ))}

                    {/* Lower Wide & Portrait Bento Row */}
                    {popularSearchMovies.slice(3, 9).map((movie, idx) => (
                      <div
                        key={`pop-rest-${movie.id}`}
                        onClick={() => onSelectMovie(movie)}
                        className={`${
                          idx % 2 === 0 ? 'col-span-2 aspect-video' : 'col-span-1 aspect-square'
                        } relative rounded-xl overflow-hidden bg-zinc-900 cursor-pointer group`}
                      >
                        <img
                          src={
                            idx % 2 === 0
                              ? movie.backdrop || movie.thumbnail || FALLBACK_WIDE
                              : movie.thumbnail || movie.poster || FALLBACK_POSTER
                          }
                          alt={movie.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                        <p className="absolute bottom-2 left-2.5 right-2.5 text-xs font-bold text-white truncate">
                          {movie.title}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 3. MY SPACE TAB (Exact match to Screenshot 4!)                  */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'myspace' && (
        <main className="relative z-10 px-4 sm:px-8 md:px-12 pt-4 max-w-3xl mx-auto space-y-6">
          {/* Top Bar: Star Logo Left + Help & Settings Right */}
          <div className="flex items-center justify-between">
            <JioHotstarStarIcon className="w-9 h-9 text-white" />
            <button
              type="button"
              onClick={() => setShowHubModal(true)}
              className="flex items-center gap-2 text-sm font-semibold text-white/90 hover:text-white transition"
            >
              <Settings className="w-5 h-5" />
              <span>Help &amp; Settings</span>
            </button>
          </div>

          {/* Subscription Plan + Signature Blue-to-Pink Upgrade Button */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <div className="flex items-center gap-1.5 text-amber-400 font-bold text-lg">
                <span>JioHotstar Super</span>
                <ChevronDown className="w-4 h-4" />
              </div>
              <p className="text-xs text-white/55 mt-0.5">4K UHD · All Devices Active</p>
            </div>

            <button
              type="button"
              onClick={() => setShowHubModal(true)}
              className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#0e74ff] via-[#7c2ae8] to-[#e11d74] text-white font-bold text-sm shadow-[0_8px_24px_rgba(225,29,116,0.35)] active:scale-95 transition"
            >
              Switch Hub
            </button>
          </div>

          {/* Profiles Selector Row (Exact match to Screenshot 4!) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Profiles</h2>
              <button
                type="button"
                onClick={onExit}
                className="flex items-center gap-1.5 text-xs font-semibold text-white/75 hover:text-white"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>GeminiStream</span>
              </button>
            </div>

            <div className="flex items-start gap-4 overflow-x-auto pb-1 no-scrollbar">
              {profiles.map((p) => {
                const selected = activeProfile === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setActiveProfile(p.name)}
                    className="flex flex-col items-center gap-2 shrink-0 focus:outline-none"
                  >
                    <JioSmileyAvatar size="lg" selected={selected} isKids={p.isKids} />
                    <span
                      className={`text-xs font-medium ${
                        selected ? 'text-white font-semibold' : 'text-white/65'
                      }`}
                    >
                      {p.name}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowHubModal(true)}
                className="flex flex-col items-center gap-2 shrink-0"
              >
                <span className="w-16 h-16 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 flex items-center justify-center text-white transition">
                  <Plus className="w-6 h-6" />
                </span>
                <span className="text-xs font-medium text-white/65">Add</span>
              </button>
            </div>
          </section>

          {/* Notifications Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white">Notifications</h2>
                <span className="w-5 h-5 rounded-full bg-[#e11d48] text-white text-[11px] font-bold flex items-center justify-center">
                  2
                </span>
              </div>
              <ChevronRight className="w-5 h-5 text-white/60" />
            </div>

            {jioBasePool[0] && (
              <div
                onClick={() => onSelectMovie(jioBasePool[0])}
                className="p-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 flex items-center justify-between gap-3 cursor-pointer transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={jioBasePool[0].backdrop || jioBasePool[0].thumbnail || FALLBACK_WIDE}
                    alt={jioBasePool[0].title}
                    className="w-20 aspect-video rounded-lg object-cover shrink-0 bg-zinc-900"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                      HAND-PICKED FOR YOU
                    </p>
                    <p className="text-sm font-semibold text-white truncate mt-0.5">
                      Watch {jioBasePool[0].title}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-white/60 shrink-0" />
              </div>
            )}
          </section>

          {/* Continue Watching for Active Profile */}
          {continueWatchingItems.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-white">
                Continue Watching for {activeProfile}
              </h2>
              <div className="flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar">
                {continueWatchingItems.slice(0, 6).map((item) => (
                  <div
                    key={`ms-cw-${item.movie.id}`}
                    onClick={() => onPlay(item.movie)}
                    className="flex-none w-48 cursor-pointer group"
                  >
                    <div className="relative aspect-video rounded-lg overflow-hidden bg-zinc-900">
                      <img
                        src={item.movie.backdrop || item.movie.thumbnail || FALLBACK_WIDE}
                        alt={item.movie.title}
                        className="w-full h-full object-cover"
                      />
                      <Play className="absolute bottom-2 left-2.5 w-4 h-4 fill-white text-white" />
                      <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/25">
                        <div
                          className="h-full bg-[#0e74ff]"
                          style={{ width: `${Math.min(100, Math.max(15, item.progress || 35))}%` }}
                        />
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-white truncate">
                      {item.movie.title}
                    </p>
                    <p className="text-xs text-white/50">
                      {Math.max(12, 100 - (item.progress || 25))}m left
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Watchlist / Quick Return to GeminiStream */}
          <div className="pt-2 space-y-3">
            {savedWatchlist.length > 0 && (
              <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-[#e11d74]" />
                    Saved Watchlist ({savedWatchlist.length})
                  </span>
                </div>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
                  {savedWatchlist.slice(0, 8).map((m) => (
                    <img
                      key={`wl-${m.id}`}
                      src={m.thumbnail || m.poster || FALLBACK_POSTER}
                      alt={m.title}
                      onClick={() => onSelectMovie(m)}
                      className="w-20 aspect-[2/3] rounded-lg object-cover shrink-0 cursor-pointer"
                    />
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onExit}
              className="w-full h-12 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to GeminiStream Home</span>
            </button>
          </div>
        </main>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* PORTALED FLOATING GLASS PILL + 3-TAB BOTTOM BAR (Fixed to Body) */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {activeTab === 'home' && (
              <div
                className="fixed left-0 right-0 z-[65] pointer-events-none flex flex-col items-center px-4 gap-2"
                style={{ bottom: 'calc(74px + env(safe-area-inset-bottom, 0px))' }}
              >
                {showFloatingDrawer && (
                  <div className="pointer-events-auto bg-[#14172a]/96 backdrop-blur-2xl border border-white/15 rounded-2xl p-2 flex items-center gap-2 shadow-2xl">
                    {(['All', 'TV', 'Movies', 'Sports'] as JioContentFilter[]).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setContentFilter(item);
                          setShowFloatingDrawer(false);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                          contentFilter === item
                            ? 'bg-gradient-to-r from-[#0e74ff] to-[#e11d74] text-white'
                            : 'text-white/75 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {item === 'All' ? 'All Home' : item}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setShowFloatingDrawer(false);
                        setShowHubModal(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-amber-300 hover:bg-white/10 transition"
                    >
                      Hubs
                    </button>
                  </div>
                )}

                <div className="pointer-events-auto flex items-center gap-2.5">
                  <div className="h-12 px-5 rounded-full bg-gradient-to-r from-[#131a36]/92 via-[#24163d]/92 to-[#331338]/92 backdrop-blur-2xl border border-white/20 shadow-[0_12px_36px_rgba(0,0,0,0.85)] flex items-center gap-4 text-sm font-bold text-white">
                    <button
                      type="button"
                      onClick={() => {
                        setContentFilter((prev) => (prev === 'TV' ? 'All' : 'TV'));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`transition ${
                        contentFilter === 'TV' ? 'text-[#38bdf8]' : 'text-white/90 hover:text-white'
                      }`}
                    >
                      TV
                    </button>

                    <span className="w-px h-4 bg-white/20" />

                    <button
                      type="button"
                      onClick={() => {
                        setContentFilter((prev) => (prev === 'Movies' ? 'All' : 'Movies'));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`transition ${
                        contentFilter === 'Movies' ? 'text-[#38bdf8]' : 'text-white/90 hover:text-white'
                      }`}
                    >
                      Movies
                    </button>

                    <span className="w-px h-4 bg-white/20" />

                    <button
                      type="button"
                      onClick={() => {
                        setContentFilter((prev) => (prev === 'Sports' ? 'All' : 'Sports'));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`transition ${
                        contentFilter === 'Sports' ? 'text-[#38bdf8]' : 'text-white/90 hover:text-white'
                      }`}
                    >
                      Sports
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowFloatingDrawer((prev) => !prev)}
                      className="pl-1 text-white/85 hover:text-white transition"
                      aria-label="More categories"
                    >
                      <ChevronUp
                        className={`w-4 h-4 transition-transform ${showFloatingDrawer ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('search')}
                    className="w-12 h-12 rounded-full bg-gradient-to-br from-[#162040]/95 to-[#2d163b]/95 backdrop-blur-2xl border border-white/20 flex items-center justify-center text-white shadow-[0_12px_32px_rgba(0,0,0,0.85)] active:scale-90 transition"
                    aria-label="Voice & quick search"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}

            <nav
              aria-label="JioHotstar navigation"
              className="fixed bottom-0 left-0 right-0 z-[70] min-h-16 bg-[#0a0b0f]/96 backdrop-blur-2xl border-t border-white/[0.08]"
              style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
              <div className="max-w-lg mx-auto h-16 grid grid-cols-3 items-center">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('home');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`relative flex flex-col items-center justify-center gap-1 h-full transition ${
                    activeTab === 'home' ? 'text-white' : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  {activeTab === 'home' && (
                    <span className="pointer-events-none absolute inset-x-6 bottom-0 h-12 bg-[radial-gradient(ellipse_at_bottom,rgba(14,116,255,0.28),transparent_70%)]" />
                  )}
                  <JioHotstarStarIcon className="w-6 h-6 relative z-10" />
                  {activeTab === 'home' && (
                    <span className="text-[11px] font-semibold leading-none relative z-10">Home</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('search');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`relative flex flex-col items-center justify-center gap-1 h-full transition ${
                    activeTab === 'search' ? 'text-white' : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  {activeTab === 'search' && (
                    <span className="pointer-events-none absolute inset-x-6 bottom-0 h-12 bg-[radial-gradient(ellipse_at_bottom,rgba(14,116,255,0.28),transparent_70%)]" />
                  )}
                  <Search className="w-6 h-6 relative z-10" />
                  {activeTab === 'search' && (
                    <span className="text-[11px] font-semibold leading-none relative z-10">Search</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('myspace');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`relative flex flex-col items-center justify-center gap-1 h-full transition ${
                    activeTab === 'myspace' ? 'text-white' : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  {activeTab === 'myspace' && (
                    <span className="pointer-events-none absolute inset-x-6 bottom-0 h-12 bg-[radial-gradient(ellipse_at_bottom,rgba(14,116,255,0.28),transparent_70%)]" />
                  )}
                  <span className="relative z-10">
                    <JioSmileyAvatar size="sm" showDot={true} />
                  </span>
                  {activeTab === 'myspace' && (
                    <span className="text-[11px] font-semibold leading-none relative z-10">My Space</span>
                  )}
                </button>
              </div>
            </nav>
          </>,
          document.body
        )}

      {/* Switch OTT Hub / Settings Sheet */}
      {showHubModal && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowHubModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-[#12131c] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-2xl p-5 pb-8 sm:pb-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <JioHotstarStarIcon className="w-6 h-6 text-white" />
                <span className="text-base font-bold text-white">JioHotstar Hub</span>
              </div>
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
              className="w-full px-4 py-3 rounded-xl bg-gradient-to-r from-[#0e74ff] via-[#7c2ae8] to-[#e11d74] text-white font-bold text-sm flex items-center justify-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to GeminiStream Home</span>
            </button>

            <div>
              <p className="text-xs font-semibold text-white/50 mb-2.5 flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Switch OTT App</span>
              </p>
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

export default JioHotstarReplica;
