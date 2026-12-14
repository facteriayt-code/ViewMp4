import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Plus,
  Check,
  Search,
  X,
  ChevronRight,
  ChevronLeft,
  ShoppingBag,
  Layers,
  User,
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
import {
  NetflixLogo,
  PrimeVideoLogo,
  JioHotstarLogo,
  MaxLogo,
  HuluLogo,
  CrunchyrollLogo,
  SonyLivLogo,
  Zee5Logo
} from './PlatformLogos.tsx';

interface AppleTvReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

type AppleBottomTab = 'home' | 'appletvplus' | 'store' | 'library' | 'search';
type ExpandedSection = null | 'top-chart' | 'now-on' | 'coming' | 'films' | 'mls';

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
  10762: 'Kids',
  9648: 'Mystery',
  10765: 'Sci-Fi & Fantasy',
  10768: 'War & Politics',
  37: 'Western'
};

// Clean crisp Apple silhouette mark
const AppleMarkIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 170 170" fill="currentColor" className={className} aria-hidden="true">
    <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.69-3.04-7.68-7.85-11.97-14.42-6.19-9.56-11.05-20.66-14.58-33.3-3.53-12.65-5.3-24.3-5.3-34.96 0-14.24 3.53-26.06 10.59-35.47 7.06-9.41 16.03-14.24 26.92-14.49 4.35 0 9.38 1.18 15.08 3.53 5.71 2.36 9.49 3.53 11.35 3.53 1.62 0 5.46-1.24 11.53-3.71 6.07-2.47 11.19-3.59 15.35-3.36 12.24.64 22.06 5.34 29.47 14.12-10.7 6.47-15.94 15.42-15.71 26.83.24 8.94 3.76 16.35 10.59 22.24 6.82 5.88 14.82 9.17 24 9.88-2.12 6.35-4.7 12.59-7.76 18.7zM119.22 33.7c0-7.41 2.65-14.35 7.94-20.82 5.3-6.47 11.88-10.47 19.76-12-.23 7.88-3.06 15.11-8.47 21.7-5.41 6.59-12.12 10.3-20.12 11.12.23-.7.89-1.5 1.99-2.4 1.11-.9 2.06-1.74 2.87-2.52-2.73-4.22-3.97-10.54-3.97-15.08z" />
  </svg>
);

// Authentic iOS Apple TV Home tab icon (solid rounded rect with cut-out play triangle)
const AppleHomeTabIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 28 22" className="w-[24px] h-[19px]" fill="none" aria-hidden="true">
    <rect
      x="1.5"
      y="1.5"
      width="25"
      height="19"
      rx="4.2"
      fill={active ? '#0A84FF' : '#8E8E93'}
    />
    <path d="M11.6 6.8L18.4 11L11.6 15.2V6.8Z" fill="#0d0d0f" />
  </svg>
);

// Authentic iOS Apple TV+ tab icon (rounded badge with apple+tv+)
const AppleTvPlusTabIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <span
    className={`inline-flex items-center justify-center rounded-[5px] px-1.5 h-[19px] text-[9px] font-bold tracking-tight leading-none transition-colors ${
      active ? 'bg-[#0A84FF] text-black' : 'bg-[#8E8E93] text-black'
    }`}
  >
    <AppleMarkIcon className="w-2.5 h-2.5 mr-[1px] -mt-[1px]" />
    <span>tv+</span>
  </span>
);

// Small crisp corner watermark for Apple TV+ cards
const CardAppleTvWatermark: React.FC = () => (
  <span className="inline-flex items-center gap-[1px] text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] select-none">
    <AppleMarkIcon className="w-2.5 h-2.5 -mt-[1px]" />
    <span className="text-[10px] font-semibold tracking-tight leading-none">tv+</span>
  </span>
);

// MLS Crest SVG for Channels & Apps card
const MlsCrestIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 36" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 4H28V18.5C28 25.5 22.8 30.8 16 33C9.2 30.8 4 25.5 4 18.5V4Z"
      stroke="white"
      strokeWidth="2.2"
      fill="rgba(255,255,255,0.08)"
    />
    <path d="M5 21L27 6" stroke="white" strokeWidth="1.8" />
    <circle cx="11.5" cy="11.5" r="2.2" fill="white" />
    <path d="M16 20V29" stroke="white" strokeWidth="1.6" />
  </svg>
);

function dedupeMovies(list: Movie[]): Movie[] {
  const seen = new Set<string>();
  const out: Movie[] = [];
  for (const m of list) {
    if (!m || !m.id) continue;
    const key = `${m.id}::${(m.title || '').toLowerCase().trim()}`;
    const titleKey = (m.title || '').toLowerCase().trim();
    if (seen.has(m.id) || seen.has(key) || (titleKey && seen.has(titleKey))) continue;
    seen.add(m.id);
    seen.add(key);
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

const APPLE_SEARCH_CATEGORIES = [
  { name: 'Apple TV+', query: '', filter: /apple|ted lasso|severance|silo|foundation|for all mankind|morning show|monarch|hijack|slow horses/i, gradient: 'from-[#222226] to-[#111113]' },
  { name: 'Drama', query: 'Drama', filter: /drama/i, gradient: 'from-[#33221a] to-[#151110]' },
  { name: 'Sci-Fi', query: 'Sci-Fi', filter: /sci-fi|science|space|foundation|silo|mankind|monarch/i, gradient: 'from-[#162738] to-[#0d131a]' },
  { name: 'Thriller', query: 'Thriller', filter: /thriller|mystery|crime|hijack|severance|slow horses/i, gradient: 'from-[#261a2e] to-[#120e16]' },
  { name: 'Action', query: 'Action', filter: /action|adventure|war|greyhound|napoleon/i, gradient: 'from-[#2e1e1c] to-[#141010]' },
  { name: 'Comedy', query: 'Comedy', filter: /comedy|ted lasso|shrinking|parks/i, gradient: 'from-[#1a2b24] to-[#0e1512]' },
  { name: 'Crime', query: 'Crime', filter: /crime|flower moon|instigators|presumed/i, gradient: 'from-[#29221a] to-[#14120e]' },
  { name: 'Films', query: 'Film', filter: /drama|history|war|crime|action/i, gradient: 'from-[#1e2433] to-[#101218]' }
];

// Resilient landscape image component adhering to Zero-Broken-Image policy
const ArtworkImage: React.FC<{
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
      <div className="w-full h-full bg-gradient-to-br from-[#242428] via-[#17171a] to-[#0c0c0e] flex flex-col items-center justify-center p-4 text-center">
        <AppleMarkIcon className="w-6 h-6 text-white/25 mb-1.5" />
        <span className="text-xs font-semibold text-white/75 line-clamp-2">{alt}</span>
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

export const AppleTvReplica: React.FC<AppleTvReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie
}) => {
  const [activeTab, setActiveTab] = useState<AppleBottomTab>('home');
  const [expandedSection, setExpandedSection] = useState<ExpandedSection>(null);
  const [storeFilter, setStoreFilter] = useState<'all' | 'movies' | 'tv'>('all');
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'movies' | 'tv'>('all');
  const [scrolled, setScrolled] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  // Live TMDb Apple TV+ originals (Network 2552) for authentic Top Chart, Now On, and Coming Soon
  const [liveAppleOriginals, setLiveAppleOriginals] = useState<Movie[]>([]);
  const [liveComingSoon, setLiveComingSoon] = useState<Movie[]>([]);

  // User Saved & Continue Watching
  const [savedIds, setSavedIds] = useState<Set<string>>(() => getSavedMovieIdSet());
  const [continueWatchingItems, setContinueWatchingItems] = useState<ContinueWatchingItem[]>(() =>
    getContinueWatchingList()
  );

  // Search tab state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSearchCategory, setSelectedSearchCategory] = useState<string | null>(null);
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const searchSeqRef = useRef(0);
  const profileRef = useRef<HTMLDivElement | null>(null);

  // Sync saved & continue watching
  useEffect(() => {
    const syncSaved = () => setSavedIds(getSavedMovieIdSet());
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, []);

  useEffect(() => {
    return subscribeToContinueWatching((items) => setContinueWatchingItems(items));
  }, []);

  // Scroll detection for translucent top bar border
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close profile menu on outside click / ESC
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false);
        if (expandedSection) setExpandedSection(null);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expandedSection]);

  // Fetch live Apple TV+ Originals from TMDb Network 2552 (The Morning Show, Monarch, For All Mankind, Hijack, Severance, Silo, Ted Lasso, etc.)
  useEffect(() => {
    let active = true;
    const mapTmdbTv = (item: any, idx: number): Movie => {
      const firstGenre =
        Array.isArray(item.genre_ids) && item.genre_ids.length > 0
          ? TMDB_TV_GENRES[item.genre_ids[0]] || 'Drama'
          : 'Drama';
      const year = item.first_air_date ? parseInt(item.first_air_date.slice(0, 4), 10) : 2024;
      return {
        id: `tmdb_tv_${item.id}`,
        tmdbId: item.id,
        watchmodeId: item.id,
        title: item.name || item.original_name || 'Apple Original',
        description:
          item.overview ||
          'An acclaimed Apple Original series streaming in 4K Dolby Vision and Dolby Atmos.',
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
        views: 4200000 - idx * 140000,
        userRating: item.vote_average ? Math.round(item.vote_average * 10) / 10 : 8.1,
        isTv: true,
        streamingSources: [{ source_id: 371, name: 'Apple TV+', type: 'sub', web_url: 'https://tv.apple.com' }]
      };
    };

    const loadAppleCatalog = async () => {
      try {
        const [popRes, recentRes] = await Promise.all([
          fetch(
            `${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_CLIENT_KEY}&with_networks=2552&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_CLIENT_KEY}&with_networks=2552&sort_by=first_air_date.desc&vote_count.gte=15&page=1`
          )
        ]);

        if (active && popRes.ok) {
          const popJson = await popRes.json().catch(() => ({}));
          const popList = (popJson.results || [])
            .filter((r: any) => r.backdrop_path || r.poster_path)
            .slice(0, 16)
            .map(mapTmdbTv);
          if (popList.length > 0) setLiveAppleOriginals(popList);
        }

        if (active && recentRes.ok) {
          const recentJson = await recentRes.json().catch(() => ({}));
          const recentList = (recentJson.results || [])
            .filter((r: any) => r.backdrop_path || r.poster_path)
            .slice(0, 12)
            .map(mapTmdbTv);
          if (recentList.length > 0) setLiveComingSoon(recentList);
        }
      } catch {
        // Silent fallback to local verified Apple TV+ catalog
      }
    };

    loadAppleCatalog();
    return () => {
      active = false;
    };
  }, []);

  // Instant + live API search in Search tab
  useEffect(() => {
    const term = searchQuery.trim();
    if (!term) {
      setApiSearchResults([]);
      setIsSearchingApi(false);
      return;
    }

    const lower = term.toLowerCase();
    const combinedPool = dedupeMovies([...liveAppleOriginals, ...liveComingSoon, ...movies]);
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
        // keep instantLocal
      } finally {
        if (seq === searchSeqRef.current) setIsSearchingApi(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [searchQuery, movies, liveAppleOriginals, liveComingSoon]);

  // Verified Apple TV+ titles from local catalog
  const localAppleMovies = useMemo(() => {
    const strict = movies.filter((m) => isMovieOnPlatform(m, 'appletv'));
    const signature = movies.filter((m) =>
      /ted lasso|severance|silo|foundation|for all mankind|morning show|monarch|hijack|slow horses|masters of the air|presumed innocent|killers of the flower moon|napoleon|coda|finch|greyhound|instigators/i.test(
        m.title || ''
      )
    );
    return dedupeMovies([...strict, ...signature]);
  }, [movies]);

  // Combined Apple TV+ catalog (prioritizing verified Apple Originals with crisp backdrops)
  const appleCatalog = useMemo(() => {
    const combined = dedupeMovies([...liveAppleOriginals, ...localAppleMovies, ...liveComingSoon]);
    if (combined.length >= 12) return combined;
    const prestigeFallback = movies
      .filter((m) => (m.userRating || 0) >= 7.5 && Boolean(m.backdrop || m.thumbnail))
      .slice(0, 20);
    return dedupeMovies([...combined, ...prestigeFallback]);
  }, [liveAppleOriginals, localAppleMovies, liveComingSoon, movies]);

  // 1. Top Chart: Apple TV+ (prioritize signature series like The Morning Show, Monarch, Severance, Ted Lasso, Silo, Foundation)
  const topChartList = useMemo(() => {
    const priorityOrder = [
      'the morning show',
      'monarch',
      'severance',
      'silo',
      'ted lasso',
      'slow horses',
      'for all mankind',
      'foundation',
      'hijack',
      'presumed innocent',
      'killers of the flower moon',
      'napoleon'
    ];
    const scored = [...appleCatalog].sort((a, b) => {
      const aLower = (a.title || '').toLowerCase();
      const bLower = (b.title || '').toLowerCase();
      const aIdx = priorityOrder.findIndex((p) => aLower.includes(p));
      const bIdx = priorityOrder.findIndex((p) => bLower.includes(p));
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return (b.views || 0) - (a.views || 0);
    });
    return scored.slice(0, 10);
  }, [appleCatalog]);

  // 2. Now on Apple TV+ (prioritize For All Mankind, Hijack, Foundation, Silo, Ted Lasso, etc.)
  const nowOnAppleList = useMemo(() => {
    const nowPriority = ['for all mankind', 'hijack', 'foundation', 'silo', 'ted lasso', 'severance', 'slow horses', 'shrinking', 'dark matter'];
    const sorted = [...appleCatalog].sort((a, b) => {
      const aLower = (a.title || '').toLowerCase();
      const bLower = (b.title || '').toLowerCase();
      const aIdx = nowPriority.findIndex((p) => aLower.includes(p));
      const bIdx = nowPriority.findIndex((p) => bLower.includes(p));
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return (b.userRating || 0) - (a.userRating || 0);
    });
    return sorted.slice(0, 10);
  }, [appleCatalog]);

  // 3. Coming to Apple TV+ (newest releases & upcoming Apple Originals)
  const comingToAppleList = useMemo(() => {
    const base = dedupeMovies([
      ...liveComingSoon,
      ...appleCatalog.filter((m) => (m.year || 0) >= 2023)
    ]);
    return (base.length >= 4 ? base : appleCatalog.slice(4)).slice(0, 10);
  }, [liveComingSoon, appleCatalog]);

  // 4. Apple Original Feature Films
  const appleOriginalFilms = useMemo(() => {
    const films = appleCatalog.filter((m) => !isTvOrSeries(m) && !m.isTv);
    if (films.length >= 4) return films.slice(0, 10);
    const catalogFilms = movies.filter((m) => !isTvOrSeries(m) && !m.isTv && Boolean(m.backdrop)).slice(0, 10);
    return dedupeMovies([...films, ...catalogFilms]).slice(0, 10);
  }, [appleCatalog, movies]);

  // 5. Sports & Action Spotlight (for MLS Season Pass channel card)
  const sportsActionPool = useMemo(() => {
    const matched = movies.filter((m) =>
      /sport|football|soccer|boxing|racing|f1|creed|rush|ford|ted lasso|action|adventure/i.test(
        `${m.title} ${m.genre}`
      )
    );
    return dedupeMovies([...matched, ...appleCatalog]).slice(0, 16);
  }, [movies, appleCatalog]);

  // Channels & Apps cards matching the exact screenshot (Apple TV+, MLS Season Pass, Max, Prime, Netflix, JioHotstar, Hulu)
  const channelCards = useMemo(() => {
    const findArt = (platform: PlatformId, regex: RegExp, fallbackIdx: number) => {
      const byTitle = appleCatalog.find((m) => regex.test(m.title || '')) || movies.find((m) => regex.test(m.title || ''));
      if (byTitle?.backdrop || byTitle?.thumbnail) return byTitle.backdrop || byTitle.thumbnail;
      const byPlatform = movies.find((m) => isMovieOnPlatform(m, platform) && (m.backdrop || m.thumbnail));
      if (byPlatform) return byPlatform.backdrop || byPlatform.thumbnail;
      const fallback = movies[fallbackIdx] || appleCatalog[0];
      return fallback?.backdrop || fallback?.thumbnail || '';
    };

    return [
      {
        id: 'appletvplus',
        label: 'Apple TV+',
        art: findArt('appletv', /ted lasso|severance|morning show/i, 0),
        footerBg: '#161618',
        onClick: () => {
          setExpandedSection(null);
          setActiveTab('appletvplus');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      },
      {
        id: 'mls',
        label: 'MLS Season Pass',
        art: findArt('appletv', /ted lasso|creed|rush|sport|action/i, 3),
        footerBg: '#0c0c0f',
        onClick: () => {
          setExpandedSection('mls');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      },
      {
        id: 'max',
        label: 'Max',
        art: findArt('max', /house of the dragon|last of us|dune|gilded|batman/i, 5),
        footerBg: '#002BE7',
        onClick: () => onSelectPlatform('max')
      },
      {
        id: 'prime',
        label: 'Prime Video',
        art: findArt('prime', /the boys|fallout|reacher|rings/i, 7),
        footerBg: '#0a1f3c',
        onClick: () => onSelectPlatform('prime')
      },
      {
        id: 'netflix',
        label: 'Netflix',
        art: findArt('netflix', /stranger things|squid game|wednesday|money heist/i, 9),
        footerBg: '#181012',
        onClick: () => onSelectPlatform('netflix')
      },
      {
        id: 'disney',
        label: 'JioHotstar',
        art: findArt('disney', /loki|mandalorian|avenger|shogun/i, 11),
        footerBg: '#12183b',
        onClick: () => onSelectPlatform('disney')
      },
      {
        id: 'hulu',
        label: 'Hulu',
        art: findArt('hulu', /the bear|shogun|only murders/i, 13),
        footerBg: '#091c12',
        onClick: () => onSelectPlatform('hulu')
      },
      {
        id: 'crunchyroll',
        label: 'Crunchyroll',
        art: findArt('crunchyroll', /jujutsu|demon slayer|one piece|attack on titan|solo leveling/i, 15),
        footerBg: '#1c1008',
        onClick: () => onSelectPlatform('crunchyroll')
      },
      {
        id: 'sonyliv',
        label: 'SonyLIV',
        art: findArt('sonyliv', /scam|gullak|maharani|rocket boys|tanaav/i, 17),
        footerBg: '#1a1409',
        onClick: () => onSelectPlatform('sonyliv')
      },
      {
        id: 'zee5',
        label: 'ZEE5',
        art: findArt('zee5', /rrr|gadar|uri|sam bahadur|taaza khabar/i, 19),
        footerBg: '#160921',
        onClick: () => onSelectPlatform('zee5')
      }
    ];
  }, [appleCatalog, movies, onSelectPlatform]);

  // Featured hero for Apple TV+ tab
  const appleHeroMovie = useMemo(() => {
    return topChartList[0] || appleCatalog[0] || movies[0];
  }, [topChartList, appleCatalog, movies]);

  // Store catalog
  const storeMovies = useMemo(() => {
    const pool = dedupeMovies([...movies, ...appleCatalog]).filter((m) => Boolean(m.backdrop || m.thumbnail));
    if (storeFilter === 'movies') return pool.filter((m) => !isTvOrSeries(m) && !m.isTv).slice(0, 36);
    if (storeFilter === 'tv') return pool.filter((m) => isTvOrSeries(m) || !!m.isTv).slice(0, 36);
    return pool.slice(0, 36);
  }, [movies, appleCatalog, storeFilter]);

  // Library saved items
  const savedMoviesList = useMemo(() => {
    const all = dedupeMovies([...appleCatalog, ...movies]).filter((m) => savedIds.has(m.id));
    if (libraryFilter === 'movies') return all.filter((m) => !isTvOrSeries(m) && !m.isTv);
    if (libraryFilter === 'tv') return all.filter((m) => isTvOrSeries(m) || !!m.isTv);
    return all;
  }, [appleCatalog, movies, savedIds, libraryFilter]);

  // Category-filtered search list
  const categoryFilteredMovies = useMemo(() => {
    if (!selectedSearchCategory) return [];
    const cat = APPLE_SEARCH_CATEGORIES.find((c) => c.name === selectedSearchCategory);
    if (!cat) return [];
    if (cat.name === 'Apple TV+') return appleCatalog;
    return dedupeMovies([...appleCatalog, ...movies])
      .filter((m) => cat.filter.test(`${m.title} ${m.genre}`))
      .slice(0, 24);
  }, [selectedSearchCategory, appleCatalog, movies]);

  const handleToggleUpNext = (movie: Movie, e?: React.MouseEvent) => {
    e?.stopPropagation();
    toggleSaveMovie(movie);
  };

  const pageTitle = useMemo(() => {
    if (expandedSection === 'top-chart') return 'Top Chart: Apple TV+';
    if (expandedSection === 'now-on') return 'Now on Apple TV+';
    if (expandedSection === 'coming') return 'Coming to Apple TV+';
    if (expandedSection === 'films') return 'Apple Original Films';
    if (expandedSection === 'mls') return 'MLS Season Pass';
    switch (activeTab) {
      case 'home':
        return 'Home';
      case 'appletvplus':
        return 'Apple TV+';
      case 'store':
        return 'Store';
      case 'library':
        return 'Library';
      case 'search':
        return 'Search';
    }
  }, [activeTab, expandedSection]);

  const expandedList = useMemo(() => {
    if (expandedSection === 'top-chart') return topChartList;
    if (expandedSection === 'now-on') return nowOnAppleList;
    if (expandedSection === 'coming') return comingToAppleList;
    if (expandedSection === 'films') return appleOriginalFilms;
    if (expandedSection === 'mls') return sportsActionPool;
    return [];
  }, [expandedSection, topChartList, nowOnAppleList, comingToAppleList, appleOriginalFilms, sportsActionPool]);

  const handleSwitchTab = (tab: AppleBottomTab) => {
    setExpandedSection(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-black text-white font-sans select-none overflow-x-clip pb-28">
      {/* 1. Minimalist iOS Apple TV Sticky Top Navigation Bar */}
      <header
        className={`sticky top-0 z-40 h-14 px-3 sm:px-6 lg:px-10 flex items-center justify-between transition-colors duration-200 ${
          scrolled
            ? 'bg-black/88 backdrop-blur-2xl border-b border-white/[0.09]'
            : 'bg-black/75 backdrop-blur-xl border-b border-transparent'
        }`}
      >
        {/* Left Zone: Back to Hub or Back from Expanded Row */}
        <div className="flex items-center min-w-[72px]">
          {expandedSection ? (
            <button
              type="button"
              onClick={() => setExpandedSection(null)}
              className="min-h-[44px] inline-flex items-center gap-0.5 text-[#0A84FF] hover:text-[#409CFF] text-[15px] font-medium transition active:opacity-70 whitespace-nowrap"
            >
              <ChevronLeft className="w-5 h-5 -ml-1" />
              <span>Home</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1 text-[#0A84FF] hover:text-[#409CFF] text-[14px] font-medium transition active:opacity-70 whitespace-nowrap"
              title="Back to GeminiStream"
            >
              <ChevronLeft className="w-5 h-5 -ml-1.5" />
              <span className="hidden sm:inline">Hub</span>
            </button>
          )}
        </div>

        {/* Center Zone: Crisp Centered iOS Title (Exact match to "Home" in screenshot) */}
        <h1 className="text-[17px] font-semibold tracking-tight text-white truncate max-w-[60%] text-center">
          {pageTitle}
        </h1>

        {/* Right Zone: iOS Circular Profile / Platform Switcher */}
        <div ref={profileRef} className="relative flex items-center justify-end min-w-[72px]">
          <button
            type="button"
            onClick={() => setShowProfileMenu((prev) => !prev)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-end"
            aria-label="Account and Platform Switcher"
          >
            <span className="w-8 h-8 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] border border-white/15 flex items-center justify-center text-white/90 transition active:scale-95">
              <User className="w-4 h-4" />
            </span>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 top-12 w-60 max-h-[75vh] overflow-y-auto bg-[#1c1c1e]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.95)] p-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  onExit();
                }}
                className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold text-[#0A84FF] hover:bg-white/[0.08] transition"
              >
                <span className="flex items-center gap-2">
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to GeminiStream</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </button>

              <div className="my-1 border-t border-white/10" />
              <p className="px-3 py-1 text-[11px] font-medium text-[#8E8E93]">Switch Platform</p>

              {(
                [
                  { id: 'netflix', label: 'Netflix', logo: <NetflixLogo className="h-4 scale-75 origin-left" /> },
                  { id: 'prime', label: 'Prime Video', logo: <PrimeVideoLogo className="h-4 scale-75 origin-left" /> },
                  { id: 'disney', label: 'JioHotstar', logo: <JioHotstarLogo className="h-4 scale-75 origin-left" /> },
                  { id: 'max', label: 'Max', logo: <MaxLogo className="h-4 scale-75 origin-left" /> },
                  { id: 'hulu', label: 'Hulu', logo: <HuluLogo className="h-4 scale-75 origin-left" /> },
                  { id: 'crunchyroll', label: 'Crunchyroll', logo: <CrunchyrollLogo className="h-4 scale-75 origin-left" /> },
                  { id: 'sonyliv', label: 'SonyLIV', logo: <SonyLivLogo className="h-4 scale-75 origin-left" /> },
                  { id: 'zee5', label: 'ZEE5', logo: <Zee5Logo className="h-4 scale-75 origin-left" /> }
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
                  <ChevronRight className="w-4 h-4 text-[#8E8E93]" />
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* 2. Main Viewport Content Container (Mobile-first 100% width, cleanly expands to 1440px desktop) */}
      <main className="max-w-[1440px] mx-auto">
        {expandedSection ? (
          /* EXPANDED SECTION VIEW (When tapping '>' on any Apple TV section) */
          <div className="px-4 sm:px-6 lg:px-10 pt-5 pb-10 space-y-5">
            <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.09] pb-3">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {pageTitle}
                </h2>
                <p className="text-[13px] text-[#8E8E93] mt-0.5">
                  {expandedList.length} titles available in 4K HDR
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {expandedList.map((movie, idx) => (
                <div
                  key={movie.id}
                  onClick={() => onSelectMovie(movie)}
                  className="group cursor-pointer space-y-2.5"
                >
                  <div className="relative aspect-[16/9] rounded-[14px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition-all duration-200">
                    <ArtworkImage
                      src={movie.backdrop || movie.thumbnail || movie.poster}
                      fallbackSrc={movie.thumbnail || movie.poster}
                      alt={movie.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                    <div className="absolute bottom-2 right-2.5">
                      <CardAppleTvWatermark />
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 px-0.5">
                    {expandedSection === 'top-chart' && (
                      <span className="text-[28px] font-bold leading-none text-[#8E8E93] tabular-nums w-7 shrink-0">
                        {idx + 1}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-semibold text-white group-hover:text-[#0A84FF] transition-colors line-clamp-1">
                        {movie.title}
                      </h3>
                      <p className="text-[12px] text-[#8E8E93] mt-0.5">
                        {getPrimaryGenre(movie.genre)} · {movie.year || 2024}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'home' ? (
          /* ──────────────────────────────────────────────────────────
             HOME TAB — Faithful Apple TV Interface Matching Screenshot
          ────────────────────────────────────────────────────────── */
          <div className="pt-3 sm:pt-5 space-y-7 sm:space-y-9">
            {/* SECTION 1: Top Chart: Apple TV+ > (Exact match to top of screenshot!) */}
            <section className="space-y-3">
              <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setExpandedSection('top-chart')}
                  className="inline-flex items-center gap-1 text-[21px] sm:text-[24px] font-bold tracking-tight text-white hover:text-white/85 transition active:opacity-75 text-left"
                >
                  <span>Top Chart: Apple TV+</span>
                  <ChevronRight className="w-5 h-5 text-[#8E8E93] stroke-[2.5] mt-0.5 shrink-0" />
                </button>
              </div>

              <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                {topChartList.map((movie, idx) => (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="w-[70vw] max-w-[270px] sm:w-[275px] sm:max-w-none lg:w-[310px] shrink-0 snap-start cursor-pointer group"
                  >
                    {/* 16:9 Landscape Card with crisp Apple TV+ bottom-right mark */}
                    <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition-all duration-200 shadow-lg">
                      <ArtworkImage
                        src={movie.backdrop || movie.thumbnail || movie.poster}
                        fallbackSrc={movie.thumbnail || movie.poster}
                        alt={movie.title}
                        className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
                      <div className="absolute bottom-2 left-2.5 right-10">
                        <span className="text-[12px] sm:text-[13px] font-bold tracking-tight text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)] line-clamp-1">
                          {movie.title}
                        </span>
                      </div>
                      <div className="absolute bottom-2 right-2.5">
                        <CardAppleTvWatermark />
                      </div>
                    </div>

                    {/* Rank + Title + Genre directly beneath card (exact iOS Apple TV layout!) */}
                    <div className="flex items-start gap-2.5 pt-2.5 pr-1">
                      <span className="text-[32px] font-bold leading-[0.9] text-[#8E8E93] tabular-nums shrink-0 min-w-[22px] text-center">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[13.5px] sm:text-[14px] font-semibold text-white leading-[1.22] line-clamp-2 group-hover:text-[#0A84FF] transition-colors">
                          {movie.title}
                        </h3>
                        <p className="text-[12px] text-[#8E8E93] mt-0.5 truncate">
                          {getPrimaryGenre(movie.genre)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Hairline iOS Divider */}
            <div className="mx-4 sm:mx-6 lg:mx-10 border-t border-white/[0.09]" />

            {/* SECTION 2: Channels & Apps (Exact split artwork + solid brand footer cards from screenshot!) */}
            <section className="space-y-3">
              <div className="px-4 sm:px-6 lg:px-10">
                <h2 className="text-[21px] sm:text-[24px] font-bold tracking-tight text-white">
                  Channels &amp; Apps
                </h2>
              </div>

              <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                {channelCards.map((channel) => (
                  <button
                    key={channel.id}
                    type="button"
                    onClick={channel.onClick}
                    className="w-[36vw] min-w-[136px] max-w-[162px] sm:w-[172px] sm:max-w-none lg:w-[188px] shrink-0 snap-start rounded-[16px] overflow-hidden bg-[#141416] border border-white/[0.1] hover:border-white/30 transition-all duration-200 active:scale-[0.97] group text-left shadow-xl flex flex-col"
                  >
                    {/* Top Promotional Show Art (~66%) */}
                    <div className="relative w-full h-[112px] sm:h-[126px] lg:h-[136px] bg-[#1c1c1e] overflow-hidden">
                      <ArtworkImage
                        src={channel.art}
                        alt={channel.label}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/50 to-transparent" />
                    </div>

                    {/* Bottom Solid Brand Logo Block (~34%) */}
                    <div
                      className="w-full h-[60px] sm:h-[66px] px-3 flex items-center justify-center shrink-0"
                      style={{ backgroundColor: channel.footerBg }}
                    >
                      {channel.id === 'appletvplus' && (
                        <div className="flex items-center text-white">
                          <AppleMarkIcon className="w-5 h-5 mr-0.5 -mt-0.5" />
                          <span className="text-[20px] font-bold tracking-tight leading-none">tv+</span>
                        </div>
                      )}
                      {channel.id === 'mls' && (
                        <div className="flex items-center gap-1.5 text-white">
                          <MlsCrestIcon className="w-5 h-6 shrink-0" />
                          <div className="leading-[1.05] text-left">
                            <span className="block text-[12px] font-bold tracking-tight">Season</span>
                            <span className="block text-[12px] font-bold tracking-tight">Pass</span>
                          </div>
                        </div>
                      )}
                      {channel.id === 'max' && (
                        <span className="text-[22px] font-black tracking-tight text-white lowercase leading-none">
                          max
                        </span>
                      )}
                      {channel.id === 'prime' && (
                        <div className="flex flex-col items-center leading-none">
                          <span className="text-[16px] font-bold text-white tracking-tight">prime</span>
                          <svg viewBox="0 0 60 12" className="w-11 h-2.5 mt-0.5" fill="none">
                            <path d="M5 3C19 10 41 10 55 3" stroke="#00A8E1" strokeWidth="2.4" strokeLinecap="round" />
                          </svg>
                        </div>
                      )}
                      {channel.id === 'netflix' && (
                        <span className="text-[16px] font-black tracking-wider text-[#E50914] uppercase leading-none">
                          NETFLIX
                        </span>
                      )}
                      {channel.id === 'disney' && (
                        <span className="text-[14px] font-bold text-white tracking-tight leading-none">
                          JioHotstar
                        </span>
                      )}
                      {channel.id === 'hulu' && (
                        <span className="text-[20px] font-black tracking-tight text-[#1CE783] lowercase leading-none">
                          hulu
                        </span>
                      )}
                      {channel.id === 'crunchyroll' && (
                        <span className="text-[14px] font-extrabold tracking-tight text-[#F47521] lowercase leading-none">
                          crunchyroll
                        </span>
                      )}
                      {channel.id === 'sonyliv' && (
                        <span className="text-[15px] font-extrabold tracking-tight text-[#FF9E00] leading-none">
                          SonyLIV
                        </span>
                      )}
                      {channel.id === 'zee5' && (
                        <span className="text-[16px] font-black tracking-wider text-white uppercase leading-none">
                          ZEE5
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Hairline iOS Divider */}
            <div className="mx-4 sm:mx-6 lg:mx-10 border-t border-white/[0.09]" />

            {/* SECTION 3: Now on Apple TV+ > (Exact widescreen cards matching For All Mankind / Hijack in screenshot!) */}
            <section className="space-y-3">
              <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setExpandedSection('now-on')}
                  className="inline-flex items-center gap-1 text-[21px] sm:text-[24px] font-bold tracking-tight text-white hover:text-white/85 transition active:opacity-75 text-left"
                >
                  <span>Now on Apple TV+</span>
                  <ChevronRight className="w-5 h-5 text-[#8E8E93] stroke-[2.5] mt-0.5 shrink-0" />
                </button>
              </div>

              <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                {nowOnAppleList.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="w-[70vw] max-w-[270px] sm:w-[285px] sm:max-w-none lg:w-[320px] shrink-0 snap-start cursor-pointer group"
                  >
                    <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition-all duration-200 shadow-lg">
                      <ArtworkImage
                        src={movie.backdrop || movie.thumbnail || movie.poster}
                        fallbackSrc={movie.thumbnail || movie.poster}
                        alt={movie.title}
                        className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-12">
                        <h3 className="text-[15px] sm:text-[16px] font-bold text-white leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] line-clamp-1">
                          {movie.title}
                        </h3>
                        <p className="text-[11px] text-white/70 mt-0.5 truncate">
                          {getPrimaryGenre(movie.genre)} · {movie.year || 2024}
                        </p>
                      </div>
                      <div className="absolute bottom-2.5 right-2.5">
                        <CardAppleTvWatermark />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Hairline iOS Divider */}
            <div className="mx-4 sm:mx-6 lg:mx-10 border-t border-white/[0.09]" />

            {/* SECTION 4: Coming to Apple TV+ (Exact section visible at bottom of screenshot!) */}
            <section className="space-y-3">
              <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setExpandedSection('coming')}
                  className="inline-flex items-center gap-1 text-[21px] sm:text-[24px] font-bold tracking-tight text-white hover:text-white/85 transition active:opacity-75 text-left"
                >
                  <span>Coming to Apple TV+</span>
                  <ChevronRight className="w-5 h-5 text-[#8E8E93] stroke-[2.5] mt-0.5 shrink-0" />
                </button>
              </div>

              <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                {comingToAppleList.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="w-[70vw] max-w-[270px] sm:w-[275px] sm:max-w-none lg:w-[310px] shrink-0 snap-start cursor-pointer group space-y-2"
                  >
                    <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition-all duration-200">
                      <ArtworkImage
                        src={movie.backdrop || movie.thumbnail || movie.poster}
                        fallbackSrc={movie.thumbnail || movie.poster}
                        alt={movie.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                      <div className="absolute bottom-2 right-2.5">
                        <CardAppleTvWatermark />
                      </div>
                    </div>
                    <div className="px-0.5">
                      <h3 className="text-[13.5px] font-semibold text-white line-clamp-1 group-hover:text-[#0A84FF] transition-colors">
                        {movie.title}
                      </h3>
                      <p className="text-[12px] text-[#8E8E93] mt-0.5">
                        {getPrimaryGenre(movie.genre)} · {movie.year || 2025}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* SECTION 5: Continue Watching ("Up Next" in Apple TV) */}
            {continueWatchingItems.length > 0 && (
              <>
                <div className="mx-4 sm:mx-6 lg:mx-10 border-t border-white/[0.09]" />
                <section className="space-y-3">
                  <div className="px-4 sm:px-6 lg:px-10">
                    <h2 className="text-[21px] sm:text-[24px] font-bold tracking-tight text-white">
                      Continue Watching
                    </h2>
                  </div>

                  <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                    {continueWatchingItems.slice(0, 10).map((item, idx) => {
                      const pct = Math.min(100, Math.max(8, Math.round(item.progress || 25)));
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
                          className="w-[68vw] max-w-[260px] sm:w-[270px] sm:max-w-none shrink-0 snap-start cursor-pointer group space-y-2"
                        >
                          <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition">
                            <ArtworkImage
                              src={item.movie.backdrop || item.movie.thumbnail || item.movie.poster}
                              fallbackSrc={item.movie.thumbnail || item.movie.poster}
                              alt={item.movie.title}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeContinueWatching(item.movie.id);
                              }}
                              aria-label="Remove from Continue Watching"
                              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/90 text-white/80 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                            <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1.5">
                              <div className="flex items-center gap-1.5 text-white">
                                <Play className="w-3.5 h-3.5 fill-white" />
                                <span className="text-[11px] font-semibold">
                                  {item.season && item.episode ? `S${item.season}, E${item.episode}` : 'Resume'}
                                </span>
                              </div>
                              <div className="w-full h-1 rounded-full bg-white/25 overflow-hidden">
                                <div className="h-full bg-white rounded-full" style={{ width: `${pct}%` }} />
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
              </>
            )}

            {/* SECTION 6: Apple Original Films */}
            {appleOriginalFilms.length > 0 && (
              <>
                <div className="mx-4 sm:mx-6 lg:mx-10 border-t border-white/[0.09]" />
                <section className="space-y-3 pb-4">
                  <div className="px-4 sm:px-6 lg:px-10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setExpandedSection('films')}
                      className="inline-flex items-center gap-1 text-[21px] sm:text-[24px] font-bold tracking-tight text-white hover:text-white/85 transition active:opacity-75 text-left"
                    >
                      <span>Apple Original Films</span>
                      <ChevronRight className="w-5 h-5 text-[#8E8E93] stroke-[2.5] mt-0.5 shrink-0" />
                    </button>
                  </div>

                  <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-10 snap-x snap-mandatory pb-1">
                    {appleOriginalFilms.map((movie) => (
                      <div
                        key={movie.id}
                        onClick={() => onSelectMovie(movie)}
                        className="w-[70vw] max-w-[270px] sm:w-[275px] sm:max-w-none lg:w-[310px] shrink-0 snap-start cursor-pointer group space-y-2"
                      >
                        <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition-all duration-200">
                          <ArtworkImage
                            src={movie.backdrop || movie.thumbnail || movie.poster}
                            fallbackSrc={movie.thumbnail || movie.poster}
                            alt={movie.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                          <div className="absolute bottom-2 right-2.5">
                            <CardAppleTvWatermark />
                          </div>
                        </div>
                        <div className="px-0.5">
                          <h3 className="text-[13.5px] font-semibold text-white line-clamp-1 group-hover:text-[#0A84FF] transition-colors">
                            {movie.title}
                          </h3>
                          <p className="text-[12px] text-[#8E8E93] mt-0.5">
                            {getPrimaryGenre(movie.genre)} · {movie.year || 2024}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        ) : activeTab === 'appletvplus' ? (
          /* ──────────────────────────────────────────────────────────
             APPLE TV+ TAB — Dedicated Originals Showcase
          ────────────────────────────────────────────────────────── */
          <div className="space-y-8 pb-8">
            {appleHeroMovie && (
              <section
                onClick={() => onSelectMovie(appleHeroMovie)}
                className="relative w-full h-[54vh] min-h-[360px] max-h-[560px] overflow-hidden cursor-pointer group"
              >
                <ArtworkImage
                  src={appleHeroMovie.backdrop || appleHeroMovie.thumbnail || appleHeroMovie.poster}
                  fallbackSrc={appleHeroMovie.thumbnail || appleHeroMovie.poster}
                  alt={appleHeroMovie.title}
                  className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/10" />
                <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-transparent to-transparent" />

                <div className="absolute bottom-6 sm:bottom-10 left-4 sm:left-8 lg:left-10 right-4 sm:right-8 max-w-2xl space-y-3">
                  <div className="flex items-center gap-1.5 text-white/90">
                    <AppleMarkIcon className="w-4 h-4 -mt-0.5" />
                    <span className="text-[14px] font-bold tracking-tight">tv+</span>
                    <span className="text-white/45 mx-1">·</span>
                    <span className="text-[13px] text-white/75 font-medium">
                      {isTvOrSeries(appleHeroMovie) || appleHeroMovie.isTv ? 'Original Series' : 'Original Film'}
                    </span>
                  </div>

                  <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.05] text-balance">
                    {appleHeroMovie.title}
                  </h2>

                  <p className="text-[13px] text-white/75">
                    {getPrimaryGenre(appleHeroMovie.genre)} · {appleHeroMovie.year || 2024} · {appleHeroMovie.rating || 'TV-MA'} · 4K Dolby Vision
                  </p>

                  <p className="text-[13px] sm:text-[14px] text-white/80 line-clamp-2 max-w-xl leading-relaxed">
                    {appleHeroMovie.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(appleHeroMovie);
                      }}
                      className="min-h-[44px] px-7 rounded-xl bg-white hover:bg-white/90 text-black font-semibold text-[14px] inline-flex items-center gap-2 transition active:scale-95 whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-black" />
                      <span>Play</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleToggleUpNext(appleHeroMovie, e)}
                      className="min-h-[44px] px-5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white font-semibold text-[14px] inline-flex items-center gap-2 border border-white/15 transition active:scale-95 whitespace-nowrap"
                    >
                      {savedIds.has(appleHeroMovie.id) ? (
                        <>
                          <Check className="w-4 h-4 text-[#0A84FF]" />
                          <span>In Up Next</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          <span>Add to Up Next</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </section>
            )}

            <div className="px-4 sm:px-6 lg:px-10 space-y-5">
              <h3 className="text-[21px] sm:text-[24px] font-bold tracking-tight text-white">
                All Apple Originals
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {appleCatalog.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="cursor-pointer group space-y-2"
                  >
                    <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition">
                      <ArtworkImage
                        src={movie.backdrop || movie.thumbnail || movie.poster}
                        fallbackSrc={movie.thumbnail || movie.poster}
                        alt={movie.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      <div className="absolute bottom-2 right-2.5">
                        <CardAppleTvWatermark />
                      </div>
                    </div>
                    <div className="px-0.5">
                      <h4 className="text-[14px] font-semibold text-white line-clamp-1 group-hover:text-[#0A84FF] transition-colors">
                        {movie.title}
                      </h4>
                      <p className="text-[12px] text-[#8E8E93] mt-0.5">
                        {isTvOrSeries(movie) || movie.isTv ? 'Series' : 'Film'} · {getPrimaryGenre(movie.genre)} · {movie.year || 2024}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : activeTab === 'store' ? (
          /* ──────────────────────────────────────────────────────────
             STORE TAB — Movies & TV Box Office Storefront
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-5 pb-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Top Movies &amp; TV
                </h2>
                <p className="text-[13px] text-[#8E8E93] mt-0.5">
                  Stream blockbusters and acclaimed series instantly in 4K HDR
                </p>
              </div>

              {/* Clean iOS Segmented Filter Control */}
              <div className="inline-flex items-center p-1 rounded-xl bg-[#1c1c1e] border border-white/[0.08]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'movies', label: 'Movies' },
                    { id: 'tv', label: 'TV Shows' }
                  ] as const
                ).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setStoreFilter(seg.id)}
                    className={`min-h-[36px] px-4 rounded-lg text-[13px] font-semibold transition whitespace-nowrap ${
                      storeFilter === seg.id
                        ? 'bg-[#3a3a3c] text-white shadow-sm'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {storeMovies.map((movie) => (
                <div
                  key={movie.id}
                  onClick={() => onSelectMovie(movie)}
                  className="cursor-pointer group space-y-2"
                >
                  <div className="relative aspect-[2/3] rounded-[12px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition">
                    <ArtworkImage
                      src={movie.thumbnail || movie.poster || movie.backdrop}
                      fallbackSrc={movie.backdrop}
                      alt={movie.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="px-0.5">
                    <h3 className="text-[13px] font-semibold text-white line-clamp-1 group-hover:text-[#0A84FF] transition-colors">
                      {movie.title}
                    </h3>
                    <p className="text-[11.5px] text-[#8E8E93] mt-0.5 truncate">
                      {getPrimaryGenre(movie.genre)} · {movie.year || 2024}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'library' ? (
          /* ──────────────────────────────────────────────────────────
             LIBRARY TAB — Up Next & Saved Collection
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-5 pb-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Library</h2>
                <p className="text-[13px] text-[#8E8E93] mt-0.5">
                  {savedMoviesList.length} saved · {continueWatchingItems.length} in progress
                </p>
              </div>

              <div className="inline-flex items-center p-1 rounded-xl bg-[#1c1c1e] border border-white/[0.08]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'movies', label: 'Movies' },
                    { id: 'tv', label: 'TV Shows' }
                  ] as const
                ).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setLibraryFilter(seg.id)}
                    className={`min-h-[36px] px-4 rounded-lg text-[13px] font-semibold transition whitespace-nowrap ${
                      libraryFilter === seg.id
                        ? 'bg-[#3a3a3c] text-white shadow-sm'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>
            </div>

            {savedMoviesList.length === 0 ? (
              <div className="rounded-2xl bg-[#141416] border border-white/[0.08] py-16 px-6 text-center space-y-3 max-w-lg mx-auto mt-8">
                <Layers className="w-10 h-10 text-[#8E8E93] mx-auto" />
                <h3 className="text-[18px] font-semibold text-white">Your Library is Empty</h3>
                <p className="text-[13px] text-[#8E8E93] max-w-xs mx-auto leading-relaxed">
                  Add movies and series to Up Next or your Watchlist and they will appear right here.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('appletvplus')}
                    className="min-h-[44px] px-6 rounded-xl bg-[#0A84FF] hover:bg-[#409CFF] text-white font-semibold text-[14px] transition active:scale-95"
                  >
                    Explore Apple TV+
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {savedMoviesList.map((movie) => (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="cursor-pointer group space-y-2"
                  >
                    <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition">
                      <ArtworkImage
                        src={movie.backdrop || movie.thumbnail || movie.poster}
                        fallbackSrc={movie.thumbnail || movie.poster}
                        alt={movie.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <button
                        type="button"
                        onClick={(e) => handleToggleUpNext(movie, e)}
                        title="Remove from Library"
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="px-0.5">
                      <h3 className="text-[14px] font-semibold text-white line-clamp-1">
                        {movie.title}
                      </h3>
                      <p className="text-[12px] text-[#8E8E93] mt-0.5">
                        {getPrimaryGenre(movie.genre)} · {movie.year || 2024}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ──────────────────────────────────────────────────────────
             SEARCH TAB — Native iOS Dark Search + Categories
          ────────────────────────────────────────────────────────── */
          <div className="px-4 sm:px-6 lg:px-10 pt-4 pb-10 space-y-6">
            {/* iOS Search Input */}
            <div className="flex items-center h-11 px-3.5 rounded-xl bg-[#1c1c1e] border border-white/[0.08] focus-within:border-[#0A84FF] transition max-w-2xl">
              <Search className="w-4 h-4 text-[#8E8E93] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedSearchCategory(null);
                }}
                placeholder="Shows, Movies, and More"
                className="bg-transparent border-none focus:outline-none text-[15px] text-white placeholder:text-[#8E8E93] ml-2.5 w-full"
              />
              {(searchQuery || selectedSearchCategory) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedSearchCategory(null);
                  }}
                  aria-label="Clear search"
                  className="p-1.5 text-[#8E8E93] hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {searchQuery.trim().length > 0 ? (
              <SearchBoxResults
                searchTerm={searchQuery}
                catalogMovies={dedupeMovies([...appleCatalog, ...movies])}
                apiSearchResults={apiSearchResults}
                isSearchingApi={isSearchingApi}
                onSelectMovie={onSelectMovie}
                onPlay={onPlay}
                onClose={() => setSearchQuery('')}
                isDropdown={false}
                onSelectQuery={(q) => setSearchQuery(q)}
              />
            ) : selectedSearchCategory ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-white">{selectedSearchCategory}</h2>
                  <button
                    type="button"
                    onClick={() => setSelectedSearchCategory(null)}
                    className="text-[13px] font-medium text-[#0A84FF] hover:text-[#409CFF] transition"
                  >
                    All Categories
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {categoryFilteredMovies.map((movie) => (
                    <div
                      key={movie.id}
                      onClick={() => onSelectMovie(movie)}
                      className="cursor-pointer group space-y-2"
                    >
                      <div className="relative aspect-[16/9] rounded-[13px] overflow-hidden bg-[#1c1c1e] border border-white/[0.08] group-hover:border-white/25 transition">
                        <ArtworkImage
                          src={movie.backdrop || movie.thumbnail || movie.poster}
                          fallbackSrc={movie.thumbnail || movie.poster}
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </div>
                      <h3 className="text-[13.5px] font-semibold text-white line-clamp-1 px-0.5">
                        {movie.title}
                      </h3>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="text-[19px] font-bold tracking-tight text-white">Explore</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                  {APPLE_SEARCH_CATEGORIES.map((cat) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setSelectedSearchCategory(cat.name)}
                      className={`h-24 sm:h-28 rounded-[14px] bg-gradient-to-br ${cat.gradient} border border-white/[0.09] hover:border-white/25 p-4 flex items-end justify-between text-left transition active:scale-[0.98]`}
                    >
                      <span className="text-[16px] font-bold tracking-tight text-white">
                        {cat.name}
                      </span>
                      <ChevronRight className="w-4 h-4 text-white/45" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 3. Fixed 5-Tab iOS Apple TV Bottom Bar (Portaled to document.body so scrolling NEVER affects it!) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <nav
            aria-label="Apple TV Navigation"
            className="fixed bottom-0 left-0 right-0 z-[70] bg-[#101012]/94 backdrop-blur-2xl border-t border-white/[0.1]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="max-w-xl mx-auto grid grid-cols-5 h-[62px] items-center px-1">
              {/* 1. Home */}
              <button
                type="button"
                onClick={() => handleSwitchTab('home')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <AppleHomeTabIcon active={activeTab === 'home'} />
                <span
                  className={`text-[10px] font-medium tracking-tight whitespace-nowrap ${
                    activeTab === 'home' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                  }`}
                >
                  Home
                </span>
              </button>

              {/* 2. Apple TV+ */}
              <button
                type="button"
                onClick={() => handleSwitchTab('appletvplus')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <AppleTvPlusTabIcon active={activeTab === 'appletvplus'} />
                <span
                  className={`text-[10px] font-medium tracking-tight whitespace-nowrap ${
                    activeTab === 'appletvplus' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                  }`}
                >
                  Apple TV+
                </span>
              </button>

              {/* 3. Store */}
              <button
                type="button"
                onClick={() => handleSwitchTab('store')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <ShoppingBag
                  className={`w-[21px] h-[21px] ${
                    activeTab === 'store' ? 'text-[#0A84FF] fill-[#0A84FF]/20' : 'text-[#8E8E93]'
                  }`}
                />
                <span
                  className={`text-[10px] font-medium tracking-tight whitespace-nowrap ${
                    activeTab === 'store' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                  }`}
                >
                  Store
                </span>
              </button>

              {/* 4. Library */}
              <button
                type="button"
                onClick={() => handleSwitchTab('library')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <Layers
                  className={`w-[21px] h-[21px] ${
                    activeTab === 'library' ? 'text-[#0A84FF] fill-[#0A84FF]/20' : 'text-[#8E8E93]'
                  }`}
                />
                <span
                  className={`text-[10px] font-medium tracking-tight whitespace-nowrap ${
                    activeTab === 'library' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                  }`}
                >
                  Library
                </span>
              </button>

              {/* 5. Search */}
              <button
                type="button"
                onClick={() => handleSwitchTab('search')}
                className="min-h-[48px] flex flex-col items-center justify-center gap-1 transition active:scale-95"
              >
                <Search
                  className={`w-[21px] h-[21px] ${
                    activeTab === 'search' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                  }`}
                />
                <span
                  className={`text-[10px] font-medium tracking-tight whitespace-nowrap ${
                    activeTab === 'search' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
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

export default AppleTvReplica;
