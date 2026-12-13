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
  Bookmark,
  Flame,
  Film,
  Tv,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { Movie } from '../types.ts';
import { PlatformId, isMovieOnPlatform } from '../services/platformCatalog.ts';
import { CrunchyrollLogo } from './PlatformLogos.tsx';
import { toggleSaveMovie, isMovieSaved } from '../services/userLibraryService.ts';
import { searchWatchmode, WatchmodeSearchResult } from '../services/watchmodeService.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';

interface CrunchyrollReplicaProps {
  movies: Movie[];
  onSelectPlatform: (platformId: PlatformId) => void;
  onExit: () => void;
  onPlay: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

const TMDB_API_KEY = '342191e0622d46e1c9d03e856d725313';
const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=600&auto=format&fit=crop';
const FALLBACK_BACKDROP =
  'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=1400&auto=format&fit=crop';

const ANIME_GENRES = ['All', 'Action', 'Fantasy', 'Adventure', 'Sci-Fi', 'Comedy', 'Drama'];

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

const TMDB_GENRE_MAP: Record<number, string> = {
  16: 'Anime',
  28: 'Action',
  12: 'Adventure',
  35: 'Comedy',
  18: 'Drama',
  14: 'Fantasy',
  878: 'Sci-Fi',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
  9648: 'Mystery',
};

export const CrunchyrollReplica: React.FC<CrunchyrollReplicaProps> = ({
  movies,
  onSelectPlatform,
  onExit,
  onPlay,
  onSelectMovie,
}) => {
  const [activeTab, setActiveTab] = useState<'Home' | 'Browse' | 'Simulcasts' | 'Movies' | 'My List'>('Home');
  const [audioPref, setAudioPref] = useState<'Sub | Dub' | 'Subtitled' | 'Dubbed'>('Sub | Dub');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showHubsMenu, setShowHubsMenu] = useState(false);
  const [liveAnime, setLiveAnime] = useState<Movie[]>([]);
  const [liveAnimeMovies, setLiveAnimeMovies] = useState<Movie[]>([]);
  const [myListIds, setMyListIds] = useState<Set<string>>(() => new Set());
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const searchSeqRef = useRef(0);
  const hubsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncSaved = () => {
      const allPool = [...movies, ...liveAnime, ...liveAnimeMovies];
      setMyListIds(new Set(allPool.filter((m) => isMovieSaved(m.id)).map((m) => m.id)));
    };
    syncSaved();
    window.addEventListener('gemini_saved_movies_updated', syncSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', syncSaved);
  }, [movies, liveAnime, liveAnimeMovies]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (hubsMenuRef.current && !hubsMenuRef.current.contains(e.target as Node)) {
        setShowHubsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch live Japanese Anime Series & Anime Movies from TMDB
  useEffect(() => {
    let active = true;
    const fetchAnime = async () => {
      try {
        const [tvRes, movieRes] = await Promise.all([
          fetch(
            `https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=1`
          ),
          fetch(
            `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=1`
          ),
        ]);

        const [tvData, movieData] = await Promise.all([
          tvRes.ok ? tvRes.json() : { results: [] },
          movieRes.ok ? movieRes.json() : { results: [] },
        ]);

        if (!active) return;

        const mappedTv: Movie[] = (tvData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 20)
          .map((item: any, idx: number) => {
            const genres = (item.genre_ids || [])
              .map((gid: number) => TMDB_GENRE_MAP[gid])
              .filter(Boolean);
            return {
              id: `cr-tv-${item.id}`,
              title: item.name || item.original_name || 'Anime Series',
              description:
                item.overview || 'Stream this popular Japanese anime series with Sub & Dub options.',
              thumbnail: item.poster_path
                ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
                : FALLBACK_POSTER,
              backdrop: item.backdrop_path
                ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
                : item.poster_path
                  ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
                  : FALLBACK_BACKDROP,
              videoUrl: `https://embed.thugtv.cc/tv/${item.id}/1/1`,
              genre: genres.length > 0 ? genres.join(', ') : 'Anime, Action',
              year: item.first_air_date ? Number(item.first_air_date.slice(0, 4)) : 2024,
              rating: 'TV-14',
              views: Math.round((item.popularity || 100) * 1000) + (20 - idx) * 5000,
              userRating: typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 8.4,
              watchmodeId: item.id,
              isTv: true,
              type: 'tv_series',
              seasonCount: 2,
            };
          });

        const mappedMovies: Movie[] = (movieData.results || [])
          .filter((item: any) => item.poster_path || item.backdrop_path)
          .slice(0, 16)
          .map((item: any, idx: number) => {
            const genres = (item.genre_ids || [])
              .map((gid: number) => TMDB_GENRE_MAP[gid])
              .filter(Boolean);
            return {
              id: `cr-mov-${item.id}`,
              title: item.title || item.original_title || 'Anime Movie',
              description:
                item.overview || 'Acclaimed theatrical anime feature film available in HD.',
              thumbnail: item.poster_path
                ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
                : FALLBACK_POSTER,
              backdrop: item.backdrop_path
                ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
                : item.poster_path
                  ? `https://image.tmdb.org/t/p/w780${item.poster_path}`
                  : FALLBACK_BACKDROP,
              videoUrl: `https://embed.thugtv.cc/movie/${item.id}`,
              genre: genres.length > 0 ? genres.join(', ') : 'Anime, Fantasy',
              year: item.release_date ? Number(item.release_date.slice(0, 4)) : 2024,
              rating: 'PG-13',
              views: Math.round((item.popularity || 80) * 900) + (16 - idx) * 3000,
              userRating: typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 8.2,
              watchmodeId: item.id,
              isTv: false,
              type: 'movie',
            };
          });

        setLiveAnime(mappedTv);
        setLiveAnimeMovies(mappedMovies);
      } catch (err) {
        console.warn('Crunchyroll live TMDB anime fetch error:', err);
      }
    };

    fetchAnime();
    return () => {
      active = false;
    };
  }, []);

  // Live search integration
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
        // fallback to local
      } finally {
        if (seq === searchSeqRef.current) {
          setIsSearchingApi(false);
        }
      }
    }, 140);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const combinedCatalog = useMemo(() => {
    const localAnime = movies.filter((m) => isMovieOnPlatform(m, 'crunchyroll'));
    const seen = new Set<string>();
    const merged: Movie[] = [];
    for (const item of [...liveAnime, ...liveAnimeMovies, ...localAnime]) {
      const key = item.title.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged.length > 0 ? merged : movies.slice(0, 24);
  }, [movies, liveAnime, liveAnimeMovies]);

  const filteredCatalog = useMemo(() => {
    let list = combinedCatalog;
    if (activeTab === 'Simulcasts') {
      list = list.filter((m) => m.isTv || m.year >= 2022);
    } else if (activeTab === 'Movies') {
      list = list.filter((m) => !m.isTv);
    } else if (activeTab === 'My List') {
      list = list.filter((m) => myListIds.has(m.id));
    }

    if (selectedGenre !== 'All') {
      const g = selectedGenre.toLowerCase();
      list = list.filter((m) => `${m.genre} ${m.description}`.toLowerCase().includes(g));
    }
    return list;
  }, [combinedCatalog, activeTab, selectedGenre, myListIds]);

  const heroAnime = useMemo(() => {
    return (
      liveAnime.find((m) => m.backdrop && m.backdrop !== FALLBACK_BACKDROP) ||
      combinedCatalog[0] ||
      movies[0]
    );
  }, [liveAnime, combinedCatalog, movies]);

  const top10Anime = useMemo(() => {
    return [...combinedCatalog].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10);
  }, [combinedCatalog]);

  const rows = useMemo(() => {
    const pool = combinedCatalog;
    return [
      {
        title: 'New Season Simulcasts',
        subtitle: 'Fresh episodes straight from Japan',
        items: pool.filter((m) => m.isTv).slice(0, 14),
      },
      {
        title: 'Shonen & High-Octane Action',
        subtitle: 'Non-stop battles and legendary arcs',
        items: pool
          .filter((m) => /action|adventure|shonen|battle|demon|jujutsu|attack|piece|naruto/i.test(`${m.genre} ${m.title}`))
          .slice(0, 14),
      },
      {
        title: 'Anime Feature Films',
        subtitle: 'Theatrical masterpieces and fan favorites',
        items: liveAnimeMovies.length > 0 ? liveAnimeMovies : pool.filter((m) => !m.isTv).slice(0, 14),
      },
      {
        title: 'Fantasy, Isekai & Sci-Fi Worlds',
        subtitle: 'Step into extraordinary realms',
        items: pool
          .filter((m) => /fantasy|sci-fi|magic|isekai|mystery/i.test(`${m.genre} ${m.description}`))
          .slice(0, 14),
      },
    ].filter((r) => r.items.length > 0);
  }, [combinedCatalog, liveAnimeMovies]);

  const handleToggleList = (movie: Movie, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleSaveMovie(movie);
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white select-none pb-20">
      {/* Fixed Crunchyroll Top Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-50 h-16 bg-[#141519]/95 backdrop-blur-xl border-b border-white/10 px-4 md:px-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 lg:gap-7 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition whitespace-nowrap shrink-0"
            title="Back to GeminiStream"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">GeminiStream</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('Home');
              setSelectedGenre('All');
              setSearchQuery('');
              setIsSearchOpen(false);
            }}
            className="shrink-0 focus:outline-none"
          >
            <CrunchyrollLogo className="h-7 md:h-8" />
          </button>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-semibold">
            {(['Home', 'Browse', 'Simulcasts', 'Movies', 'My List'] as const).map((tab) => (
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
                    ? 'text-[#F47521] border-[#F47521]'
                    : 'text-zinc-300 border-transparent hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Sub/Dub Selector */}
          <div className="hidden md:flex items-center bg-black/70 border border-white/15 rounded-lg p-0.5 text-[11px] font-semibold">
            {(['Sub | Dub', 'Subtitled', 'Dubbed'] as const).map((pref) => (
              <button
                key={pref}
                type="button"
                onClick={() => setAudioPref(pref)}
                className={`px-2.5 py-1 rounded-md whitespace-nowrap transition ${
                  audioPref === pref ? 'bg-[#F47521] text-black font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {pref}
              </button>
            ))}
          </div>

          {/* Search Toggle / Input */}
          <div className="relative">
            {isSearchOpen ? (
              <div className="flex items-center bg-black border border-[#F47521]/70 rounded-lg px-2.5 h-9 w-44 sm:w-64">
                <Search className="w-4 h-4 text-[#F47521] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search anime..."
                  className="bg-transparent border-none focus:outline-none text-xs sm:text-sm text-white ml-2 w-full"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setIsSearchOpen(false);
                  }}
                  className="text-zinc-400 hover:text-white ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                className="w-9 h-9 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-zinc-200 transition"
                title="Search Anime"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Switch Hub Dropdown */}
          <div className="relative" ref={hubsMenuRef}>
            <button
              type="button"
              onClick={() => setShowHubsMenu((prev) => !prev)}
              className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0 transition"
            >
              <span>Hubs</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showHubsMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-[#141519] border border-white/15 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5">
                {ALL_HUBS.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setShowHubsMenu(false);
                      onSelectPlatform(hub.id);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition ${
                      hub.id === 'crunchyroll'
                        ? 'bg-[#F47521]/20 text-[#F47521]'
                        : 'text-zinc-300 hover:bg-white/10 hover:text-white'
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

      {/* Main Content Offset for Fixed Navbar */}
      <div className="pt-16">
        {searchQuery.trim().length > 0 ? (
          <main className="px-4 md:px-10 py-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
              <h2 className="text-sm font-bold text-[#F47521] uppercase tracking-wider">
                Crunchyroll Search Results
              </h2>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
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
            {/* Mobile Tabs Strip */}
            <div className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar px-4 py-2.5 bg-[#0e0f12] border-b border-white/10">
              {(['Home', 'Browse', 'Simulcasts', 'Movies', 'My List'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                    activeTab === tab ? 'bg-[#F47521] text-black' : 'bg-white/[0.06] text-zinc-300'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Hero Spotlight Banner (Home) */}
            {activeTab === 'Home' && heroAnime && (
              <section className="relative w-full h-[64vh] md:h-[76vh] overflow-hidden flex items-end">
                <div className="absolute inset-0">
                  <img
                    src={heroAnime.backdrop || heroAnime.thumbnail || FALLBACK_BACKDROP}
                    alt={heroAnime.title}
                    className="w-full h-full object-cover object-center"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_BACKDROP;
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/20" />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/55 to-transparent" />
                </div>

                <div className="relative z-10 px-4 md:px-10 pb-12 md:pb-16 max-w-2xl space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-zinc-200">
                    <span className="text-[#F47521] font-black uppercase tracking-wider">
                      Crunchyroll Original
                    </span>
                    <span className="text-zinc-500">·</span>
                    <span>{audioPref}</span>
                    <span className="text-zinc-500">·</span>
                    <span>{heroAnime.year}</span>
                    {heroAnime.userRating && (
                      <>
                        <span className="text-zinc-500">·</span>
                        <span className="text-amber-400 font-bold">★ {heroAnime.userRating.toFixed(1)}</span>
                      </>
                    )}
                  </div>

                  <h1 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-[1.06]">
                    {heroAnime.title}
                  </h1>

                  <p className="text-xs sm:text-sm md:text-base text-zinc-200 line-clamp-3 leading-relaxed">
                    {heroAnime.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onPlay(heroAnime)}
                      className="flex items-center gap-2 px-6 py-3 rounded-lg bg-[#F47521] hover:bg-[#ff8533] text-black font-black text-xs sm:text-sm uppercase tracking-wider transition active:scale-95 whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-black" />
                      <span>{heroAnime.isTv ? 'Start Watching S1 E1' : 'Watch Movie'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectMovie(heroAnime)}
                      className="flex items-center gap-2 px-5 py-3 rounded-lg border-2 border-[#F47521] text-[#F47521] hover:bg-[#F47521]/15 font-bold text-xs sm:text-sm uppercase tracking-wider transition active:scale-95 whitespace-nowrap"
                    >
                      <Info className="w-4 h-4" />
                      <span>Episodes & Info</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleToggleList(heroAnime, e)}
                      className="p-3 rounded-lg border border-white/20 bg-black/50 hover:bg-white/15 text-white transition"
                      title={myListIds.has(heroAnime.id) ? 'In Crunchyroll List' : 'Add to Crunchyroll List'}
                    >
                      {myListIds.has(heroAnime.id) ? (
                        <Check className="w-4 h-4 text-[#F47521]" />
                      ) : (
                        <Bookmark className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Main Rows / Filtered Grid */}
            <main className="px-4 md:px-10 pt-6 space-y-10 max-w-[1600px] mx-auto">
              {/* Genre Filter Strip */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {ANIME_GENRES.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setSelectedGenre(genre)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                      selectedGenre === genre
                        ? 'bg-[#F47521] text-black'
                        : 'bg-[#141519] text-zinc-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {genre}
                  </button>
                ))}
              </div>

              {activeTab === 'Home' && selectedGenre === 'All' ? (
                <>
                  {/* Top 10 Popular Anime Row */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-lg md:text-2xl font-black text-white flex items-center gap-2">
                          <Flame className="w-5 h-5 text-[#F47521]" />
                          <span>Top 10 Popular Anime</span>
                        </h2>
                        <div className="h-0.5 w-16 bg-[#F47521] mt-1" />
                      </div>
                    </div>

                    <div className="flex items-end gap-3 md:gap-4 overflow-x-auto no-scrollbar py-3">
                      {top10Anime.map((anime, idx) => (
                        <div
                          key={anime.id}
                          onClick={() => onSelectMovie(anime)}
                          className="group cursor-pointer shrink-0 flex items-end relative transition-transform duration-300 hover:scale-[1.03]"
                        >
                          <span
                            className="font-black leading-none -mr-3 z-10 pointer-events-none select-none"
                            style={{
                              fontSize: 'clamp(4.2rem, 7vw, 6.5rem)',
                              WebkitTextStroke: '2px #F47521',
                              color: '#000000',
                              lineHeight: '0.82',
                            }}
                          >
                            {idx + 1}
                          </span>
                          <div className="w-32 sm:w-40 aspect-[2/3] rounded-lg overflow-hidden bg-[#141519] border border-white/10 group-hover:border-[#F47521] transition relative">
                            <img
                              src={anime.thumbnail || FALLBACK_POSTER}
                              alt={anime.title}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_POSTER;
                              }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-end p-2.5">
                              <span className="text-[11px] font-bold text-white line-clamp-2">
                                {anime.title}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Curated Crunchyroll Carousels */}
                  {rows.map((row) => (
                    <section key={row.title} className="space-y-3">
                      <div className="flex items-end justify-between">
                        <div>
                          <h2 className="text-lg md:text-xl font-black text-white flex items-center gap-1.5">
                            <span>{row.title}</span>
                            <ChevronRight className="w-4 h-4 text-[#F47521]" />
                          </h2>
                          <p className="text-xs text-zinc-400 mt-0.5">{row.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-2">
                        {row.items.map((anime) => {
                          const saved = myListIds.has(anime.id);
                          return (
                            <div
                              key={`${row.title}-${anime.id}`}
                              onClick={() => onSelectMovie(anime)}
                              className="w-36 sm:w-44 md:w-48 shrink-0 group cursor-pointer space-y-2"
                            >
                              <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-[#141519] border border-white/10 group-hover:border-[#F47521] transition">
                                <img
                                  src={anime.thumbnail || FALLBACK_POSTER}
                                  alt={anime.title}
                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    e.currentTarget.src = FALLBACK_POSTER;
                                  }}
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition flex flex-col justify-between p-2.5">
                                  <div className="flex justify-end">
                                    <button
                                      type="button"
                                      onClick={(e) => handleToggleList(anime, e)}
                                      className="p-1.5 rounded-md bg-black/80 text-white hover:text-[#F47521] transition"
                                      title={saved ? 'In Watchlist' : 'Add to Watchlist'}
                                    >
                                      {saved ? (
                                        <Check className="w-3.5 h-3.5 text-[#F47521]" />
                                      ) : (
                                        <Plus className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onPlay(anime);
                                    }}
                                    className="w-full py-1.5 rounded-md bg-[#F47521] text-black font-black text-[11px] uppercase flex items-center justify-center gap-1"
                                  >
                                    <Play className="w-3 h-3 fill-black" />
                                    <span>Watch</span>
                                  </button>
                                </div>
                              </div>
                              <div>
                                <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-[#F47521] transition truncate">
                                  {anime.title}
                                </h3>
                                <p className="text-[11px] text-zinc-400 truncate">
                                  {audioPref} · {anime.isTv ? 'Series' : 'Movie'}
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
                /* Filtered / Browse / My List Grid */
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-black text-white">
                      {activeTab === 'Home' ? `${selectedGenre} Anime` : activeTab} ({filteredCatalog.length})
                    </h2>
                  </div>

                  {filteredCatalog.length === 0 ? (
                    <div className="py-16 text-center rounded-xl bg-[#141519] border border-white/10 space-y-2">
                      <p className="text-sm font-bold text-white">No anime titles found in this view</p>
                      <p className="text-xs text-zinc-400">
                        Try switching tabs or resetting the genre filter.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                      {filteredCatalog.map((anime) => (
                        <div
                          key={anime.id}
                          onClick={() => onSelectMovie(anime)}
                          className="group cursor-pointer space-y-2"
                        >
                          <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-[#141519] border border-white/10 group-hover:border-[#F47521] transition">
                            <img
                              src={anime.thumbnail || FALLBACK_POSTER}
                              alt={anime.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_POSTER;
                              }}
                            />
                          </div>
                          <div>
                            <h3 className="text-xs font-bold text-white group-hover:text-[#F47521] truncate">
                              {anime.title}
                            </h3>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {audioPref} · {anime.year}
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

export default CrunchyrollReplica;
