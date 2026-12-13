import React, { useState, useMemo } from 'react';
import {
  Play,
  Info,
  Film,
  Tv,
  X,
  Loader2,
  AlertTriangle,
  TrendingUp,
  Search,
  ArrowUpRight,
  SlidersHorizontal
} from 'lucide-react';
import { Movie } from '../types.ts';
import { WatchmodeSearchResult, convertSearchResultToMovie } from '../services/watchmodeService.ts';
import { matchesMediaType, matchesCategory } from '../services/streamService.ts';
import { ReportIssueModal } from './ReportIssueModal.tsx';
import { SearchResultsSkeleton, SearchCardSkeleton } from './SkeletonLoaders.tsx';

export { SearchResultsSkeleton, SearchCardSkeleton };

export interface TrendingQuery {
  id: string;
  query: string;
  badge: string;
  category: string;
  searchesToday: string;
  trend: 'up' | 'hot' | 'top';
}

export const TRENDING_QUERIES: TrendingQuery[] = [
  { id: 't1', query: 'Deadpool & Wolverine', badge: '#1 Trending', category: 'Action Comedy', searchesToday: '124K searches', trend: 'hot' },
  { id: 't2', query: 'Stranger Things', badge: '#2 Global', category: 'Sci-Fi Series', searchesToday: '98K searches', trend: 'hot' },
  { id: 't3', query: 'Oppenheimer', badge: '#3 Oscar Winner', category: 'Biography Drama', searchesToday: '87K searches', trend: 'top' },
  { id: 't4', query: 'Dune: Part Two', badge: '#4 Blockbuster', category: 'Sci-Fi Epic', searchesToday: '76K searches', trend: 'up' },
  { id: 't5', query: 'House of the Dragon', badge: '#5 Hit Series', category: 'Fantasy Drama', searchesToday: '69K searches', trend: 'hot' },
  { id: 't6', query: 'The Penguin', badge: '#6 Crime Drama', category: 'DC Universe', searchesToday: '63K searches', trend: 'up' },
  { id: 't7', query: 'The Bear', badge: '#7 Emmy Winner', category: 'Comedy Drama', searchesToday: '54K searches', trend: 'up' },
  { id: 't8', query: 'Shōgun', badge: '#8 Historic', category: 'Historical Drama', searchesToday: '49K searches', trend: 'top' }
];

export const POPULAR_SEARCH_TAGS = [
  'Top 10 Global',
  'Sci-Fi Hits',
  'Academy Winners',
  'Historical Epics',
  'TV Series',
  'Animation',
  'Blockbusters',
  'Thrillers'
];

interface SearchBoxResultsProps {
  searchTerm: string;
  catalogMovies: Movie[];
  apiSearchResults?: WatchmodeSearchResult[];
  isSearchingApi?: boolean;
  onSelectMovie: (movie: Movie) => void;
  onPlay: (movie: Movie) => void;
  onClose?: () => void;
  isDropdown?: boolean;
  onSelectQuery?: (query: string) => void;
  isInputFocused?: boolean;
}

const CATEGORIES = [
  'All Genres',
  'Action',
  'Animation',
  'Comedy',
  'Drama',
  'Sci-Fi',
  'Horror',
  'Thriller',
  'Adventure',
  'Romance',
  'Crime'
];

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=600&auto=format&fit=crop';

const resolvePoster = (raw?: string): string => {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('http')) return trimmed;
  return trimmed.startsWith('/')
    ? `https://image.tmdb.org/t/p/w780${trimmed}`
    : `https://image.tmdb.org/t/p/w780/${trimmed}`;
};

export const SearchBoxResults: React.FC<SearchBoxResultsProps> = ({
  searchTerm,
  catalogMovies,
  apiSearchResults = [],
  isSearchingApi = false,
  onSelectMovie,
  onPlay,
  onClose,
  isDropdown = false,
  onSelectQuery
}) => {
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Genres');
  const [reportingMovie, setReportingMovie] = useState<Movie | null>(null);

  const isSearchEmpty = !searchTerm || searchTerm.trim().length === 0;

  React.useEffect(() => {
    setSelectedCategory('All Genres');
  }, [searchTerm]);

  const filteredCatalog = useMemo(() => {
    if (isSearchEmpty) return [];
    const q = searchTerm.toLowerCase().trim();
    const cleanQ = q.replace(/[^a-z0-9]/g, '');
    return catalogMovies.filter((m) => {
      const title = (m.title || '').toLowerCase();
      const cleanTitle = title.replace(/[^a-z0-9]/g, '');
      const genre = (m.genre || '').toLowerCase();
      const desc = (m.description || '').toLowerCase();
      const uploader = (m.uploaderName || '').toLowerCase();

      const matchesQuery =
        title.includes(q) ||
        (cleanQ.length > 2 && cleanTitle.includes(cleanQ)) ||
        genre.includes(q) ||
        (desc.length > 0 && desc.includes(q)) ||
        uploader.includes(q);

      if (!matchesQuery) return false;
      if (!matchesMediaType(m, mediaType)) return false;
      if (!matchesCategory(m, selectedCategory)) return false;
      return true;
    });
  }, [catalogMovies, searchTerm, isSearchEmpty, mediaType, selectedCategory]);

  const filteredApiResults = useMemo(() => {
    if (isSearchEmpty) return [];
    const catalogIds = new Set(
      filteredCatalog
        .map((m) => m.watchmodeId)
        .filter((id): id is number => typeof id === 'number' && id > 0)
    );
    const catalogKeys = new Set(
      filteredCatalog.map((m) => `${m.title.toLowerCase().trim()}_${m.year || ''}`)
    );

    return apiSearchResults.filter((item) => {
      const isTv = item.type === 'tv_series' || item.type === 'tv' || (item as any).is_tv;
      if (mediaType === 'tv' && !isTv) return false;
      if (mediaType === 'movie' && isTv) return false;

      const itemTitle = (item.name || item.title || '').toLowerCase().trim();
      const itemKey = `${itemTitle}_${item.year || ''}`;
      if ((item.id && catalogIds.has(item.id)) || catalogKeys.has(itemKey)) {
        return false;
      }

      if (
        selectedCategory &&
        selectedCategory !== 'All Genres' &&
        !selectedCategory.toLowerCase().startsWith('all')
      ) {
        const cat = selectedCategory.toLowerCase();
        const text = `${itemTitle} ${item.overview || ''}`.toLowerCase();
        if (cat === 'animation') {
          if (!text.includes('anim')) return false;
        } else if (cat === 'sci-fi') {
          if (!/sci-fi|science fiction|space|alien|future/i.test(text)) return false;
        } else {
          if (!text.includes(cat)) return false;
        }
      }
      return true;
    });
  }, [apiSearchResults, isSearchEmpty, mediaType, selectedCategory, filteredCatalog]);

  const totalResultsCount = filteredCatalog.length + filteredApiResults.length;

  const trendingQuickPicks = useMemo(() => {
    return [...catalogMovies]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, isDropdown ? 3 : 6);
  }, [catalogMovies, isDropdown]);

  const handlePlayApiItem = (item: WatchmodeSearchResult) => {
    const isTv = item.type === 'tv_series' || item.type === 'tv' || (item as any).is_tv;
    const movie = convertSearchResultToMovie(item);
    onPlay({ ...movie, isTv: Boolean(isTv) });
  };

  const handleSelectApiItem = (item: WatchmodeSearchResult) => {
    const isTv = item.type === 'tv_series' || item.type === 'tv' || (item as any).is_tv;
    const movie = convertSearchResultToMovie(item);
    onSelectMovie({ ...movie, isTv: Boolean(isTv) });
  };

  if (isSearchEmpty) {
    return (
      <div className="w-full space-y-6 pt-2 pb-12">
        <div className="bg-[#111116] border border-white/10 p-5 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <TrendingUp className="w-4 h-4 text-white/70" />
              <h3 className="text-sm font-semibold text-white">Trending Searches</h3>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 hover:bg-white/10 rounded-lg text-white/60 hover:text-white transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {TRENDING_QUERIES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectQuery?.(item.query)}
                className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-5 text-xs font-semibold text-white/40 group-hover:text-white tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{item.query}</p>
                    <p className="text-xs text-white/45 truncate">{item.category}</p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-white/35 group-hover:text-white transition shrink-0" />
              </button>
            ))}
          </div>
        </div>

        {trendingQuickPicks.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50">
              Popular Right Now
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {trendingQuickPicks.map((m) => (
                <div
                  key={m.id}
                  onClick={() => onSelectMovie(m)}
                  className="group cursor-pointer rounded-xl overflow-hidden bg-white/[0.03] border border-white/[0.08] hover:border-white/25 transition"
                >
                  <div className="relative aspect-[2/3] bg-zinc-900 overflow-hidden">
                    <img
                      src={resolvePoster(m.thumbnail) || resolvePoster(m.backdrop) || FALLBACK_POSTER}
                      alt={m.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_POSTER;
                      }}
                    />
                  </div>
                  <div className="p-2.5">
                    <h4 className="text-xs font-semibold text-white truncate">{m.title}</h4>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pt-2 pb-16">
      {/* Clean Full-Page Search Command Header */}
      <div className="bg-[#111116] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0 h-12 px-4 rounded-xl bg-white/[0.06] border border-white/15 focus-within:border-white/40 transition">
            {isSearchingApi ? (
              <Loader2 className="w-4 h-4 text-white/70 animate-spin shrink-0" />
            ) : (
              <Search className="w-4 h-4 text-white/55 shrink-0" />
            )}
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onSelectQuery?.(e.target.value)}
              placeholder="Search movies, series, genres..."
              className="flex-1 min-w-0 bg-transparent border-none text-sm sm:text-base text-white placeholder:text-white/40 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => onSelectQuery?.('')}
                className="p-1 text-white/50 hover:text-white transition"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <span className="text-xs sm:text-sm text-white/60">
              <strong className="text-white">{totalResultsCount}</strong>{' '}
              {totalResultsCount === 1 ? 'result' : 'results'}
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 h-10 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white/85 hover:text-white transition"
              >
                Back to Home
              </button>
            )}
          </div>
        </div>

        {/* Filter Row: Media Type + Genres */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1 border-t border-white/[0.08]">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.06] border border-white/10 self-start shrink-0">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'movie' as const, label: 'Movies', icon: Film },
              { id: 'tv' as const, label: 'TV Series', icon: Tv }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mediaType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMediaType(tab.id)}
                  className={`px-3 h-8 rounded-md text-xs font-medium transition flex items-center gap-1.5 ${
                    active ? 'bg-white text-black font-semibold' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-white/40 shrink-0 mr-1 hidden sm:block" />
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap transition shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-white/15 text-white border border-white/30'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isSearchingApi && totalResultsCount === 0 && (
        <SearchResultsSkeleton
          isDropdown={false}
          count={12}
          message={`Searching for "${searchTerm}"...`}
        />
      )}

      {/* Empty State */}
      {totalResultsCount === 0 && !isSearchingApi && (
        <div className="text-center py-14 px-4 rounded-2xl bg-[#111116] border border-white/[0.08] space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-white/[0.07] flex items-center justify-center text-white/60">
            <Search className="w-5 h-5" />
          </div>
          <h4 className="text-base font-semibold text-white">No exact matches found</h4>
          <p className="text-xs sm:text-sm text-white/55 max-w-sm mx-auto">
            Try a different spelling or reset your genre and type filters.
          </p>
        </div>
      )}

      {/* Featured Catalog Matches */}
      {filteredCatalog.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white/55">
            Featured Catalog ({filteredCatalog.length})
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
            {filteredCatalog.map((movie) => {
              const isSeries = Boolean(movie.isTv || movie.type === 'tv_series' || movie.type === 'tv');
              return (
                <div
                  key={movie.id}
                  onClick={() => onSelectMovie(movie)}
                  className="group rounded-xl overflow-hidden bg-[#121217] border border-white/[0.08] hover:border-white/30 transition cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[2/3] w-full bg-zinc-900 overflow-hidden">
                    <img
                      src={resolvePoster(movie.thumbnail) || resolvePoster(movie.backdrop) || FALLBACK_POSTER}
                      alt={movie.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_POSTER;
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
                    <span className="absolute top-2 left-2 bg-black/75 px-1.5 py-0.5 rounded text-[10px] font-semibold text-amber-300">
                      ★ {typeof movie.userRating === 'number' ? movie.userRating.toFixed(1) : '8.0'}
                    </span>
                  </div>

                  <div className="p-2.5 flex flex-col justify-between flex-1 gap-2">
                    <div>
                      <h4 className="font-semibold text-white text-xs sm:text-sm truncate">
                        {movie.title}
                      </h4>
                      <p className="text-[11px] text-white/50 mt-0.5 truncate">
                        {movie.year || 2024} · {isSeries ? 'Series' : 'Movie'}
                      </p>
                    </div>

                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlay(movie);
                        }}
                        className="flex-1 h-8 flex items-center justify-center gap-1 bg-white hover:bg-zinc-200 text-black rounded-lg text-xs font-semibold transition active:scale-95"
                      >
                        <Play className="w-3 h-3 fill-black" />
                        <span>Play</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectMovie(movie);
                        }}
                        className="w-8 h-8 flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] text-white/85 rounded-lg transition"
                        aria-label={`Details for ${movie.title}`}
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Global Database Matches */}
      {filteredApiResults.length > 0 && (
        <section className="space-y-3 pt-2 border-t border-white/[0.08]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white/55">
            Global Database ({filteredApiResults.length})
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
            {filteredApiResults.map((item) => {
              const title = item.name || item.title || 'Untitled';
              const isTv = item.type === 'tv_series' || item.type === 'tv' || (item as any).is_tv;
              const posterRaw =
                item.poster_path ||
                item.imageUrl ||
                item.image_url ||
                (item as any).thumbnail ||
                item.backdropUrl ||
                (item as any).backdrop;
              const cleanPoster = resolvePoster(posterRaw) || FALLBACK_POSTER;

              return (
                <div
                  key={`api-${item.id}`}
                  onClick={() => handleSelectApiItem(item)}
                  className="group rounded-xl overflow-hidden bg-[#121217] border border-white/[0.08] hover:border-white/30 transition cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[2/3] w-full bg-zinc-900 overflow-hidden">
                    <img
                      src={cleanPoster}
                      alt={title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_POSTER;
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
                    {item.voteAverage ? (
                      <span className="absolute top-2 left-2 bg-black/75 px-1.5 py-0.5 rounded text-[10px] font-semibold text-amber-300">
                        ★ {item.voteAverage.toFixed(1)}
                      </span>
                    ) : null}
                  </div>

                  <div className="p-2.5 flex flex-col justify-between flex-1 gap-2">
                    <div>
                      <h4 className="font-semibold text-white text-xs sm:text-sm truncate" title={title}>
                        {title}
                      </h4>
                      <p className="text-[11px] text-white/50 mt-0.5 truncate">
                        {item.year || 'HD'} · {isTv ? 'Series' : 'Movie'}
                      </p>
                    </div>

                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayApiItem(item);
                        }}
                        className="flex-1 h-8 flex items-center justify-center gap-1 bg-white hover:bg-zinc-200 text-black rounded-lg text-xs font-semibold transition active:scale-95"
                      >
                        <Play className="w-3 h-3 fill-black" />
                        <span>Play</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectApiItem(item);
                        }}
                        className="w-8 h-8 flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] text-white/85 rounded-lg transition"
                        aria-label={`Details for ${title}`}
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const m = convertSearchResultToMovie(item);
                          setReportingMovie({ ...m, isTv: Boolean(isTv) });
                        }}
                        className="w-8 h-8 flex items-center justify-center bg-white/[0.06] hover:bg-white/[0.14] text-white/60 hover:text-white rounded-lg transition"
                        title="Report stream issue"
                        aria-label="Report stream issue"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {reportingMovie && (
        <ReportIssueModal
          isOpen={!!reportingMovie}
          movie={reportingMovie}
          onClose={() => setReportingMovie(null)}
          onFixApplied={() => {}}
          onPlayFixed={(fixedMovie) => {
            setReportingMovie(null);
            onPlay(fixedMovie);
          }}
        />
      )}
    </div>
  );
};

export default SearchBoxResults;
