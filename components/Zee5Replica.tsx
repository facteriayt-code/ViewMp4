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
  Globe,
  Crown,
} from 'lucide-react';
import { Movie } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import { Zee5Logo } from './PlatformLogos.tsx';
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
  { code: 'all', label: 'All Languages' },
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
  { id: 'sonyliv', label: 'SonyLIV', color: '#F59E0B' },
  { id: 'zee5', label: 'ZEE5', color: '#8230C6' },
];

export const Zee5Replica: React.FC<Zee5ReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie,
}) => {
  const [activeTab, setActiveTab] = useState<'Home' | 'Movies' | 'Web Series' | 'Regional' | 'My List'>('Home');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showHubsMenu, setShowHubsMenu] = useState(false);
  const [liveMovies, setLiveMovies] = useState<Movie[]>([]);
  const [liveSeries, setLiveSeries] = useState<Movie[]>([]);
  const [myListIds, setMyListIds] = useState<Set<string>>(() => new Set());
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const searchSeqRef = useRef(0);
  const hubsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncSaved = () => {
      const pool = [...movies, ...liveMovies, ...liveSeries];
      setMyListIds(new Set(pool.filter((m) => isMovieSaved(m.id)).map((m) => m.id)));
    };
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, [movies, liveMovies, liveSeries]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (hubsMenuRef.current && !hubsMenuRef.current.contains(e.target as Node)) {
        setShowHubsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch live ZEE5 India catalog (TMDB Watch Provider 232 = ZEE5 IN), refreshed per selected language
  useEffect(() => {
    let active = true;
    const fetchZee5 = async () => {
      try {
        const langParam = selectedLanguage !== 'all' ? `&with_original_language=${selectedLanguage}` : '';
        const [movRes, tvRes] = await Promise.all([
          fetch(
            `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&watch_region=IN&with_watch_providers=232${langParam}&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&watch_region=IN&with_watch_providers=232${langParam}&sort_by=popularity.desc&page=1`
          ),
        ]);

        const [movData, tvData] = await Promise.all([
          movRes.ok ? movRes.json() : { results: [] },
          tvRes.ok ? tvRes.json() : { results: [] },
        ]);

        if (!active) return;

        const langLabel =
          LANGUAGES.find((l) => l.code === selectedLanguage)?.label.replace(' Languages', '') || 'Indian';

        const mappedMovies: Movie[] = (movData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 18)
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
            genre: selectedLanguage !== 'all' ? `${langLabel}, Drama` : 'Bollywood, Action, Drama',
            year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2024,
            rating: 'U/A 16+',
            views: Math.round((item.popularity || 80) * 950) + (18 - idx) * 3500,
            userRating: typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 7.9,
            watchmodeId: item.id,
            isTv: false,
            type: 'movie',
          }));

        const mappedSeries: Movie[] = (tvData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 18)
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
            genre: selectedLanguage !== 'all' ? `${langLabel}, Thriller` : 'Drama, Thriller',
            year: item.first_air_date ? Number(item.first_air_date.slice(0, 4)) : 2024,
            rating: 'U/A 16+',
            views: Math.round((item.popularity || 75) * 900) + (18 - idx) * 3000,
            userRating: typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 8.0,
            watchmodeId: item.id,
            isTv: true,
            type: 'tv_series',
            seasonCount: 2,
          }));

        setLiveMovies(mappedMovies);
        setLiveSeries(mappedSeries);
      } catch (err) {
        console.warn('ZEE5 TMDB catalog fetch error:', err);
      }
    };

    fetchZee5();
    return () => {
      active = false;
    };
  }, [selectedLanguage]);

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
    }, 140);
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

  const filteredCatalog = useMemo(() => {
    if (activeTab === 'Movies') return liveMovies.length > 0 ? liveMovies : combinedCatalog.filter((m) => !m.isTv);
    if (activeTab === 'Web Series') return liveSeries.length > 0 ? liveSeries : combinedCatalog.filter((m) => m.isTv);
    if (activeTab === 'Regional') return combinedCatalog;
    if (activeTab === 'My List') return combinedCatalog.filter((m) => myListIds.has(m.id));
    return combinedCatalog;
  }, [activeTab, combinedCatalog, liveMovies, liveSeries, myListIds]);

  const heroTitle = useMemo(() => {
    return (
      liveMovies.find((m) => m.backdrop && m.backdrop !== FALLBACK_BACKDROP) ||
      liveSeries.find((m) => m.backdrop && m.backdrop !== FALLBACK_BACKDROP) ||
      combinedCatalog[0] ||
      movies[0]
    );
  }, [liveMovies, liveSeries, combinedCatalog, movies]);

  const top10List = useMemo(() => {
    return [...combinedCatalog].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10);
  }, [combinedCatalog]);

  const rows = useMemo(() => {
    const langTag =
      selectedLanguage === 'all'
        ? ''
        : ` (${LANGUAGES.find((l) => l.code === selectedLanguage)?.label || ''})`;
    return [
      {
        title: `ZEE5 Blockbuster Movies${langTag}`,
        items: (liveMovies.length > 0 ? liveMovies : combinedCatalog.filter((m) => !m.isTv)).slice(0, 14),
      },
      {
        title: `ZEE5 Original Web Series${langTag}`,
        items: (liveSeries.length > 0 ? liveSeries : combinedCatalog.filter((m) => m.isTv)).slice(0, 14),
      },
      {
        title: 'Most Watched Thrillers & Dramas',
        items: combinedCatalog
          .filter((m) => /thriller|drama|action|crime|bollywood/i.test(`${m.genre} ${m.title}`))
          .slice(0, 14),
      },
    ].filter((r) => r.items.length > 0);
  }, [combinedCatalog, liveMovies, liveSeries, selectedLanguage]);

  const handleToggleList = (movie: Movie, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleSaveMovie(movie);
  };

  return (
    <div className="min-h-screen bg-[#0f0617] text-white select-none pb-20">
      {/* Fixed ZEE5 Top Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-50 h-16 bg-[#140821]/95 backdrop-blur-xl border-b border-purple-500/20 px-4 md:px-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 lg:gap-7 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">GeminiStream</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('Home');
              setSelectedLanguage('all');
              setSearchQuery('');
              setIsSearchOpen(false);
            }}
            className="shrink-0 focus:outline-none"
          >
            <Zee5Logo className="h-7 md:h-8" />
          </button>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-semibold">
            {(['Home', 'Movies', 'Web Series', 'Regional', 'My List'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setActiveTab(tab);
                  setSearchQuery('');
                  setIsSearchOpen(false);
                }}
                className={`whitespace-nowrap shrink-0 transition py-1 border-b-2 ${
                  activeTab === tab
                    ? 'text-white border-[#a855f7]'
                    : 'text-purple-200/70 border-transparent hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Search */}
          <div className="relative">
            {isSearchOpen ? (
              <div className="flex items-center bg-[#0f0617] border border-purple-500/70 rounded-lg px-2.5 h-9 w-44 sm:w-64">
                <Search className="w-4 h-4 text-purple-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ZEE5..."
                  className="bg-transparent border-none focus:outline-none text-xs sm:text-sm text-white ml-2 w-full"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setIsSearchOpen(false);
                  }}
                  className="text-purple-300 hover:text-white ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                className="w-9 h-9 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-purple-100 transition"
                title="Search ZEE5"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Hub Switcher */}
          <div className="relative" ref={hubsMenuRef}>
            <button
              type="button"
              onClick={() => setShowHubsMenu((prev) => !prev)}
              className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-purple-400/20 text-xs font-semibold text-purple-100 whitespace-nowrap shrink-0 transition"
            >
              <span>Hubs</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showHubsMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-[#1a0b2e] border border-purple-400/25 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5">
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
                        ? 'bg-[#8230C6]/30 text-purple-200'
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

      <div className="pt-16">
        {searchQuery.trim().length > 0 ? (
          <main className="px-4 md:px-10 py-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-purple-500/20">
              <h2 className="text-sm font-bold text-purple-300 uppercase tracking-wider">
                ZEE5 Search Results
              </h2>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-purple-300 hover:text-white flex items-center gap-1"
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
        ) : (
          <>
            {/* Mobile Tabs */}
            <div className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar px-4 py-2.5 bg-[#140821] border-b border-purple-500/20">
              {(['Home', 'Movies', 'Web Series', 'Regional', 'My List'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                    activeTab === tab
                      ? 'bg-[#8230C6] text-white'
                      : 'bg-white/[0.06] text-purple-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Hero Banner */}
            {activeTab === 'Home' && heroTitle && (
              <section className="relative w-full h-[64vh] md:h-[76vh] overflow-hidden flex items-end">
                <div className="absolute inset-0">
                  <img
                    src={heroTitle.backdrop || heroTitle.thumbnail || FALLBACK_BACKDROP}
                    alt={heroTitle.title}
                    className="w-full h-full object-cover object-center"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_BACKDROP;
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0f0617] via-[#0f0617]/45 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0f0617]/95 via-[#0f0617]/55 to-transparent" />
                </div>

                <div className="relative z-10 px-4 md:px-10 pb-12 md:pb-16 max-w-2xl space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-purple-100">
                    <span className="text-[#c084fc] font-black uppercase tracking-wider flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5" />
                      <span>ZEE5 Original</span>
                    </span>
                    <span className="text-purple-400/60">·</span>
                    <span>{heroTitle.year}</span>
                    <span className="text-purple-400/60">·</span>
                    <span>{heroTitle.rating || 'U/A 16+'}</span>
                    <span className="text-purple-400/60">·</span>
                    <span>{heroTitle.genre}</span>
                  </div>

                  <h1 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-[1.06]">
                    {heroTitle.title}
                  </h1>

                  <p className="text-xs sm:text-sm md:text-base text-purple-100/85 line-clamp-3 leading-relaxed">
                    {heroTitle.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onPlay(heroTitle)}
                      className="flex items-center gap-2 px-6 py-3 rounded-lg bg-[#8230C6] hover:bg-[#9333ea] text-white font-black text-xs sm:text-sm uppercase tracking-wider transition active:scale-95 whitespace-nowrap shadow-lg shadow-purple-900/50"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Watch</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectMovie(heroTitle)}
                      className="flex items-center gap-2 px-5 py-3 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-md text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition active:scale-95 whitespace-nowrap"
                    >
                      <Info className="w-4 h-4" />
                      <span>Details</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleToggleList(heroTitle, e)}
                      className="p-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white transition"
                      title={myListIds.has(heroTitle.id) ? 'In My List' : 'Add to My List'}
                    >
                      {myListIds.has(heroTitle.id) ? (
                        <Check className="w-4 h-4 text-[#c084fc]" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </section>
            )}

            <main className="px-4 md:px-10 pt-6 space-y-10 max-w-[1600px] mx-auto">
              {/* Regional Indian Language Filter Strip */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-purple-300/80 mr-1 whitespace-nowrap shrink-0">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Language:</span>
                </span>
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setSelectedLanguage(lang.code)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                      selectedLanguage === lang.code
                        ? 'bg-[#8230C6] text-white shadow-md shadow-purple-900/40'
                        : 'bg-[#1a0b2e] text-purple-200/80 hover:text-white border border-purple-500/20'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>

              {activeTab === 'Home' ? (
                <>
                  {/* Top 10 on ZEE5 */}
                  <section className="space-y-3">
                    <h2 className="text-lg md:text-2xl font-black text-white">
                      Top 10 on ZEE5 Today
                    </h2>

                    <div className="flex items-end gap-3 md:gap-4 overflow-x-auto no-scrollbar py-3">
                      {top10List.map((item, idx) => (
                        <div
                          key={item.id}
                          onClick={() => onSelectMovie(item)}
                          className="group cursor-pointer shrink-0 flex items-end relative transition-transform duration-300 hover:scale-[1.03]"
                        >
                          <span
                            className="font-black leading-none -mr-3 z-10 pointer-events-none select-none"
                            style={{
                              fontSize: 'clamp(4.2rem, 7vw, 6.5rem)',
                              WebkitTextStroke: '2px #a855f7',
                              color: '#0f0617',
                              lineHeight: '0.82',
                            }}
                          >
                            {idx + 1}
                          </span>
                          <div className="w-32 sm:w-40 aspect-[2/3] rounded-xl overflow-hidden bg-[#1a0b2e] border border-purple-500/20 group-hover:border-[#a855f7] transition relative">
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
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-end p-2.5">
                              <span className="text-[11px] font-bold text-white line-clamp-2">
                                {item.title}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Curated ZEE5 Rows */}
                  {rows.map((row) => (
                    <section key={row.title} className="space-y-3">
                      <h2 className="text-lg md:text-xl font-black text-white flex items-center gap-1.5">
                        <span>{row.title}</span>
                        <ChevronRight className="w-4 h-4 text-[#c084fc]" />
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
                              <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#1a0b2e] border border-purple-500/20 group-hover:border-[#c084fc] transition">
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
                                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex flex-col justify-between p-2.5">
                                  <div className="flex justify-end">
                                    <button
                                      type="button"
                                      onClick={(e) => handleToggleList(item, e)}
                                      className="p-1.5 rounded-lg bg-black/75 text-white hover:text-[#c084fc] transition"
                                    >
                                      {saved ? (
                                        <Check className="w-3.5 h-3.5 text-[#c084fc]" />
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
                                    className="w-full py-1.5 rounded-lg bg-[#8230C6] text-white font-black text-[11px] uppercase flex items-center justify-center gap-1"
                                  >
                                    <Play className="w-3 h-3 fill-white" />
                                    <span>Watch</span>
                                  </button>
                                </div>
                              </div>
                              <div>
                                <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-[#c084fc] transition truncate">
                                  {item.title}
                                </h3>
                                <p className="text-[11px] text-purple-200/60 truncate">
                                  {item.year} · {item.isTv ? 'Web Series' : 'Movie'}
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
                <section className="space-y-4">
                  <h2 className="text-xl font-black text-white">
                    {activeTab} ({filteredCatalog.length})
                  </h2>

                  {filteredCatalog.length === 0 ? (
                    <div className="py-16 text-center rounded-xl bg-[#1a0b2e] border border-purple-500/20 space-y-2">
                      <p className="text-sm font-bold text-white">No titles found</p>
                      <p className="text-xs text-purple-200/65">
                        Switch languages or add titles to your watchlist to see them here.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                      {filteredCatalog.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => onSelectMovie(item)}
                          className="group cursor-pointer space-y-2"
                        >
                          <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#1a0b2e] border border-purple-500/20 group-hover:border-[#c084fc] transition">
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
                            <h3 className="text-xs font-bold text-white group-hover:text-[#c084fc] truncate">
                              {item.title}
                            </h3>
                            <p className="text-[11px] text-purple-200/60 truncate">
                              {item.year} · {item.isTv ? 'Web Series' : 'Movie'}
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
    </div>
  );
};

export default Zee5Replica;
