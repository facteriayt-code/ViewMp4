import React, { useState, useEffect, useRef } from 'react';
import { Play, Info, ChevronLeft, ChevronRight, Bookmark } from 'lucide-react';
import { Movie } from '../types.ts';
import { isMovieSaved, toggleSaveMovie } from '../services/userLibraryService.ts';

interface HeroProps {
  movie: Movie;
  featuredMovies?: Movie[];
  onInfoClick: (movie: Movie) => void;
  onPlay: (movie: Movie) => void;
}

const formatHeroGenres = (genre?: string): string => {
  if (!genre) return 'Featured';
  const parts = genre
    .split(/[,/|•·]+/)
    .map((g) => g.trim())
    .filter(Boolean)
    .slice(0, 2);
  return parts.length > 0 ? parts.join(' · ') : 'Featured';
};

const Hero: React.FC<HeroProps> = ({ movie, featuredMovies, onInfoClick, onPlay }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const playlist =
    featuredMovies && featuredMovies.length > 0 ? featuredMovies.slice(0, 5) : [movie];
  const activeMovie = playlist[currentIndex] || movie;
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    setIsSaved(isMovieSaved(activeMovie.id));
    const handleSaved = () => setIsSaved(isMovieSaved(activeMovie.id));
    window.addEventListener('gemini_saved_movies_updated', handleSaved);
    return () => window.removeEventListener('gemini_saved_movies_updated', handleSaved);
  }, [activeMovie.id]);

  // Auto-advance spotlight every 9 seconds & prefetch next backdrop
  useEffect(() => {
    if (playlist.length <= 1) return;
    const nextIdx = (currentIndex + 1) % playlist.length;
    const nextItem = playlist[nextIdx];
    if (nextItem && (nextItem.backdrop || nextItem.thumbnail)) {
      const preloadImg = new Image();
      preloadImg.src = nextItem.backdrop || nextItem.thumbnail;
    }

    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % playlist.length);
    }, 9000);
    return () => clearInterval(timer);
  }, [playlist, currentIndex]);

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % playlist.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || playlist.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) handleNext();
      else handlePrev();
    }
  };

  const isSeries = activeMovie.isTv || /tv|series/i.test(activeMovie.genre || '');
  const ratingText =
    typeof activeMovie.userRating === 'number' && activeMovie.userRating > 0
      ? activeMovie.userRating.toFixed(1)
      : '8.4';
  const genreLine = formatHeroGenres(activeMovie.genre);

  return (
    <section
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="group/hero relative w-full h-[68vh] sm:h-[74vh] lg:h-[78vh] min-h-[500px] sm:min-h-[560px] max-h-[780px] overflow-hidden bg-[#08080a] select-none"
    >
      {/* Full-bleed Backdrop Artwork */}
      {activeMovie.backdrop || activeMovie.thumbnail || activeMovie.poster ? (
        <img
          key={`hero-bg-${activeMovie.id}`}
          src={activeMovie.backdrop || activeMovie.thumbnail || activeMovie.poster}
          alt={activeMovie.title}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className={`w-full h-full object-cover ${
            activeMovie.id === 'ramayana-2026'
              ? 'object-[center_18%] sm:object-[center_20%]'
              : 'object-center sm:object-[center_22%]'
          } brightness-[0.68] transition-opacity duration-500 animate-in fade-in`}
          onError={(e) => {
            const fallback = activeMovie.thumbnail || activeMovie.poster;
            if (fallback && e.currentTarget.src !== fallback) {
              e.currentTarget.src = fallback;
            }
          }}
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-b from-zinc-900 to-[#08080a]" />
      )}

      {/* Clean Pure Black Vertical & Radial Scrims (Zero Neon Glows) */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#08080a]/80 via-[#08080a]/20 to-[#08080a] pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#08080a] via-[#08080a]/85 to-transparent pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,#08080a_100%)] opacity-65 pointer-events-none" />

      {/* Subtle Desktop Slide Controls (Visible only on hover) */}
      {playlist.length > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            className="hidden md:flex absolute left-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 text-white/75 hover:text-white items-center justify-center opacity-0 group-hover/hero:opacity-100 transition-all backdrop-blur-md"
            aria-label="Previous featured title"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="hidden md:flex absolute right-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 text-white/75 hover:text-white items-center justify-center opacity-0 group-hover/hero:opacity-100 transition-all backdrop-blur-md"
            aria-label="Next featured title"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Centered Spotlight Content Block */}
      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center text-center px-5 sm:px-8 pb-8 sm:pb-12">
        {/* Expressive Editorial Title */}
        <h1
          onClick={() => onInfoClick(activeMovie)}
          className="font-display text-4xl sm:text-6xl md:text-[68px] font-bold tracking-tight text-white/95 leading-[1.03] drop-shadow-[0_12px_32px_rgba(0,0,0,0.95)] max-w-3xl text-balance cursor-pointer hover:text-white transition-colors"
        >
          {activeMovie.title}
        </h1>

        {/* Clean Unboxed Metadata Line + Single Bordered Type Tag */}
        <div className="mt-3.5 sm:mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-sm sm:text-[15px] text-white/85 font-medium">
          <span className="inline-flex items-center gap-1 font-semibold text-white">
            <span aria-hidden="true" className="text-white text-sm">
              ★
            </span>
            <span>{ratingText}</span>
          </span>

          <span aria-hidden="true" className="text-white/35">
            •
          </span>

          <span>{activeMovie.year || '2026'}</span>

          <span aria-hidden="true" className="text-white/35">
            •
          </span>

          <span className="text-white/85">{genreLine}</span>

          <span className="ml-1 px-2.5 py-0.5 rounded-md border border-white/40 text-xs font-semibold text-white tracking-wide">
            {isSeries ? 'Series' : 'Movie'}
          </span>
        </div>

        {/* Exact 3-Button Centered Action Row: [Bookmark] [▶ Play] [Info] */}
        <div className="mt-5 sm:mt-6 w-full max-w-[380px] sm:max-w-[430px] flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => toggleSaveMovie(activeMovie)}
            className={`w-[54px] h-[54px] sm:w-[58px] sm:h-[58px] rounded-2xl border backdrop-blur-md flex items-center justify-center transition-all active:scale-95 shrink-0 ${
              isSaved
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/15 text-white'
            }`}
            aria-label={isSaved ? 'Remove from watchlist' : 'Save to watchlist'}
            title={isSaved ? 'Saved to Watchlist' : 'Add to Watchlist'}
          >
            <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onPlay(activeMovie)}
            className="flex-1 h-[54px] sm:h-[58px] rounded-2xl bg-white hover:bg-zinc-100 text-black font-semibold text-base sm:text-[17px] flex items-center justify-center gap-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.65)] active:scale-[0.98] transition-all"
          >
            <Play className="w-4.5 h-4.5 fill-black text-black" />
            <span>Play</span>
          </button>

          <button
            type="button"
            onClick={() => onInfoClick(activeMovie)}
            className="w-[54px] h-[54px] sm:w-[58px] sm:h-[58px] rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 backdrop-blur-md text-white flex items-center justify-center transition-all active:scale-95 shrink-0"
            aria-label="View details"
            title="More Info"
          >
            <Info className="w-5 h-5" />
          </button>
        </div>

        {/* Minimal Horizontal Dash Pagination Indicator */}
        {playlist.length > 1 && (
          <div className="mt-6 flex items-center justify-center gap-2" role="tablist" aria-label="Featured titles">
            {playlist.map((item, idx) => {
              const active = idx === currentIndex;
              return (
                <button
                  key={item.id || idx}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Show ${item.title}`}
                  onClick={() => setCurrentIndex(idx)}
                  className="py-2 focus:outline-none group"
                >
                  <span
                    className={`block h-[3px] w-7 sm:w-9 rounded-full transition-all duration-300 ${
                      active ? 'bg-white' : 'bg-white/25 group-hover:bg-white/45'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default Hero;
