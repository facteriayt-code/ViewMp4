import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Plus,
  Check,
  Search,
  X,
  Home,
  Bookmark,
  MoreVertical,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ExternalLink,
  Share2,
  SlidersHorizontal
} from 'lucide-react';
import { Movie, ContinueWatchingItem } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import {
  getContinueWatchingList,
  removeContinueWatching,
  subscribeToContinueWatching
} from '../services/continueWatchingService.ts';
import { toggleSaveMovie, getSavedMovieIdSet } from '../services/userLibraryService.ts';
import {
  searchWatchmode,
  WatchmodeSearchResult,
  convertSearchResultToMovie
} from '../services/watchmodeService.ts';
import { isTvOrSeries } from '../services/streamService.ts';

interface MaxReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

type MaxTopTab = 'Home' | 'Series' | 'Movies' | 'HBO' | 'New & Notable';
type MaxBottomTab = 'home' | 'mystuff' | 'search';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_CLIENT_KEY = 'f2d7e0c259b5c3e12c6293d6c1e9d072';

const TMDB_TV_GENRES: Record<number, string> = {
  10759: 'Action & Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  9648: 'Mystery',
  10765: 'Sci-Fi & Fantasy',
  10768: 'War & Politics'
};

function dedupeMovies(list: Movie[]): Movie[] {
  const seen = new Set<string>();
  const out: Movie[] = [];
  for (const m of list) {
    if (!m || !m.id) continue;
    const titleKey = (m.title || '').toLowerCase().trim();
    if (seen.has(m.id) || (titleKey && seen.has(titleKey))) continue;
    seen.add(m.id);
    if (titleKey) seen.add(titleKey);
    out.push(m);
  }
  return out;
}

function getPrimaryGenre(genre?: string): string {
  if (!genre) return 'Drama';
  const clean = genre
    .split(/[,/|·]+/)
    .map((g) => g.trim())
    .filter((g) => g && !/^tv\s*series$/i.test(g) && !/^series$/i.test(g));
  return clean[0] || 'Drama';
}

// Resilient Artwork Image (Zero-Broken-Image Policy)
const MaxArtwork: React.FC<{
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}> = ({ src, fallbackSrc, alt, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);
  const [activeSrc, setActiveSrc] = useState(src || fallbackSrc || '');

  useEffect(() => {
    setFailed(false);
    setActiveSrc(src || fallbackSrc || '');
  }, [src, fallbackSrc]);

  if (!activeSrc || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#1b1445] via-[#120b2c] to-[#080712] flex flex-col items-center justify-center p-3 text-center">
        <span className="text-[16px] font-black tracking-tight text-white/55 lowercase mb-1">
          max
        </span>
        <span className="text-xs font-semibold text-white/80 line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      className={className}
      onError={() => {
        if (fallbackSrc && activeSrc !== fallbackSrc) {
          setActiveSrc(fallbackSrc);
        } else {
          setFailed(true);
        }
      }}
    />
  );
};

export const MaxReplica: React.FC<MaxReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie
}) => {
  const [topTab, setTopTab] = useState<MaxTopTab>('Home');
  const [bottomTab, setBottomTab] = useState<MaxBottomTab>('home');
  const [heroIndex, setHeroIndex] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [expandedHboCardId, setExpandedHboCardId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Live TMDb HBO & Max Originals (Networks 49 HBO + 3186 Max)
  const [liveMaxSeries, setLiveMaxSeries] = useState<Movie[]>([]);

  // Saved & Continue Watching
  const [savedIds, setSavedIds] = useState<Set<string>>(() => getSavedMovieIdSet());
  const [continueWatchingItems, setContinueWatchingItems] = useState<ContinueWatchingItem[]>(() =>
    getContinueWatchingList()
  );

  // Max Search screen state (matches middle phone in attached Max mockup!)
  const [searchQuery, setSearchQuery] = useState('');
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const searchSeqRef = useRef(0);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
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

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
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
        setExpandedHboCardId(null);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Fetch live HBO + Max Originals from TMDb (Euphoria, House of the Dragon, The Last of Us, The Penguin, White Lotus, Succession, etc.)
  useEffect(() => {
    let active = true;
    const loadHboMax = async () => {
      try {
        const res = await fetch(
          `${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_CLIENT_KEY}&with_networks=49|3186&sort_by=popularity.desc&page=1`
        );
        if (!res.ok || !active) return;
        const json = await res.json().catch(() => ({}));
        const mapped: Movie[] = (json.results || [])
          .filter((r: any) => r.backdrop_path || r.poster_path)
          .slice(0, 18)
          .map((item: any, idx: number) => {
            const firstGenre =
              Array.isArray(item.genre_ids) && item.genre_ids.length > 0
                ? TMDB_TV_GENRES[item.genre_ids[0]] || 'Drama'
                : 'Drama';
            const year = item.first_air_date ? parseInt(item.first_air_date.slice(0, 4), 10) : 2024;
            return {
              id: `tmdb_tv_${item.id}`,
              tmdbId: item.id,
              watchmodeId: item.id,
              title: item.name || item.original_name || 'HBO Original',
              description:
                item.overview ||
                'Critically acclaimed HBO & Max Original streaming in 4K Dolby Vision and Dolby Atmos.',
              thumbnail: item.poster_path
                ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
                : item.backdrop_path
                  ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}`
                  : '',
              backdrop: item.backdrop_path
                ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}`
                : item.poster_path
                  ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
                  : '',
              videoUrl: '',
              genre: firstGenre,
              year: Number.isFinite(year) ? year : 2024,
              rating: 'TV-MA',
              views: 5200000 - idx * 160000,
              userRating: item.vote_average ? Math.round(item.vote_average * 10) / 10 : 8.4,
              isTv: true,
              streamingSources: [
                { source_id: 387, name: 'Max', type: 'sub', web_url: 'https://www.max.com' }
              ]
            };
          });
        if (active && mapped.length > 0) setLiveMaxSeries(mapped);
      } catch {
        // Fallback smoothly to local verified Max catalog
      }
    };
    loadHboMax();
    return () => {
      active = false;
    };
  }, []);

  // Verified local Max/HBO catalog
  const localMaxMovies = useMemo(() => {
    const strict = movies.filter((m) => isMovieOnPlatform(m, 'max'));
    const signature = movies.filter((m) =>
      /house of the dragon|game of thrones|the last of us|euphoria|the penguin|succession|sopranos|white lotus|true detective|chernobyl|dune|batman|dark knight|barbie|wonka|furiosa|beetlejuice|matrix|inception/i.test(
        m.title || ''
      )
    );
    return dedupeMovies([...strict, ...signature]);
  }, [movies]);

  // Combined Max catalog
  const maxCatalog = useMemo(() => {
    return dedupeMovies([...localMaxMovies, ...liveMaxSeries]);
  }, [localMaxMovies, liveMaxSeries]);

  // Filtered by top tab (Home | Series | Movies | HBO | New & Notable)
  const tabPool = useMemo(() => {
    if (topTab === 'Series') return maxCatalog.filter((m) => isTvOrSeries(m) || !!m.isTv);
    if (topTab === 'Movies') return maxCatalog.filter((m) => !isTvOrSeries(m) && !m.isTv);
    if (topTab === 'HBO') {
      const hbo = maxCatalog.filter((m) =>
        isTvOrSeries(m) ||
        /hbo|euphoria|dragon|thrones|last of us|penguin|succession|sopranos|wire|chernobyl|white lotus|true detective/i.test(
          `${m.title} ${m.genre}`
        )
      );
      return hbo.length > 0 ? hbo : maxCatalog;
    }
    if (topTab === 'New & Notable') {
      return [...maxCatalog].sort((a, b) => (b.year || 0) - (a.year || 0));
    }
    return maxCatalog;
  }, [maxCatalog, topTab]);

  // Hero Carousel Playlist
  const heroPlaylist = useMemo(() => {
    const priority = [
      'the last of us',
      'house of the dragon',
      'the penguin',
      'euphoria',
      'dune: part two',
      'the batman'
    ];
    const sorted = [...tabPool].sort((a, b) => {
      const al = (a.title || '').toLowerCase();
      const bl = (b.title || '').toLowerCase();
      const ai = priority.findIndex((p) => al.includes(p));
      const bi = priority.findIndex((p) => bl.includes(p));
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return (b.views || 0) - (a.views || 0);
    });
    return sorted.slice(0, 6);
  }, [tabPool]);

  useEffect(() => {
    setHeroIndex(0);
  }, [topTab]);

  // Gentle auto-advance on hero
  useEffect(() => {
    if (bottomTab !== 'home' || heroPlaylist.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroPlaylist.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [bottomTab, heroPlaylist.length]);

  const activeHero = heroPlaylist[heroIndex % Math.max(1, heroPlaylist.length)] || maxCatalog[0] || movies[0];

  // Curated Max Rows
  const seriesForYou = useMemo(() => {
    return maxCatalog.filter((m) => isTvOrSeries(m) || !!m.isTv).slice(0, 12);
  }, [maxCatalog]);

  const hboSpotlightCards = useMemo(() => {
    const order = ['euphoria', 'the last of us', 'house of the dragon', 'the penguin', 'the white lotus', 'succession'];
    const sorted = [...seriesForYou].sort((a, b) => {
      const al = (a.title || '').toLowerCase();
      const bl = (b.title || '').toLowerCase();
      const ai = order.findIndex((p) => al.includes(p));
      const bi = order.findIndex((p) => bl.includes(p));
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return (b.userRating || 0) - (a.userRating || 0);
    });
    return sorted.slice(0, 6);
  }, [seriesForYou]);

  const blockbusterMoviesRow = useMemo(() => {
    return maxCatalog.filter((m) => !isTvOrSeries(m) && !m.isTv).slice(0, 12);
  }, [maxCatalog]);

  const dcUniverseRow = useMemo(() => {
    const dc = dedupeMovies([...maxCatalog, ...movies]).filter((m) =>
      /batman|dark knight|penguin|joker|titans|blue beetle|superman|aquaman|flash|suicide|justice|gotham/i.test(
        `${m.title} ${m.description}`
      )
    );
    return dc.length > 0 ? dc.slice(0, 12) : blockbusterMoviesRow;
  }, [maxCatalog, movies, blockbusterMoviesRow]);

  // Saved Watchlist items
  const savedMoviesList = useMemo(() => {
    return dedupeMovies([...maxCatalog, ...movies]).filter((m) => savedIds.has(m.id));
  }, [maxCatalog, movies, savedIds]);

  // Live search for Max Search tab (exact landscape list layout from attached Max image!)
  useEffect(() => {
    const term = searchQuery.trim();
    if (!term) {
      setApiSearchResults([]);
      setIsSearchingApi(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setIsSearchingApi(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchWatchmode(term);
        if (seq === searchSeqRef.current) {
          setApiSearchResults(res || []);
        }
      } catch {
        // ignore
      } finally {
        if (seq === searchSeqRef.current) setIsSearchingApi(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Combined Max Search results (matches middle phone in Image 2!)
  const maxSearchResults = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const combinedLocal = dedupeMovies([...maxCatalog, ...movies]);

    if (!term) {
      // Show curated Max spotlight list when query is empty
      return combinedLocal.slice(0, 14);
    }

    const localMatches = combinedLocal.filter((m) => {
      const t = (m.title || '').toLowerCase();
      const g = (m.genre || '').toLowerCase();
      return t.includes(term) || g.includes(term);
    });

    const convertedApi = apiSearchResults.map((item) => {
      const isTv = item.type === 'tv_series' || item.type === 'tv';
      return { ...convertSearchResultToMovie(item), isTv };
    });

    return dedupeMovies([...localMatches, ...convertedApi]).slice(0, 24);
  }, [searchQuery, maxCatalog, movies, apiSearchResults]);

  const handleToggleMyList = (movie: Movie, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const added = toggleSaveMovie(movie);
    showToast(added ? `Saved "${movie.title}" to My Stuff` : `Removed "${movie.title}" from My Stuff`);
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

  const handleSwitchBottomTab = (tab: MaxBottomTab) => {
    setBottomTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      className="min-h-screen text-white font-sans select-none overflow-x-clip pb-28 relative"
      style={{
        background:
          bottomTab === 'search'
            ? 'linear-gradient(180deg, #1b1b59 0%, #161342 42%, #0a0817 100%)'
            : 'linear-gradient(180deg, #0b0918 0%, #090614 48%, #07050e 100%)'
      }}
    >
      {/* Subtle Ambient Max Royal Indigo Top Glow */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[440px] z-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(56, 44, 184, 0.32) 0%, rgba(92, 33, 182, 0.14) 45%, rgba(7, 5, 14, 0) 100%)'
        }}
      />

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[90] px-4 py-2 rounded-full bg-[#1a1633]/95 border border-violet-400/40 text-xs font-semibold text-white shadow-2xl whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* 1. Sticky Max Top Header (Exact match to Image 2 right phone: bold white "max" + circular avatar + Home | Series | Movies | HBO | New & Notable) */}
      <header
        className={`sticky top-0 z-40 transition-colors duration-200 ${
          scrolled || bottomTab !== 'home'
            ? 'bg-[#0b0918]/92 backdrop-blur-2xl border-b border-white/[0.08]'
            : 'bg-gradient-to-b from-[#07050e]/92 via-[#07050e]/55 to-transparent'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-2.5 pb-1.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExit}
              className="min-w-[36px] min-h-[40px] -ml-2 rounded-full flex items-center justify-center text-white/70 hover:text-white transition"
              title="Back to GeminiStream"
              aria-label="Back to GeminiStream"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setBottomTab('home');
                setTopTab('Home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-[28px] sm:text-[32px] font-black tracking-tight text-white lowercase leading-none hover:opacity-90 transition active:scale-95"
              style={{ letterSpacing: '-0.04em' }}
            >
              max
            </button>
          </div>

          {/* Right: Circular Profile Avatar / Platform Switcher */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setShowProfileMenu((prev) => !prev)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-end"
              aria-label="Profile and Platform Switcher"
            >
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#3b29d9] to-[#7c3aed] border-2 border-white/75 text-[11px] font-extrabold text-white flex items-center justify-center shadow-[0_0_16px_rgba(99,102,241,0.5)] transition active:scale-95">
                M
              </span>
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 top-12 w-60 max-h-[75vh] overflow-y-auto bg-[#131029]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.95)] p-1.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    onExit();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-bold text-violet-300 hover:bg-white/[0.08] transition"
                >
                  <span className="flex items-center gap-2">
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to GeminiStream</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                </button>

                <div className="my-1 border-t border-white/10" />
                <p className="px-3 py-1 text-[11px] font-semibold text-white/45">Switch Platform</p>

                {(
                  [
                    { id: 'netflix', label: 'Netflix' },
                    { id: 'prime', label: 'Prime Video' },
                    { id: 'disney', label: 'JioHotstar' },
                    { id: 'appletv', label: 'Apple TV+' },
                    { id: 'hulu', label: 'Hulu' },
                    { id: 'crunchyroll', label: 'Crunchyroll' },
                    { id: 'sonyliv', label: 'SonyLIV' },
                    { id: 'zee5', label: 'ZEE5' }
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      onSelectPlatform(p.id);
                    }}
                    className="w-full min-h-[42px] flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-white/90 hover:bg-white/[0.08] transition"
                  >
                    <span>{p.label}</span>
                    <ChevronRight className="w-4 h-4 text-white/45" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Top Category Navigation Row: Home | Series | Movies | HBO | New & Notable (Exact match to Image 2!) */}
        {bottomTab === 'home' && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-2 pt-0.5">
            <div className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar">
              {(['Home', 'Series', 'Movies', 'HBO', 'New & Notable'] as MaxTopTab[]).map((tab) => {
                const isActive = topTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTopTab(tab)}
                    className={`relative pb-2 text-[13px] sm:text-[14px] whitespace-nowrap shrink-0 transition-colors ${
                      tab === 'HBO' ? 'font-black tracking-wide' : 'font-semibold'
                    } ${isActive ? 'text-white' : 'text-white/60 hover:text-white/90'}`}
                  >
                    {tab}
                    {isActive && (
                      <span className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full bg-white" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* 2. Main Content */}
      <main className="relative z-10 max-w-[1440px] mx-auto">
        {bottomTab === 'home' ? (
          /* ──────────────────────────────────────────────────────────
             MAX HOME FEED — Cinematic Hero + Series for you + HBO Originals Cards
          ────────────────────────────────────────────────────────── */
          <div className="space-y-8 pb-8">
            {/* 1. Full-Bleed Cinematic Max Hero Billboard (Exact match to Image 2 right phone!) */}
            {activeHero && (
              <section
                onTouchStart={handleHeroTouchStart}
                onTouchEnd={handleHeroTouchEnd}
                className="relative w-full h-[60vh] min-h-[420px] max-h-[600px] -mt-[86px] pt-[86px] overflow-hidden flex items-end"
              >
                <div className="absolute inset-0">
                  <MaxArtwork
                    src={activeHero.backdrop || activeHero.thumbnail || activeHero.poster}
                    fallbackSrc={activeHero.thumbnail || activeHero.poster}
                    alt={activeHero.title}
                    className="w-full h-full object-cover object-top"
                  />
                  {/* Smooth Max Dark Vignette */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(8,6,18,0.58) 0%, rgba(8,6,18,0.12) 32%, rgba(9,6,20,0.75) 70%, rgba(9,6,20,1) 100%)'
                    }}
                  />
                </div>

                {/* Desktop Carousel Arrows */}
                {heroPlaylist.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex((prev) => (prev - 1 + heroPlaylist.length) % heroPlaylist.length)
                      }
                      aria-label="Previous spotlight"
                      className="hidden sm:flex absolute left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white transition"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroIndex((prev) => (prev + 1) % heroPlaylist.length)}
                      aria-label="Next spotlight"
                      className="hidden sm:flex absolute right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white transition"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                {/* Centered Hero Stack (Title, Year · Rating, 2-line Synopsis, CTAs, Dots) */}
                <div className="relative z-10 w-full px-5 sm:px-10 pb-5 flex flex-col items-center text-center space-y-2.5 max-w-2xl mx-auto">
                  <span className="text-[11px] font-bold tracking-[0.2em] uppercase text-violet-300/95">
                    {isTvOrSeries(activeHero) || activeHero.isTv ? 'HBO Original Series' : 'Max Featured Film'}
                  </span>

                  <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black uppercase tracking-tight text-white leading-[0.98] drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)] line-clamp-2 text-balance">
                    {activeHero.title}
                  </h1>

                  <p className="text-[12px] font-medium text-white/75">
                    {activeHero.year || 2024} · {isTvOrSeries(activeHero) || activeHero.isTv ? 'TV Series' : 'Movie'} · {activeHero.rating || 'TV-MA'} · {getPrimaryGenre(activeHero.genre)}
                  </p>

                  <p className="text-[12.5px] sm:text-[13.5px] text-white/80 line-clamp-2 leading-relaxed max-w-lg">
                    {activeHero.description}
                  </p>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-center gap-2.5 pt-1.5">
                    <button
                      type="button"
                      onClick={() => onPlay(activeHero)}
                      className="min-h-[42px] px-7 rounded-full bg-[#6d28d9] hover:bg-[#7c3aed] text-white font-bold text-[13px] inline-flex items-center gap-2 shadow-[0_8px_24px_rgba(109,40,217,0.45)] transition active:scale-95 whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Play</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectMovie(activeHero)}
                      className="min-h-[42px] px-5 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white font-semibold text-[13px] inline-flex items-center gap-1.5 transition active:scale-95 whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Episodes &amp; Info</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleToggleMyList(activeHero, e)}
                      aria-label={savedIds.has(activeHero.id) ? 'Saved in My Stuff' : 'Save to My Stuff'}
                      className="w-[42px] h-[42px] rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition active:scale-95 shrink-0"
                    >
                      {savedIds.has(activeHero.id) ? (
                        <Check className="w-4 h-4 text-violet-300" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {/* Pagination Dots (Exact match to Image 2!) */}
                  {heroPlaylist.length > 1 && (
                    <div className="flex items-center gap-2 pt-2">
                      {heroPlaylist.map((h, i) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setHeroIndex(i)}
                          aria-label={`Spotlight ${i + 1}`}
                          className={`w-1.5 h-1.5 rounded-full transition-all ${
                            i === heroIndex ? 'bg-white scale-125' : 'bg-white/35 hover:bg-white/60'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* 2. "Series for you" Row (Exact heading & poster styling from Image 2!) */}
            {seriesForYou.length > 0 && (
              <section className="space-y-3">
                <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                  <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                    Series for you
                  </h2>
                </div>

                <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                  {seriesForYou.map((movie) => (
                    <div
                      key={movie.id}
                      onClick={() => onSelectMovie(movie)}
                      className="w-[40vw] min-w-[144px] max-w-[175px] sm:w-[178px] sm:max-w-none lg:w-[196px] shrink-0 snap-start cursor-pointer group space-y-2"
                    >
                      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#151129] border border-white/[0.08] group-hover:border-violet-400/60 transition-all duration-200 shadow-lg">
                        <MaxArtwork
                          src={movie.thumbnail || movie.poster || movie.backdrop}
                          fallbackSrc={movie.backdrop}
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition" />
                      </div>
                      <div className="px-0.5">
                        <h3 className="text-[13px] font-semibold text-white line-clamp-1 group-hover:text-violet-300 transition-colors">
                          {movie.title}
                        </h3>
                        <p className="text-[11px] text-white/55">
                          {getPrimaryGenre(movie.genre)} · {movie.year || 2024}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 3. Continue Watching Row */}
            {continueWatchingItems.length > 0 && (
              <section className="space-y-3">
                <div className="px-4 sm:px-6 lg:px-10">
                  <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                    Continue Watching
                  </h2>
                </div>

                <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                  {continueWatchingItems.slice(0, 10).map((item, idx) => {
                    const pct = Math.min(100, Math.max(8, Math.round(item.progress || 28)));
                    return (
                      <div
                        key={`${item.movie.id}-${item.lastWatchedAt || idx}`}
                        onClick={() =>
                          onPlay({
                            ...item.movie,
                            initialSeason: item.season ?? item.movie.initialSeason,
                            initialEpisode: item.episode ?? item.movie.initialEpisode
                          })
                        }
                        className="w-[68vw] max-w-[260px] sm:w-[275px] sm:max-w-none shrink-0 snap-start cursor-pointer group space-y-2"
                      >
                        <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-[#151129] border border-white/[0.08] group-hover:border-violet-400/60 transition">
                          <MaxArtwork
                            src={item.movie.backdrop || item.movie.thumbnail || item.movie.poster}
                            fallbackSrc={item.movie.thumbnail || item.movie.poster}
                            alt={item.movie.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeContinueWatching(item.movie.id);
                            }}
                            aria-label="Remove from Continue Watching"
                            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black text-white/80 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1.5">
                            <div className="flex items-center gap-1.5 text-white">
                              <Play className="w-3.5 h-3.5 fill-violet-400 text-violet-400" />
                              <span className="text-[11px] font-bold">
                                {item.season && item.episode ? `S${item.season} E${item.episode}` : 'Resume'}
                              </span>
                            </div>
                            <div className="w-full h-1 rounded-full bg-white/25 overflow-hidden">
                              <div
                                className="h-full bg-[#7c3aed] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <h3 className="text-[13px] font-semibold text-white line-clamp-1 px-0.5">
                          {item.movie.title}
                        </h3>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 4. HBO Max Originals Interactive Showcase Cards (Inspired directly by Image 1 HBO Max expandable dark-violet cards!) */}
            {hboSpotlightCards.length > 0 && (
              <section className="px-4 sm:px-6 lg:px-10 space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                      HBO Max Originals
                    </h2>
                    <p className="text-xs text-white/55 mt-0.5">
                      Tap a showcase card for quick preview or full season episodes
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {hboSpotlightCards.map((movie) => {
                    const isExpanded = expandedHboCardId === movie.id;
                    return (
                      <div
                        key={movie.id}
                        className={`rounded-2xl overflow-hidden border transition-all duration-200 ${
                          isExpanded
                            ? 'bg-[#0b0816] border-violet-500/50 shadow-[0_20px_50px_rgba(109,40,217,0.28)]'
                            : 'bg-[#120c24] border-white/[0.08] hover:border-violet-400/40'
                        }`}
                      >
                        <div
                          onClick={() =>
                            setExpandedHboCardId((prev) => (prev === movie.id ? null : movie.id))
                          }
                          className="relative aspect-[16/9] cursor-pointer overflow-hidden group"
                        >
                          <MaxArtwork
                            src={movie.backdrop || movie.thumbnail || movie.poster}
                            fallbackSrc={movie.thumbnail || movie.poster}
                            alt={movie.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0816] via-black/25 to-transparent" />
                          {isExpanded && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedHboCardId(null);
                              }}
                              aria-label="Collapse preview"
                              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center transition"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                          <div className="absolute bottom-3 left-4 right-4">
                            <span className="block text-[10px] font-extrabold uppercase tracking-[0.2em] text-violet-300">
                              HBO Original
                            </span>
                            <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white drop-shadow line-clamp-1">
                              {movie.title}
                            </h3>
                          </div>
                        </div>

                        {/* Expandable HBO Max Preview Drawer (Exact match to Image 1 middle panel!) */}
                        {isExpanded && (
                          <div className="p-4 space-y-3 bg-[#0b0816]">
                            <p className="text-xs text-white/60">
                              {movie.year || 2024} | 58 Min | {movie.rating || 'TV-MA'}
                            </p>
                            <p className="text-xs text-white/80 leading-relaxed line-clamp-3">
                              {movie.description}
                            </p>
                            <div className="flex items-center gap-2.5 pt-1">
                              <button
                                type="button"
                                onClick={() => onPlay(movie)}
                                className="flex-1 min-h-[42px] rounded-full bg-[#6d28d9] hover:bg-[#7c3aed] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-95"
                              >
                                <Play className="w-4 h-4 fill-white" />
                                <span>Play</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectMovie(movie)}
                                title="Seasons & Episodes"
                                className="min-h-[42px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                              >
                                Seasons
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigator.clipboard
                                    ?.writeText(`${window.location.origin}?v=${movie.id}&platform=max`)
                                    .then(() => showToast('Link copied!'))
                                    .catch(() => {});
                                }}
                                aria-label="Share"
                                className="w-[42px] h-[42px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0"
                              >
                                <Share2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 5. DC Universe & Warner Bros. Epics */}
            {dcUniverseRow.length > 0 && (
              <section className="space-y-3">
                <div className="px-4 sm:px-6 lg:px-10">
                  <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                    DC Universe &amp; Warner Bros.
                  </h2>
                </div>

                <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                  {dcUniverseRow.map((movie) => (
                    <div
                      key={movie.id}
                      onClick={() => onSelectMovie(movie)}
                      className="w-[68vw] max-w-[265px] sm:w-[280px] sm:max-w-none shrink-0 snap-start cursor-pointer group space-y-2"
                    >
                      <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-[#151129] border border-white/[0.08] group-hover:border-violet-400/60 transition">
                        <MaxArtwork
                          src={movie.backdrop || movie.thumbnail || movie.poster}
                          fallbackSrc={movie.thumbnail || movie.poster}
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <div className="absolute bottom-2.5 left-3 right-3">
                          <h3 className="text-sm font-bold text-white line-clamp-1 drop-shadow">
                            {movie.title}
                          </h3>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 6. Blockbuster Movies on Max */}
            {blockbusterMoviesRow.length > 0 && (
              <section className="space-y-3">
                <div className="px-4 sm:px-6 lg:px-10">
                  <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                    Blockbuster Movies
                  </h2>
                </div>

                <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                  {blockbusterMoviesRow.map((movie) => (
                    <div
                      key={movie.id}
                      onClick={() => onSelectMovie(movie)}
                      className="w-[38vw] min-w-[140px] max-w-[170px] sm:w-[175px] sm:max-w-none shrink-0 snap-start cursor-pointer group space-y-1.5"
                    >
                      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#151129] border border-white/[0.08] group-hover:border-violet-400/60 transition">
                        <MaxArtwork
                          src={movie.thumbnail || movie.poster || movie.backdrop}
                          fallbackSrc={movie.backdrop}
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <h3 className="text-[13px] font-semibold text-white line-clamp-1 px-0.5 group-hover:text-violet-300 transition-colors">
                        {movie.title}
                      </h3>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : bottomTab === 'mystuff' ? (
          /* ──────────────────────────────────────────────────────────
             MY STUFF TAB — Saved Watchlist
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-5 pb-10 space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                My Stuff
              </h1>
              <p className="text-xs text-white/55 mt-0.5">
                {savedMoviesList.length} saved titles on Max
              </p>
            </div>

            {savedMoviesList.length === 0 ? (
              <div className="rounded-2xl bg-[#130e26] border border-white/[0.08] py-16 px-6 text-center space-y-3 max-w-lg mx-auto mt-6">
                <Bookmark className="w-10 h-10 text-violet-400 mx-auto" />
                <h2 className="text-lg font-bold text-white">Your Max List is Empty</h2>
                <p className="text-xs text-white/60 max-w-xs mx-auto leading-relaxed">
                  Bookmark HBO Originals, DC films, and series to find them quickly right here.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleSwitchBottomTab('home')}
                    className="min-h-[42px] px-6 rounded-full bg-[#6d28d9] hover:bg-[#7c3aed] text-white font-bold text-xs transition active:scale-95"
                  >
                    Explore Max
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {savedMoviesList.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="cursor-pointer group space-y-2"
                  >
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#151129] border border-white/[0.08] group-hover:border-violet-400/60 transition">
                      <MaxArtwork
                        src={movie.thumbnail || movie.poster || movie.backdrop}
                        fallbackSrc={movie.backdrop}
                        alt={movie.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <button
                        type="button"
                        onClick={(e) => handleToggleMyList(movie, e)}
                        aria-label="Remove from My Stuff"
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h3 className="text-[13px] font-semibold text-white line-clamp-1 px-0.5">
                      {movie.title}
                    </h3>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ──────────────────────────────────────────────────────────
             MAX SEARCH TAB — Exact Indigo Landscape Result Rows from Image 2 Middle Phone!
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 max-w-4xl mx-auto space-y-5">
            {/* Translucent Slate-Indigo Search Bar (Exact match to Image 2!) */}
            <div className="flex items-center h-12 px-4 rounded-xl bg-white/[0.14] border border-white/[0.14] focus-within:border-white/45 transition backdrop-blur-md">
              <Search className="w-4 h-4 text-white/80 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search HBO, DC, movies, series..."
                autoFocus
                className="bg-transparent border-none focus:outline-none text-sm sm:text-base text-white placeholder:text-white/55 ml-3 w-full"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-1.5 text-white/75 hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Section Caption */}
            <div className="flex items-center justify-between text-xs text-white/60 px-0.5">
              <span>
                {searchQuery.trim()
                  ? isSearchingApi
                    ? 'Searching Max catalog...'
                    : `${maxSearchResults.length} results for "${searchQuery.trim()}"`
                  : 'Popular on Max'}
              </span>
            </div>

            {/* Landscape Thumbnail + Title/Meta + ⋮ Menu List (Exact match to Image 2 middle phone!) */}
            {maxSearchResults.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-base font-semibold text-white">No matches found</p>
                <p className="text-xs text-white/55">Try searching for House of the Dragon, The Last of Us, Dune, or Batman.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {maxSearchResults.map((movie) => {
                  const isSeries = isTvOrSeries(movie) || !!movie.isTv;
                  return (
                    <div
                      key={movie.id}
                      onClick={() => onSelectMovie(movie)}
                      className="flex items-center gap-3.5 p-2 rounded-xl hover:bg-white/[0.08] transition cursor-pointer group"
                    >
                      <div className="relative w-32 sm:w-44 aspect-video rounded-lg overflow-hidden bg-[#120e2b] shrink-0 border border-white/[0.08]">
                        <MaxArtwork
                          src={movie.backdrop || movie.thumbnail || movie.poster}
                          fallbackSrc={movie.thumbnail || movie.poster}
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-[14px] sm:text-[15px] font-semibold text-white group-hover:text-violet-300 transition-colors line-clamp-1">
                          {movie.title}
                        </h3>
                        <p className="text-[12px] text-white/60 truncate">
                          {isSeries
                            ? `Series · ${movie.rating || 'TV-MA'}`
                            : `${getPrimaryGenre(movie.genre)} · Movie`}
                          {movie.year ? ` · ${movie.year}` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleToggleMyList(movie, e)}
                        aria-label="Save to My Stuff"
                        className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition shrink-0"
                      >
                        {savedIds.has(movie.id) ? (
                          <Check className="w-4 h-4 text-violet-300" />
                        ) : (
                          <MoreVertical className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* 3. Fixed 3-Tab Max Bottom Bar (Portaled to document.body — exact Home | Bookmark | Search icons from Image 2!) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <nav
            aria-label="Max Navigation"
            className="fixed bottom-0 left-0 right-0 z-[70] bg-[#090714]/94 backdrop-blur-2xl border-t border-white/[0.1]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="max-w-md mx-auto grid grid-cols-3 h-[60px] items-center px-4">
              {/* 1. Home */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('home')}
                aria-label="Home"
                className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
              >
                <Home
                  className={`w-[22px] h-[22px] ${
                    bottomTab === 'home' ? 'text-white fill-white' : 'text-white/45'
                  }`}
                />
                <span
                  className={`text-[10px] font-medium whitespace-nowrap ${
                    bottomTab === 'home' ? 'text-white' : 'text-white/45'
                  }`}
                >
                  Home
                </span>
              </button>

              {/* 2. My Stuff (Bookmark) */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('mystuff')}
                aria-label="My Stuff"
                className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
              >
                <Bookmark
                  className={`w-[22px] h-[22px] ${
                    bottomTab === 'mystuff' ? 'text-white fill-white' : 'text-white/45'
                  }`}
                />
                <span
                  className={`text-[10px] font-medium whitespace-nowrap ${
                    bottomTab === 'mystuff' ? 'text-white' : 'text-white/45'
                  }`}
                >
                  My Stuff
                </span>
              </button>

              {/* 3. Search */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('search')}
                aria-label="Search"
                className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
              >
                <Search
                  className={`w-[22px] h-[22px] ${
                    bottomTab === 'search' ? 'text-white stroke-[2.5]' : 'text-white/45'
                  }`}
                />
                <span
                  className={`text-[10px] font-medium whitespace-nowrap ${
                    bottomTab === 'search' ? 'text-white' : 'text-white/45'
                  }`}
                >
                  Search
                </span>
              </button>
            </div>
          </nav>,
          document.body
        )}
    </div>
  );
};

export default MaxReplica;
