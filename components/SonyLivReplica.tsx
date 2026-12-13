import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Play,
  Info,
  Plus,
  Check,
  ArrowLeft,
  Search,
  X,
  ChevronRight,
  ChevronDown,
  Trophy,
  Share2,
  Mic,
  MicOff,
  Home,
  Film,
  Tv,
  Bookmark,
} from 'lucide-react';
import { Movie } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import { SonyLivGoldMark } from './PlatformLogos.tsx';
import { toggleSaveMovie, isMovieSaved } from '../services/userLibraryService.ts';
import { searchWatchmode, WatchmodeSearchResult } from '../services/watchmodeService.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';

interface SonyLivReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

const TMDB_API_KEY = '342191e0622d46e1c9d03e856d725313';
const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?q=80&w=600&auto=format&fit=crop';
const FALLBACK_BACKDROP =
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1400&auto=format&fit=crop';

const ALL_HUBS: { id: PlatformId; label: string; color: string }[] = [
  { id: 'netflix', label: 'Netflix', color: '#E50914' },
  { id: 'prime', label: 'Prime Video', color: '#00A8E1' },
  { id: 'disney', label: 'JioHotstar', color: '#E11D74' },
  { id: 'appletv', label: 'Apple TV+', color: '#FFFFFF' },
  { id: 'max', label: 'Max', color: '#7B2CBF' },
  { id: 'hulu', label: 'Hulu', color: '#1CE783' },
  { id: 'crunchyroll', label: 'Crunchyroll', color: '#F47521' },
  { id: 'sonyliv', label: 'SonyLIV', color: '#FF9E00' },
  { id: 'zee5', label: 'ZEE5', color: '#8230C6' },
];

type SonyLivTab = 'Home' | 'Originals' | 'TV Shows' | 'Sports' | 'Movies' | 'My List';

/** Iconic SonyLIV circular cyan-blue Premium Crown badge (top-left of poster cards) */
const SonyLivCrownBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-br from-[#00C2FF] to-[#0088CC] shadow-[0_2px_10px_rgba(0,180,240,0.55)] ring-1 ring-white/25 ${className}`}
    title="SonyLIV Premium"
  >
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="#FFD60A" aria-hidden="true">
      <path d="M3 18h18v-2H3v2zm0-4l2-8 4.5 4.2L12 5l2.5 5.2L19 6l2 8H3z" />
    </svg>
  </span>
);

export const SonyLivReplica: React.FC<SonyLivReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie,
}) => {
  const [activeTab, setActiveTab] = useState<SonyLivTab>('Home');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchViewOpen, setIsSearchViewOpen] = useState(false);
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [showHubsMenu, setShowHubsMenu] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [liveShows, setLiveShows] = useState<Movie[]>([]);
  const [liveMovies, setLiveMovies] = useState<Movie[]>([]);
  const [liveSports, setLiveSports] = useState<Movie[]>([]);
  const [myListIds, setMyListIds] = useState<Set<string>>(() => new Set());
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);

  const searchSeqRef = useRef(0);
  const hubsMenuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const syncSaved = () => {
      const pool = [...movies, ...liveShows, ...liveMovies, ...liveSports];
      setMyListIds(new Set(pool.filter((m) => isMovieSaved(m.id)).map((m) => m.id)));
    };
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, [movies, liveShows, liveMovies, liveSports]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (hubsMenuRef.current && !hubsMenuRef.current.contains(e.target as Node)) {
        setShowHubsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch live SonyLIV India catalog (TMDB Watch Provider 237 = SonyLIV IN) + Sports cinema/docs
  useEffect(() => {
    let active = true;
    const fetchSonyLivCatalog = async () => {
      try {
        const [tvRes, movRes, sportsRes] = await Promise.all([
          fetch(
            `https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&watch_region=IN&with_watch_providers=237&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&watch_region=IN&with_watch_providers=237&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `https://api.themoviedb.org/3/search/movie?api_key=${TMDB_API_KEY}&query=cricket+football+boxing+racing&sort_by=popularity.desc&page=1`
          ),
        ]);

        const [tvData, movData, sportsData] = await Promise.all([
          tvRes.ok ? tvRes.json() : { results: [] },
          movRes.ok ? movRes.json() : { results: [] },
          sportsRes.ok ? sportsRes.json() : { results: [] },
        ]);

        if (!active) return;

        const mappedShows: Movie[] = (tvData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 20)
          .map((item: any, idx: number) => ({
            id: `sl-tv-${item.id}`,
            title: item.name || item.original_name || 'LIV Original',
            description:
              item.overview || 'Stream this acclaimed SonyLIV Original series in Full HD.',
            thumbnail: item.poster_path
              ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
              : FALLBACK_POSTER,
            backdrop: item.backdrop_path
              ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
              : item.poster_path
                ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
                : FALLBACK_BACKDROP,
            videoUrl: `https://embed.thugtv.cc/tv/${item.id}/1/1`,
            genre: 'LIV Original · Drama',
            year: item.first_air_date ? Number(item.first_air_date.slice(0, 4)) : 2024,
            rating: 'U/A 16+',
            views: Math.round((item.popularity || 80) * 1000) + (20 - idx) * 4000,
            userRating:
              typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 8.2,
            watchmodeId: item.id,
            tmdbId: item.id,
            isTv: true,
            type: 'tv_series',
            seasonCount: 2,
          }));

        const mappedMovies: Movie[] = (movData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 20)
          .map((item: any, idx: number) => ({
            id: `sl-mov-${item.id}`,
            title: item.title || item.original_title || 'SonyLIV Movie',
            description: item.overview || 'Blockbuster cinema streaming on SonyLIV.',
            thumbnail: item.poster_path
              ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
              : FALLBACK_POSTER,
            backdrop: item.backdrop_path
              ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
              : item.poster_path
                ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
                : FALLBACK_BACKDROP,
            videoUrl: `https://embed.thugtv.cc/movie/${item.id}`,
            genre: 'Action · Drama',
            year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2024,
            rating: 'U/A 13+',
            views: Math.round((item.popularity || 75) * 900) + (20 - idx) * 3500,
            userRating:
              typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 7.9,
            watchmodeId: item.id,
            tmdbId: item.id,
            isTv: false,
            type: 'movie',
          }));

        // Also fetch popular sports-themed films via TMDB keyword/discover fallback
        let sportsList: Movie[] = (sportsData.results || [])
          .filter((item: any) => item.poster_path)
          .slice(0, 14)
          .map((item: any, idx: number) => ({
            id: `sl-sport-${item.id}`,
            title: item.title || 'LIV Sports Feature',
            description: item.overview || 'Sports action & documentaries on SonyLIV.',
            thumbnail: `https://image.tmdb.org/t/p/w500${item.poster_path}`,
            backdrop: item.backdrop_path
              ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
              : `https://image.tmdb.org/t/p/w780${item.poster_path}`,
            videoUrl: `https://embed.thugtv.cc/movie/${item.id}`,
            genre: 'Sports · Action',
            year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2023,
            rating: 'U/A 13+',
            views: Math.round((item.popularity || 60) * 800) + (14 - idx) * 2000,
            userRating:
              typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 7.6,
            watchmodeId: item.id,
            tmdbId: item.id,
            isTv: false,
            type: 'movie',
          }));

        if (sportsList.length < 6) {
          const fallbackSportsRes = await fetch(
            `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&with_keywords=6075&sort_by=popularity.desc&page=1`
          );
          if (fallbackSportsRes.ok && active) {
            const fsData = await fallbackSportsRes.json();
            sportsList = (fsData.results || [])
              .filter((item: any) => item.poster_path)
              .slice(0, 16)
              .map((item: any, idx: number) => ({
                id: `sl-sport-${item.id}`,
                title: item.title || 'LIV Sports Feature',
                description: item.overview || 'High-stakes sports drama & live action on SonyLIV.',
                thumbnail: `https://image.tmdb.org/t/p/w500${item.poster_path}`,
                backdrop: item.backdrop_path
                  ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
                  : `https://image.tmdb.org/t/p/w780${item.poster_path}`,
                videoUrl: `https://embed.thugtv.cc/movie/${item.id}`,
                genre: 'Sports · Drama',
                year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2023,
                rating: 'U/A 13+',
                views: Math.round((item.popularity || 65) * 900) + (16 - idx) * 2500,
                userRating:
                  typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 7.8,
                watchmodeId: item.id,
                tmdbId: item.id,
                isTv: false,
                type: 'movie',
              }));
          }
        }

        if (!active) return;
        setLiveShows(mappedShows);
        setLiveMovies(mappedMovies);
        setLiveSports(sportsList);
      } catch (err) {
        console.warn('SonyLIV TMDB catalog fetch error:', err);
      }
    };
    fetchSonyLivCatalog();
    return () => {
      active = false;
    };
  }, []);

  // Debounced API Search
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
        if (seq === searchSeqRef.current) setApiSearchResults(res || []);
      } catch {
        // ignore
      } finally {
        if (seq === searchSeqRef.current) setIsSearchingApi(false);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const combinedCatalog = useMemo(() => {
    const localMatch = movies.filter((m) => isMovieOnPlatform(m, 'sonyliv'));
    const seen = new Set<string>();
    const merged: Movie[] = [];
    for (const item of [...liveShows, ...liveMovies, ...localMatch, ...liveSports]) {
      const key = item.title.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged.length > 0 ? merged : movies.slice(0, 24);
  }, [movies, liveShows, liveMovies, liveSports]);

  // Hero carousel titles (top 5 SonyLIV Originals/Hits with crisp backdrops)
  const heroSlides = useMemo(() => {
    const pool = [...liveShows, ...liveMovies, ...combinedCatalog].filter(
      (m) => m.backdrop && m.backdrop !== FALLBACK_BACKDROP
    );
    const unique: Movie[] = [];
    const seen = new Set<string>();
    for (const m of pool) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        unique.push(m);
      }
      if (unique.length >= 5) break;
    }
    return unique.length > 0 ? unique : combinedCatalog.slice(0, 5);
  }, [liveShows, liveMovies, combinedCatalog]);

  const heroTitle = heroSlides[heroIndex % Math.max(1, heroSlides.length)] || combinedCatalog[0] || movies[0];

  // Auto-advance hero every 9 seconds when on Home & search is closed
  useEffect(() => {
    if (activeTab !== 'Home' || isSearchViewOpen || heroSlides.length <= 1) return;
    const interval = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 9000);
    return () => clearInterval(interval);
  }, [activeTab, isSearchViewOpen, heroSlides.length]);

  const filteredCatalog = useMemo(() => {
    if (activeTab === 'Originals') return liveShows.length > 0 ? liveShows : combinedCatalog.filter((m) => m.isTv);
    if (activeTab === 'TV Shows') return combinedCatalog.filter((m) => m.isTv);
    if (activeTab === 'Sports') {
      if (liveSports.length > 0) return liveSports;
      return combinedCatalog.filter((m) => /sport|fight|race|cricket|box|action/i.test(`${m.genre} ${m.title}`));
    }
    if (activeTab === 'Movies') return liveMovies.length > 0 ? liveMovies : combinedCatalog.filter((m) => !m.isTv);
    if (activeTab === 'My List') return combinedCatalog.filter((m) => myListIds.has(m.id));
    return combinedCatalog;
  }, [activeTab, combinedCatalog, liveShows, liveMovies, liveSports, myListIds]);

  const popularSearches = useMemo(() => {
    return combinedCatalog.slice(0, 18);
  }, [combinedCatalog]);

  const top10List = useMemo(() => {
    return [...combinedCatalog].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10);
  }, [combinedCatalog]);

  const rows = useMemo(() => {
    return [
      {
        title: 'SonyLIV Originals',
        isPremiumRow: true,
        items: (liveShows.length > 0 ? liveShows : combinedCatalog.filter((m) => m.isTv)).slice(0, 14),
      },
      {
        title: 'Trending Movies on LIV',
        isPremiumRow: true,
        items: (liveMovies.length > 0 ? liveMovies : combinedCatalog.filter((m) => !m.isTv)).slice(0, 14),
      },
      {
        title: 'Sports & Adrenaline',
        isPremiumRow: true,
        items: (liveSports.length > 0
          ? liveSports
          : combinedCatalog.filter((m) => /sport|action|thriller/i.test(`${m.genre} ${m.title}`))
        ).slice(0, 14),
      },
      {
        title: 'Critically Acclaimed Picks',
        isPremiumRow: true,
        items: [...combinedCatalog]
          .sort((a, b) => (b.userRating || 0) - (a.userRating || 0))
          .slice(0, 14),
      },
    ].filter((r) => r.items.length > 0);
  }, [combinedCatalog, liveShows, liveMovies, liveSports]);

  const handleToggleList = (movie: Movie, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const wasSaved = myListIds.has(movie.id);
    toggleSaveMovie(movie);
    showToast(wasSaved ? `Removed "${movie.title}" from My List` : `Added "${movie.title}" to My List`);
  };

  const handleShareHero = async (movie: Movie) => {
    const shareText = `Watch ${movie.title} on SonyLIV via GeminiStream`;
    try {
      if (navigator.share) {
        await navigator.share({ title: movie.title, text: shareText, url: window.location.href });
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText} — ${window.location.href}`);
      }
      showToast(`Link copied for "${movie.title}"`);
    } catch {
      showToast(`Ready to share "${movie.title}"`);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice search is not supported in this browser');
      searchInputRef.current?.focus();
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsVoiceListening(true);
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setSearchQuery(transcript);
        }
        setIsVoiceListening(false);
      };
      recognition.onerror = () => {
        setIsVoiceListening(false);
        showToast('Could not capture voice. Try typing instead.');
      };
      recognition.onend = () => {
        setIsVoiceListening(false);
      };
      recognition.start();
    } catch {
      setIsVoiceListening(false);
      showToast('Microphone unavailable');
    }
  };

  const openSearchView = () => {
    setIsSearchViewOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 60);
  };

  const closeSearchView = () => {
    setIsSearchViewOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="min-h-screen bg-[#050507] text-white select-none pb-24 md:pb-16 relative overflow-x-hidden">
      {/* Signature SonyLIV Multicolor Fluted Vertical Spectrum Ambient Background */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Left magenta/violet spectrum beam */}
        <div
          className="absolute -left-24 top-0 bottom-0 w-[34vw] max-w-[420px] opacity-40"
          style={{
            background:
              'radial-gradient(ellipse at 10% 30%, rgba(192, 38, 211, 0.45) 0%, rgba(124, 58, 237, 0.22) 45%, transparent 78%)',
          }}
        />
        {/* Right electric cyan/blue spectrum beam */}
        <div
          className="absolute -right-24 top-0 bottom-0 w-[34vw] max-w-[420px] opacity-40"
          style={{
            background:
              'radial-gradient(ellipse at 90% 30%, rgba(14, 165, 233, 0.45) 0%, rgba(37, 99, 235, 0.22) 45%, transparent 78%)',
          }}
        />
        {/* Subtle fluted vertical light ribs (SonyLIV signature texture) */}
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 2px, transparent 2px, transparent 7px)',
          }}
        />
        {/* Deep center obsidian vignette so content always stays ultra-crisp */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 45%, rgba(5,5,7,0.72) 0%, rgba(5,5,7,0.92) 72%, rgba(5,5,7,0.98) 100%)',
          }}
        />
      </div>

      {/* Feedback Toast */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-xl bg-white text-black text-xs font-bold shadow-2xl">
          {toastMessage}
        </div>
      )}

      {/* SonyLIV Top Navigation Bar (matching Screenshot 1 overlay + frosted category controls) */}
      <header
        className={`fixed top-0 inset-x-0 z-50 h-16 px-4 md:px-10 flex items-center justify-between gap-3 transition-colors duration-300 ${
          isScrolled || isSearchViewOpen
            ? 'bg-[#08080c]/95 backdrop-blur-xl border-b border-white/10'
            : 'bg-gradient-to-b from-black/90 via-black/55 to-transparent'
        }`}
      >
        <div className="flex items-center gap-3 md:gap-5 min-w-0">
          {/* Exit back to GeminiStream */}
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition whitespace-nowrap shrink-0"
            title="Back to GeminiStream"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">GeminiStream</span>
          </button>

          {/* Iconic Golden-Orange LIV Logo Mark (Screenshot 1) */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('Home');
              closeSearchView();
            }}
            className="shrink-0 focus:outline-none py-1 hover:brightness-110 transition"
            title="SonyLIV Home"
          >
            <SonyLivGoldMark className="h-7 md:h-8 w-auto" />
          </button>

          {/* Frosted Dark Category Controls matching Screenshot 1 (Originals | TV Shows | Sports | Movies | My List) */}
          <nav
            aria-label="SonyLIV categories"
            className="hidden md:flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            {(['Originals', 'TV Shows', 'Sports', 'Movies', 'My List'] as const).map((tab) => {
              const isActive = !isSearchViewOpen && activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setIsSearchViewOpen(false);
                    setSearchQuery('');
                    setActiveTab((prev) => (prev === tab ? 'Home' : tab));
                  }}
                  className={`px-3.5 h-8 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition border ${
                    isActive
                      ? 'bg-white text-black border-white shadow-sm'
                      : 'bg-white/[0.1] hover:bg-white/[0.18] text-white/90 border-white/15 backdrop-blur-md'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Controls: Search Trigger + Hubs Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => (isSearchViewOpen ? closeSearchView() : openSearchView())}
            className={`h-9 px-3 rounded-lg flex items-center gap-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              isSearchViewOpen
                ? 'bg-white text-black'
                : 'bg-white/[0.1] hover:bg-white/[0.18] border border-white/15 text-white backdrop-blur-md'
            }`}
            title="Search SonyLIV"
          >
            {isSearchViewOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            <span className="hidden sm:inline">{isSearchViewOpen ? 'Close Search' : 'Search'}</span>
          </button>

          {/* Platform Hub Switcher */}
          <div className="relative" ref={hubsMenuRef}>
            <button
              type="button"
              onClick={() => setShowHubsMenu((prev) => !prev)}
              className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] border border-white/15 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition backdrop-blur-md"
            >
              <span>Hubs</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showHubsMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-[#111219] border border-white/15 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5">
                {ALL_HUBS.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setShowHubsMenu(false);
                      onSelectPlatform(hub.id);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition ${
                      hub.id === 'sonyliv'
                        ? 'bg-amber-500/20 text-amber-400'
                        : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: hub.color }}
                    />
                    <span>{hub.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT LAYER */}
      <div className="relative z-10">
        {/* ══════════════════════════════════════════════════════════════════
            VIEW A: AUTHENTIC SONYLIV SEARCH SCREEN (MATCHING SCREENSHOT 2)
            Crisp solid WHITE search bar + Voice Mic + Popular Searches 3-col/6-col grid with cyan/gold Crown badges
           ══════════════════════════════════════════════════════════════════ */}
        {isSearchViewOpen ? (
          <main className="pt-20 px-4 md:px-10 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
            {/* Solid White SonyLIV Search Bar (exact Screenshot 2 style) */}
            <div className="w-full max-w-4xl mx-auto">
              <div className="flex items-center bg-white text-zinc-900 rounded-xl h-13 px-4 shadow-[0_12px_40px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
                <Search className="w-5 h-5 text-zinc-400 shrink-0 mr-3" />
                <input
                  ref={searchInputRef}
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find shows, movies, tv, actors..."
                  className="flex-1 bg-transparent border-none text-sm sm:text-base text-zinc-900 placeholder:text-zinc-500 focus:outline-none caret-zinc-900"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition mr-1"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleVoiceSearch}
                  className={`p-2 rounded-full transition shrink-0 ${
                    isVoiceListening
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'text-zinc-800 hover:bg-zinc-100'
                  }`}
                  title={isVoiceListening ? 'Listening...' : 'Voice search'}
                  aria-label="Voice search"
                >
                  {isVoiceListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              </div>
              {isVoiceListening && (
                <p className="text-center text-xs text-amber-400 font-semibold mt-2">
                  Listening... say a show, movie, or actor name
                </p>
              )}
            </div>

            {/* Live Search Results OR Popular Searches Grid (Screenshot 2) */}
            {searchQuery.trim().length > 0 ? (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    Results for &ldquo;{searchQuery.trim()}&rdquo;
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-semibold text-zinc-400 hover:text-white"
                  >
                    Clear
                  </button>
                </div>
                <SearchBoxResults
                  searchTerm={searchQuery}
                  catalogMovies={combinedCatalog}
                  apiSearchResults={apiSearchResults}
                  isSearchingApi={isSearchingApi}
                  onSelectMovie={onSelectMovie}
                  onPlay={onPlay}
                  onClose={() => setSearchQuery('')}
                  isDropdown={false}
                  onSelectQuery={setSearchQuery}
                />
              </section>
            ) : (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                    Popular Searches
                  </h2>
                  <span className="text-xs text-zinc-400">40,000+ hours of content</span>
                </div>

                {/* Screenshot 2 exact 3-col mobile -> 6-col desktop poster grid with top-left cyan/gold Crown badge */}
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4">
                  {popularSearches.map((item) => (
                    <button
                      key={`pop-${item.id}`}
                      type="button"
                      onClick={() => onSelectMovie(item)}
                      className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[#14151c] border border-white/10 hover:border-white/40 transition text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <img
                        src={item.thumbnail || FALLBACK_POSTER}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_POSTER;
                        }}
                      />
                      {/* Top-left Cyan/Gold SonyLIV Premium Crown Badge */}
                      <div className="absolute top-2 left-2 z-10">
                        <SonyLivCrownBadge />
                      </div>
                      {/* Measured Bottom Scrim + Title */}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-10 pb-2.5 px-2.5">
                        <p className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-tight">
                          {item.title}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </main>
        ) : (
          /* ══════════════════════════════════════════════════════════════════
             VIEW B: SONYLIV HOME & CATEGORY BROWSING (MATCHING SCREENSHOT 1)
             ══════════════════════════════════════════════════════════════════ */
          <>
            {/* Mobile Top Frosted Category Row (Originals | TV Shows | Sports | Movies) matching Screenshot 1 */}
            <div className="md:hidden pt-16 px-4 pb-2 flex items-center gap-2 overflow-x-auto no-scrollbar bg-gradient-to-b from-black/90 to-transparent">
              {(['Originals', 'TV Shows', 'Sports', 'Movies', 'My List'] as const).map((tab) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab((prev) => (prev === tab ? 'Home' : tab))}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition ${
                      isActive
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.12] text-white border-white/15 backdrop-blur-md'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>

            {/* FULL-BLEED SONYLIV HERO SHOWCASE (MATCHING SCREENSHOT 1) */}
            {activeTab === 'Home' && heroTitle && (
              <section className="relative w-full min-h-[74vh] md:min-h-[82vh] flex items-end justify-center overflow-hidden pt-16">
                {/* Full-bleed Hero Visual */}
                <div className="absolute inset-0">
                  <img
                    key={heroTitle.id}
                    src={heroTitle.backdrop || heroTitle.thumbnail || FALLBACK_BACKDROP}
                    alt={heroTitle.title}
                    className="w-full h-full object-cover object-center transition-opacity duration-500"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_BACKDROP;
                    }}
                  />
                  {/* Measured pure-black SonyLIV scrims for maximum legibility */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-black/45 to-black/35" />
                  <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#050507] via-[#050507]/80 to-transparent" />
                </div>

                {/* Centered Authoritative Hero Lockup & 3-Control Action Bar (exact Screenshot 1 composition) */}
                <div className="relative z-10 w-full max-w-4xl mx-auto px-4 md:px-10 pb-10 md:pb-14 text-center flex flex-col items-center space-y-4">
                  {/* Quiet unboxed metadata line */}
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-white/80">
                    <span className="text-[#FFAE19] font-bold">SonyLIV Original</span>
                    <span aria-hidden="true">·</span>
                    <span>{heroTitle.year}</span>
                    <span aria-hidden="true">·</span>
                    <span>{heroTitle.rating || 'U/A 16+'}</span>
                    <span aria-hidden="true">·</span>
                    <span>Watch on 2 Screens</span>
                  </div>

                  {/* Bold Cinematic Serif/Display Title (like "FOR LIFE" in Screenshot 1) */}
                  <h1 className="font-serif text-4xl sm:text-5xl md:text-7xl font-bold tracking-[0.06em] uppercase text-white leading-[1.04] drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] max-w-3xl [text-wrap:balance]">
                    {heroTitle.title}
                  </h1>

                  <p className="text-xs sm:text-sm md:text-base text-zinc-200/90 max-w-2xl line-clamp-2 leading-relaxed">
                    {heroTitle.description}
                  </p>

                  {/* Signature SonyLIV 3-Action Bar: [ + My List ]  [ Watch Now (White) ]  [ Share / Info ] */}
                  <div className="flex items-center justify-center gap-6 sm:gap-9 pt-2">
                    {/* Left: + My List */}
                    <button
                      type="button"
                      onClick={(e) => handleToggleList(heroTitle, e)}
                      className="flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] text-white/90 hover:text-white transition group"
                    >
                      {myListIds.has(heroTitle.id) ? (
                        <Check className="w-6 h-6 text-[#FFAE19]" />
                      ) : (
                        <Plus className="w-6 h-6 group-hover:scale-110 transition-transform" />
                      )}
                      <span className="text-[11px] font-medium text-white/80">
                        {myListIds.has(heroTitle.id) ? 'Saved' : 'My List'}
                      </span>
                    </button>

                    {/* Center: Crisp Solid WHITE Rounded Watch Now CTA (exact Screenshot 1 focal anchor) */}
                    <button
                      type="button"
                      onClick={() => onPlay(heroTitle)}
                      className="h-12 sm:h-13 px-8 sm:px-11 rounded-xl bg-white hover:bg-zinc-200 text-black font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-[0_8px_32px_rgba(255,255,255,0.22)] transition active:scale-95 whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-black" />
                      <span>Watch Now</span>
                    </button>

                    {/* Right: Share */}
                    <button
                      type="button"
                      onClick={() => handleShareHero(heroTitle)}
                      className="flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] text-white/90 hover:text-white transition group"
                    >
                      <Share2 className="w-5 h-5 group-hover:scale-110 transition-transform" />
                      <span className="text-[11px] font-medium text-white/80">Share</span>
                    </button>

                    {/* Info action (desktop/tablet) */}
                    <button
                      type="button"
                      onClick={() => onSelectMovie(heroTitle)}
                      className="hidden sm:flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] text-white/90 hover:text-white transition group"
                    >
                      <Info className="w-5 h-5 group-hover:scale-110 transition-transform" />
                      <span className="text-[11px] font-medium text-white/80">Details</span>
                    </button>
                  </div>

                  {/* Hero Carousel Slide Dots */}
                  {heroSlides.length > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-3">
                      {heroSlides.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Show featured title ${slide.title}`}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === heroIndex % heroSlides.length
                              ? 'w-7 bg-white'
                              : 'w-2 bg-white/30 hover:bg-white/60'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* CONTENT ROWS / CATEGORY GRID */}
            <main
              className={`px-4 md:px-10 space-y-10 max-w-[1600px] mx-auto ${
                activeTab === 'Home' ? 'pt-4' : 'pt-24'
              }`}
            >
              {activeTab === 'Home' ? (
                <>
                  {/* Quick Inline White Search Bar Prompt (direct bridge to Screenshot 2 search view) */}
                  <section className="max-w-2xl mx-auto">
                    <button
                      type="button"
                      onClick={openSearchView}
                      className="w-full h-12 px-4 rounded-xl bg-white hover:bg-zinc-100 text-zinc-600 flex items-center justify-between gap-3 shadow-xl transition text-left"
                    >
                      <span className="flex items-center gap-3 text-sm font-medium truncate">
                        <Search className="w-4 h-4 text-zinc-500 shrink-0" />
                        <span className="truncate">Find shows, movies, tv, actors...</span>
                      </span>
                      <Mic className="w-4 h-4 text-zinc-800 shrink-0" />
                    </button>
                  </section>

                  {/* Top 10 in India on SonyLIV */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg md:text-2xl font-bold text-white flex items-center gap-2 tracking-tight">
                        <Trophy className="w-5 h-5 text-[#FFAE19]" />
                        <span>Top 10 in India Today</span>
                      </h2>
                    </div>

                    <div className="flex items-end gap-3 md:gap-4 overflow-x-auto no-scrollbar py-3">
                      {top10List.map((item, idx) => (
                        <div
                          key={item.id}
                          onClick={() => onSelectMovie(item)}
                          className="group cursor-pointer shrink-0 flex items-end relative transition-transform duration-200 hover:scale-[1.03]"
                        >
                          <span
                            className="font-black leading-none -mr-3 z-10 pointer-events-none select-none tabular-nums"
                            style={{
                              fontSize: 'clamp(4rem, 6.5vw, 6.2rem)',
                              WebkitTextStroke: '2px rgba(255,255,255,0.85)',
                              color: '#050507',
                              lineHeight: '0.82',
                            }}
                          >
                            {idx + 1}
                          </span>
                          <div className="w-32 sm:w-40 aspect-[3/4] rounded-xl overflow-hidden bg-[#14151c] border border-white/10 group-hover:border-white/50 transition relative">
                            <img
                              src={item.thumbnail || FALLBACK_POSTER}
                              alt={item.title}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_POSTER;
                              }}
                            />
                            <div className="absolute top-2 left-2 z-10">
                              <SonyLivCrownBadge />
                            </div>
                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-end p-2.5">
                              <span className="text-xs font-bold text-white line-clamp-2">
                                {item.title}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Curated SonyLIV Carousels with Signature Cyan/Gold Crown Badges */}
                  {rows.map((row) => (
                    <section key={row.title} className="space-y-3">
                      <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-1.5 tracking-tight">
                        <span>{row.title}</span>
                        <ChevronRight className="w-4 h-4 text-white/60" />
                      </h2>

                      <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-2">
                        {row.items.map((item) => {
                          const saved = myListIds.has(item.id);
                          return (
                            <div
                              key={`${row.title}-${item.id}`}
                              onClick={() => onSelectMovie(item)}
                              className="w-36 sm:w-44 md:w-48 shrink-0 group cursor-pointer space-y-2"
                            >
                              <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#14151c] border border-white/10 group-hover:border-white/45 transition">
                                <img
                                  src={item.thumbnail || FALLBACK_POSTER}
                                  alt={item.title}
                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    e.currentTarget.src = FALLBACK_POSTER;
                                  }}
                                />
                                {/* Top-left SonyLIV Premium Crown Badge */}
                                {row.isPremiumRow && (
                                  <div className="absolute top-2 left-2 z-10">
                                    <SonyLivCrownBadge />
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex flex-col justify-between p-2.5">
                                  <div className="flex justify-end">
                                    <button
                                      type="button"
                                      onClick={(e) => handleToggleList(item, e)}
                                      className="p-1.5 rounded-lg bg-black/75 text-white hover:text-[#FFAE19] transition"
                                      title={saved ? 'Remove from My List' : 'Add to My List'}
                                    >
                                      {saved ? (
                                        <Check className="w-3.5 h-3.5 text-[#FFAE19]" />
                                      ) : (
                                        <Plus className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onPlay(item);
                                    }}
                                    className="w-full py-2 rounded-lg bg-white hover:bg-zinc-200 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition"
                                  >
                                    <Play className="w-3 h-3 fill-black" />
                                    <span>Watch Now</span>
                                  </button>
                                </div>
                              </div>
                              <div>
                                <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#FFAE19] transition truncate">
                                  {item.title}
                                </h3>
                                <p className="text-[11px] text-zinc-400 truncate">
                                  {item.year} · {item.isTv ? 'Series' : 'Movie'}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </>
              ) : (
                /* Filtered Category View (Originals, TV Shows, Sports, Movies, My List) */
                <section className="space-y-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {activeTab} <span className="text-zinc-400 font-normal text-base tabular-nums">({filteredCatalog.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('Home')}
                      className="text-xs font-semibold text-zinc-300 hover:text-white"
                    >
                      Back to Home
                    </button>
                  </div>

                  {filteredCatalog.length === 0 ? (
                    <div className="py-16 text-center rounded-2xl bg-[#111219] border border-white/10 space-y-3">
                      <p className="text-sm font-bold text-white">No titles here yet</p>
                      <p className="text-xs text-zinc-400">
                        Browse SonyLIV Home to discover and save shows, movies, and sports.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('Home')}
                        className="px-5 py-2 rounded-xl bg-white text-black text-xs font-bold"
                      >
                        Explore SonyLIV Home
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5 sm:gap-4">
                      {filteredCatalog.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => onSelectMovie(item)}
                          className="group cursor-pointer space-y-2"
                        >
                          <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#14151c] border border-white/10 group-hover:border-white/50 transition">
                            <img
                              src={item.thumbnail || FALLBACK_POSTER}
                              alt={item.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_POSTER;
                              }}
                            />
                            <div className="absolute top-2 left-2 z-10">
                              <SonyLivCrownBadge />
                            </div>
                          </div>
                          <div>
                            <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#FFAE19] truncate">
                              {item.title}
                            </h3>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {item.year} · {item.isTv ? 'Series' : 'Movie'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </main>
          </>
        )}
      </div>

      {/* Mobile Bottom Thumb Navigation Bar (SonyLIV Mobile App Ergonomics, <=15% viewport height) */}
      <nav
        aria-label="SonyLIV bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 h-16 bg-[#08080c]/95 backdrop-blur-xl border-t border-white/10 grid grid-cols-5 items-center px-1"
      >
        {(
          [
            { id: 'Home', label: 'Home', icon: Home },
            { id: 'Search', label: 'Search', icon: Search },
            { id: 'Originals', label: 'Originals', icon: Tv },
            { id: 'Movies', label: 'Movies', icon: Film },
            { id: 'My List', label: 'My List', icon: Bookmark },
          ] as const
        ).map((navItem) => {
          const Icon = navItem.icon;
          const isCurrent =
            navItem.id === 'Search'
              ? isSearchViewOpen
              : !isSearchViewOpen && activeTab === navItem.id;
          return (
            <button
              key={navItem.id}
              type="button"
              onClick={() => {
                if (navItem.id === 'Search') {
                  openSearchView();
                } else {
                  setIsSearchViewOpen(false);
                  setSearchQuery('');
                  setActiveTab(navItem.id);
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition ${
                isCurrent ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Icon className={`w-5 h-5 ${isCurrent ? 'text-[#FFAE19]' : ''}`} />
              <span className="text-[10px] font-semibold">{navItem.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default SonyLivReplica;
