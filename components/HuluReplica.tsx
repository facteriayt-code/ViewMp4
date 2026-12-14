import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Plus,
  Check,
  Search,
  X,
  Home,
  CheckSquare,
  Zap,
  Download,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ExternalLink
} from 'lucide-react';
import { Movie, ContinueWatchingItem } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import {
  getContinueWatchingList,
  removeContinueWatching,
  subscribeToContinueWatching
} from '../services/continueWatchingService.ts';
import { toggleSaveMovie, getSavedMovieIdSet } from '../services/userLibraryService.ts';
import { searchWatchmode, WatchmodeSearchResult } from '../services/watchmodeService.ts';
import { isTvOrSeries } from '../services/streamService.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';

interface HuluReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

type HuluTopFilter = 'ALL' | 'TV' | 'MOVIES' | 'SPORTS' | 'HUBS';
type HuluBottomTab = 'home' | 'mystuff' | 'live' | 'downloads' | 'search';
type HuluExpandedRow = null | { title: string; items: Movie[] };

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

const HULU_HUBS = [
  { id: 'originals', name: 'Hulu Originals', subtitle: 'Exclusive Series & Films', filter: /paradise|bear|shogun|shōgun|handmaid|only murders|prey|palm springs|tell me lies/i, accent: 'from-[#0e3a28] to-[#0b1316]' },
  { id: 'fx', name: 'FX on Hulu', subtitle: 'Prestige Dramas & Thrillers', filter: /shogun|shōgun|bear|fargo|thriller|drama|crime/i, accent: 'from-[#1f242e] to-[#0f1116]' },
  { id: 'scifi', name: 'Sci-Fi & Horror', subtitle: 'Alien, Prey & Beyond', filter: /alien|prey|creator|poor things|sci-fi|horror|science/i, accent: 'from-[#132c36] to-[#0b1217]' },
  { id: 'anime', name: 'Anime & Animation', subtitle: 'Subbed & Dubbed Hits', filter: /anime|animation|naruto|attack|demon|jujutsu|one piece|solo/i, accent: 'from-[#2c1d38] to-[#110e17]' },
  { id: 'comedy', name: 'Comedy Central', subtitle: 'Sitcoms & Stand-Up', filter: /comedy|palm springs|murders|bear|office|friends/i, accent: 'from-[#2e2616] to-[#13110d]' },
  { id: 'action', name: 'Action & Sports', subtitle: 'High-Octane & Live', filter: /action|adventure|sport|war|fight|creed|rush/i, accent: 'from-[#2d1a1c] to-[#130e10]' }
];

const HULU_LIVE_CHANNELS = [
  { id: 'espn', name: 'ESPN Live', category: 'Sports · Live Coverage', match: /sport|fight|action|war|creed|rush/i },
  { id: 'fx-live', name: 'FX East', category: 'Drama · Prime Time', match: /shogun|shōgun|bear|handmaid|paradise|drama/i },
  { id: 'abc', name: 'ABC Primetime', category: 'Network · Trending', match: /crime|mystery|comedy|drama/i },
  { id: 'hulu-movies', name: 'Hulu Cinema 24/7', category: 'Movies · 4K HDR', match: /alien|prey|poor things|creator|palm springs/i }
];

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
const HuluArtwork: React.FC<{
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
      <div className="w-full h-full bg-gradient-to-br from-[#122a24] via-[#13171e] to-[#0b0c0f] flex flex-col items-center justify-center p-3 text-center">
        <span className="text-[15px] font-black tracking-tighter text-[#1CE783]/60 lowercase mb-1">
          hulu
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

export const HuluReplica: React.FC<HuluReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie
}) => {
  const [topFilter, setTopFilter] = useState<HuluTopFilter>('ALL');
  const [bottomTab, setBottomTab] = useState<HuluBottomTab>('home');
  const [expandedRow, setExpandedRow] = useState<HuluExpandedRow>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [activeHubId, setActiveHubId] = useState<string | null>(null);
  const [myStuffFilter, setMyStuffFilter] = useState<'ALL' | 'TV' | 'MOVIES'>('ALL');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Live TMDb Hulu Originals (Network 453)
  const [liveHuluOriginals, setLiveHuluOriginals] = useState<Movie[]>([]);

  // Saved & Continue Watching
  const [savedIds, setSavedIds] = useState<Set<string>>(() => getSavedMovieIdSet());
  const [continueWatchingItems, setContinueWatchingItems] = useState<ContinueWatchingItem[]>(() =>
    getContinueWatchingList()
  );

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const searchSeqRef = useRef(0);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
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
        if (expandedRow) setExpandedRow(null);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expandedRow]);

  // Fetch live Hulu Originals from TMDb Network 453 (Paradise, The Bear, Shōgun, Only Murders, Handmaid's Tale, etc.)
  useEffect(() => {
    let active = true;
    const loadHuluOriginals = async () => {
      try {
        const res = await fetch(
          `${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_CLIENT_KEY}&with_networks=453&sort_by=popularity.desc&page=1`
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
            const year = item.first_air_date ? parseInt(item.first_air_date.slice(0, 4), 10) : 2025;
            return {
              id: `tmdb_tv_${item.id}`,
              tmdbId: item.id,
              watchmodeId: item.id,
              title: item.name || item.original_name || 'Hulu Original',
              description:
                item.overview ||
                'Now streaming exclusively on Hulu in crisp 4K Ultra HD with multi-language audio.',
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
              year: Number.isFinite(year) ? year : 2025,
              rating: 'TV-MA',
              views: 4500000 - idx * 130000,
              userRating: item.vote_average ? Math.round(item.vote_average * 10) / 10 : 8.2,
              isTv: true,
              streamingSources: [
                { source_id: 157, name: 'Hulu', type: 'sub', web_url: 'https://www.hulu.com' }
              ]
            };
          });
        if (active && mapped.length > 0) setLiveHuluOriginals(mapped);
      } catch {
        // Keep local verified Hulu catalog
      }
    };
    loadHuluOriginals();
    return () => {
      active = false;
    };
  }, []);

  // Local verified Hulu catalog
  const localHuluMovies = useMemo(() => {
    const strict = movies.filter((m) => isMovieOnPlatform(m, 'hulu'));
    const signature = movies.filter((m) =>
      /paradise|the bear|shogun|shōgun|handmaid|only murders|prey|alien: romulus|poor things|the creator|palm springs/i.test(
        m.title || ''
      )
    );
    return dedupeMovies([...strict, ...signature]);
  }, [movies]);

  // Combined Hulu catalog
  const huluCatalog = useMemo(() => {
    const combined = dedupeMovies([...liveHuluOriginals, ...localHuluMovies]);
    if (combined.length >= 16) return combined;
    const extras = movies
      .filter((m) => Boolean(m.backdrop || m.thumbnail) && (m.userRating || 0) >= 7.2)
      .slice(0, 24);
    return dedupeMovies([...combined, ...extras]);
  }, [liveHuluOriginals, localHuluMovies, movies]);

  // Hero playlist (prioritizing Paradise, The Bear, Shōgun, The Handmaid's Tale, Only Murders, Prey, Alien: Romulus)
  const heroPlaylist = useMemo(() => {
    const priority = [
      'paradise',
      'the bear',
      'shōgun',
      'shogun',
      'the handmaid',
      'only murders',
      'alien: romulus',
      'prey'
    ];
    let pool = [...huluCatalog];
    if (topFilter === 'TV') pool = pool.filter((m) => isTvOrSeries(m) || !!m.isTv);
    else if (topFilter === 'MOVIES') pool = pool.filter((m) => !isTvOrSeries(m) && !m.isTv);
    else if (topFilter === 'SPORTS') {
      const sports = movies.filter((m) =>
        /sport|fight|boxing|creed|rush|action|war|football/i.test(`${m.title} ${m.genre}`)
      );
      pool = dedupeMovies([...sports, ...pool]);
    }

    const sorted = pool.sort((a, b) => {
      const aL = (a.title || '').toLowerCase();
      const bL = (b.title || '').toLowerCase();
      const ai = priority.findIndex((p) => aL.includes(p));
      const bi = priority.findIndex((p) => bL.includes(p));
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return (b.views || 0) - (a.views || 0);
    });
    return sorted.slice(0, 6);
  }, [huluCatalog, topFilter, movies]);

  useEffect(() => {
    setHeroIndex(0);
  }, [topFilter]);

  const activeHero = heroPlaylist[heroIndex % Math.max(1, heroPlaylist.length)] || huluCatalog[0] || movies[0];

  // Filtered rows for Home tab
  const filteredPool = useMemo(() => {
    if (topFilter === 'TV') return huluCatalog.filter((m) => isTvOrSeries(m) || !!m.isTv);
    if (topFilter === 'MOVIES') {
      const onlyMovies = huluCatalog.filter((m) => !isTvOrSeries(m) && !m.isTv);
      return onlyMovies.length >= 6
        ? onlyMovies
        : dedupeMovies([...onlyMovies, ...movies.filter((m) => !isTvOrSeries(m) && !m.isTv).slice(0, 18)]);
    }
    if (topFilter === 'SPORTS') {
      const sports = dedupeMovies([...huluCatalog, ...movies]).filter((m) =>
        /sport|fight|action|war|adventure|creed|rush/i.test(`${m.title} ${m.genre}`)
      );
      return sports.length > 0 ? sports.slice(0, 24) : huluCatalog;
    }
    return huluCatalog;
  }, [huluCatalog, topFilter, movies]);

  // "Live Now" row (prioritizing iconic Hulu shows like The Handmaid's Tale, Only Murders, Shōgun, The Bear)
  const liveNowList = useMemo(() => {
    const livePriority = ['handmaid', 'only murders', 'the bear', 'shōgun', 'shogun', 'paradise', 'tell me lies', 'alien'];
    const sorted = [...filteredPool].sort((a, b) => {
      const aL = (a.title || '').toLowerCase();
      const bL = (b.title || '').toLowerCase();
      const ai = livePriority.findIndex((p) => aL.includes(p));
      const bi = livePriority.findIndex((p) => bL.includes(p));
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return (b.userRating || 0) - (a.userRating || 0);
    });
    return sorted.slice(0, 12);
  }, [filteredPool]);

  const huluOriginalsRow = useMemo(() => {
    return dedupeMovies([...liveHuluOriginals, ...filteredPool.filter((m) => isTvOrSeries(m) || !!m.isTv)]).slice(0, 12);
  }, [liveHuluOriginals, filteredPool]);

  const huluMoviesRow = useMemo(() => {
    const films = huluCatalog.filter((m) => !isTvOrSeries(m) && !m.isTv);
    if (films.length >= 6) return films.slice(0, 12);
    return dedupeMovies([...films, ...movies.filter((m) => !isTvOrSeries(m) && !m.isTv).slice(0, 12)]).slice(0, 12);
  }, [huluCatalog, movies]);

  const fxPrestigeRow = useMemo(() => {
    const fx = filteredPool.filter((m) =>
      /shogun|shōgun|bear|fargo|drama|thriller|crime|mystery|handmaid/i.test(`${m.title} ${m.genre}`)
    );
    return (fx.length >= 4 ? fx : filteredPool).slice(0, 12);
  }, [filteredPool]);

  // Saved items for My Stuff & Downloads
  const savedMoviesList = useMemo(() => {
    const all = dedupeMovies([...huluCatalog, ...movies]).filter((m) => savedIds.has(m.id));
    if (myStuffFilter === 'TV') return all.filter((m) => isTvOrSeries(m) || !!m.isTv);
    if (myStuffFilter === 'MOVIES') return all.filter((m) => !isTvOrSeries(m) && !m.isTv);
    return all;
  }, [huluCatalog, movies, savedIds, myStuffFilter]);

  // Search tab API & local search
  useEffect(() => {
    const term = searchQuery.trim();
    if (!term) {
      setApiSearchResults([]);
      setIsSearchingApi(false);
      return;
    }

    const lower = term.toLowerCase();
    const combinedPool = dedupeMovies([...huluCatalog, ...movies]);
    const instantLocal: WatchmodeSearchResult[] = combinedPool
      .filter((m) => {
        const t = (m.title || '').toLowerCase();
        const g = (m.genre || '').toLowerCase();
        const d = (m.description || '').toLowerCase();
        return t.includes(lower) || g.includes(lower) || d.includes(lower);
      })
      .slice(0, 24)
      .map((m) => ({
        id:
          typeof m.tmdbId === 'number'
            ? m.tmdbId
            : typeof m.watchmodeId === 'number'
              ? m.watchmodeId
              : parseInt(m.id.replace(/\D/g, '') || '1', 10),
        name: m.title,
        title: m.title,
        type: isTvOrSeries(m) || m.isTv ? 'tv_series' : 'movie',
        year: m.year,
        imageUrl: m.thumbnail,
        image_url: m.thumbnail,
        poster_path: m.thumbnail,
        thumbnail: m.thumbnail,
        backdropUrl: m.backdrop || m.thumbnail,
        overview: m.description,
        voteAverage: m.userRating,
        tmdb_id:
          typeof m.tmdbId === 'number'
            ? m.tmdbId
            : typeof m.watchmodeId === 'number'
              ? m.watchmodeId
              : undefined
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
        // keep local results
      } finally {
        if (seq === searchSeqRef.current) setIsSearchingApi(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [searchQuery, huluCatalog, movies]);

  const handleToggleMyStuff = (movie: Movie, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const added = toggleSaveMovie(movie);
    showToast(added ? `Added "${movie.title}" to My Stuff` : `Removed "${movie.title}" from My Stuff`);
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

  const handleSwitchBottomTab = (tab: HuluBottomTab) => {
    setExpandedRow(null);
    setActiveHubId(null);
    setBottomTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeHubObj = activeHubId ? HULU_HUBS.find((h) => h.id === activeHubId) : null;
  const activeHubMovies = useMemo(() => {
    if (!activeHubObj) return [];
    const matched = dedupeMovies([...huluCatalog, ...movies]).filter((m) =>
      activeHubObj.filter.test(`${m.title} ${m.genre}`)
    );
    return matched.length > 0 ? matched.slice(0, 24) : huluCatalog.slice(0, 16);
  }, [activeHubObj, huluCatalog, movies]);

  return (
    <div className="min-h-screen bg-[#0b0c0f] text-white font-sans select-none overflow-x-clip pb-28 relative">
      {/* Subtle Hulu Atmospheric Top Emerald-Teal Glow */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] z-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 60% at 50% 0%, rgba(28, 231, 131, 0.12) 0%, rgba(12, 46, 58, 0.25) 45%, rgba(11, 12, 15, 0) 100%)'
        }}
      />

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[90] px-4 py-2 rounded-lg bg-[#1c2028]/95 border border-[#1CE783]/40 text-xs font-semibold text-white shadow-2xl whitespace-nowrap">
          {toastMessage}
        </div>
      )}

      {/* 1. Sticky Hulu Top Header (Row 1: hulu green wordmark + AL circular avatar; Row 2: ALL | TV | MOVIES | SPORTS | HUBS) */}
      <header
        className={`sticky top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? 'bg-[#0b0c0f]/94 backdrop-blur-2xl border-b border-white/[0.08]'
            : 'bg-gradient-to-b from-[#0b0c0f]/95 via-[#0b0c0f]/75 to-transparent'
        }`}
      >
        {/* Top Row: Back + hulu logo + AL Profile Switcher */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-2.5 pb-1.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {expandedRow || activeHubObj ? (
              <button
                type="button"
                onClick={() => {
                  setExpandedRow(null);
                  setActiveHubId(null);
                }}
                className="min-w-[40px] min-h-[40px] -ml-2 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition"
                aria-label="Back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onExit}
                className="min-w-[36px] min-h-[40px] -ml-2 rounded-full flex items-center justify-center text-white/65 hover:text-[#1CE783] transition"
                title="Back to GeminiStream"
                aria-label="Back to GeminiStream"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setExpandedRow(null);
                setActiveHubId(null);
                setBottomTab('home');
                setTopFilter('ALL');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-[26px] sm:text-[30px] font-black tracking-tighter text-[#1CE783] lowercase leading-none hover:opacity-90 transition active:scale-95"
            >
              hulu
            </button>
          </div>

          {/* Right: Circular AL Profile / Platform Switcher Avatar (Exact match to screenshot!) */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setShowProfileMenu((prev) => !prev)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-end"
              aria-label="Profile and Platform Switcher"
            >
              <span className="w-8 h-8 rounded-full bg-[#363b47] hover:bg-[#464d5c] border border-white/15 text-[11px] font-extrabold tracking-wide text-white flex items-center justify-center shadow-md transition active:scale-95">
                AL
              </span>
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 top-12 w-60 max-h-[75vh] overflow-y-auto bg-[#151821]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.95)] p-1.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    onExit();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-bold text-[#1CE783] hover:bg-white/[0.08] transition"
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
                    { id: 'max', label: 'Max' },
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

        {/* Filter Row: ALL | TV | MOVIES | SPORTS | HUBS (Exact match to screenshot!) */}
        {bottomTab === 'home' && !expandedRow && !activeHubObj && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-2.5 pt-1">
            <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto no-scrollbar">
              {(['ALL', 'TV', 'MOVIES', 'SPORTS', 'HUBS'] as HuluTopFilter[]).map((tab) => {
                const isActive = topFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTopFilter(tab)}
                    className={`min-h-[34px] px-4 rounded-full text-[11px] sm:text-[12px] font-extrabold tracking-[0.08em] uppercase whitespace-nowrap shrink-0 transition-all duration-150 active:scale-95 ${
                      isActive
                        ? 'bg-white text-black shadow-md'
                        : 'bg-transparent text-white/75 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* 2. Main Viewport Content */}
      <main className="relative z-10 max-w-[1440px] mx-auto">
        {expandedRow ? (
          /* EXPANDED "VIEW ALL" GRID */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 space-y-5">
            <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {expandedRow.title}
              </h1>
              <span className="text-xs font-medium text-white/50">
                {expandedRow.items.length} Titles
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {expandedRow.items.map((movie) => (
                <div
                  key={movie.id}
                  onClick={() => onSelectMovie(movie)}
                  className="cursor-pointer group space-y-2"
                >
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition">
                    <HuluArtwork
                      src={movie.thumbnail || movie.poster || movie.backdrop}
                      fallbackSrc={movie.backdrop}
                      alt={movie.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <button
                      type="button"
                      onClick={(e) => handleToggleMyStuff(movie, e)}
                      aria-label="Toggle My Stuff"
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center transition"
                    >
                      {savedIds.has(movie.id) ? (
                        <Check className="w-3.5 h-3.5 text-[#1CE783]" />
                      ) : (
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="px-0.5">
                    <h3 className="text-[13px] font-bold text-white line-clamp-1 group-hover:text-[#1CE783] transition-colors">
                      {movie.title}
                    </h3>
                    <p className="text-[11px] text-white/55 mt-0.5">
                      {getPrimaryGenre(movie.genre)} · {movie.year || 2025}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeHubObj ? (
          /* SELECTED HULU HUB VIEW */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 space-y-5">
            <div className="border-b border-white/10 pb-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {activeHubObj.name}
              </h1>
              <p className="text-xs text-white/55 mt-1">{activeHubObj.subtitle}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {activeHubMovies.map((movie) => (
                <div
                  key={movie.id}
                  onClick={() => onSelectMovie(movie)}
                  className="cursor-pointer group space-y-2"
                >
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition">
                    <HuluArtwork
                      src={movie.thumbnail || movie.poster || movie.backdrop}
                      fallbackSrc={movie.backdrop}
                      alt={movie.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <h3 className="text-[13px] font-bold text-white line-clamp-1 px-0.5">
                    {movie.title}
                  </h3>
                </div>
              ))}
            </div>
          </div>
        ) : bottomTab === 'home' ? (
          /* ──────────────────────────────────────────────────────────
             HOME TAB — Faithful Hulu Framed Hero + Live Now + Rows
          ────────────────────────────────────────────────────────── */
          <div className="space-y-7 pb-6">
            {topFilter === 'HUBS' ? (
              /* HUBS GRID VIEW WHEN USER TAPS "HUBS" IN TOP BAR */
              <div className="px-4 sm:px-6 lg:px-10 pt-2 space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                    Hulu Hubs &amp; Networks
                  </h2>
                  <p className="text-xs text-white/55 mt-0.5">
                    Browse Originals, FX on Hulu, Anime, and Partner Channels
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  {HULU_HUBS.map((hub) => (
                    <button
                      key={hub.id}
                      type="button"
                      onClick={() => setActiveHubId(hub.id)}
                      className={`min-h-[112px] sm:min-h-[132px] rounded-2xl bg-gradient-to-br ${hub.accent} border border-white/10 hover:border-[#1CE783]/60 p-4 sm:p-5 flex flex-col justify-between text-left transition active:scale-[0.98] shadow-lg`}
                    >
                      <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#1CE783]">
                        Hub
                      </span>
                      <div>
                        <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                          {hub.name}
                        </h3>
                        <p className="text-[11px] text-white/60 mt-0.5">{hub.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* 1. FRAMED HULU FEATURED HERO CARD (Exact match to PARADISE showcase in screenshot!) */}
                {activeHero && (
                  <section className="px-4 sm:px-6 lg:px-10 pt-1">
                    <div
                      onTouchStart={handleHeroTouchStart}
                      onTouchEnd={handleHeroTouchEnd}
                      className="relative w-full h-[430px] sm:h-[460px] lg:h-[520px] rounded-2xl overflow-hidden bg-[#0a232d] border border-white/[0.1] shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
                    >
                      {/* Top Hero Artwork */}
                      <HuluArtwork
                        src={activeHero.backdrop || activeHero.thumbnail || activeHero.poster}
                        fallbackSrc={activeHero.thumbnail || activeHero.poster}
                        alt={activeHero.title}
                        className="w-full h-full object-cover object-top"
                      />

                      {/* Signature Deep Teal-Slate Vignette Gradient (Exact match to screenshot!) */}
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(11,12,15,0.08) 0%, rgba(10,20,26,0.35) 38%, rgba(8,29,39,0.92) 64%, rgba(11,66,86,0.96) 100%)'
                        }}
                      />

                      {/* Left/Right Desktop Carousel Arrows */}
                      {heroPlaylist.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setHeroIndex((prev) => (prev - 1 + heroPlaylist.length) % heroPlaylist.length)
                            }
                            aria-label="Previous featured title"
                            className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white transition"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setHeroIndex((prev) => (prev + 1) % heroPlaylist.length)}
                            aria-label="Next featured title"
                            className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white transition"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </>
                      )}

                      {/* Bottom Centered Hero Metadata + Signature PLAY / DETAILS / ••• Row */}
                      <div className="absolute inset-x-0 bottom-0 z-10 px-5 sm:px-10 pb-6 sm:pb-8 flex flex-col items-center text-center space-y-2.5">
                        <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.22em] text-white/85">
                          Now Streaming
                        </span>

                        <div className="space-y-0.5 max-w-2xl">
                          <span className="block text-[11px] font-black tracking-tighter text-[#1CE783] lowercase">
                            hulu original
                          </span>
                          <h1 className="text-[28px] sm:text-[42px] lg:text-[50px] font-black uppercase tracking-[0.04em] text-white leading-[0.98] drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] line-clamp-2 text-balance">
                            {activeHero.title}
                          </h1>
                        </div>

                        <p className="text-[12px] text-white/75">
                          {getPrimaryGenre(activeHero.genre)} · {activeHero.year || 2025} · {activeHero.rating || 'TV-MA'}
                        </p>

                        {/* Exact Hulu CTA Button Bar: [ ▶ PLAY ]  [ DETAILS ]  [ ••• ] */}
                        <div className="flex items-center justify-center gap-2.5 sm:gap-3 pt-1.5">
                          <button
                            type="button"
                            onClick={() => onPlay(activeHero)}
                            className="min-h-[42px] px-5 sm:px-7 rounded-[5px] bg-white hover:bg-white/90 text-black font-extrabold text-[11.5px] sm:text-[12.5px] tracking-[0.1em] uppercase inline-flex items-center justify-center gap-2 shadow-lg transition active:scale-95 whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5 fill-black" />
                            <span>Play</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectMovie(activeHero)}
                            className="min-h-[42px] px-5 sm:px-7 rounded-[5px] bg-transparent hover:bg-white/15 border-[1.5px] border-white/80 text-white font-extrabold text-[11.5px] sm:text-[12.5px] tracking-[0.1em] uppercase inline-flex items-center justify-center transition active:scale-95 whitespace-nowrap"
                          >
                            Details
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleToggleMyStuff(activeHero, e)}
                            aria-label={savedIds.has(activeHero.id) ? 'Saved in My Stuff' : 'Add to My Stuff'}
                            title={savedIds.has(activeHero.id) ? 'In My Stuff' : 'Add to My Stuff'}
                            className="min-w-[42px] min-h-[42px] rounded-[5px] hover:bg-white/15 text-white flex items-center justify-center transition active:scale-95"
                          >
                            {savedIds.has(activeHero.id) ? (
                              <Check className="w-5 h-5 text-[#1CE783]" />
                            ) : (
                              <MoreHorizontal className="w-5 h-5" />
                            )}
                          </button>
                        </div>

                        {/* Subtle Slide Progress Indicators */}
                        {heroPlaylist.length > 1 && (
                          <div className="flex items-center gap-1.5 pt-1">
                            {heroPlaylist.map((h, i) => (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() => setHeroIndex(i)}
                                aria-label={`Slide ${i + 1}`}
                                className={`h-1 rounded-full transition-all ${
                                  i === heroIndex ? 'w-5 bg-[#1CE783]' : 'w-1.5 bg-white/35 hover:bg-white/60'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {/* 2. "Live Now" + "VIEW ALL" ROW (Exact match to lower section of screenshot!) */}
                <section className="space-y-3">
                  <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                    <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                      Live Now
                    </h2>
                    <button
                      type="button"
                      onClick={() => setExpandedRow({ title: 'Live Now', items: liveNowList })}
                      className="min-h-[36px] px-1 text-[11px] font-extrabold tracking-[0.12em] uppercase text-white/75 hover:text-[#1CE783] transition whitespace-nowrap"
                    >
                      View All
                    </button>
                  </div>

                  <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                    {liveNowList.map((movie) => (
                      <div
                        key={movie.id}
                        onClick={() => onSelectMovie(movie)}
                        className="w-[34vw] min-w-[126px] max-w-[155px] sm:w-[168px] sm:max-w-none lg:w-[186px] shrink-0 snap-start cursor-pointer group space-y-1.5"
                      >
                        <div className="relative aspect-square sm:aspect-[4/5] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition-all duration-200 shadow-lg">
                          <HuluArtwork
                            src={movie.thumbnail || movie.poster || movie.backdrop}
                            fallbackSrc={movie.backdrop}
                            alt={movie.title}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                          <button
                            type="button"
                            onClick={(e) => handleToggleMyStuff(movie, e)}
                            aria-label="More options"
                            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/55 hover:bg-black/85 text-white flex items-center justify-center transition"
                          >
                            {savedIds.has(movie.id) ? (
                              <Check className="w-3.5 h-3.5 text-[#1CE783]" />
                            ) : (
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <div className="absolute bottom-2 left-2.5 right-2.5">
                            <p className="text-[12px] font-bold text-white line-clamp-1 drop-shadow">
                              {movie.title}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 3. Keep Watching (Real Continue Watching with Hulu Green Progress Bar) */}
                {continueWatchingItems.length > 0 && (
                  <section className="space-y-3">
                    <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                      <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                        Keep Watching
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
                            <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition">
                              <HuluArtwork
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
                                aria-label="Remove from Keep Watching"
                                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black text-white/80 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1.5">
                                <div className="flex items-center gap-1.5 text-white">
                                  <Play className="w-3.5 h-3.5 fill-[#1CE783] text-[#1CE783]" />
                                  <span className="text-[11px] font-bold">
                                    {item.season && item.episode ? `S${item.season} E${item.episode}` : 'Resume'}
                                  </span>
                                </div>
                                <div className="w-full h-1 rounded-full bg-white/25 overflow-hidden">
                                  <div
                                    className="h-full bg-[#1CE783] rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                            <h3 className="text-[13px] font-bold text-white line-clamp-1 px-0.5">
                              {item.movie.title}
                            </h3>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 4. Hulu Originals Showcase (Widescreen 16:9 Cards) */}
                {huluOriginalsRow.length > 0 && (
                  <section className="space-y-3">
                    <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                      <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                        Hulu Originals
                      </h2>
                      <button
                        type="button"
                        onClick={() => setExpandedRow({ title: 'Hulu Originals', items: huluOriginalsRow })}
                        className="min-h-[36px] px-1 text-[11px] font-extrabold tracking-[0.12em] uppercase text-white/75 hover:text-[#1CE783] transition whitespace-nowrap"
                      >
                        View All
                      </button>
                    </div>

                    <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                      {huluOriginalsRow.map((movie) => (
                        <div
                          key={movie.id}
                          onClick={() => onSelectMovie(movie)}
                          className="w-[70vw] max-w-[270px] sm:w-[285px] sm:max-w-none lg:w-[310px] shrink-0 snap-start cursor-pointer group space-y-2"
                        >
                          <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition-all duration-200">
                            <HuluArtwork
                              src={movie.backdrop || movie.thumbnail || movie.poster}
                              fallbackSrc={movie.thumbnail || movie.poster}
                              alt={movie.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                            <span className="absolute bottom-2.5 left-3 text-[11px] font-black tracking-tighter text-[#1CE783] lowercase drop-shadow">
                              hulu
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleToggleMyStuff(movie, e)}
                              aria-label="Toggle My Stuff"
                              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center transition"
                            >
                              {savedIds.has(movie.id) ? (
                                <Check className="w-3.5 h-3.5 text-[#1CE783]" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          <div className="px-0.5">
                            <h3 className="text-[13.5px] font-bold text-white line-clamp-1 group-hover:text-[#1CE783] transition-colors">
                              {movie.title}
                            </h3>
                            <p className="text-[11.5px] text-white/55 mt-0.5">
                              {getPrimaryGenre(movie.genre)} · {movie.year || 2025}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 5. FX on Hulu & Prestige Series */}
                {fxPrestigeRow.length > 0 && (
                  <section className="space-y-3">
                    <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                      <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                        FX on Hulu
                      </h2>
                      <button
                        type="button"
                        onClick={() => setExpandedRow({ title: 'FX on Hulu', items: fxPrestigeRow })}
                        className="min-h-[36px] px-1 text-[11px] font-extrabold tracking-[0.12em] uppercase text-white/75 hover:text-[#1CE783] transition whitespace-nowrap"
                      >
                        View All
                      </button>
                    </div>

                    <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                      {fxPrestigeRow.map((movie) => (
                        <div
                          key={movie.id}
                          onClick={() => onSelectMovie(movie)}
                          className="w-[38vw] min-w-[140px] max-w-[170px] sm:w-[175px] sm:max-w-none shrink-0 snap-start cursor-pointer group space-y-1.5"
                        >
                          <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition">
                            <HuluArtwork
                              src={movie.thumbnail || movie.poster || movie.backdrop}
                              fallbackSrc={movie.backdrop}
                              alt={movie.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </div>
                          <h3 className="text-[13px] font-bold text-white line-clamp-1 px-0.5 group-hover:text-[#1CE783] transition-colors">
                            {movie.title}
                          </h3>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 6. Top Movies on Hulu */}
                {huluMoviesRow.length > 0 && (
                  <section className="space-y-3">
                    <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                      <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-white">
                        Movies for You
                      </h2>
                      <button
                        type="button"
                        onClick={() => setExpandedRow({ title: 'Movies for You', items: huluMoviesRow })}
                        className="min-h-[36px] px-1 text-[11px] font-extrabold tracking-[0.12em] uppercase text-white/75 hover:text-[#1CE783] transition whitespace-nowrap"
                      >
                        View All
                      </button>
                    </div>

                    <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                      {huluMoviesRow.map((movie) => (
                        <div
                          key={movie.id}
                          onClick={() => onSelectMovie(movie)}
                          className="w-[38vw] min-w-[140px] max-w-[170px] sm:w-[175px] sm:max-w-none shrink-0 snap-start cursor-pointer group space-y-1.5"
                        >
                          <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition">
                            <HuluArtwork
                              src={movie.thumbnail || movie.poster || movie.backdrop}
                              fallbackSrc={movie.backdrop}
                              alt={movie.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </div>
                          <div className="px-0.5">
                            <h3 className="text-[13px] font-bold text-white line-clamp-1 group-hover:text-[#1CE783] transition-colors">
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
              </>
            )}
          </div>
        ) : bottomTab === 'mystuff' ? (
          /* ──────────────────────────────────────────────────────────
             MY STUFF TAB — Saved Watchlist & Keep Watching
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  My Stuff
                </h1>
                <p className="text-xs text-white/55 mt-0.5">
                  {savedMoviesList.length} saved titles · {continueWatchingItems.length} in progress
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 p-1 rounded-full bg-[#151820] border border-white/10">
                {(['ALL', 'TV', 'MOVIES'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setMyStuffFilter(f)}
                    className={`min-h-[34px] px-4 rounded-full text-[11px] font-extrabold tracking-wider uppercase transition whitespace-nowrap ${
                      myStuffFilter === f ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {savedMoviesList.length === 0 ? (
              <div className="rounded-2xl bg-[#13161d] border border-white/[0.08] py-16 px-6 text-center space-y-3 max-w-lg mx-auto mt-6">
                <CheckSquare className="w-10 h-10 text-[#1CE783]/70 mx-auto" />
                <h2 className="text-lg font-bold text-white">Add Shows &amp; Movies to My Stuff</h2>
                <p className="text-xs text-white/60 max-w-xs mx-auto leading-relaxed">
                  Tap the menu or checkmark button on any title to build your personal Hulu queue.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleSwitchBottomTab('home')}
                    className="min-h-[42px] px-6 rounded-[6px] bg-[#1CE783] hover:bg-[#18cc74] text-black font-extrabold text-xs uppercase tracking-wider transition active:scale-95"
                  >
                    Browse Hulu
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
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition">
                      <HuluArtwork
                        src={movie.thumbnail || movie.poster || movie.backdrop}
                        fallbackSrc={movie.backdrop}
                        alt={movie.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <button
                        type="button"
                        onClick={(e) => handleToggleMyStuff(movie, e)}
                        title="Remove from My Stuff"
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h3 className="text-[13px] font-bold text-white line-clamp-1 px-0.5">
                      {movie.title}
                    </h3>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : bottomTab === 'live' ? (
          /* ──────────────────────────────────────────────────────────
             LIVE TAB — Hulu + Live TV Channels & Now Airing
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Live TV Guide
              </h1>
              <p className="text-xs text-white/55 mt-0.5">
                On now across Hulu Originals, FX, ESPN, and 24/7 Cinema Channels
              </p>
            </div>

            {/* Channel Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {HULU_LIVE_CHANNELS.map((ch, idx) => {
                const featured =
                  huluCatalog.find((m) => ch.match.test(`${m.title} ${m.genre}`)) ||
                  liveNowList[idx] ||
                  huluCatalog[0];
                if (!featured) return null;
                return (
                  <div
                    key={ch.id}
                    onClick={() => onSelectMovie(featured)}
                    className="flex items-center gap-3.5 p-3 rounded-2xl bg-[#14171f] hover:bg-[#1b1f2a] border border-white/[0.08] hover:border-[#1CE783]/50 transition cursor-pointer group"
                  >
                    <div className="relative w-32 sm:w-40 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                      <HuluArtwork
                        src={featured.backdrop || featured.thumbnail}
                        fallbackSrc={featured.thumbnail}
                        alt={featured.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-red-600 text-[9px] font-black uppercase tracking-wider text-white">
                        Live
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1CE783]">
                        {ch.name}
                      </p>
                      <h3 className="text-sm font-bold text-white truncate group-hover:text-[#1CE783] transition-colors">
                        {featured.title}
                      </h3>
                      <p className="text-[11px] text-white/55 truncate">{ch.category}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(featured);
                      }}
                      aria-label={`Play ${featured.title}`}
                      className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shrink-0 hover:scale-105 transition"
                    >
                      <Play className="w-4 h-4 fill-black ml-0.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Trending Live Grid */}
            <div className="space-y-3 pt-2">
              <h2 className="text-lg font-bold text-white">Popular On Now</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {liveNowList.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="cursor-pointer group space-y-1.5"
                  >
                    <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#151820] border border-white/[0.08] group-hover:border-[#1CE783]/60 transition">
                      <HuluArtwork
                        src={movie.thumbnail || movie.poster || movie.backdrop}
                        fallbackSrc={movie.backdrop}
                        alt={movie.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <h3 className="text-[12.5px] font-bold text-white line-clamp-1 px-0.5">
                      {movie.title}
                    </h3>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : bottomTab === 'downloads' ? (
          /* ──────────────────────────────────────────────────────────
             DOWNLOADS TAB — Offline-Ready Queue
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Downloads
              </h1>
              <p className="text-xs text-white/55 mt-0.5">
                Quick-access saved titles ready for instant playback
              </p>
            </div>

            {savedMoviesList.length === 0 ? (
              <div className="rounded-2xl bg-[#13161d] border border-white/[0.08] py-16 px-6 text-center space-y-3 max-w-lg mx-auto mt-6">
                <Download className="w-10 h-10 text-[#1CE783]/70 mx-auto" />
                <h2 className="text-lg font-bold text-white">No Downloads Yet</h2>
                <p className="text-xs text-white/60 max-w-xs mx-auto leading-relaxed">
                  Save your favorite Hulu Originals or movies to access them quickly anytime.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleSwitchBottomTab('home')}
                    className="min-h-[42px] px-6 rounded-[6px] bg-white hover:bg-white/90 text-black font-extrabold text-xs uppercase tracking-wider transition active:scale-95"
                  >
                    Find Something to Watch
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 max-w-3xl">
                {savedMoviesList.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => onPlay(movie)}
                    className="flex items-center gap-3.5 p-3 rounded-xl bg-[#14171f] hover:bg-[#1b1f2a] border border-white/[0.08] transition cursor-pointer group"
                  >
                    <div className="relative w-28 sm:w-36 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
                      <HuluArtwork
                        src={movie.backdrop || movie.thumbnail}
                        fallbackSrc={movie.thumbnail}
                        alt={movie.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-white truncate group-hover:text-[#1CE783] transition-colors">
                        {movie.title}
                      </h3>
                      <p className="text-[11px] text-white/55 mt-0.5">
                        {isTvOrSeries(movie) || movie.isTv ? 'Series' : 'Movie'} · {getPrimaryGenre(movie.genre)} · HD
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleToggleMyStuff(movie, e)}
                      aria-label="Remove download"
                      className="p-2 text-white/50 hover:text-white transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ──────────────────────────────────────────────────────────
             SEARCH TAB — Live Hulu Search & Genre Hubs
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 space-y-6">
            <div className="flex items-center h-12 px-4 rounded-xl bg-[#161922] border border-white/10 focus-within:border-[#1CE783] transition max-w-2xl">
              <Search className="w-4 h-4 text-white/55 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shows, movies, networks, and more"
                className="bg-transparent border-none focus:outline-none text-sm text-white placeholder:text-white/45 ml-3 w-full"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-1.5 text-white/55 hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {searchQuery.trim().length > 0 ? (
              <SearchBoxResults
                searchTerm={searchQuery}
                catalogMovies={dedupeMovies([...huluCatalog, ...movies])}
                apiSearchResults={apiSearchResults}
                isSearchingApi={isSearchingApi}
                onSelectMovie={onSelectMovie}
                onPlay={onPlay}
                onClose={() => setSearchQuery('')}
                isDropdown={false}
                onSelectQuery={(q) => setSearchQuery(q)}
              />
            ) : (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-white">Browse Hubs</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  {HULU_HUBS.map((hub) => (
                    <button
                      key={hub.id}
                      type="button"
                      onClick={() => setActiveHubId(hub.id)}
                      className={`h-24 sm:h-28 rounded-xl bg-gradient-to-br ${hub.accent} border border-white/10 hover:border-[#1CE783]/60 p-4 flex items-end justify-between text-left transition active:scale-[0.98]`}
                    >
                      <span className="text-[15px] font-extrabold text-white tracking-tight">
                        {hub.name}
                      </span>
                      <ChevronRight className="w-4 h-4 text-white/50" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 3. Fixed 5-Tab Hulu Bottom Bar (Portaled to document.body so scrolling NEVER affects it!) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <nav
            aria-label="Hulu Navigation"
            className="fixed bottom-0 left-0 right-0 z-[70] bg-[#0b0c0f]/95 backdrop-blur-2xl border-t border-white/[0.09]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="max-w-xl mx-auto grid grid-cols-5 h-[62px] items-center px-1">
              {/* 1. HOME */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('home')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <Home
                  className={`w-[21px] h-[21px] ${
                    bottomTab === 'home' ? 'text-white fill-white' : 'text-white/50'
                  }`}
                />
                <span
                  className={`text-[9.5px] font-bold tracking-[0.06em] uppercase whitespace-nowrap ${
                    bottomTab === 'home' ? 'text-white' : 'text-white/50'
                  }`}
                >
                  Home
                </span>
              </button>

              {/* 2. MY STUFF */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('mystuff')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <CheckSquare
                  className={`w-[21px] h-[21px] ${
                    bottomTab === 'mystuff' ? 'text-white' : 'text-white/50'
                  }`}
                />
                <span
                  className={`text-[9.5px] font-bold tracking-[0.06em] uppercase whitespace-nowrap ${
                    bottomTab === 'mystuff' ? 'text-white' : 'text-white/50'
                  }`}
                >
                  My Stuff
                </span>
              </button>

              {/* 3. LIVE */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('live')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <Zap
                  className={`w-[21px] h-[21px] ${
                    bottomTab === 'live' ? 'text-[#1CE783] fill-[#1CE783]' : 'text-white/50'
                  }`}
                />
                <span
                  className={`text-[9.5px] font-bold tracking-[0.06em] uppercase whitespace-nowrap ${
                    bottomTab === 'live' ? 'text-white' : 'text-white/50'
                  }`}
                >
                  Live
                </span>
              </button>

              {/* 4. DOWNLOADS */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('downloads')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <Download
                  className={`w-[21px] h-[21px] ${
                    bottomTab === 'downloads' ? 'text-white' : 'text-white/50'
                  }`}
                />
                <span
                  className={`text-[9.5px] font-bold tracking-[0.06em] uppercase whitespace-nowrap ${
                    bottomTab === 'downloads' ? 'text-white' : 'text-white/50'
                  }`}
                >
                  Downloads
                </span>
              </button>

              {/* 5. SEARCH */}
              <button
                type="button"
                onClick={() => handleSwitchBottomTab('search')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <Search
                  className={`w-[21px] h-[21px] ${
                    bottomTab === 'search' ? 'text-white' : 'text-white/50'
                  }`}
                />
                <span
                  className={`text-[9.5px] font-bold tracking-[0.06em] uppercase whitespace-nowrap ${
                    bottomTab === 'search' ? 'text-white' : 'text-white/50'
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

export default HuluReplica;
