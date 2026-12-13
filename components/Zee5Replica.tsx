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
  Crown,
  Tv,
  Film,
  Trophy,
  Flame,
  Home,
  Heart,
  Music,
  TrendingUp,
  Star,
  LayoutGrid,
  Globe,
  PlaySquare,
} from 'lucide-react';
import { Movie } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import { Zee5RingMark } from './PlatformLogos.tsx';
import { toggleSaveMovie, isMovieSaved } from '../services/userLibraryService.ts';
import { searchWatchmode, WatchmodeSearchResult } from '../services/watchmodeService.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';

interface Zee5ReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

const TMDB_API_KEY = '342191e0622d46e1c9d03e856d725313';
const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=600&auto=format&fit=crop';
const FALLBACK_BACKDROP =
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1400&auto=format&fit=crop';

const LANGUAGES: { code: string; label: string }[] = [
  { code: 'all', label: 'Hindi, English & Regional' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'mr', label: 'Marathi' },
  { code: 'bn', label: 'Bengali' },
  { code: 'kn', label: 'Kannada' },
];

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

type Zee5TopCategory = 'All' | 'TV Shows' | 'Movies' | 'Cricket' | 'Premium' | 'More';
type Zee5SectionMode = 'Home' | 'Hot & New' | 'For You' | 'Music';

export const Zee5Replica: React.FC<Zee5ReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie,
}) => {
  const [sectionMode, setSectionMode] = useState<Zee5SectionMode>('Home');
  const [topCategory, setTopCategory] = useState<Zee5TopCategory>('All');
  const [hotNewTab, setHotNewTab] = useState<'Trending' | 'Upcoming'>('Trending');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [expandedRowTitle, setExpandedRowTitle] = useState<string | null>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showHubsMenu, setShowHubsMenu] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [liveMovies, setLiveMovies] = useState<Movie[]>([]);
  const [liveSeries, setLiveSeries] = useState<Movie[]>([]);
  const [liveSports, setLiveSports] = useState<Movie[]>([]);
  const [liveMusicTitles, setLiveMusicTitles] = useState<Movie[]>([]);
  const [myListIds, setMyListIds] = useState<Set<string>>(() => new Set());
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);

  const searchSeqRef = useRef(0);
  const hubsMenuRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  useEffect(() => {
    const syncSaved = () => {
      const pool = [...movies, ...liveMovies, ...liveSeries, ...liveSports, ...liveMusicTitles];
      setMyListIds(new Set(pool.filter((m) => isMovieSaved(m.id)).map((m) => m.id)));
    };
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, [movies, liveMovies, liveSeries, liveSports, liveMusicTitles]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (hubsMenuRef.current && !hubsMenuRef.current.contains(e.target as Node)) {
        setShowHubsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch live ZEE5 India catalog (TMDB Watch Provider 232 = ZEE5 IN) + Cricket/Sports & Musical films
  useEffect(() => {
    let active = true;
    const fetchZee5 = async () => {
      try {
        const langParam =
          selectedLanguage !== 'all' ? `&with_original_language=${selectedLanguage}` : '';
        const [movRes, tvRes, sportsRes, musicRes] = await Promise.all([
          fetch(
            `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&watch_region=IN&with_watch_providers=232${langParam}&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&watch_region=IN&with_watch_providers=232${langParam}&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&with_keywords=6075&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&with_genres=10402&with_original_language=hi&sort_by=popularity.desc&page=1`
          ),
        ]);

        const [movData, tvData, sportsData, musicData] = await Promise.all([
          movRes.ok ? movRes.json() : { results: [] },
          tvRes.ok ? tvRes.json() : { results: [] },
          sportsRes.ok ? sportsRes.json() : { results: [] },
          musicRes.ok ? musicRes.json() : { results: [] },
        ]);

        if (!active) return;

        const langLabel =
          LANGUAGES.find((l) => l.code === selectedLanguage)?.label || 'Indian';

        const mappedMovies: Movie[] = (movData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 20)
          .map((item: any, idx: number) => ({
            id: `z5-mov-${item.id}`,
            title: item.title || item.original_title || 'ZEE5 Movie',
            description:
              item.overview || 'Stream this blockbuster film exclusively on ZEE5.',
            thumbnail: item.poster_path
              ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
              : FALLBACK_POSTER,
            backdrop: item.backdrop_path
              ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
              : item.poster_path
                ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
                : FALLBACK_BACKDROP,
            videoUrl: `https://embed.thugtv.cc/movie/${item.id}`,
            genre: selectedLanguage !== 'all' ? `Movie · ${langLabel}` : 'Movie · Drama',
            year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2024,
            rating: 'U/A 16+',
            views: Math.round((item.popularity || 80) * 950) + (20 - idx) * 3500,
            userRating:
              typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 8.0,
            watchmodeId: item.id,
            tmdbId: item.id,
            isTv: false,
            type: 'movie',
          }));

        const mappedSeries: Movie[] = (tvData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 20)
          .map((item: any, idx: number) => ({
            id: `z5-tv-${item.id}`,
            title: item.name || item.original_name || 'ZEE5 Original',
            description:
              item.overview || 'Binge-worthy ZEE5 Original Web Series available in HD.',
            thumbnail: item.poster_path
              ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
              : FALLBACK_POSTER,
            backdrop: item.backdrop_path
              ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
              : item.poster_path
                ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
                : FALLBACK_BACKDROP,
            videoUrl: `https://embed.thugtv.cc/tv/${item.id}/1/1`,
            genre: selectedLanguage !== 'all' ? `Web Series · ${langLabel}` : 'Web Series · Thriller',
            year: item.first_air_date ? Number(item.first_air_date.slice(0, 4)) : 2024,
            rating: 'U/A 16+',
            views: Math.round((item.popularity || 75) * 900) + (20 - idx) * 3000,
            userRating:
              typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 8.1,
            watchmodeId: item.id,
            tmdbId: item.id,
            isTv: true,
            type: 'tv_series',
            seasonCount: 2,
          }));

        const mappedSports: Movie[] = (sportsData.results || [])
          .filter((item: any) => item.poster_path)
          .slice(0, 14)
          .map((item: any, idx: number) => ({
            id: `z5-sport-${item.id}`,
            title: item.title || 'ZEE5 Sports Special',
            description: item.overview || 'Cricket, championship drama & sports cinema on ZEE5.',
            thumbnail: `https://image.tmdb.org/t/p/w500${item.poster_path}`,
            backdrop: item.backdrop_path
              ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
              : `https://image.tmdb.org/t/p/w780${item.poster_path}`,
            videoUrl: `https://embed.thugtv.cc/movie/${item.id}`,
            genre: 'Sports · Action',
            year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2023,
            rating: 'U/A 13+',
            views: Math.round((item.popularity || 65) * 850) + (14 - idx) * 2000,
            userRating:
              typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 7.7,
            watchmodeId: item.id,
            tmdbId: item.id,
            isTv: false,
            type: 'movie',
          }));

        const mappedMusic: Movie[] = (musicData.results || [])
          .filter((item: any) => item.poster_path)
          .slice(0, 16)
          .map((item: any, idx: number) => ({
            id: `z5-music-${item.id}`,
            title: item.title || 'Bollywood Musical Hit',
            description: item.overview || 'Iconic music & Bollywood soundtracks on ZEE5.',
            thumbnail: `https://image.tmdb.org/t/p/w500${item.poster_path}`,
            backdrop: item.backdrop_path
              ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
              : `https://image.tmdb.org/t/p/w780${item.poster_path}`,
            videoUrl: `https://embed.thugtv.cc/movie/${item.id}`,
            genre: 'Music · Soundtrack',
            year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2023,
            rating: 'U',
            views: Math.round((item.popularity || 60) * 800) + (16 - idx) * 2000,
            userRating:
              typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 7.8,
            watchmodeId: item.id,
            tmdbId: item.id,
            isTv: false,
            type: 'movie',
          }));

        setLiveMovies(mappedMovies);
        setLiveSeries(mappedSeries);
        setLiveSports(mappedSports);
        setLiveMusicTitles(mappedMusic);
      } catch (err) {
        console.warn('ZEE5 TMDB catalog fetch error:', err);
      }
    };

    fetchZee5();
    return () => {
      active = false;
    };
  }, [selectedLanguage]);

  // Debounced search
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
    const localMatch = movies.filter((m) => isMovieOnPlatform(m, 'zee5'));
    const seen = new Set<string>();
    const merged: Movie[] = [];
    for (const item of [...liveMovies, ...liveSeries, ...localMatch]) {
      const key = item.title.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged.length > 0 ? merged : movies.slice(0, 24);
  }, [movies, liveMovies, liveSeries]);

  const heroSlides = useMemo(() => {
    const pool = [...liveMovies, ...liveSeries, ...combinedCatalog].filter(
      (m) => m.backdrop && m.backdrop !== FALLBACK_BACKDROP
    );
    const out: Movie[] = [];
    const seen = new Set<string>();
    for (const item of pool) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
      }
      if (out.length >= 6) break;
    }
    return out.length > 0 ? out : combinedCatalog.slice(0, 6);
  }, [liveMovies, liveSeries, combinedCatalog]);

  const activeHero = heroSlides[heroIndex % Math.max(1, heroSlides.length)] || combinedCatalog[0] || movies[0];

  // Auto-rotate hero carousel
  useEffect(() => {
    if (sectionMode !== 'Home' || topCategory !== 'All' || isSearchOpen || heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 8500);
    return () => clearInterval(timer);
  }, [sectionMode, topCategory, isSearchOpen, heroSlides.length]);

  const top10WebSeries = useMemo(() => {
    const pool = liveSeries.length > 0 ? liveSeries : combinedCatalog.filter((m) => m.isTv);
    return (pool.length > 0 ? pool : combinedCatalog).slice(0, 10);
  }, [liveSeries, combinedCatalog]);

  const top10India = useMemo(() => {
    return [...combinedCatalog].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10);
  }, [combinedCatalog]);

  const trendingNearYou = useMemo(() => {
    return combinedCatalog.slice(0, 14);
  }, [combinedCatalog]);

  const popularZeeShows = useMemo(() => {
    const shows = liveSeries.length > 0 ? liveSeries : combinedCatalog.filter((m) => m.isTv);
    return (shows.length > 0 ? shows : combinedCatalog).slice(0, 14);
  }, [liveSeries, combinedCatalog]);

  const recentlyAdded = useMemo(() => {
    return [...combinedCatalog].sort((a, b) => (b.year || 0) - (a.year || 0)).slice(0, 14);
  }, [combinedCatalog]);

  const musicPool = useMemo(() => {
    return liveMusicTitles.length > 0 ? liveMusicTitles : combinedCatalog.slice(0, 14);
  }, [liveMusicTitles, combinedCatalog]);

  const categoryFilteredList = useMemo(() => {
    if (topCategory === 'TV Shows') return liveSeries.length > 0 ? liveSeries : combinedCatalog.filter((m) => m.isTv);
    if (topCategory === 'Movies') return liveMovies.length > 0 ? liveMovies : combinedCatalog.filter((m) => !m.isTv);
    if (topCategory === 'Cricket') return liveSports.length > 0 ? liveSports : combinedCatalog.slice(0, 12);
    if (topCategory === 'Premium') {
      return [...combinedCatalog].sort((a, b) => (b.userRating || 0) - (a.userRating || 0));
    }
    return combinedCatalog;
  }, [topCategory, liveSeries, liveMovies, liveSports, combinedCatalog]);

  const expandedItems = useMemo(() => {
    if (!expandedRowTitle) return [];
    if (expandedRowTitle === 'Trending Near You') return trendingNearYou;
    if (expandedRowTitle === 'Top 10 Web Series in India') return top10WebSeries;
    if (expandedRowTitle === 'Bingeworthy Movies & Web Series') return combinedCatalog;
    if (expandedRowTitle === 'Top 10 in India') return top10India;
    if (expandedRowTitle === 'Popular ZEE Shows') return popularZeeShows;
    if (expandedRowTitle === 'Recently Added | Watch Free') return recentlyAdded;
    if (expandedRowTitle === 'Remembering Classics' || expandedRowTitle === 'Trending Tunes') return musicPool;
    return combinedCatalog;
  }, [
    expandedRowTitle,
    trendingNearYou,
    top10WebSeries,
    combinedCatalog,
    top10India,
    popularZeeShows,
    recentlyAdded,
    musicPool,
  ]);

  const mySavedList = useMemo(() => {
    return combinedCatalog.filter((m) => myListIds.has(m.id));
  }, [combinedCatalog, myListIds]);

  const currentLanguageLabel =
    LANGUAGES.find((l) => l.code === selectedLanguage)?.label || 'Hindi, English';

  const handleToggleList = (movie: Movie, e: React.MouseEvent) => {
    e.stopPropagation();
    const wasSaved = myListIds.has(movie.id);
    toggleSaveMovie(movie);
    showToast(wasSaved ? `Removed "${movie.title}" from Watchlist` : `Added "${movie.title}" to Watchlist`);
  };

  /** Reusable ZEE5 Poster Card matching screenshot style */
  const renderPosterCard = (item: Movie, keyPrefix: string, rankNumber?: number) => {
    const saved = myListIds.has(item.id);
    return (
      <div
        key={`${keyPrefix}-${item.id}`}
        onClick={() => onSelectMovie(item)}
        className="w-36 sm:w-44 md:w-48 shrink-0 group cursor-pointer space-y-2"
      >
        <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#1b0c29] border border-white/[0.08] group-hover:border-[#a855f7] transition">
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

          {/* Signature ZEE5 Top-Right Outlined Rank Numeral (matching "Top 10 Web Series in India" in screenshot) */}
          {typeof rankNumber === 'number' && (
            <span
              className="absolute top-1.5 right-2.5 z-10 font-black leading-none select-none pointer-events-none tabular-nums"
              style={{
                fontSize: 'clamp(2.5rem, 4vw, 3.6rem)',
                WebkitTextStroke: '1.8px rgba(255,255,255,0.88)',
                color: 'rgba(15, 6, 23, 0.52)',
                textShadow: '0 4px 16px rgba(0,0,0,0.85)',
              }}
            >
              {rankNumber}
            </span>
          )}

          {/* Hover Play + Watchlist Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F0617]/95 via-[#0F0617]/20 to-transparent opacity-0 group-hover:opacity-100 transition flex flex-col justify-between p-2.5">
            <div className="flex justify-start">
              <button
                type="button"
                onClick={(e) => handleToggleList(item, e)}
                className="p-1.5 rounded-lg bg-black/75 text-white hover:text-[#c084fc] transition"
                title={saved ? 'Remove from Watchlist' : 'Add to Watchlist'}
              >
                {saved ? <Check className="w-3.5 h-3.5 text-[#c084fc]" /> : <Plus className="w-3.5 h-3.5" />}
              </button>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlay(item);
              }}
              className="w-full py-1.5 rounded-lg bg-[#8230C6] hover:bg-[#9333EA] text-white font-bold text-xs flex items-center justify-center gap-1 transition"
            >
              <Play className="w-3 h-3 fill-white" />
              <span>Watch</span>
            </button>
          </div>
        </div>
        <div>
          <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#c084fc] transition truncate">
            {item.title}
          </h3>
          <p className="text-[11px] text-[#9e92ad] truncate">
            {item.year} · {item.isTv ? 'Web Series' : 'Movie'}
          </p>
        </div>
      </div>
    );
  };

  /** Reusable ZEE5 Row Header with crisp purple "More >" trigger */
  const renderRowHeader = (title: string) => (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-base sm:text-xl font-bold text-white tracking-tight truncate">{title}</h2>
      <button
        type="button"
        onClick={() => setExpandedRowTitle(title)}
        className="text-xs sm:text-sm font-semibold text-[#a78bfa] hover:text-white flex items-center gap-0.5 whitespace-nowrap shrink-0 transition"
      >
        <span>More</span>
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0F0617] text-white select-none pb-24 md:pb-16 relative overflow-x-hidden">
      {/* Subtle diagonal purple ambient glow matching the ZEE5 showcase background */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] z-0 opacity-45"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(ellipse at 50% -10%, rgba(130, 48, 198, 0.42) 0%, rgba(15, 6, 23, 0) 70%)',
        }}
      />

      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-xl bg-[#8230C6] text-white text-xs font-bold shadow-2xl border border-purple-400/30">
          {toastMessage}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          TOP HEADER BAR (ZEE5 Multicolor Ring Logo + Mode Switcher + Search + Hubs)
         ══════════════════════════════════════════════════════════════════ */}
      <header className="fixed top-0 inset-x-0 z-50 h-16 bg-[#0F0617]/95 backdrop-blur-xl border-b border-white/[0.08] px-4 md:px-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 md:gap-5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-xs font-semibold text-white transition whitespace-nowrap shrink-0"
            title="Back to GeminiStream"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">GeminiStream</span>
          </button>

          {/* Iconic ZEE5 Multicolor Ring Emblem */}
          <button
            type="button"
            onClick={() => {
              setSectionMode('Home');
              setTopCategory('All');
              setExpandedRowTitle(null);
              setSearchQuery('');
              setIsSearchOpen(false);
            }}
            className="flex items-center gap-2 shrink-0 focus:outline-none hover:brightness-110 transition"
            title="ZEE5 Home"
          >
            <Zee5RingMark className="w-9 h-9" />
          </button>

          {/* Desktop Section Mode Nav (mirrors the bottom bar across the 3 screens in the screenshot) */}
          <nav aria-label="ZEE5 sections" className="hidden md:flex items-center gap-6 text-sm font-semibold ml-2">
            {(
              [
                { id: 'Home', label: 'Home' },
                { id: 'Hot & New', label: 'Hot & New' },
                { id: 'For You', label: 'For You' },
                { id: 'Music', label: 'Music' },
              ] as const
            ).map((item) => {
              const active = sectionMode === item.id && !expandedRowTitle && !searchQuery.trim();
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSectionMode(item.id);
                    setExpandedRowTitle(null);
                    setSearchQuery('');
                    setIsSearchOpen(false);
                  }}
                  className={`py-1.5 border-b-2 whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'text-white border-white'
                      : 'text-[#a79bb4] border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Controls: Circular Search + Language + Hubs */}
        <div className="flex items-center gap-2 shrink-0">
          {isSearchOpen ? (
            <div className="flex items-center bg-[#1c0d2b] border border-[#8230C6] rounded-full px-3 h-9 w-48 sm:w-72">
              <Search className="w-4 h-4 text-[#c084fc] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ZEE5 movies, shows..."
                className="bg-transparent border-none focus:outline-none text-xs sm:text-sm text-white placeholder:text-[#9e92ad] ml-2 w-full"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchOpen(false);
                }}
                className="text-[#a79bb4] hover:text-white ml-1"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white transition"
              title="Search ZEE5"
              aria-label="Search ZEE5"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* Language Selector Button */}
          <button
            type="button"
            onClick={() => setShowLanguagePicker((p) => !p)}
            className="hidden sm:flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-xs font-semibold text-white whitespace-nowrap shrink-0 transition"
            title="Content Language"
          >
            <Globe className="w-3.5 h-3.5 text-[#c084fc]" />
            <span>{selectedLanguage === 'all' ? 'Languages' : currentLanguageLabel}</span>
          </button>

          {/* Hubs Dropdown (styled like the circular purple profile/menu button in Screenshot top-right) */}
          <div className="relative" ref={hubsMenuRef}>
            <button
              type="button"
              onClick={() => setShowHubsMenu((prev) => !prev)}
              className="flex items-center gap-1.5 px-3 h-9 rounded-full bg-[#8230C6]/35 hover:bg-[#8230C6]/55 border border-purple-400/35 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition"
            >
              <span>Hubs</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showHubsMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-[#180a26] border border-purple-400/25 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5">
                {ALL_HUBS.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setShowHubsMenu(false);
                      onSelectPlatform(hub.id);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition ${
                      hub.id === 'zee5'
                        ? 'bg-[#8230C6]/35 text-purple-200'
                        : 'text-purple-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: hub.color }} />
                    <span>{hub.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Language Picker Drawer */}
      {showLanguagePicker && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowLanguagePicker(false)}
        >
          <div
            className="w-full max-w-md bg-[#170924] border border-purple-400/25 rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Content Language Preference</h3>
              <button
                type="button"
                onClick={() => setShowLanguagePicker(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    setSelectedLanguage(lang.code);
                    setShowLanguagePicker(false);
                    showToast(`Language set to ${lang.label}`);
                  }}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left flex items-center justify-between border transition ${
                    selectedLanguage === lang.code
                      ? 'bg-[#8230C6] border-[#c084fc] text-white'
                      : 'bg-white/[0.05] border-white/10 text-purple-100/85 hover:bg-white/[0.1]'
                  }`}
                >
                  <span className="truncate">{lang.label}</span>
                  {selectedLanguage === lang.code && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <div className="relative z-10 pt-16">
        {searchQuery.trim().length > 0 ? (
          <main className="px-4 md:px-10 py-6 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
              <h2 className="text-base font-bold text-white">
                Search results for &ldquo;{searchQuery.trim()}&rdquo;
              </h2>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-semibold text-[#a78bfa] hover:text-white flex items-center gap-1"
              >
                <span>Clear</span>
                <X className="w-3.5 h-3.5" />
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
          </main>
        ) : expandedRowTitle ? (
          /* Expanded "More >" Grid View */
          <main className="px-4 md:px-10 py-6 max-w-7xl mx-auto space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setExpandedRowTitle(null)}
                  className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-white transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <h2 className="text-lg sm:text-2xl font-bold text-white">{expandedRowTitle}</h2>
              </div>
              <span className="text-xs text-[#9e92ad] tabular-nums">{expandedItems.length} titles</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {expandedItems.map((item) => (
                <div
                  key={`exp-${item.id}`}
                  onClick={() => onSelectMovie(item)}
                  className="group cursor-pointer space-y-2"
                >
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#1b0c29] border border-white/[0.08] group-hover:border-[#a855f7] transition">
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
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#c084fc] truncate">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-[#9e92ad] truncate">
                      {item.year} · {item.isTv ? 'Web Series' : 'Movie'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </main>
        ) : sectionMode === 'Hot & New' ? (
          /* ══════════════════════════════════════════════════════════════════
             SCREEN 1 (LEFT PHONE IN SCREENSHOT): HOT & NEW (Trending | Upcoming)
             ══════════════════════════════════════════════════════════════════ */
          <main className="px-4 md:px-10 pt-4 space-y-8 max-w-[1520px] mx-auto">
            {/* Top Two-Column Underline Tabs: Trending | Upcoming */}
            <div className="grid grid-cols-2 max-w-xl mx-auto border-b border-white/10">
              {(
                [
                  { id: 'Trending', icon: TrendingUp },
                  { id: 'Upcoming', icon: Star },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = hotNewTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHotNewTab(tab.id)}
                    className={`py-3 flex items-center justify-center gap-2 text-sm font-bold border-b-2 transition ${
                      active
                        ? 'text-white border-white'
                        : 'text-[#9e92ad] border-transparent hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.id}</span>
                  </button>
                );
              })}
            </div>

            {hotNewTab === 'Trending' ? (
              <div className="space-y-8">
                <section className="space-y-3">
                  {renderRowHeader('Bingeworthy Movies & Web Series')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {combinedCatalog.slice(0, 14).map((item) => renderPosterCard(item, 'binge'))}
                  </div>
                </section>

                <section className="space-y-3">
                  {renderRowHeader('Top 10 in India')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {top10India.map((item, idx) => renderPosterCard(item, 'hot-top10', idx + 1))}
                  </div>
                </section>

                <section className="space-y-3">
                  {renderRowHeader('Popular ZEE Shows')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {popularZeeShows.map((item) => renderPosterCard(item, 'zee-shows'))}
                  </div>
                </section>

                <section className="space-y-3">
                  {renderRowHeader('Recently Added | Watch Free')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {recentlyAdded.map((item) => renderPosterCard(item, 'recent'))}
                  </div>
                </section>
              </div>
            ) : (
              <section className="space-y-4">
                <h2 className="text-lg sm:text-xl font-bold text-white">Upcoming &amp; Newly Added Releases</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {recentlyAdded.map((item) => (
                    <div
                      key={`up-${item.id}`}
                      onClick={() => onSelectMovie(item)}
                      className="group cursor-pointer space-y-2"
                    >
                      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#1b0c29] border border-white/[0.08] group-hover:border-[#a855f7] transition">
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
                      </div>
                      <h3 className="text-xs sm:text-sm font-semibold text-white truncate">{item.title}</h3>
                      <p className="text-[11px] text-[#9e92ad]">{item.year} · Premiere</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </main>
        ) : sectionMode === 'Music' ? (
          /* ══════════════════════════════════════════════════════════════════
             SCREEN 3 (RIGHT PHONE IN SCREENSHOT): ZEE5 MUSIC (Together with Hungama Music)
             Square soundtrack artwork cards + Music Preference Language row + Trending Tunes
             ══════════════════════════════════════════════════════════════════ */
          <main className="px-4 md:px-10 pt-5 space-y-8 max-w-[1520px] mx-auto">
            {/* Together with Music Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="space-y-0.5">
                <p className="text-[11px] text-[#9e92ad] font-medium">Together with</p>
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#FF4D6D] to-[#FF9E00] flex items-center justify-center">
                    <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                  </span>
                  <span className="text-lg font-extrabold tracking-tight text-white">
                    ZEE5 <span className="font-normal text-[#c084fc]">Music</span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSectionMode('Home')}
                className="text-xs font-semibold text-[#a78bfa] hover:text-white"
              >
                Back to Videos
              </button>
            </div>

            {/* Square Soundtrack Row #1 (matching "Remembering Lata Didi" square cards) */}
            <section className="space-y-3">
              {renderRowHeader('Remembering Classics')}
              <div className="flex gap-4 overflow-x-auto no-scrollbar py-1">
                {musicPool.slice(0, 8).map((item) => (
                  <div
                    key={`m1-${item.id}`}
                    onClick={() => onPlay(item)}
                    className="w-40 sm:w-48 shrink-0 group cursor-pointer space-y-2"
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-[#1b0c29] border border-white/10 group-hover:border-[#a855f7] transition">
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
                      <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                        <span className="w-11 h-11 rounded-full bg-[#8230C6] text-white flex items-center justify-center shadow-xl">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </span>
                      </div>
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-semibold text-white truncate">{item.title}</h3>
                      <p className="text-[11px] text-[#9e92ad]">Musical · {item.year}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Music Preference Language Bar (exact match to Right Phone screenshot) */}
            <section className="space-y-2.5 max-w-2xl">
              <h2 className="text-base sm:text-lg font-bold text-white">Music Preference</h2>
              <button
                type="button"
                onClick={() => setShowLanguagePicker(true)}
                className="w-full px-4 py-3.5 rounded-xl bg-[#1b0c29] hover:bg-[#251238] border border-white/10 flex items-center justify-between transition text-left"
              >
                <span className="text-sm font-medium text-white">Language</span>
                <span className="flex items-center gap-1.5 text-sm text-[#c4b5d6]">
                  <span>{currentLanguageLabel}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            </section>

            {/* Square Soundtrack Row #2 ("Trending Tunes") */}
            <section className="space-y-3">
              {renderRowHeader('Trending Tunes')}
              <div className="flex gap-4 overflow-x-auto no-scrollbar py-1">
                {musicPool.slice(4, 14).map((item) => (
                  <div
                    key={`m2-${item.id}`}
                    onClick={() => onPlay(item)}
                    className="w-40 sm:w-48 shrink-0 group cursor-pointer space-y-2"
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-[#1b0c29] border border-white/10 group-hover:border-[#a855f7] transition">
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
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-semibold text-white truncate">{item.title}</h3>
                      <p className="text-[11px] text-[#9e92ad]">Soundtrack · {item.year}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </main>
        ) : sectionMode === 'For You' ? (
          /* ══════════════════════════════════════════════════════════════════
             FOR YOU: Personalized Picks & Saved Watchlist
             ══════════════════════════════════════════════════════════════════ */
          <main className="px-4 md:px-10 pt-6 space-y-8 max-w-[1520px] mx-auto">
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-2xl font-bold text-white">My Watchlist</h2>
                <span className="text-xs text-[#9e92ad] tabular-nums">{mySavedList.length} saved</span>
              </div>
              {mySavedList.length === 0 ? (
                <div className="py-12 px-6 text-center rounded-2xl bg-[#180a26] border border-white/10 space-y-3">
                  <p className="text-sm font-bold text-white">Your ZEE5 Watchlist is empty</p>
                  <p className="text-xs text-[#9e92ad]">
                    Save your favorite movies and web series to watch anytime.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSectionMode('Home')}
                    className="px-5 py-2 rounded-lg bg-[#8230C6] hover:bg-[#9333EA] text-white text-xs font-bold"
                  >
                    Discover on ZEE5 Home
                  </button>
                </div>
              ) : (
                <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                  {mySavedList.map((item) => renderPosterCard(item, 'saved'))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              {renderRowHeader('Recommended For You')}
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                {top10India.map((item) => renderPosterCard(item, 'rec'))}
              </div>
            </section>
          </main>
        ) : (
          /* ══════════════════════════════════════════════════════════════════
             SCREEN 2 (CENTER PHONE IN SCREENSHOT): ZEE5 HOME
             Icon-over-label Top Category Strip (All | TV Shows | Movies | Cricket | Premium | More)
             + Framed Hero Carousel with Circular Play + Purple CTA + Pagination Dots
             + Trending Near You + Top 10 Web Series in India + Popular ZEE Shows
             ══════════════════════════════════════════════════════════════════ */
          <main className="px-4 md:px-10 pt-3 space-y-8 max-w-[1520px] mx-auto">
            {/* Signature ZEE5 Icon-Over-Label Category Bar (exact Center Phone match) */}
            <div className="flex items-center justify-start md:justify-center gap-5 sm:gap-8 overflow-x-auto no-scrollbar border-b border-white/[0.08] pb-0">
              {(
                [
                  { id: 'All', label: 'All', icon: PlaySquare },
                  { id: 'TV Shows', label: 'TV Shows', icon: Tv },
                  { id: 'Movies', label: 'Movies', icon: Film },
                  { id: 'Cricket', label: 'Cricket', icon: Trophy },
                  { id: 'Premium', label: 'Premium', icon: Crown },
                  { id: 'More', label: 'More', icon: LayoutGrid },
                ] as const
              ).map((cat) => {
                const Icon = cat.icon;
                const active = topCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (cat.id === 'More') {
                        setShowLanguagePicker(true);
                      } else {
                        setTopCategory(cat.id);
                      }
                    }}
                    className={`flex flex-col items-center gap-1.5 pb-2.5 px-2 min-w-[60px] border-b-2 transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-white border-white'
                        : 'text-[#a79bb4] border-transparent hover:text-white'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'text-white' : 'text-[#a79bb4]'}`} />
                    <span className="text-[11px] font-semibold">{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {topCategory === 'All' ? (
              <>
                {/* Signature ZEE5 Hero Carousel Showcase (exact Center Phone framing + controls) */}
                {activeHero && (
                  <section className="space-y-3">
                    <div className="relative w-full aspect-[16/9] sm:aspect-[21/9] max-h-[540px] rounded-2xl overflow-hidden bg-[#180a26] border border-white/10 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
                      <img
                        key={activeHero.id}
                        src={activeHero.backdrop || activeHero.thumbnail || FALLBACK_BACKDROP}
                        alt={activeHero.title}
                        className="w-full h-full object-cover object-center transition-opacity duration-500"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_BACKDROP;
                        }}
                      />
                      {/* Measured Dark-Plum Gradient Scrims */}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0F0617] via-[#0F0617]/35 to-transparent" />
                      <div className="absolute inset-0 bg-gradient-to-r from-[#0F0617]/90 via-[#0F0617]/35 to-transparent" />

                      {/* Bottom-left Title, Unboxed Metadata, Circular Play + ZEE5 Purple Primary CTA */}
                      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-7 md:p-10 flex flex-col justify-end max-w-2xl space-y-2.5 sm:space-y-3">
                        <h1 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight text-white leading-[1.08] [text-wrap:balance]">
                          {activeHero.title}
                        </h1>
                        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-[#d6cbe4]">
                          <span>{activeHero.isTv ? 'Web Series' : 'Movie'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeHero.genre.replace(/^(Movie|Web Series)\s*·\s*/i, '') || 'Drama'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeHero.year}</span>
                          {activeHero.userRating && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#FFD60A] font-semibold">★ {activeHero.userRating}</span>
                            </>
                          )}
                        </div>
                        <p className="hidden sm:line-clamp-2 text-xs md:text-sm text-white/75 leading-relaxed max-w-xl">
                          {activeHero.description}
                        </p>

                        {/* Signature ZEE5 Hero Action Row: [ Circular Play ] [ Purple WATCH NOW CTA ] [ + Watchlist ] [ Info ] */}
                        <div className="flex items-center gap-2.5 sm:gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => onPlay(activeHero)}
                            className="w-10 h-10 rounded-full bg-black/70 hover:bg-white text-white hover:text-black border border-white/35 flex items-center justify-center transition active:scale-95 shrink-0"
                            title="Play Now"
                            aria-label={`Play ${activeHero.title}`}
                          >
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onPlay(activeHero)}
                            className="h-10 px-5 sm:px-6 rounded-lg bg-[#8230C6] hover:bg-[#9333EA] text-white font-bold text-xs sm:text-sm tracking-wide uppercase flex items-center gap-2 shadow-lg shadow-purple-950/60 transition active:scale-95 whitespace-nowrap"
                          >
                            <Crown className="w-3.5 h-3.5" />
                            <span>Watch Now</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleToggleList(activeHero, e)}
                            className="h-10 px-3.5 rounded-lg bg-white/12 hover:bg-white/20 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
                          >
                            {myListIds.has(activeHero.id) ? (
                              <Check className="w-4 h-4 text-[#c084fc]" />
                            ) : (
                              <Plus className="w-4 h-4" />
                            )}
                            <span className="hidden sm:inline">
                              {myListIds.has(activeHero.id) ? 'Saved' : 'Watchlist'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectMovie(activeHero)}
                            className="w-10 h-10 rounded-lg bg-white/12 hover:bg-white/20 backdrop-blur-md text-white flex items-center justify-center transition shrink-0"
                            title="More Details"
                          >
                            <Info className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Hero Pagination Dots (matching Center Phone below hero banner) */}
                    {heroSlides.length > 1 && (
                      <div className="flex items-center justify-center gap-1.5 pt-0.5">
                        {heroSlides.map((slide, idx) => (
                          <button
                            key={slide.id}
                            type="button"
                            onClick={() => setHeroIndex(idx)}
                            aria-label={`View featured title ${slide.title}`}
                            className={`h-1.5 rounded-full transition-all ${
                              idx === heroIndex % heroSlides.length
                                ? 'w-6 bg-[#a855f7]'
                                : 'w-1.5 bg-white/30 hover:bg-white/60'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Row 1: Trending Near You (matching Center Phone) */}
                <section className="space-y-3">
                  {renderRowHeader('Trending Near You')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {trendingNearYou.map((item) => renderPosterCard(item, 'trending'))}
                  </div>
                </section>

                {/* Row 2: Top 10 Web Series in India (with top-right outlined rank numbers 1, 2, 3...) */}
                <section className="space-y-3">
                  {renderRowHeader('Top 10 Web Series in India')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {top10WebSeries.map((item, idx) => renderPosterCard(item, 'top10-ws', idx + 1))}
                  </div>
                </section>

                {/* Row 3: Popular ZEE Shows (matching Left Phone) */}
                <section className="space-y-3">
                  {renderRowHeader('Popular ZEE Shows')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {popularZeeShows.map((item) => renderPosterCard(item, 'pop-zee'))}
                  </div>
                </section>

                {/* Row 4: Bingeworthy Movies & Web Series */}
                <section className="space-y-3">
                  {renderRowHeader('Bingeworthy Movies & Web Series')}
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1">
                    {recentlyAdded.map((item) => renderPosterCard(item, 'binge-home'))}
                  </div>
                </section>
              </>
            ) : (
              /* Filtered Top Category Grid (TV Shows | Movies | Cricket | Premium) */
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl sm:text-2xl font-bold text-white">
                    {topCategory}{' '}
                    <span className="text-sm font-normal text-[#9e92ad] tabular-nums">
                      ({categoryFilteredList.length})
                    </span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTopCategory('All')}
                    className="text-xs font-semibold text-[#a78bfa] hover:text-white"
                  >
                    Show All
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {categoryFilteredList.map((item) => (
                    <div
                      key={`cat-${item.id}`}
                      onClick={() => onSelectMovie(item)}
                      className="group cursor-pointer space-y-2"
                    >
                      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#1b0c29] border border-white/[0.08] group-hover:border-[#a855f7] transition">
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
                      </div>
                      <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#c084fc] truncate">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-[#9e92ad] truncate">
                        {item.year} · {item.isTv ? 'Web Series' : 'Movie'}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </main>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar matching the exact ZEE5 screenshot (Home | Hot & New | For You | Music) */}
      <nav
        aria-label="ZEE5 bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 h-16 bg-[#13081f]/95 backdrop-blur-xl border-t border-white/10 grid grid-cols-4 items-center px-1"
      >
        {(
          [
            { id: 'Home', label: 'Home', icon: Home },
            { id: 'Hot & New', label: 'Hot & New', icon: Flame },
            { id: 'For You', label: 'For You', icon: Heart },
            { id: 'Music', label: 'Music', icon: Music },
          ] as const
        ).map((navItem) => {
          const Icon = navItem.icon;
          const active = sectionMode === navItem.id && !expandedRowTitle;
          return (
            <button
              key={navItem.id}
              type="button"
              onClick={() => {
                setSectionMode(navItem.id);
                setExpandedRowTitle(null);
                setSearchQuery('');
                setIsSearchOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition ${
                active ? 'text-white' : 'text-[#8e80a0] hover:text-white'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-white' : ''}`} />
              <span className="text-[10px] font-semibold">{navItem.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default Zee5Replica;
