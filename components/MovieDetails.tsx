import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, Play, Share2, Check, ArrowLeft, Star, Bookmark, Volume2, VolumeX,
  AlertTriangle, ExternalLink, Sparkles, Film, Clock, Tv, ChevronLeft, ChevronRight,
  Heart, ThumbsUp, Download, HardDrive, CheckCircle2, ListPlus, Users,
  Eye, EyeOff, Loader2, Trash2, MessageSquare
} from 'lucide-react';
import { Movie, TitleReview, User } from '../types.ts';
import { isTvOrSeries, getStreamRipUrl, getMovieTmdbId, getMovieImdbId, isIndianContent } from '../services/streamService.ts';
import {
  matchMovieInDirectory,
  matchMovieInGhuri,
  DirectoryMatchResponse,
  GhuriMatchResponse,
  isVerifiedFsPlusUrl,
  DirectStreamQuality,
  DIRECT_QUALITY_OPTIONS,
  getGhuriStreamUrl,
  getDirectoryDownloadUrl,
  buildDownloadTitle
} from '../services/movieDirectoryService.ts';
import { fetchTmdbFullMovieDetails, TmdbFullMovieDetails, fetchSeasonEpisodes, TvEpisode, getUniqueEpisodeThumbnail } from '../services/watchmodeService.ts';
import { ReportIssueModal } from './ReportIssueModal.tsx';
import { isMovieSaved, isMovieLiked, toggleSaveMovie, toggleLikeMovie } from '../services/userLibraryService.ts';
import {
  isEpisodeWatched,
  toggleEpisodeWatched,
  markSeasonWatched,
  getSeasonWatchedCount,
  getNextUnwatchedEpisode,
  subscribeToEpisodeTracker
} from '../services/episodeTrackerService.ts';
import { subscribeTitleReviews, submitTitleReview, deleteTitleReview } from '../services/titleReviewService.ts';
import { auth } from '../firebase.ts';

interface MovieDetailsProps {
  movie: Movie;
  allMovies: Movie[];
  user: User | null;
  onClose: () => void;
  onPlay: (movie: Movie) => void;
  onMovieSelect: (movie: Movie) => void;
  onEdit: (movie: Movie) => void;
  onAddToPlaylist?: (movie: Movie) => void;
  onStartWatchParty?: (movie: Movie, season?: number, episode?: number) => void;
  onOpenPerson?: (personId: number, name?: string, roleHint?: string) => void;
  onOpenFranchise?: (collectionId: number, name?: string) => void;
}

export const MovieDetails: React.FC<MovieDetailsProps> = ({ 
  movie, 
  allMovies, 
  user, 
  onClose, 
  onPlay, 
  onMovieSelect, 
  onEdit: _onEdit,
  onAddToPlaylist,
  onStartWatchParty,
  onOpenPerson,
  onOpenFranchise
}) => {
  const [copied, setCopied] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [details, setDetails] = useState<TmdbFullMovieDetails | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isPlayingTrailer, setIsPlayingTrailer] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  const isTv = isTvOrSeries(movie) || !!movie.isTv;
  const [selectedSeason, setSelectedSeason] = useState<number>(movie.initialSeason || 1);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(movie.initialEpisode || 1);
  const [directMatch, setDirectMatch] = useState<DirectoryMatchResponse | null>(null);
  const [ghuriMatch, setGhuriMatch] = useState<GhuriMatchResponse | null>(null);

  const castScrollRef = useRef<HTMLDivElement>(null);
  const recsScrollRef = useRef<HTMLDivElement>(null);

  const [isLiked, setIsLiked] = useState(false);
  const [trackerTick, setTrackerTick] = useState(0);

  // Direct Download quality menu state (Hero + Per-Episode)
  const [showHeroDownloadMenu, setShowHeroDownloadMenu] = useState(false);
  const [openEpisodeDownload, setOpenEpisodeDownload] = useState<number | null>(null);
  const [episodeDownloadCache, setEpisodeDownloadCache] = useState<
    Record<
      string,
      {
        loading: boolean;
        ghuri?: GhuriMatchResponse | null;
        direct?: DirectoryMatchResponse | null;
      }
    >
  >({});

  // Community Mini-Reviews & Spoiler Blur state
  const [reviews, setReviews] = useState<TitleReview[]>([]);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState<string>('');
  const [reviewHasSpoiler, setReviewHasSpoiler] = useState<boolean>(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});

  useEffect(() => {
    return subscribeToEpisodeTracker(() => setTrackerTick((t) => t + 1));
  }, []);

  useEffect(() => {
    setReviews([]);
    setRevealedSpoilers({});
    setReviewError(null);
    return subscribeTitleReviews(movie.id, setReviews);
  }, [movie.id]);

  useEffect(() => {
    setShowHeroDownloadMenu(false);
    setOpenEpisodeDownload(null);
    setEpisodeDownloadCache({});
  }, [movie.id, selectedSeason]);

  // Check watchlist and like storage
  useEffect(() => {
    setIsBookmarked(isMovieSaved(movie.id));
    setIsLiked(isMovieLiked(movie.id));

    const handleSaved = () => setIsBookmarked(isMovieSaved(movie.id));
    const handleLiked = () => setIsLiked(isMovieLiked(movie.id));
    window.addEventListener('gemini_saved_movies_updated', handleSaved);
    window.addEventListener('gemini_liked_movies_updated', handleLiked);
    return () => {
      window.removeEventListener('gemini_saved_movies_updated', handleSaved);
      window.removeEventListener('gemini_liked_movies_updated', handleLiked);
    };
  }, [movie.id]);

  const toggleBookmark = () => {
    const newState = toggleSaveMovie(movie);
    setIsBookmarked(newState);
  };

  const handleToggleLike = () => {
    const newState = toggleLikeMovie(movie);
    setIsLiked(newState);
  };

  // Body scroll lock while modal is open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Reset and fetch full TMDb details on movie change
  useEffect(() => {
    const modal = document.querySelector('.bingr-movie-page');
    if (modal) {
      modal.scrollTop = 0;
    }

    setSelectedSeason(movie.initialSeason || 1);
    setSelectedEpisode(movie.initialEpisode || 1);
    setIsPlayingTrailer(false);

    let isMounted = true;
    setIsLoadingDetails(true);

    fetchTmdbFullMovieDetails(movie)
      .then((data) => {
        if (isMounted) {
          setDetails(data);
          setIsLoadingDetails(false);
        }
      })
      .catch(() => {
        if (isMounted) setIsLoadingDetails(false);
      });

    return () => {
      isMounted = false;
    };
  }, [movie.id]);

  // Pre-warm Ghuri Hindi/HD Direct (#1) and Plus Direct HD (#2) in parallel so Watch Now launches instantaneously
  useEffect(() => {
    let cancelled = false;
    setDirectMatch(null);
    setGhuriMatch(null);
    const commonParams = {
      title: movie.title,
      year: movie.year,
      tmdbId: getMovieTmdbId(movie),
      imdbId: getMovieImdbId(movie),
      isTv,
      isIndian: isIndianContent(movie),
      season: selectedSeason,
      episode: selectedEpisode,
    };

    matchMovieInGhuri(commonParams)
      .then((res) => {
        if (!cancelled && res?.found && res.streamUrl) {
          setGhuriMatch(res);
        }
      })
      .catch(() => {});

    matchMovieInDirectory(commonParams)
      .then((res) => {
        if (!cancelled && res?.found && isVerifiedFsPlusUrl(res.video?.directUrl)) {
          setDirectMatch(res);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [movie.id, movie.title, movie.year, isTv, selectedSeason, selectedEpisode]);

  // Recommendations: TMDb recommendations first, followed by catalog items
  const recommendations = useMemo(() => {
    if (details?.recommendations && details.recommendations.length > 0) {
      return details.recommendations;
    }
    return allMovies
      .filter(m => m.id !== movie.id)
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 12);
  }, [details?.recommendations, allMovies, movie.id]);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}?v=${movie.id}&autoplay=true`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  const handlePlayAction = (seasonNum?: number, episodeNum?: number) => {
    const finalSeason = seasonNum ?? selectedSeason;
    const finalEpisode = episodeNum ?? selectedEpisode;
    onPlay({
      ...movie,
      initialSeason: finalSeason,
      initialEpisode: finalEpisode,
      isTv
    });
  };

  const getHeroDownloadHref = (quality: DirectStreamQuality): string | null => {
    const filename = buildDownloadTitle(movie.title, {
      year: movie.year,
      isTv,
      season: selectedSeason,
      episode: selectedEpisode,
    });
    if (ghuriMatch?.found && ghuriMatch.videoPath) {
      return getGhuriStreamUrl(ghuriMatch.videoPath, {
        download: true,
        quality,
        filename,
      });
    }
    if (directMatch?.found && directMatch.video?.href) {
      return getDirectoryDownloadUrl(directMatch.video.href, {
        quality,
        filename,
      });
    }
    return null;
  };

  const handleToggleEpisodeDownload = async (epNumber: number) => {
    if (openEpisodeDownload === epNumber) {
      setOpenEpisodeDownload(null);
      return;
    }
    setOpenEpisodeDownload(epNumber);
    const cacheKey = `S${selectedSeason}E${epNumber}`;
    if (episodeDownloadCache[cacheKey]) return;

    setEpisodeDownloadCache((prev) => ({
      ...prev,
      [cacheKey]: { loading: true },
    }));

    const params = {
      title: movie.title,
      year: movie.year,
      tmdbId: getMovieTmdbId(movie),
      imdbId: getMovieImdbId(movie),
      isTv: true,
      isIndian: isIndianContent(movie),
      season: selectedSeason,
      episode: epNumber,
    };

    const [ghuriRes, dirRes] = await Promise.all([
      matchMovieInGhuri(params).catch(() => null),
      matchMovieInDirectory(params).catch(() => null),
    ]);

    setEpisodeDownloadCache((prev) => ({
      ...prev,
      [cacheKey]: {
        loading: false,
        ghuri: ghuriRes?.found && ghuriRes.videoPath ? ghuriRes : null,
        direct: dirRes?.found && dirRes.video?.href ? dirRes : null,
      },
    }));
  };

  const getEpisodeDownloadHref = (epNumber: number, quality: DirectStreamQuality): string | null => {
    const entry = episodeDownloadCache[`S${selectedSeason}E${epNumber}`];
    if (!entry) return null;
    const filename = buildDownloadTitle(movie.title, {
      year: movie.year,
      isTv: true,
      season: selectedSeason,
      episode: epNumber,
    });
    if (entry.ghuri?.videoPath) {
      return getGhuriStreamUrl(entry.ghuri.videoPath, {
        download: true,
        quality,
        filename,
      });
    }
    if (entry.direct?.video?.href) {
      return getDirectoryDownloadUrl(entry.direct.video.href, {
        quality,
        filename,
      });
    }
    return null;
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewText.trim() || isSubmittingReview) return;
    setIsSubmittingReview(true);
    setReviewError(null);
    try {
      await submitTitleReview(
        movie,
        { rating: reviewRating, text: reviewText, hasSpoiler: reviewHasSpoiler },
        user
      );
      setReviewText('');
      setReviewHasSpoiler(false);
    } catch (err: any) {
      setReviewError(err?.message || 'Could not post review right now.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const averageCommunityRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 0), 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  const scrollCast = (dir: 'left' | 'right') => {
    if (castScrollRef.current) {
      const offset = castScrollRef.current.clientWidth * 0.75;
      castScrollRef.current.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
    }
  };

  const scrollRecs = (dir: 'left' | 'right') => {
    if (recsScrollRef.current) {
      const offset = recsScrollRef.current.clientWidth * 0.75;
      recsScrollRef.current.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
    }
  };

  // Formatted metadata
  const ratingValue = details?.certification ? details.certification : (movie.rating || 'PG-13');
  const userRating = typeof movie.userRating === 'number' && movie.userRating > 0 ? movie.userRating.toFixed(1) : '8.4';
  const runtimeDisplay = details?.runtimeFormatted || '2h 12m';
  const releaseYear = movie.year || (details?.releaseDate ? new Date(details.releaseDate).getFullYear() : '2024');

  // Genres formatted with pipe divider
  const genresList = movie.genre 
    ? movie.genre.split(/[,/|]/).map(g => g.trim()).filter(Boolean)
    : ['Action', 'Adventure', 'Sci-Fi'];

  // TV episodes for series with unique, authentic stills for each episode
  const seasonsCount = details?.seasons?.length || (isTv ? 3 : 1);
  const [seasonEpisodes, setSeasonEpisodes] = useState<TvEpisode[]>(() => {
    if (!isTv) return [];
    return Array.from({ length: 8 }, (_, i) => ({
      number: i + 1,
      title: `Episode ${i + 1}`,
      duration: `${45 + (i * 3) % 15}m`,
      overview: `A high-stakes development unfolds as secrets come to light in chapter ${i + 1} of season ${selectedSeason}.`,
      thumbnail: getUniqueEpisodeThumbnail(movie.title, selectedSeason, i + 1)
    }));
  });

  // Fetch verified TMDb season episodes with unique stills
  useEffect(() => {
    if (!isTv) return;
    let isCurrent = true;
    fetchSeasonEpisodes(movie, selectedSeason).then(episodes => {
      if (isCurrent && episodes.length > 0) {
        setSeasonEpisodes(episodes);
      }
    });
    return () => { isCurrent = false; };
  }, [isTv, movie.id, selectedSeason]);

  const currentSeasonEpisodes = seasonEpisodes.length > 0 ? seasonEpisodes : Array.from({ length: 8 }, (_, i) => ({
    number: i + 1,
    title: `Episode ${i + 1}`,
    duration: '48m',
    overview: `A high-stakes development unfolds as secrets come to light in chapter ${i + 1} of season ${selectedSeason}.`,
    thumbnail: getUniqueEpisodeThumbnail(movie.title, selectedSeason, i + 1)
  }));

  return (
    <div className="fixed inset-0 z-[100] bg-black text-white font-sans overflow-y-auto bingr-movie-page selection:bg-white/30 animate-movie-entrance">
      
      {/* ── 1. Sticky Transparent Glass Header (Bingr Style) ── */}
      <header className="sticky top-0 z-50 w-full bg-black/80 backdrop-blur-xl border-b border-white/[0.08] px-4 md:px-12 py-3 flex items-center justify-between shadow-2xl">
        <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
          <button 
            type="button"
            onClick={onClose}
            className="flex items-center space-x-1.5 px-3 sm:px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition active:scale-95 border border-white/15 shrink-0"
            title="Return to Catalog"
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center space-x-2 truncate">
            <span className="font-extrabold text-xs sm:text-sm text-white truncate max-w-[200px] sm:max-w-md">
              {movie.title}
            </span>
            <span className="text-gray-400 text-xs hidden sm:inline">
              ({releaseYear})
            </span>
          </div>
        </div>

        {/* Top-Right Quick Controls */}
        <div className="flex items-center space-x-2 sm:space-x-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handlePlayAction()}
            className="flex items-center space-x-1.5 bg-[#f9f9f9] hover:bg-white text-black px-4 sm:px-5 py-1.5 rounded-full font-black text-xs transition active:scale-95 shadow-[0_0_15px_rgba(255,255,255,0.4)] group"
          >
            <Play className="w-3.5 h-3.5 fill-black group-hover:scale-110 transition-transform" />
            <span>Watch Now</span>
          </button>

          <button
            type="button"
            onClick={toggleBookmark}
            className={`p-2 rounded-full border transition active:scale-95 ${
              isBookmarked ? 'bg-red-600 border-red-500 text-white shadow-md shadow-red-600/30' : 'bg-white/10 border-white/15 text-gray-300 hover:text-white hover:bg-white/20'
            }`}
            title={isBookmarked ? "Saved in Watchlist" : "Save Movie to Watchlist"}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleToggleLike}
            className={`p-2 rounded-full border transition active:scale-95 ${
              isLiked ? 'bg-red-600 border-red-500 text-white shadow-md shadow-red-600/30' : 'bg-white/10 border-white/15 text-gray-300 hover:text-white hover:bg-white/20'
            }`}
            title={isLiked ? "Liked (Saved in Account)" : "Like this title"}
          >
            <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleShare}
            className={`p-2 rounded-full border transition active:scale-95 ${
              copied ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-white/10 border-white/15 text-gray-300 hover:text-white hover:bg-white/20'
            }`}
            title="Share Link"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="p-2 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 transition active:scale-90"
            title="Report or Fix Stream Server"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-red-600 text-gray-300 hover:text-white border border-white/15 transition active:scale-90"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ── 2. Cinematic Hero Backdrop (Exact bingr.one h-[70vh] lg:h-[85vh] min-h-[500px]) ── */}
      <div className="relative w-full h-[70vh] lg:h-[85vh] min-h-[500px] overflow-hidden bg-black">
        {/* Background Video Trailer OR Backdrop Image */}
        {isPlayingTrailer && details?.trailerKey ? (
          <div className="absolute inset-0 w-full h-full pointer-events-auto">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${details.trailerKey}?autoplay=1&mute=${isMuted ? '1' : '0'}&controls=0&loop=1&playlist=${details.trailerKey}&modestbranding=1&rel=0`}
              title="Official Trailer"
              className="w-full h-full object-cover scale-125 pointer-events-none brightness-[0.7]"
              allow="autoplay; encrypted-media"
            />
          </div>
        ) : (
          <img 
            src={movie.backdrop || movie.thumbnail || movie.poster || "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1400&auto=format&fit=crop"} 
            alt={movie.title}
            className="w-full h-full object-cover object-center brightness-[0.65] md:brightness-[0.75] scale-105 transition-all duration-1000"
            onError={(e) => {
              const target = e.currentTarget;
              if (movie.thumbnail && target.src !== movie.thumbnail) {
                target.src = movie.thumbnail;
              }
            }}
          />
        )}

        {/* Multi-layer Cinematic Vignettes (Fade to pure black at bottom) */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/80 md:via-black/50 to-transparent pointer-events-none" />
        <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-black/80 via-black/40 to-transparent pointer-events-none" />

        {/* Left Bottom Content Overlay (Exact bingr.one hero structure) */}
        <div className="absolute inset-0 z-10 flex flex-col justify-end px-4 pb-12 md:pl-[80px] lg:pl-[120px] md:pb-20 pointer-events-none">
          <div className="max-w-2xl pointer-events-auto animate-in slide-in-from-bottom-8 fade-in duration-700">
            
            {/* Title Logo (if available) or Large Cinematic Text */}
            <div className="mb-4">
              {details?.logo ? (
                <img 
                  src={details.logo} 
                  alt={movie.title} 
                  className="max-h-[60px] md:max-h-[110px] w-auto object-contain drop-shadow-2xl mb-4" 
                />
              ) : (
                <h1 className="text-3xl md:text-6xl font-bold tracking-tight drop-shadow-lg text-white">
                  {movie.title}
                </h1>
              )}
            </div>

            {/* Metadata Line (Rating, Year, Certification, Runtime) */}
            <div className="flex items-center flex-wrap gap-2 text-[14px] md:text-[15px] font-medium text-white/90 mb-4">
              <span className="flex items-center text-white font-semibold">
                <Star className="w-3.5 h-3.5 fill-white text-white mr-1.5 mt-[1px]" />
                {userRating}
                <span className="ml-2 mr-0 text-white/40">•</span>
              </span>

              <span>{releaseYear}</span>
              <span className="text-white/40">•</span>

              <span className="px-2 py-0.5 rounded bg-white/10 text-xs font-bold border border-white/15">
                {ratingValue}
              </span>

              <span className="text-white/40">•</span>
              <span>{runtimeDisplay}</span>

              <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 backdrop-blur-md">
                4K Ultra HD
              </span>

              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 backdrop-blur-md hidden sm:inline">
                Dolby Vision
              </span>

              {ghuriMatch?.found ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-500/25 text-amber-300 border border-amber-400/50 backdrop-blur-md inline-flex items-center space-x-1">
                  <HardDrive className="w-3 h-3" />
                  <span>{ghuriMatch.isHindiDub ? 'Ghuri Hindi Dub HD • Zero Ads' : 'Ghuri Direct HD • Zero Ads'}</span>
                </span>
              ) : directMatch?.found ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-500/25 text-emerald-300 border border-emerald-400/50 backdrop-blur-md inline-flex items-center space-x-1">
                  <HardDrive className="w-3 h-3" />
                  <span>Plus Direct HD • Zero Ads</span>
                </span>
              ) : null}
            </div>

            {/* Synopsis Paragraph */}
            <p className="text-[15px] md:text-[16px] text-white/70 leading-relaxed mb-6 line-clamp-3 md:line-clamp-4 font-normal max-w-xl">
              {movie.description}
            </p>

            {/* Genres separated with pipes | */}
            <div className="flex items-center flex-wrap gap-2 text-[14px] md:text-[15px] font-semibold text-white/90 mb-6">
              {genresList.map((g, idx) => (
                <span key={idx} className="flex items-center">
                  {idx > 0 && <span className="mx-2 text-white/30 font-normal">|</span>}
                  <span>{g}</span>
                </span>
              ))}
            </div>

            {/* Action Buttons Row */}
            <div className="flex items-center gap-4 mt-2 md:mt-6">
              {/* Circular Watch Now Button */}
              <button
                type="button"
                onClick={() => handlePlayAction()}
                className="w-12 h-12 md:w-14 md:h-14 shrink-0 rounded-full bg-[#f9f9f9] text-black flex items-center justify-center hover:bg-white transition-all duration-300 active:scale-95 hover:shadow-[0_0_20px_rgba(255,255,255,0.5)] focus:outline-none"
                title={
                  ghuriMatch?.found
                    ? 'Start ad-free Ghuri Hindi/HD stream'
                    : directMatch?.found
                      ? 'Start ad-free Plus Direct HD stream'
                      : 'Start streaming immediately'
                }
              >
                <Play className="translate-x-[2px] w-5 h-5 md:w-6 md:h-6 fill-black" />
              </button>

              <div className="flex flex-col mr-2">
                <span className="text-white font-bold text-[17px] leading-tight">Watch Now</span>
                <span className={`text-[13px] font-medium tracking-wide uppercase ${ghuriMatch?.found ? 'text-amber-400 font-bold' : directMatch?.found ? 'text-emerald-400 font-bold' : 'text-white/50'}`}>
                  {ghuriMatch?.found
                    ? (ghuriMatch.isHindiDub ? 'Ghuri Hindi Dub Ready' : 'Ghuri Direct HD Ready')
                    : directMatch?.found
                      ? 'Plus Direct HD Ready'
                      : isTv ? 'TV Series' : 'Movie'}
                </span>
              </div>

              {/* Bookmark Button */}
              <button
                type="button"
                onClick={toggleBookmark}
                className={`w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center border transition-all duration-300 active:scale-95 ${
                  isBookmarked ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-600/30' : 'bg-white/10 hover:bg-white/20 border-white/20 text-white backdrop-blur-md'
                }`}
                title={isBookmarked ? "Saved in Watchlist" : "Save to Watchlist"}
              >
                <Bookmark className={`w-4 h-4 md:w-5 md:h-5 ${isBookmarked ? 'fill-current' : ''}`} />
              </button>

              {/* Like Button */}
              <button
                type="button"
                onClick={handleToggleLike}
                className={`w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center border transition-all duration-300 active:scale-95 ${
                  isLiked ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-600/30' : 'bg-white/10 hover:bg-white/20 border-white/20 text-white backdrop-blur-md'
                }`}
                title={isLiked ? "Liked (Saved in Account)" : "Like this title"}
              >
                <Heart className={`w-4 h-4 md:w-5 md:h-5 ${isLiked ? 'fill-current' : ''}`} />
              </button>

              {/* Share Button */}
              <button
                type="button"
                onClick={handleShare}
                className={`w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center border transition-all duration-300 active:scale-95 ${
                  copied ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-white/10 hover:bg-white/20 border-white/20 text-white backdrop-blur-md'
                }`}
                title="Share link"
              >
                {copied ? <Check className="w-4 h-4 md:w-5 md:h-5" /> : <Share2 className="w-4 h-4 md:w-5 md:h-5" />}
              </button>

              {/* Add to Custom Playlist Button */}
              {onAddToPlaylist && (
                <button
                  type="button"
                  onClick={() => onAddToPlaylist(movie)}
                  className="w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center border transition-all duration-300 active:scale-95 bg-white/10 hover:bg-white/20 border-white/20 text-white backdrop-blur-md"
                  title="Add to Custom Playlist"
                >
                  <ListPlus className="w-4 h-4 md:w-5 md:h-5" />
                </button>
              )}

              {/* Watch Party Button */}
              {onStartWatchParty && (
                <button
                  type="button"
                  onClick={() => {
                    const nextEp = isTv
                      ? getNextUnwatchedEpisode(movie.id, selectedSeason, currentSeasonEpisodes.length)
                      : { season: 1, episode: 1 };
                    onStartWatchParty(movie, nextEp.season, nextEp.episode);
                  }}
                  className="h-11 md:h-12 px-4 rounded-full flex items-center justify-center gap-2 border transition-all duration-300 active:scale-95 bg-red-600/90 hover:bg-red-600 border-red-400/50 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-red-600/25"
                  title="Start a synced Watch Party"
                >
                  <Users className="w-4 h-4" />
                  <span className="hidden sm:inline whitespace-nowrap">Watch Party</span>
                </button>
              )}

              {/* Direct File Download with Quality Selector (Ghuri / Plus.net.bd) or StreamRip */}
              {(ghuriMatch?.found && ghuriMatch.videoPath) || (directMatch?.found && directMatch.video?.href) ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowHeroDownloadMenu((prev) => !prev)}
                    className={`h-11 md:h-12 px-3.5 rounded-full flex items-center justify-center gap-1.5 border transition-all duration-300 active:scale-95 backdrop-blur-md ${
                      showHeroDownloadMenu
                        ? 'bg-amber-500 border-amber-400 text-black font-bold'
                        : 'bg-white/10 hover:bg-amber-500/20 hover:border-amber-500/40 border-white/20 text-white hover:text-amber-300'
                    }`}
                    title="Direct HD Download with Quality Options"
                  >
                    <Download className={`w-4 h-4 md:w-5 md:h-5 ${showHeroDownloadMenu ? 'text-black' : 'text-amber-400'}`} />
                    <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">
                      {isTv ? `Save S${selectedSeason}E${selectedEpisode}` : 'Download'}
                    </span>
                  </button>

                  {showHeroDownloadMenu && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-14 right-0 sm:left-0 sm:right-auto z-50 w-60 bg-[#141418]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl p-2 space-y-1 text-xs"
                    >
                      <div className="px-2.5 py-1.5 border-b border-white/10 flex items-center justify-between">
                        <span className="font-bold text-amber-300">
                          {ghuriMatch?.found ? 'Ghuri Direct Download' : 'Plus Direct Download'}
                        </span>
                        <span className="text-[10px] text-white/45">
                          {ghuriMatch?.sizeFormatted || directMatch?.video?.sizeFormatted || 'HD'}
                        </span>
                      </div>
                      {DIRECT_QUALITY_OPTIONS.map((opt) => {
                        const href = getHeroDownloadHref(opt.id);
                        if (!href) return null;
                        return (
                          <a
                            key={opt.id}
                            href={href}
                            download
                            onClick={() => setShowHeroDownloadMenu(false)}
                            className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-white/90 hover:bg-white/10 transition font-medium"
                          >
                            <span className="flex items-center gap-2">
                              <Download className="w-3.5 h-3.5 text-amber-400" />
                              <span>{opt.id === 'auto' ? 'Original File' : `${opt.label} MP4`}</span>
                            </span>
                            <span className="text-[10px] text-white/50">
                              {opt.id === 'auto' ? 'Fastest' : opt.hint}
                            </span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <a
                  href={getStreamRipUrl(movie, selectedSeason, selectedEpisode)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center border transition-all duration-300 active:scale-95 bg-white/10 hover:bg-amber-500/20 hover:border-amber-500/40 border-white/20 text-white hover:text-amber-300 backdrop-blur-md"
                  title={`Download / Open in StreamRip (${movie.title})`}
                >
                  <Download className="w-4 h-4 md:w-5 md:h-5 text-amber-400" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Right Audio Mute & Trailer Play Toggle */}
        <div className="absolute right-6 bottom-10 md:right-12 md:bottom-20 z-20 flex items-center gap-3 pointer-events-auto">
          {isPlayingTrailer && (
            <button
              type="button"
              onClick={() => setIsMuted(!isMuted)}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white transition-all duration-300 hover:scale-110 active:scale-95"
              title={isMuted ? "Unmute Trailer" : "Mute Trailer"}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}

          {details?.trailerKey && (
            <button
              type="button"
              onClick={() => setIsPlayingTrailer(!isPlayingTrailer)}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white transition-all duration-300 hover:scale-110 active:scale-95"
              title={isPlayingTrailer ? "Stop Trailer" : "Watch Trailer Preview"}
            >
              <Film className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ── 3. Main Content Body (Exact bingr.one sections) ── */}
      <main className="relative z-10 px-4 md:px-16 lg:px-20 pt-8 pb-32 space-y-12 bg-black">
        
        {/* TV Series Seasons & Episodes (if applicable) */}
        {isTv && (() => {
          void trackerTick;
          const seasonStats = getSeasonWatchedCount(movie.id, selectedSeason, currentSeasonEpisodes.length);
          const allSeasonWatched = seasonStats.watched >= currentSeasonEpisodes.length && currentSeasonEpisodes.length > 0;
          const nextUp = getNextUnwatchedEpisode(movie.id, selectedSeason, currentSeasonEpisodes.length);

          return (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                    <span>Episodes</span>
                  </h3>
                  <span className="text-xs text-white/60 tabular-nums">
                    {seasonStats.watched}/{seasonStats.total} watched · {seasonStats.percent}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      markSeasonWatched(
                        movie,
                        selectedSeason,
                        currentSeasonEpisodes.map((e) => e.number),
                        !allSeasonWatched
                      )
                    }
                    className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition underline underline-offset-4"
                  >
                    {allSeasonWatched ? 'Unmark season' : 'Mark season watched'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlayAction(nextUp.season, nextUp.episode)}
                    className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
                  >
                    Up Next: S{nextUp.season} · E{nextUp.episode}
                  </button>
                </div>

                {/* Season Tabs Selector */}
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1">
                  {Array.from({ length: seasonsCount }, (_, i) => i + 1).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSeason(s)}
                      className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                        selectedSeason === s
                          ? 'bg-white text-black shadow-lg scale-105'
                          : 'bg-white/10 text-white/70 hover:bg-white/20 border border-white/10'
                      }`}
                    >
                      Season {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Season Progress Track */}
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${seasonStats.percent}%` }}
                />
              </div>

              {/* Episode Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {currentSeasonEpisodes.map((ep) => {
                  const watched = isEpisodeWatched(movie.id, selectedSeason, ep.number);
                  const epKey = `S${selectedSeason}E${ep.number}`;
                  const epDlEntry = episodeDownloadCache[epKey];
                  const isDlOpen = openEpisodeDownload === ep.number;
                  return (
                    <div
                      key={ep.number}
                      onClick={() => handlePlayAction(selectedSeason, ep.number)}
                      className={`group/ep relative rounded-xl bg-[#12141c] border cursor-pointer transition-all duration-300 hover:-translate-y-1 shadow-lg flex flex-col ${
                        watched ? 'border-emerald-500/40' : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-zinc-950">
                        <img 
                          src={ep.thumbnail || movie.backdrop || movie.thumbnail || "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1080&auto=format&fit=crop"} 
                          alt={ep.title} 
                          className={`w-full h-full object-cover group-hover/ep:scale-105 transition-transform duration-500 ${watched ? 'brightness-75' : 'brightness-90'}`}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                        
                        {/* Save Episode Download Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleEpisodeDownload(ep.number);
                          }}
                          title={`Save Episode ${ep.number}`}
                          className={`absolute top-2 right-12 z-10 w-8 h-8 rounded-full flex items-center justify-center transition ${
                            isDlOpen
                              ? 'bg-amber-400 text-black shadow-lg'
                              : 'bg-black/65 text-amber-300 hover:bg-amber-400 hover:text-black border border-white/20'
                          }`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        {/* Watched Toggle Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleEpisodeWatched(movie, selectedSeason, ep.number);
                          }}
                          title={watched ? 'Marked as watched (click to undo)' : 'Mark episode as watched'}
                          className={`absolute top-2 right-2 z-10 w-8 h-8 rounded-full flex items-center justify-center transition ${
                            watched
                              ? 'bg-emerald-500 text-black shadow-lg'
                              : 'bg-black/65 text-white/75 hover:bg-white hover:text-black border border-white/20'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>

                        {/* Play Badge */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/ep:opacity-100 transition-opacity pointer-events-none">
                          <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-xl">
                            <Play className="w-4 h-4 fill-black ml-0.5" />
                          </div>
                        </div>

                        <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-white/80 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded">
                            {ep.duration}
                          </span>
                          {watched && (
                            <span className="text-[10px] font-bold text-emerald-300 bg-black/75 px-2 py-0.5 rounded">
                              Watched
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Inline Episode Save Quality Popover */}
                      {isDlOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="p-2.5 bg-[#0c0d12] border-t border-amber-400/25 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-amber-300">
                              Save S{selectedSeason} · E{ep.number}
                            </span>
                            <button
                              type="button"
                              onClick={() => setOpenEpisodeDownload(null)}
                              className="text-white/50 hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {!epDlEntry || epDlEntry.loading ? (
                            <div className="flex items-center gap-2 py-2 text-white/60">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                              <span>Checking direct servers…</span>
                            </div>
                          ) : epDlEntry.ghuri || epDlEntry.direct ? (
                            <div className="grid grid-cols-2 gap-1.5">
                              {DIRECT_QUALITY_OPTIONS.map((opt) => {
                                const href = getEpisodeDownloadHref(ep.number, opt.id);
                                if (!href) return null;
                                return (
                                  <a
                                    key={opt.id}
                                    href={href}
                                    download
                                    onClick={() => setOpenEpisodeDownload(null)}
                                    className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/40 text-white/90 flex items-center justify-between transition"
                                  >
                                    <span className="font-semibold">
                                      {opt.id === 'auto' ? 'Original' : opt.label}
                                    </span>
                                    <Download className="w-3 h-3 text-amber-400" />
                                  </a>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 py-1">
                              <span className="text-[11px] text-white/55">Not on direct HD server</span>
                              <a
                                href={getStreamRipUrl(movie, selectedSeason, ep.number)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold inline-flex items-center gap-1"
                              >
                                <span>Mirror</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="p-3 space-y-1">
                        <h4 className="text-sm font-bold text-white group-hover/ep:text-red-400 transition-colors truncate">
                          {ep.number}. {ep.title}
                        </h4>
                        <p className="text-xs text-white/60 line-clamp-2 leading-relaxed">
                          {ep.overview}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {/* Characters & Cast Section ("Characters" / "Actors") */}
        {details?.cast && details.cast.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                <span>Cast & Characters</span>
              </h3>
              <div className="flex items-center space-x-2">
                <button 
                  type="button" 
                  onClick={() => scrollCast('left')}
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition active:scale-90"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button 
                  type="button" 
                  onClick={() => scrollCast('right')}
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition active:scale-90"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div 
              ref={castScrollRef}
              className="flex space-x-4 overflow-x-auto no-scrollbar scroll-smooth py-2"
            >
              {details.cast.map((actor) => (
                <button
                  key={actor.id}
                  type="button"
                  onClick={() => onOpenPerson?.(actor.id, actor.name, 'Actor')}
                  className="flex-none w-28 sm:w-32 flex flex-col items-center text-center group/cast cursor-pointer focus:outline-none"
                  title={`Explore ${actor.name}'s filmography`}
                >
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden bg-zinc-900 border border-white/10 group-hover/cast:border-red-500/70 transition-all duration-300 mb-2 shadow-lg">
                    {actor.profilePath ? (
                      <img 
                        src={actor.profilePath} 
                        alt={actor.name} 
                        className="w-full h-full object-cover group-hover/cast:scale-105 transition-transform duration-500"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/40 font-bold text-lg">
                        {actor.name.charAt(0)}
                      </div>
                    )}
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-white group-hover/cast:text-red-400 transition-colors truncate w-full">
                    {actor.name}
                  </span>
                  <span className="text-[11px] text-white/50 truncate w-full">
                    {actor.character}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Collection Banner (if part of a franchise collection) */}
        {details?.collection && (
          <section className="relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl p-6 sm:p-8 bg-zinc-950 flex flex-col sm:flex-row items-center justify-between gap-6">
            {details.collection.backdropPath && (
              <img 
                src={details.collection.backdropPath} 
                alt={details.collection.name} 
                className="absolute inset-0 w-full h-full object-cover brightness-[0.25] pointer-events-none" 
              />
            )}
            <div className="relative z-10 space-y-2 text-center sm:text-left">
              <span className="text-[10px] font-black uppercase tracking-widest text-red-400 bg-red-600/20 px-2.5 py-0.5 rounded-full border border-red-500/30">
                Franchise Universe
              </span>
              <h3 className="text-xl sm:text-3xl font-extrabold text-white">
                Part of the {details.collection.name}
              </h3>
              <p className="text-xs sm:text-sm text-white/70 max-w-xl">
                Explore every chapter and sequel in this cinematic universe in 4K multi-audio stream quality.
              </p>
            </div>
            
            <button
              type="button"
              onClick={() => {
                if (onOpenFranchise && details.collection) {
                  onOpenFranchise(details.collection.id, details.collection.name);
                } else {
                  handlePlayAction();
                }
              }}
              className="relative z-10 shrink-0 bg-white hover:bg-zinc-200 text-black px-6 py-2.5 rounded-full font-bold text-xs uppercase tracking-wider transition active:scale-95 shadow-xl"
            >
              Explore Full Saga
            </button>
          </section>
        )}

        {/* ── 4. "Keep Streaming" Section (Recommendation Row) ── */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <span>Keep Streaming</span>
            </h3>

            <div className="flex items-center space-x-2">
              <button 
                type="button" 
                onClick={() => scrollRecs('left')}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition active:scale-90"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button 
                type="button" 
                onClick={() => scrollRecs('right')}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition active:scale-90"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div 
            ref={recsScrollRef}
            className="flex items-end space-x-3.5 sm:space-x-4 md:space-x-5 overflow-x-auto no-scrollbar scroll-smooth py-2"
          >
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                onClick={() => onMovieSelect(rec)}
                className="group/card relative w-[130px] sm:w-[160px] md:w-[185px] lg:w-[200px] shrink-0 cursor-pointer flex flex-col"
              >
                <div className="relative rounded-lg overflow-hidden aspect-[2/3] bg-[#1a1c24] ring-1 ring-white/5 transition-all duration-300 group-hover/card:ring-white/20 group-hover/card:-translate-y-2 shadow-lg">
                  <img 
                    src={rec.thumbnail || rec.poster || rec.backdrop || "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1080&auto=format&fit=crop"} 
                    alt={rec.title} 
                    className="w-full h-full object-cover object-center brightness-[0.92] group-hover/card:brightness-75 transition-all duration-500 pointer-events-none"
                    loading="lazy"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (rec.backdrop && target.src !== rec.backdrop) {
                        target.src = rec.backdrop;
                      }
                    }}
                  />

                  {/* Rating Badge */}
                  <div className="absolute top-2 left-2 z-20 flex items-center bg-black/75 backdrop-blur-md px-1.5 py-0.5 rounded text-[10px] font-bold text-amber-300 border border-amber-400/20">
                    <span>★ {typeof rec.userRating === 'number' ? rec.userRating.toFixed(1) : '8.0'}</span>
                  </div>

                  {/* Direct Play on Hover */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-all duration-300 z-30 pointer-events-none">
                    <div className="pointer-events-auto bg-[#E50914] hover:bg-[#b80710] text-white w-10 h-10 rounded-full flex items-center justify-center shadow-2xl hover:scale-110 active:scale-95 transition">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </div>
                  </div>
                </div>

                <div className="mt-2 truncate text-[13px] sm:text-[14px] font-semibold text-white/90 tracking-tight">
                  {rec.title}
                </div>
                <div className="flex items-center mt-0.5 text-[11px] font-medium text-white/50 gap-1.5 truncate">
                  <span>{rec.year || '2026'}</span>
                  <span className="text-white/30">•</span>
                  <span className="truncate">{rec.genre?.split(',')[0] || (rec.isTv ? 'Series' : 'Movie')}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── 5. Production Details & Official Streaming Providers ── */}
        <section className="bg-white/[0.02] border border-white/[0.08] rounded-2xl p-6 sm:p-8 backdrop-blur-xl space-y-6">
          <h4 className="text-lg font-bold text-white tracking-tight">
            Movie Specifications & Streaming Availability
          </h4>

          {/* Streaming Platforms */}
          {movie.streamingSources && movie.streamingSources.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Official Watch Providers
              </span>
              <div className="flex flex-wrap gap-2">
                {movie.streamingSources.map((source, idx) => (
                  <a
                    key={`${source.source_id}-${idx}`}
                    href={source.web_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-1.5 bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition active:scale-95"
                  >
                    <span>{source.name}</span>
                    <ExternalLink className="w-3 h-3 text-gray-400" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Grid of specs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs border-t border-white/[0.06]">
            <div>
              <span className="text-gray-400 block mb-1">{isTv ? 'Creator / Director' : 'Director'}</span>
              {details?.directors && details.directors.length > 0 && onOpenPerson ? (
                <div className="flex flex-wrap gap-x-2 gap-y-1">
                  {details.directors.map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => onOpenPerson(dir.id, dir.name, dir.character || 'Director')}
                      className="text-white hover:text-red-400 font-semibold underline decoration-white/30 hover:decoration-red-400 underline-offset-4 transition text-left"
                    >
                      {dir.name}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-white font-semibold">{details?.director || 'Acclaimed Filmmaker'}</span>
              )}
            </div>

            <div>
              <span className="text-gray-400 block mb-1">Release Date</span>
              <span className="text-white font-semibold">{details?.releaseDate || `${releaseYear}`}</span>
            </div>

            <div>
              <span className="text-gray-400 block mb-1">Status</span>
              <span className="text-white font-semibold">{details?.status || 'Released'}</span>
            </div>

            <div>
              <span className="text-gray-400 block mb-1">Language</span>
              <span className="text-white font-semibold">{details?.originalLanguage || 'ENGLISH'}</span>
            </div>

            {details?.productionCompanies && details.productionCompanies.length > 0 && (
              <div className="col-span-2 sm:col-span-4 pt-2">
                <span className="text-gray-400 block mb-1">Production Companies</span>
                <span className="text-white font-semibold">{details.productionCompanies.join(' · ')}</span>
              </div>
            )}
          </div>
        </section>

        {/* ── 6. Community Ratings & Spoiler-Safe Mini Reviews ── */}
        <section className="bg-white/[0.02] border border-white/[0.08] rounded-2xl p-6 sm:p-8 backdrop-blur-xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <MessageSquare className="w-5 h-5 text-red-500" />
              <h4 className="text-lg font-bold text-white tracking-tight">
                Community Reviews
              </h4>
              {averageCommunityRating && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {averageCommunityRating} / 5 ({reviews.length})
                </span>
              )}
            </div>
            <span className="text-xs text-white/45">
              Spoiler-tagged reviews stay blurred until clicked
            </span>
          </div>

          {/* Review Composer */}
          <form onSubmit={handleSubmitReview} className="space-y-3 bg-black/40 border border-white/10 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-white/60 mr-1">Your rating:</span>
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    onClick={() => setReviewRating(starVal)}
                    className="p-0.5 transition hover:scale-110"
                    title={`Rate ${starVal} star${starVal > 1 ? 's' : ''}`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        starVal <= reviewRating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-white/25'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-white/75 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={reviewHasSpoiler}
                  onChange={(e) => setReviewHasSpoiler(e.target.checked)}
                  className="rounded border-white/25 bg-white/10 text-red-600 focus:ring-red-500"
                />
                <span>Contains spoilers</span>
              </label>
            </div>

            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              maxLength={600}
              rows={2}
              placeholder={`Share your quick take on ${movie.title}…`}
              className="w-full rounded-xl bg-white/[0.04] border border-white/10 focus:border-white/30 px-3.5 py-2.5 text-sm text-white placeholder-white/40 outline-none resize-none"
            />

            {reviewError && (
              <p className="text-xs text-red-400">{reviewError}</p>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-white/40">{reviewText.length}/600</span>
              <button
                type="submit"
                disabled={!reviewText.trim() || isSubmittingReview}
                className="px-4 py-1.5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black text-xs font-bold transition active:scale-95"
              >
                {isSubmittingReview ? 'Posting…' : 'Post Review'}
              </button>
            </div>
          </form>

          {/* Review List */}
          {reviews.length === 0 ? (
            <p className="text-sm text-white/45 py-2">
              No community reviews yet. Be the first to rate and review {movie.title}.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {reviews.map((rev) => {
                const isRevealed = Boolean(revealedSpoilers[rev.id]);
                const isOwnReview = Boolean(
                  (auth.currentUser?.uid && rev.authorId === auth.currentUser.uid) ||
                  (user?.id && rev.authorId === user.id)
                );
                return (
                  <div
                    key={rev.id}
                    className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={rev.authorAvatar}
                          alt={rev.authorName}
                          className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{rev.authorName}</div>
                          <div className="flex items-center gap-0.5 mt-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3 h-3 ${
                                  s <= rev.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-white/20'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {rev.hasSpoiler && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                            Spoiler
                          </span>
                        )}
                        {isOwnReview && auth.currentUser?.uid && (
                          <button
                            type="button"
                            onClick={() => void deleteTitleReview(rev.id)}
                            className="p-1.5 rounded-lg text-white/40 hover:text-red-400 hover:bg-white/5 transition"
                            title="Delete your review"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {rev.hasSpoiler && !isRevealed ? (
                      <div className="relative rounded-lg overflow-hidden">
                        <p className="text-xs sm:text-sm text-white/75 leading-relaxed blur-sm select-none pointer-events-none">
                          {rev.text}
                        </p>
                        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedSpoilers((prev) => ({ ...prev, [rev.id]: true }))
                            }
                            className="px-3 py-1.5 rounded-full bg-zinc-900/95 hover:bg-zinc-800 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 shadow-lg transition"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-400" />
                            <span>Reveal spoiler</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="text-xs sm:text-sm text-white/80 leading-relaxed whitespace-pre-wrap break-words">
                          {rev.text}
                        </p>
                        {rev.hasSpoiler && isRevealed && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedSpoilers((prev) => ({ ...prev, [rev.id]: false }))
                            }
                            className="text-[11px] text-white/45 hover:text-white inline-flex items-center gap-1 transition"
                          >
                            <EyeOff className="w-3 h-3" />
                            <span>Hide spoiler</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Stream Report & Switch Modal */}
      {showReportModal && (
        <ReportIssueModal
          isOpen={showReportModal}
          movie={movie}
          onClose={() => setShowReportModal(false)}
          onPlayFixed={(fixedMovie) => {
            setShowReportModal(false);
            onPlay(fixedMovie);
          }}
        />
      )}
    </div>
  );
};

export default MovieDetails;
