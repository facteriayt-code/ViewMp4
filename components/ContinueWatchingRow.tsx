import React, { useRef, useState } from 'react';
import { Play, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Movie, ContinueWatchingItem } from '../types.ts';

interface ContinueWatchingRowProps {
  userName?: string;
  items: ContinueWatchingItem[];
  onPlay: (movie: Movie, season?: number, episode?: number) => void;
  onSelectMovie: (movie: Movie) => void;
  onRemove: (movieId: string) => void;
}

export const ContinueWatchingRow: React.FC<ContinueWatchingRowProps> = ({
  items,
  onPlay,
  onSelectMovie,
  onRemove
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(true);

  if (!items || items.length === 0) return null;

  const handleScroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollAmount = clientWidth * 0.75;
      const target = direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount;
      rowRef.current.scrollTo({ left: target, behavior: 'smooth' });
    }
  };

  const onScroll = () => {
    if (rowRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
      setShowLeftArrow(scrollLeft > 20);
      setShowRightArrow(scrollLeft + clientWidth < scrollWidth - 20);
    }
  };

  return (
    <section className="relative px-4 sm:px-8 md:px-12 lg:px-14 mb-8 sm:mb-11 group">
      <div className="flex items-center justify-between mb-3.5">
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white/95">
          Continue Watching
        </h2>
      </div>

      {showLeftArrow && (
        <button
          type="button"
          onClick={() => handleScroll('left')}
          className="hidden md:flex absolute left-4 top-[56%] -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/80 hover:bg-white hover:text-black text-white items-center justify-center border border-white/15 transition"
          aria-label="Scroll left"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}

      {showRightArrow && items.length > 3 && (
        <button
          type="button"
          onClick={() => handleScroll('right')}
          className="hidden md:flex absolute right-4 top-[56%] -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/80 hover:bg-white hover:text-black text-white items-center justify-center border border-white/15 transition"
          aria-label="Scroll right"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}

      <div
        ref={rowRef}
        onScroll={onScroll}
        className="flex gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar py-1 scroll-smooth"
      >
        {items.map((item) => {
          const { movie, progress, season, episode } = item;
          const isSeries = movie.isTv || !!season;

          return (
            <div
              key={movie.id}
              onClick={() => onPlay(movie, season, episode)}
              className="relative shrink-0 w-56 sm:w-64 md:w-72 rounded-2xl overflow-hidden bg-[#121216] ring-1 ring-white/10 hover:ring-white/25 transition-all duration-300 group/card cursor-pointer flex flex-col"
            >
              <div className="relative aspect-video w-full bg-zinc-950 overflow-hidden">
                <img
                  src={
                    movie.backdrop ||
                    movie.thumbnail ||
                    movie.poster ||
                    'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1080&auto=format&fit=crop'
                  }
                  alt={movie.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(movie.id);
                  }}
                  className="absolute top-2 right-2 z-20 w-7 h-7 rounded-lg bg-black/60 hover:bg-black/90 text-white/75 hover:text-white border border-white/15 flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition"
                  title="Remove from Continue Watching"
                  aria-label={`Remove ${movie.title} from continue watching`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>

                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity z-10">
                  <span className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-2xl">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                </div>

                {isSeries && season && episode && (
                  <span className="absolute top-2 left-2 z-10 bg-black/70 backdrop-blur-md border border-white/15 text-white text-[10px] font-semibold px-2 py-0.5 rounded-md">
                    S{season} E{episode}
                  </span>
                )}

                <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                  <div
                    className="h-full bg-white transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(8, progress))}%` }}
                  />
                </div>
              </div>

              <div className="px-3 py-2.5 flex items-center justify-between gap-2 bg-[#121216]">
                <div className="truncate flex-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-white/95 truncate">
                    {movie.title}
                  </h3>
                  <p className="text-[11px] text-white/45 mt-0.5 truncate">
                    {progress}% watched {movie.year ? `· ${movie.year}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectMovie(movie);
                  }}
                  className="text-[11px] font-medium text-white/60 hover:text-white px-2 py-1 rounded-lg hover:bg-white/10 transition shrink-0"
                >
                  Details
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
