import React, { useRef, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Play, Bookmark, RefreshCw, Check } from 'lucide-react';
import { Movie } from '../types.ts';
import { toggleSaveMovie, getSavedMovieIdSet } from '../services/userLibraryService.ts';
import { MovieRowSkeleton, MovieCardSkeleton } from './SkeletonLoaders.tsx';

export { MovieRowSkeleton, MovieCardSkeleton };

interface MovieRowProps {
  title: string;
  movies: Movie[];
  onMovieClick: (movie: Movie) => void;
  onPlay: (movie: Movie) => void;
  isTop10?: boolean;
  sourceUrl?: string;
  isLoading?: boolean;
  onSync?: () => Promise<void> | void;
  isSyncing?: boolean;
  rowId?: string;
}

const MovieRow: React.FC<MovieRowProps> = ({
  title,
  movies,
  onMovieClick,
  isTop10,
  isLoading = false,
  onSync,
  isSyncing = false,
  rowId
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [syncedNotice, setSyncedNotice] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const updateSets = () => {
      const allSaved = getSavedMovieIdSet();
      setSavedIds(new Set(movies.map((m) => m.id).filter((id) => allSaved.has(id))));
    };
    updateSets();
    window.addEventListener('gemini_saved_movies_updated', updateSets);
    return () => window.removeEventListener('gemini_saved_movies_updated', updateSets);
  }, [movies]);

  const handleToggleSave = (e: React.MouseEvent, movie: Movie) => {
    e.stopPropagation();
    toggleSaveMovie(movie);
  };

  const scroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollAmount = clientWidth * 0.8;
      const scrollTo = direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount;
      rowRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
    }
  };

  if (isLoading || movies.length === 0) {
    if (isLoading) {
      return <MovieRowSkeleton title={title} isTop10={isTop10} />;
    }
    return null;
  }

  const computedId = rowId || `row-${title.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <section id={computedId} className="space-y-3 sm:space-y-3.5 mb-8 sm:mb-11 group/row scroll-mt-24">
      {/* Clean Title-Case Section Heading */}
      <div className="flex items-center justify-between px-4 sm:px-8 md:px-12 lg:px-14">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white/95 truncate">
            {title}
          </h2>

          {onSync && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={async (e) => {
                e.stopPropagation();
                if (isSyncing) return;
                try {
                  await onSync();
                  setSyncedNotice(true);
                  setTimeout(() => setSyncedNotice(false), 2200);
                } catch {
                  // ignore
                }
              }}
              className="p-1.5 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition"
              title={`Refresh ${title}`}
              aria-label={`Refresh ${title}`}
            >
              {syncedNotice ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-white' : ''}`} />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Poster Rail */}
      <div className="group relative flex items-center">
        <button
          type="button"
          onClick={() => scroll('left')}
          className="hidden md:flex absolute left-0 z-30 h-full px-3 bg-gradient-to-r from-[#08080a] via-[#08080a]/75 to-transparent items-center justify-center opacity-0 group-hover:opacity-100 transition duration-200 text-white/85 hover:text-white"
          aria-label={`Scroll ${title} left`}
        >
          <ChevronLeft className="w-7 h-7" />
        </button>

        <div
          ref={rowRef}
          className="row-container flex items-start gap-3.5 sm:gap-4 md:gap-5 overflow-x-auto px-4 sm:px-8 md:px-12 lg:px-14 scroll-smooth py-1 no-scrollbar scroll-snap-x-mandatory"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {movies.map((movie, idx) => {
            const saved = savedIds.has(movie.id);
            const rankNum = movie.rank || idx + 1;

            return (
              <div
                key={movie.id}
                onClick={() => onMovieClick(movie)}
                className="relative flex-none w-[138px] sm:w-[168px] md:w-[188px] lg:w-[202px] cursor-pointer scroll-snap-align-start group/card"
              >
                {/* Clean Rounded 2:3 Poster Frame with Single Top-Right Bookmark Button */}
                <div className="relative rounded-2xl overflow-hidden aspect-[2/3] bg-[#141418] ring-1 ring-white/10 group-hover/card:ring-white/30 transition-all duration-300 group-hover/card:-translate-y-1 shadow-[0_12px_30px_rgba(0,0,0,0.65)]">
                  <img
                    src={
                      movie.thumbnail ||
                      movie.poster ||
                      movie.backdrop ||
                      'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1080&auto=format&fit=crop'
                    }
                    alt={movie.title}
                    className="w-full h-full object-cover object-center group-hover/card:scale-[1.03] group-hover/card:brightness-90 transition-all duration-300 pointer-events-none"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (movie.backdrop && target.src !== movie.backdrop) {
                        target.src = movie.backdrop;
                      } else if (movie.poster && target.src !== movie.poster) {
                        target.src = movie.poster;
                      } else {
                        target.src =
                          'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1080&auto=format&fit=crop';
                      }
                    }}
                  />

                  {/* Subtle Bottom Edge Shadow for Depth */}
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent pointer-events-none" />

                  {/* Signature Top-Right Translucent Bookmark Button (Always Cleanly Visible) */}
                  <button
                    type="button"
                    onClick={(e) => handleToggleSave(e, movie)}
                    className={`absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-lg backdrop-blur-md border flex items-center justify-center transition-all active:scale-90 ${
                      saved
                        ? 'bg-white text-black border-white shadow-md'
                        : 'bg-black/55 hover:bg-black/80 border-white/15 text-white/95'
                    }`}
                    aria-label={saved ? `Remove ${movie.title} from watchlist` : `Save ${movie.title} to watchlist`}
                    title={saved ? 'Saved to Watchlist' : 'Save to Watchlist'}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                  </button>

                  {/* Quiet Centered White Play Icon on Desktop Hover */}
                  <div className="hidden sm:flex absolute inset-0 items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 pointer-events-none">
                    <span className="w-11 h-11 rounded-full bg-white/95 text-black flex items-center justify-center shadow-2xl">
                      <Play className="w-4 h-4 fill-black ml-0.5" />
                    </span>
                  </div>
                </div>

                {/* Minimal Clean Caption Below Poster */}
                <div className="mt-2 flex items-baseline gap-1.5 px-0.5">
                  {isTop10 && (
                    <span className="text-xs font-bold text-white/45 tabular-nums shrink-0">
                      {rankNum}.
                    </span>
                  )}
                  <p className="text-xs sm:text-[13px] font-medium text-white/85 group-hover/card:text-white truncate transition-colors">
                    {movie.title}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scroll('right')}
          className="hidden md:flex absolute right-0 z-30 h-full px-3 bg-gradient-to-l from-[#08080a] via-[#08080a]/75 to-transparent items-center justify-center opacity-0 group-hover:opacity-100 transition duration-200 text-white/85 hover:text-white"
          aria-label={`Scroll ${title} right`}
        >
          <ChevronRight className="w-7 h-7" />
        </button>
      </div>

      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .scroll-snap-x-mandatory {
          scroll-snap-type: x mandatory;
        }
        .scroll-snap-align-start {
          scroll-snap-align: start;
        }
      `}</style>
    </section>
  );
};

export default React.memo(MovieRow);