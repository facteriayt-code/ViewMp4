
import React, { useState, useMemo, useEffect, useRef } from 'react';
import Navbar from './components/Navbar.tsx';
import Hero from './components/Hero.tsx';
import MovieRow from './components/MovieRow.tsx';
import MovieDetails from './components/MovieDetails.tsx';
import UploadModal from './components/UploadModal.tsx';
import VideoPlayer from './components/VideoPlayer.tsx';
import LoginModal from './components/LoginModal.tsx';
import AgeDisclaimer from './components/AgeDisclaimer.tsx';
import { INITIAL_MOVIES } from './constants.ts';
import { Movie, User, ContinueWatchingItem } from './types.ts';
import { getAllVideosFromCloud } from './services/storageService.ts';
import { supabase } from './services/supabaseClient.ts';
import { signOut, subscribeToAuth, getStoredUser } from './services/authService.ts';
import { 
  searchWatchmode, 
  getWatchmodeDetails, 
  importMovieFromWatchmode, 
  WatchmodeSearchResult,
  fetchTmdbPopularMoviesForSpotlight 
} from './services/watchmodeService.ts';
import { StreamingPlatformLogosBar } from './components/StreamingPlatformLogosBar.tsx';
import { StreamingPlatformReplica } from './components/StreamingPlatformReplica.tsx';
import { SearchBoxResults } from './components/SearchBoxResults.tsx';
import { ContinueWatchingRow } from './components/ContinueWatchingRow.tsx';
import { getContinueWatchingList, removeContinueWatching, subscribeToContinueWatching } from './services/continueWatchingService.ts';
import { PlatformId } from './services/platformCatalog.ts';
import { AdGuardDnsModal } from './components/AdGuardDnsModal.tsx';
import { getPlatformTop10, initTop10AutoRefresh, getInitialPlatformTop10, syncPlatformTop10 } from './services/top10Service.ts';
import { getCachedIndianBlockbusters, fetchIndianBlockbusters, RAMAYANA_FEATURED } from './services/indianMoviesService.ts';
import { BingrNavigation, BingrNavTab } from './components/BingrNavigation.tsx';
import { RandomMovieSelectorModal } from './components/RandomMovieSelectorModal.tsx';
import { PersonalizedRecommendationsModal } from './components/PersonalizedRecommendationsModal.tsx';
import { AccountInfoModal } from './components/AccountInfoModal.tsx';
import { PlatformMovieDetailsModal } from './components/PlatformMovieDetailsModal.tsx';
import { CommunityChatModal } from './components/CommunityChatModal.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { PlatformTransitionOverlay, TransitionEntity } from './components/PlatformTransitionOverlay.tsx';
import { WatchPartyModal } from './components/WatchPartyModal.tsx';
import { PlaylistsModal } from './components/PlaylistsModal.tsx';
import { PersonFranchiseModal, PersonFranchiseTarget } from './components/PersonFranchiseModal.tsx';
import { testFirestoreConnection } from './services/firestoreGuard.ts';
import { hydrateEpisodeProgressFromCloud } from './services/episodeTrackerService.ts';
import { hydrateUserPlaylistsFromCloud } from './services/playlistService.ts';

const VALID_PLATFORMS: PlatformId[] = [
  'netflix',
  'prime',
  'disney',
  'appletv',
  'max',
  'hulu',
  'crunchyroll',
  'sonyliv',
  'zee5',
];

const STORAGE_KEYS = {
  HISTORY: 'gemini_stream_history',
  AGE_VERIFIED: 'geministream_age_verified'
};

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [movies, setMovies] = useState<Movie[]>(INITIAL_MOVIES);
  const [continueWatchingItems, setContinueWatchingItems] = useState<ContinueWatchingItem[]>(() => 
    getContinueWatchingList()
  );
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [playingMovie, setPlayingMovie] = useState<Movie | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadModalInitialMode, setUploadModalInitialMode] = useState<'single' | 'bulk' | 'watchmode'>('single');
  const [uploadModalInitialQuery, setUploadModalInitialQuery] = useState<string | undefined>(undefined);
  const [editingMovie, setEditingMovie] = useState<Movie | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showAdGuardModal, setShowAdGuardModal] = useState(false);
  const [isAgeVerified, setIsAgeVerified] = useState<boolean>(true); 
  const [searchTerm, setSearchTerm] = useState('');
  const [isSyncing, setIsSyncing] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [netflixTop10, setNetflixTop10] = useState<Movie[]>(() => getInitialPlatformTop10('netflix'));
  const [primeTop10, setPrimeTop10] = useState<Movie[]>(() => getInitialPlatformTop10('prime'));
  const [hotstarTop10, setHotstarTop10] = useState<Movie[]>(() => getInitialPlatformTop10('hotstar'));
  const [syncingTop10, setSyncingTop10] = useState<{ netflix: boolean; prime: boolean; hotstar: boolean }>({
    netflix: false,
    prime: false,
    hotstar: false
  });
  const [indianBlockbusters, setIndianBlockbusters] = useState<Movie[]>(() => getCachedIndianBlockbusters());
  const [showRandomModal, setShowRandomModal] = useState(false);
  const [showRecommendationsModal, setShowRecommendationsModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [chatTab, setChatTab] = useState<'community' | 'google'>('community');
  const [bingrActiveTab, setBingrActiveTab] = useState<BingrNavTab>('home');
  const [showWatchPartyModal, setShowWatchPartyModal] = useState(false);
  const [watchPartyInit, setWatchPartyInit] = useState<{
    movie?: Movie | null;
    season?: number;
    episode?: number;
    roomCode?: string | null;
  }>({});
  const [showPlaylistsModal, setShowPlaylistsModal] = useState(false);
  const [playlistMovieToAdd, setPlaylistMovieToAdd] = useState<Movie | null>(null);
  const [initialPlaylistId, setInitialPlaylistId] = useState<string | null>(null);
  const [personFranchiseTarget, setPersonFranchiseTarget] = useState<PersonFranchiseTarget | null>(null);

  const handleJumpToSection = (sectionId: string) => {
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY - 88;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }, 40);
  };
  const [tmdbSpotlightMovies, setTmdbSpotlightMovies] = useState<Movie[]>(() => {
    try {
      const cached = localStorage.getItem('tmdb_popular_spotlight_v1');
      if (cached) return JSON.parse(cached);
    } catch (e) {
      // ignore
    }
    return [];
  });

  // Load live TMDb popular movies for spotlight section (matches https://www.themoviedb.org/movie)
  useEffect(() => {
    let isMounted = true;
    fetchTmdbPopularMoviesForSpotlight(10)
      .then((popMovies) => {
        if (isMounted && popMovies.length > 0) {
          setTmdbSpotlightMovies(popMovies);
          try {
            localStorage.setItem('tmdb_popular_spotlight_v1', JSON.stringify(popMovies));
          } catch (e) {
            // ignore
          }
        }
      })
      .catch((err) => console.warn('Spotlight TMDb popular load error:', err));
    return () => { isMounted = false; };
  }, []);

  // Load and subscribe to automatic live refresh for Netflix, Prime Video, and JioHotstar Top 10
  useEffect(() => {
    let isMounted = true;
    getPlatformTop10('netflix').then(data => {
      if (isMounted && data.movies.length > 0) setNetflixTop10(data.movies);
    });
    getPlatformTop10('prime').then(data => {
      if (isMounted && data.movies.length > 0) setPrimeTop10(data.movies);
    });
    getPlatformTop10('hotstar').then(data => {
      if (isMounted && data.movies.length > 0) setHotstarTop10(data.movies);
    });

    const cleanup = initTop10AutoRefresh((platform, data) => {
      if (!isMounted) return;
      if (platform === 'netflix' && data.movies.length > 0) setNetflixTop10(data.movies);
      if (platform === 'prime' && data.movies.length > 0) setPrimeTop10(data.movies);
      if (platform === 'hotstar' && data.movies.length > 0) setHotstarTop10(data.movies);
    });

    return () => {
      isMounted = false;
      cleanup();
    };
  }, []);

  const handleSyncTop10 = async (platform: 'netflix' | 'prime' | 'hotstar') => {
    setSyncingTop10(prev => ({ ...prev, [platform]: true }));
    try {
      const fresh = await syncPlatformTop10(platform);
      if (fresh.movies.length > 0) {
        if (platform === 'netflix') setNetflixTop10(fresh.movies);
        if (platform === 'prime') setPrimeTop10(fresh.movies);
        if (platform === 'hotstar') setHotstarTop10(fresh.movies);
      }
    } finally {
      setSyncingTop10(prev => ({ ...prev, [platform]: false }));
    }
  };

  // Load curated + live TMDb Indian Blockbusters & Great Cinema for Home category
  useEffect(() => {
    let isMounted = true;
    fetchIndianBlockbusters()
      .then((list) => {
        if (isMounted && list.length > 0) {
          setIndianBlockbusters(list);
        }
      })
      .catch((err) => console.warn('Indian blockbusters load error:', err));
    return () => { isMounted = false; };
  }, []);

  // Active Streaming Platform Replica State (all 9 hubs)
  const [activePlatform, setActivePlatform] = useState<PlatformId | null>(() => {
    try {
      const p = new URL(window.location.href).searchParams.get('platform') as PlatformId | null;
      if (p && VALID_PLATFORMS.includes(p)) {
        return p;
      }
    } catch {}
    return null;
  });

  // Watchmode Database API Real-Time Search States
  const [apiSearchResults, setApiSearchResults] = useState<WatchmodeSearchResult[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const searchSequenceRef = useRef<number>(0);
  const [importingApiId, setImportingApiId] = useState<number | null>(null);
  const [addedMovieIds, setAddedMovieIds] = useState<Set<number>>(new Set());

  const selectedMovieRef = useRef<Movie | null>(null);
  const playingMovieRef = useRef<Movie | null>(null);
  const showUploadModalRef = useRef<boolean>(false);
  const deepLinkProcessed = useRef(false);
  
  // 1. Global Click Listener for Pop-ups/Ads (Passive to avoid main-thread blocking)
  useEffect(() => {
    const handleGlobalClick = () => {};
    window.addEventListener('click', handleGlobalClick, { passive: true });
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // Listen for Continue Watching updates (persisted in localStorage & synced across components)
  useEffect(() => {
    const unsub = subscribeToContinueWatching((items) => {
      setContinueWatchingItems(items);
    });
    return unsub;
  }, []);

  // Update refs to avoid stale closures in event listeners
  useEffect(() => {
    selectedMovieRef.current = selectedMovie;
    playingMovieRef.current = playingMovie;
    showUploadModalRef.current = showUploadModal;
  }, [selectedMovie, playingMovie, showUploadModal]);

  // Handle Browser Back Button (Popstate)
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const params = new URL(window.location.href).searchParams;
      const p = params.get('platform') as PlatformId | null;
      if (p && VALID_PLATFORMS.includes(p)) {
        setActivePlatform(p);
      } else {
        setActivePlatform(null);
      }

      if (playingMovieRef.current) {
        setPlayingMovie(null);
        return;
      }

      if (selectedMovieRef.current || showUploadModalRef.current) {
        setSelectedMovie(null);
        setShowUploadModal(false);
        setEditingMovie(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [transitionState, setTransitionState] = useState<{
    isActive: boolean;
    isZoomingIn: boolean;
    from: TransitionEntity;
    to: TransitionEntity;
  }>({
    isActive: false,
    isZoomingIn: false,
    from: 'geministream',
    to: 'netflix'
  });

  const handleSelectPlatform = (platformId: PlatformId) => {
    if (activePlatform === platformId) return;

    const fromEntity: TransitionEntity = activePlatform || 'geministream';
    
    // Trigger transition: blur background and show attractive loading
    setTransitionState({
      isActive: true,
      isZoomingIn: false,
      from: fromEntity,
      to: platformId
    });

    setActivePlatform(platformId);
    pushState({ platform: platformId });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleExitPlatform = () => {
    const fromEntity: TransitionEntity = activePlatform || 'netflix';

    // Trigger transition back to GeminiStream
    setTransitionState({
      isActive: true,
      isZoomingIn: false,
      from: fromEntity,
      to: 'geministream'
    });

    setActivePlatform(null);
    pushState({ platform: null });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleBlurClear = () => {
    // When blur effect clears, trigger the subtle zoom-in animation for destination platform content
    setTransitionState(prev => ({ ...prev, isZoomingIn: true }));
  };

  const handleTransitionComplete = () => {
    setTransitionState(prev => ({ ...prev, isActive: false, isZoomingIn: false }));
  };

  const pushState = (params: Record<string, string | null>) => {
    const url = new URL(window.location.href);
    Object.entries(params).forEach(([key, value]) => {
      if (value === null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    });
    window.history.pushState({ modal: true }, '', url.toString());
  };

  const clearModalUrl = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('v');
    url.searchParams.delete('play');
    url.searchParams.delete('autoplay');
    window.history.replaceState({}, '', url.toString());
  };

  useEffect(() => {
    const verified = localStorage.getItem(STORAGE_KEYS.AGE_VERIFIED);
    setIsAgeVerified(verified === 'true');

    const initialStoredUser = getStoredUser();
    if (initialStoredUser) {
      setUser(initialStoredUser);
    }

    const unsubAuth = subscribeToAuth((currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        void hydrateEpisodeProgressFromCloud();
        void hydrateUserPlaylistsFromCloud();
      }
    });

    // Verify Firestore connectivity & inspect Watch Party / Shared Playlist deep links on boot
    void testFirestoreConnection();
    void hydrateEpisodeProgressFromCloud();
    void hydrateUserPlaylistsFromCloud();
    try {
      const bootParams = new URLSearchParams(window.location.search);
      const partyCode = bootParams.get('party');
      const sharedPlaylist = bootParams.get('playlist');
      if (partyCode && partyCode.trim()) {
        setWatchPartyInit({ roomCode: partyCode.trim() });
        setShowWatchPartyModal(true);
      } else if (sharedPlaylist && sharedPlaylist.trim()) {
        setInitialPlaylistId(sharedPlaylist.trim());
        setPlaylistMovieToAdd(null);
        setShowPlaylistsModal(true);
      }
    } catch {
      // ignore URL parse errors
    }

    const syncCloudData = async () => {
      setIsSyncing(true);
      try {
        const cloudVideos = await getAllVideosFromCloud();
        const updatedMovies = [...INITIAL_MOVIES, ...cloudVideos];
        const uniqueMovies = Array.from(new Map(updatedMovies.map(m => [m.id, m])).values());
        setMovies(uniqueMovies);
        setIsOnline(true);
      } catch (err) {
        console.error("Supabase Connection Failed:", err);
        setIsOnline(false);
      } finally {
        setIsSyncing(false);
      }
    };

    syncCloudData();

    const moviesChannel = supabase
      .channel('movies-realtime-global')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'movies' }, (payload) => {
        if (payload.eventType === 'UPDATE') {
          const updatedMovie: Movie = {
            id: payload.new.id,
            title: payload.new.title,
            description: payload.new.description,
            thumbnail: payload.new.thumbnail,
            videoUrl: payload.new.video_url,
            genre: payload.new.genre,
            year: payload.new.year,
            rating: payload.new.rating,
            views: Number(payload.new.views) || 0,
            isUserUploaded: payload.new.is_user_uploaded,
            uploaderId: payload.new.uploader_id,
            uploaderName: payload.new.uploader_name
          };
          setMovies(prev => prev.map(m => m.id === updatedMovie.id ? updatedMovie : m));
          if (selectedMovieRef.current?.id === updatedMovie.id) {
            setSelectedMovie(updatedMovie);
          }
        } else if (payload.eventType === 'INSERT') {
          const newMovie: Movie = {
            id: payload.new.id,
            title: payload.new.title,
            description: payload.new.description,
            thumbnail: payload.new.thumbnail,
            videoUrl: payload.new.video_url,
            genre: payload.new.genre,
            year: payload.new.year,
            rating: payload.new.rating,
            views: payload.new.views || 0,
            isUserUploaded: payload.new.is_user_uploaded,
            uploaderId: payload.new.uploader_id,
            uploaderName: payload.new.uploader_name
          };
          setMovies(prev => [newMovie, ...prev]);
        } else if (payload.eventType === 'DELETE') {
          setMovies(prev => prev.filter(m => m.id !== payload.old.id));
          if (selectedMovieRef.current?.id === payload.old.id) {
            setSelectedMovie(null);
          }
        }
      })
      .subscribe();

    return () => {
      unsubAuth();
      supabase.removeChannel(moviesChannel);
    };
  }, []);

  const [activeCategory, setActiveCategory] = useState<string>('All Categories');

  const handleCategoryScroll = (categoryName: string) => {
    setActiveCategory(categoryName);
    if (categoryName === 'All Categories') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const targetId = categoryName === 'Top 10' 
      ? 'row-top-10' 
      : `row-${categoryName.replace(/\s+/g, '-').toLowerCase()}`;
    const element = document.getElementById(targetId);
    if (element) {
      const headerOffset = 130;
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });

      element.classList.add('ring-1', 'ring-red-600/50', 'bg-red-600/5', 'rounded-xl', 'transition-all');
      setTimeout(() => {
        element.classList.remove('ring-1', 'ring-red-600/50', 'bg-red-600/5');
      }, 3000);
    }
  };

  useEffect(() => {
    if (movies.length > 0 && !deepLinkProcessed.current) {
      const params = new URLSearchParams(window.location.search);
      const videoId = params.get('v');
      const category = params.get('cat');

      if (videoId) {
        const target =
          movies.find(m => m.id === videoId) ||
          indianBlockbusters.find(m => m.id === videoId) ||
          netflixTop10.find(m => m.id === videoId) ||
          primeTop10.find(m => m.id === videoId) ||
          hotstarTop10.find(m => m.id === videoId);
        if (target) {
          const autoplay = params.get('autoplay') !== 'false';
          if (autoplay) {
            setPlayingMovie(target);
          } else {
            setSelectedMovie(target);
          }
          deepLinkProcessed.current = true;
        }
      } 
      else if (category) {
        const decodedCat = decodeURIComponent(category);
        setTimeout(() => handleCategoryScroll(decodedCat), 1000);
        deepLinkProcessed.current = true;
      } else {
        deepLinkProcessed.current = true;
      }
    }
  }, [movies]);

  const handleLogout = async () => {
    try {
      await signOut();
      setUser(null);
    } catch (err) {
      console.error("Logout error", err);
    }
  };

  const handlePlay = (movie: Movie) => {
    if (selectedMovieRef.current && selectedMovieRef.current.id !== movie.id) {
      setSelectedMovie(null);
    }
    setPlayingMovie(movie);
    pushState({ v: movie.id, autoplay: 'true' });
  };

  const handleSelectMovie = (movie: Movie) => {
    setSelectedMovie(movie);
    pushState({ v: movie.id, autoplay: 'false' });
  };

  const handleEdit = (movie: Movie) => {
    setEditingMovie(movie);
    setShowUploadModal(true);
    pushState({ edit: movie.id });
  };

  const filteredMovies = useMemo(() => {
    const term = searchTerm.toLowerCase();
    if (!term) return movies;
    return movies.filter(m => 
      m.title.toLowerCase().includes(term) || 
      m.genre.toLowerCase().includes(term) ||
      (m.uploaderName && m.uploaderName.toLowerCase().includes(term))
    );
  }, [movies, searchTerm]);

  const rows = useMemo(() => {
    // Exclude community uploads from homepage recommendation rows per user specification
    const officialMovies = filteredMovies.filter(m => !m.isUserUploaded);
    const playableMovies = officialMovies.filter(m => (m.year && m.year <= 2024) || m.id === RAMAYANA_FEATURED.id);
    const pool = playableMovies.length > 0 ? playableMovies : officialMovies;
    const tvShows = pool.filter(m => m.isTv || /tv|series/i.test(m.genre || ''));
    const moviesOnly = pool.filter(m => !m.isTv && !/tv|series/i.test(m.genre || ''));

    // Personalized recommendations based on watch history and high-rated matches (Bingr algorithm)
    const watchedIds = new Set(continueWatchingItems.map(item => item.movie.id));
    const preferredGenres = new Set(
      continueWatchingItems.map(item => item.movie.genre?.toLowerCase()).filter(Boolean)
    );
    const personalizedPool = pool.filter(m => !watchedIds.has(m.id));
    const personalizedMatches = personalizedPool.filter(m => {
      if (preferredGenres.size > 0 && m.genre) {
        return preferredGenres.has(m.genre.toLowerCase());
      }
      return (m.userRating && m.userRating >= 7.2) || /spider|batman|avengers|dune|interstellar|inception|deadpool/i.test(m.title);
    });
    const personalizedList = (personalizedMatches.length >= 4 ? personalizedMatches : personalizedPool).slice(0, 20);

    return [
      { 
        title: 'Indian Blockbusters', 
        movies: indianBlockbusters
      },
      { 
        title: 'Recommended For You', 
        movies: personalizedList 
      },
      { 
        title: 'Trending Now', 
        movies: pool.slice(0, 20) 
      },
      {
        title: 'Anime & Animated',
        movies: pool.filter(m => m.anilistId || m.anist_ids || /anime|animation/i.test(`${m.genre} ${m.title}`)).slice(0, 24)
      },
      { 
        title: 'Top TV Series', 
        movies: tvShows.slice(0, 20) 
      },
      { 
        title: 'Top Rated Movies', 
        movies: [...moviesOnly].sort((a,b) => (b.userRating || 0) - (a.userRating || 0)).slice(0, 20) 
      },
      { 
        title: 'Sci-Fi & Adventures', 
        movies: pool.filter(m => /sci-fi|science fiction|space|alien|interstellar|inception|dune|matrix|avatar/i.test(`${m.genre} ${m.title}`)).slice(0, 24) 
      },
      { 
        title: 'Action & Thrillers', 
        movies: pool.filter(m => /action|adventure|thriller|knight|rings|spider|deadpool|wick|gladiator|batman|avengers|fast/i.test(`${m.genre} ${m.title}`)).slice(0, 24) 
      },
      { 
        title: 'Popular Catalog', 
        movies: pool.slice(0, 32) 
      }
    ];
  }, [filteredMovies, indianBlockbusters, continueWatchingItems]);

  // Featured Hero movie and spotlight carousel playlist (5 items matching horizontal dash indicator)
  const featuredSpotlightMovies = useMemo(() => {
    const baseSpotlight =
      tmdbSpotlightMovies && tmdbSpotlightMovies.length > 0
        ? tmdbSpotlightMovies
        : movies.filter(m => !m.isUserUploaded && (m.backdrop || m.thumbnail));
    return [
      RAMAYANA_FEATURED,
      ...baseSpotlight.filter(m => m.id !== RAMAYANA_FEATURED.id)
    ].slice(0, 5);
  }, [tmdbSpotlightMovies, movies]);

  const heroMovie = useMemo(() => {
    return featuredSpotlightMovies[0] || movies.find(m => !m.isUserUploaded) || INITIAL_MOVIES[0];
  }, [featuredSpotlightMovies, movies]);

  // Real-time TMDb Database search with request sequence tracking to prevent race conditions
  useEffect(() => {
    const term = searchTerm.trim();
    if (!term || term.length < 1) {
      setApiSearchResults([]);
      setIsSearchingApi(false);
      return;
    }

    const currentSeq = ++searchSequenceRef.current;

    // Instant local matches for 0ms visual feedback while network loads
    const lower = term.toLowerCase();
    const instantLocal: WatchmodeSearchResult[] = movies
      .filter(m => {
        const title = (m.title || '').toLowerCase();
        const genre = (m.genre || '').toLowerCase();
        const desc = (m.description || '').toLowerCase();
        return title.includes(lower) || genre.includes(lower) || (desc.length > 0 && desc.includes(lower));
      })
      .slice(0, 36)
      .map(m => ({
        id: typeof m.watchmodeId === 'number' ? m.watchmodeId : parseInt(m.id.replace(/\D/g, '') || '1', 10),
        name: m.title,
        title: m.title,
        type: m.isTv ? 'tv_series' : 'movie',
        year: m.year,
        imageUrl: m.thumbnail,
        image_url: m.thumbnail,
        poster_path: m.thumbnail,
        thumbnail: m.thumbnail,
        backdropUrl: m.backdrop || m.thumbnail,
        overview: m.description,
        voteAverage: m.userRating,
        tmdb_id: typeof m.watchmodeId === 'number' ? m.watchmodeId : undefined
      }));

    if (instantLocal.length > 0) {
      setApiSearchResults(instantLocal);
    }

    setIsSearchingApi(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchWatchmode(term);
        // Only update if this request is still the newest one
        if (currentSeq === searchSequenceRef.current) {
          setApiSearchResults(results && results.length > 0 ? results : instantLocal);
        }
      } catch (err) {
        console.error("TMDb search error:", err);
      } finally {
        if (currentSeq === searchSequenceRef.current) {
          setIsSearchingApi(false);
        }
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Handle direct streaming from an API result card
  const handleStreamApiMovie = async (item: WatchmodeSearchResult) => {
    const existing = movies.find(m => m.watchmodeId === item.id || m.title.toLowerCase() === item.name.toLowerCase());
    if (existing) {
      handlePlay(existing);
      return;
    }

    setImportingApiId(item.id);
    try {
      const newMovie = await importMovieFromWatchmode(item.id);
      if (newMovie) {
        setMovies(prev => [newMovie, ...prev.filter(m => m.id !== newMovie.id)]);
        setAddedMovieIds(prev => new Set(prev).add(item.id));
        handlePlay(newMovie);
      }
    } catch (err) {
      console.error("Failed to stream movie from API:", err);
      // Fallback: create playable movie object and trigger intermission ad + stream
      const tempMovie: Movie = {
        id: `wm-${item.id}`,
        title: item.name,
        description: `Official title from Watchmode Cinema Database (${item.year || 'Featured'}).`,
        thumbnail: item.imageUrl || 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
        videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        genre: item.type === 'tv_series' ? 'TV Series' : 'Movie',
        year: item.year || new Date().getFullYear(),
        rating: 'PG-13',
        views: 450000,
        watchmodeId: item.id
      };
      handlePlay(tempMovie);
    } finally {
      setImportingApiId(null);
    }
  };

  // Handle viewing full details and official streaming platforms from an API result card
  const handleInfoApiMovie = async (item: WatchmodeSearchResult) => {
    const existing = movies.find(m => m.watchmodeId === item.id || m.title.toLowerCase() === item.name.toLowerCase());
    if (existing) {
      handleSelectMovie(existing);
      return;
    }

    setImportingApiId(item.id);
    try {
      const details = await getWatchmodeDetails(item.id);
      if (details) {
        const fullMovie: Movie = {
          id: `wm-${details.watchmodeId}`,
          title: details.title,
          description: details.description || `Official title from Watchmode Cinema Database.`,
          thumbnail: details.thumbnail || item.imageUrl || 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          genre: details.genre || 'Feature',
          year: details.year || item.year || new Date().getFullYear(),
          rating: details.rating || 'PG-13',
          views: 620000,
          watchmodeId: details.watchmodeId,
          backdrop: details.backdrop,
          trailer: details.trailer,
          userRating: details.userRating,
          criticScore: details.criticScore,
          streamingSources: details.streamingSources
        };
        setSelectedMovie(fullMovie);
      } else {
        handleOpenDatabaseApiSearch(item.name);
      }
    } catch (err) {
      console.error("Failed to load details for API movie:", err);
      handleOpenDatabaseApiSearch(item.name);
    } finally {
      setImportingApiId(null);
    }
  };

  // Handle 1-click Add to Catalog from an API result card
  const handleAddApiMovie = async (item: WatchmodeSearchResult) => {
    setImportingApiId(item.id);
    try {
      const newMovie = await importMovieFromWatchmode(item.id);
      if (newMovie) {
        setMovies(prev => [newMovie, ...prev.filter(m => m.id !== newMovie.id)]);
        setAddedMovieIds(prev => new Set(prev).add(item.id));
      }
    } catch (err) {
      console.error("Failed to import movie from API:", err);
    } finally {
      setImportingApiId(null);
    }
  };

  const handleOpenDatabaseApiSearch = (query?: string) => {
    if (!user) {
      setUser({
        id: `guest-${Date.now()}`,
        name: 'Guest Explorer',
        email: 'guest@geministream.pro',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150'
      });
    }
    setUploadModalInitialMode('watchmode');
    setUploadModalInitialQuery(query || searchTerm);
    setEditingMovie(null);
    setShowUploadModal(true);
  };

  const handleBingrGoHome = () => {
    setBingrActiveTab('home');
    if (activePlatform) {
      handleExitPlatform();
    }
    setSearchTerm('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBingrOpenSearch = () => {
    setBingrActiveTab('search');
    if (activePlatform) {
      handleExitPlatform();
    }
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('geministream_open_search'));
    }, activePlatform ? 120 : 20);
  };

  const handleBingrOpenRandom = () => {
    setShowRandomModal(true);
  };

  const handleBingrOpenRecommendations = () => {
    setShowRecommendationsModal(true);
  };

  const handleBingrOpenAccount = () => {
    setShowAccountModal(true);
  };

  const handleStartWatchParty = (movie?: Movie | null, season = 1, episode = 1) => {
    setSelectedMovie(null);
    setPlayingMovie(null);
    setWatchPartyInit({ movie: movie || null, season, episode, roomCode: null });
    setShowWatchPartyModal(true);
  };

  const handleOpenPlaylists = (movieToAdd?: Movie | null) => {
    setPlaylistMovieToAdd(movieToAdd || null);
    setInitialPlaylistId(null);
    setShowPlaylistsModal(true);
  };

  const isDedicatedReplicaActive =
    activePlatform !== null && VALID_PLATFORMS.includes(activePlatform);

  return (
    <div className="min-h-screen bg-[#08080a] text-white pb-24 overflow-x-clip">
      {!isAgeVerified && <AgeDisclaimer onVerify={() => {
        setIsAgeVerified(true);
        localStorage.setItem(STORAGE_KEYS.AGE_VERIFIED, 'true');
      }} />}

      {/* Bingr Unified Navigation: Hidden inside dedicated streaming replicas so their native bottom bars never overlap */}
      {!isDedicatedReplicaActive && (
        <BingrNavigation
          activeTab={bingrActiveTab}
          onTabChange={setBingrActiveTab}
          user={user}
          onOpenSearch={handleBingrOpenSearch}
          onOpenRandom={handleBingrOpenRandom}
          onOpenRecommendations={handleBingrOpenRecommendations}
          onOpenAccount={handleBingrOpenAccount}
          onOpenChat={() => {
            setChatTab('community');
            setShowChatModal(true);
          }}
          onOpenGoogleChat={() => {
            setChatTab('google');
            setShowChatModal(true);
          }}
          onOpenWatchParty={() => handleStartWatchParty(null)}
          onOpenPlaylists={() => handleOpenPlaylists(null)}
          onOpenFranchises={() => setPersonFranchiseTarget({ type: 'franchises-hub' })}
          onSelectPlatform={(pid) => {
            handleSelectPlatform(pid);
          }}
          onGoHome={handleBingrGoHome}
        />
      )}
      
      {/* Platform Transition Overlay with Blur & Zoom-In Coordination */}
      <PlatformTransitionOverlay
        fromPlatform={transitionState.from}
        toPlatform={transitionState.to}
        isActive={transitionState.isActive}
        onBlurClear={handleBlurClear}
        onAnimationComplete={handleTransitionComplete}
      />
      
      {activePlatform ? (
        <div 
          key={activePlatform} 
          className={`${
            isDedicatedReplicaActive
              ? ''
              : 'md:pl-20'
          } ${
            transitionState.isActive
              ? transitionState.isZoomingIn
                ? 'transition-all duration-700 ease-out origin-center animate-platform-zoom-in opacity-100'
                : 'transition-all duration-700 ease-out origin-center filter blur-2xl brightness-75 scale-[0.96] opacity-80 pointer-events-none'
              : ''
          }`}
        >
          <StreamingPlatformReplica
            platformId={activePlatform}
            movies={movies}
            onSelectPlatform={handleSelectPlatform}
            onExit={handleExitPlatform}
            onPlay={handlePlay}
            onSelectMovie={handleSelectMovie}
          />
        </div>
      ) : (
        <div 
          key="geministream-main-site" 
          className={`md:pl-20 ${
            transitionState.isActive
              ? transitionState.isZoomingIn
                ? 'transition-all duration-700 ease-out origin-center animate-platform-zoom-in opacity-100'
                : 'transition-all duration-700 ease-out origin-center filter blur-2xl brightness-75 scale-[0.96] opacity-80 pointer-events-none'
              : ''
          }`}
        >
          <Navbar 
            user={user} 
            onUploadClick={() => {
              if (!user) {
                setUser({
                  id: `guest-${Date.now()}`,
                  name: 'Guest Explorer',
                  email: 'guest@geministream.pro',
                  avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150'
                });
              }
              setUploadModalInitialMode('watchmode');
              setUploadModalInitialQuery(searchTerm || '');
              setEditingMovie(null);
              setShowUploadModal(true);
              pushState({ action: 'upload' });
            }} 
            onLoginClick={() => setShowLoginModal(true)} 
            onLogout={handleLogout}
            onChatClick={() => {
              setChatTab('community');
              setShowChatModal(true);
            }}
            onGoogleChatClick={() => {
              setChatTab('google');
              setShowChatModal(true);
            }}
            onOpenAccount={() => setShowAccountModal(true)}
            onJumpToSection={handleJumpToSection}
            onSearch={(term) => {
              setSearchTerm(term);
            }}
            onSelectPlatform={(pid) => {
              handleSelectPlatform(pid);
            }}
            onGoHome={handleBingrGoHome}
            onAdBlockClick={() => setShowAdGuardModal(true)}
            searchTerm={searchTerm}
            catalogMovies={movies}
            apiSearchResults={apiSearchResults}
            isSearchingApi={isSearchingApi}
            onSelectMovie={handleSelectMovie}
            onPlayMovie={handlePlay}
            onOpenWatchParty={() => handleStartWatchParty(null)}
            onOpenPlaylists={() => handleOpenPlaylists(null)}
          />

          {searchTerm.trim().length > 0 ? (
            /* Search Results: Appears directly under navbar with clean margins */
            <div className="pt-20 sm:pt-24 px-3 sm:px-6 md:px-12 min-h-screen relative z-20 max-w-7xl mx-auto">
              <SearchBoxResults
                searchTerm={searchTerm}
                catalogMovies={movies}
                apiSearchResults={apiSearchResults}
                isSearchingApi={isSearchingApi}
                onSelectMovie={handleSelectMovie}
                onPlay={handlePlay}
                onClose={() => setSearchTerm("")}
                isDropdown={false}
                onSelectQuery={setSearchTerm}
              />
            </div>
          ) : (
            <>
              <Hero 
                movie={heroMovie} 
                featuredMovies={featuredSpotlightMovies}
                onInfoClick={handleSelectMovie} 
                onPlay={handlePlay} 
              />

              {/* Homepage Feed — Top 10 immediately below Hero to peek into the first viewport */}
              <div className="relative z-20 -mt-2 sm:-mt-3">
                <div id="row-top-10" className="scroll-mt-24">
                  {netflixTop10.length > 0 && (
                    <MovieRow 
                      title="Top 10" 
                      rowId="row-top-10-featured"
                      movies={netflixTop10} 
                      onMovieClick={handleSelectMovie} 
                      onPlay={handlePlay} 
                      isTop10={true}
                      sourceUrl="https://www.netflix.com/tudum/top10/india"
                      onSync={() => handleSyncTop10('netflix')}
                      isSyncing={syncingTop10.netflix}
                    />
                  )}
                </div>

                {/* Continue Watching Section */}
                {continueWatchingItems.length > 0 && (
                  <div id="continue-watching" className="scroll-mt-24">
                    <ContinueWatchingRow
                      userName={user?.name ? user.name.split(' ')[0] : 'You'}
                      items={continueWatchingItems}
                      onPlay={(movie, season, episode) => {
                        handlePlay({
                          ...movie,
                          initialSeason: season ?? movie.initialSeason,
                          initialEpisode: episode ?? movie.initialEpisode
                        });
                      }}
                      onSelectMovie={handleSelectMovie}
                      onRemove={(id) => removeContinueWatching(id)}
                    />
                  </div>
                )}

                {/* Streaming Platform Hubs */}
                <StreamingPlatformLogosBar onSelectPlatform={handleSelectPlatform} />

                {/* Top 10 on Prime Video */}
                {primeTop10.length > 0 && (
                  <MovieRow 
                    title="Top 10 on Prime Video" 
                    movies={primeTop10} 
                    onMovieClick={handleSelectMovie} 
                    onPlay={handlePlay} 
                    isTop10={true}
                    sourceUrl="https://flixpatrol.com/top10/amazon-prime/india/"
                    onSync={() => handleSyncTop10('prime')}
                    isSyncing={syncingTop10.prime}
                  />
                )}

                {/* Top 10 on JioHotstar */}
                {hotstarTop10.length > 0 && (
                  <MovieRow 
                    title="Top 10 on JioHotstar" 
                    movies={hotstarTop10} 
                    onMovieClick={handleSelectMovie} 
                    onPlay={handlePlay} 
                    isTop10={true}
                    sourceUrl="https://www.hotstar.com/in/home"
                    onSync={() => handleSyncTop10('hotstar')}
                    isSyncing={syncingTop10.hotstar}
                  />
                )}

                {rows.map((row) => (
                  row.movies.length > 0 && (
                    <MovieRow 
                      key={row.title}
                      title={row.title} 
                      movies={row.movies} 
                      onMovieClick={handleSelectMovie} 
                      onPlay={handlePlay} 
                    />
                  )
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {selectedMovie && !playingMovie && (
        activePlatform ? (
          <PlatformMovieDetailsModal
            movie={selectedMovie}
            platformId={activePlatform}
            allMovies={movies}
            onClose={() => {
              setSelectedMovie(null);
              clearModalUrl();
            }}
            onPlay={(movieToPlay, s, ep) => {
              handlePlay({
                ...movieToPlay,
                initialSeason: s ?? movieToPlay.initialSeason,
                initialEpisode: ep ?? movieToPlay.initialEpisode
              });
            }}
            onSelectMovie={handleSelectMovie}
            onAddToPlaylist={(m) => handleOpenPlaylists(m)}
            onStartWatchParty={(m, s, ep) => handleStartWatchParty(m, s || 1, ep || 1)}
          />
        ) : (
          <MovieDetails 
            movie={selectedMovie} 
            allMovies={movies} 
            user={user}
            onClose={() => {
              setSelectedMovie(null);
              clearModalUrl();
            }} 
            onPlay={handlePlay}
            onMovieSelect={handleSelectMovie}
            onEdit={handleEdit}
            onAddToPlaylist={(m) => handleOpenPlaylists(m)}
            onStartWatchParty={(m, s, ep) => handleStartWatchParty(m, s || 1, ep || 1)}
            onOpenPerson={(personId, name, roleHint) =>
              setPersonFranchiseTarget({ type: 'person', id: personId, name, roleHint })
            }
            onOpenFranchise={(collectionId, name) =>
              setPersonFranchiseTarget({ type: 'franchise', id: collectionId, name })
            }
          />
        )
      )}

      {playingMovie && (
        <VideoPlayer 
          movie={playingMovie} 
          onClose={() => {
            setPlayingMovie(null);
            if (selectedMovieRef.current) {
              const url = new URL(window.location.href);
              url.searchParams.set('v', selectedMovieRef.current.id);
              url.searchParams.set('autoplay', 'false');
              window.history.replaceState({}, '', url.toString());
            } else {
              clearModalUrl();
            }
          }}
          onOpenChat={() => {
            setChatTab('community');
            setShowChatModal(true);
          }}
          onOpenGoogleChat={() => {
            setChatTab('google');
            setShowChatModal(true);
          }}
          onStartWatchParty={(m, s, ep) => handleStartWatchParty(m, s, ep)}
        />
      )}

      {showUploadModal && user && (
        <UploadModal 
          user={user} 
          initialMode={uploadModalInitialMode}
          initialQuery={uploadModalInitialQuery}
          onClose={() => {
            setShowUploadModal(false);
            setUploadModalInitialQuery(undefined);
            const url = new URL(window.location.href);
            url.searchParams.delete('action');
            url.searchParams.delete('edit');
            window.history.replaceState({}, '', url.toString());
          }} 
          onUpload={(newMovie) => {
            if (editingMovie) {
              setMovies(prev => prev.map(m => m.id === newMovie.id ? newMovie : m));
            } else {
              setMovies(prev => [newMovie, ...prev.filter(m => m.id !== newMovie.id)]);
            }
          }}
          movieToEdit={editingMovie}
        />
      )}

      {showLoginModal && (
        <LoginModal 
          onLogin={(u) => {
            setUser(u);
            setShowLoginModal(false);
          }}
          onClose={() => {
            setShowLoginModal(false);
            setBingrActiveTab('home');
          }}
        />
      )}

      {showAdGuardModal && (
        <AdGuardDnsModal 
          isOpen={showAdGuardModal} 
          onClose={() => setShowAdGuardModal(false)} 
        />
      )}

      {/* Bingr Random Movie Selector Modal */}
      <RandomMovieSelectorModal
        isOpen={showRandomModal}
        onClose={() => {
          setShowRandomModal(false);
          setBingrActiveTab('home');
        }}
        movies={movies}
        onSelectMovie={handleSelectMovie}
        onPlay={handlePlay}
      />

      {/* Bingr Personalized Recommendations Modal */}
      <PersonalizedRecommendationsModal
        isOpen={showRecommendationsModal}
        onClose={() => {
          setShowRecommendationsModal(false);
          setBingrActiveTab('home');
        }}
        movies={movies}
        continueWatchingItems={continueWatchingItems}
        onSelectMovie={handleSelectMovie}
        onPlay={handlePlay}
      />

      {/* Bingr Account & Profile Modal */}
      <AccountInfoModal
        isOpen={showAccountModal}
        onClose={() => {
          setShowAccountModal(false);
          setBingrActiveTab('home');
        }}
        user={user}
        onLoginClick={() => setShowLoginModal(true)}
        onLogout={handleLogout}
        continueWatchingCount={continueWatchingItems.length}
        continueWatchingItems={continueWatchingItems}
        onPlayMovie={handlePlay}
        onSelectMovie={handleSelectMovie}
      />

      {/* Community Live Chat & Google Chat Window */}
      <CommunityChatModal
        isOpen={showChatModal}
        onClose={() => setShowChatModal(false)}
        user={user}
        onLoginClick={() => setShowLoginModal(true)}
        initialTab={chatTab}
      />

      {/* Real-Time Watch Party Rooms */}
      <WatchPartyModal
        isOpen={showWatchPartyModal}
        onClose={() => {
          setShowWatchPartyModal(false);
          setWatchPartyInit({});
          setBingrActiveTab('home');
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('party');
            window.history.replaceState({}, '', url.toString());
          } catch {}
        }}
        user={user}
        catalogMovies={movies}
        initialMovie={watchPartyInit.movie || null}
        initialSeason={watchPartyInit.season || 1}
        initialEpisode={watchPartyInit.episode || 1}
        initialRoomCode={watchPartyInit.roomCode || null}
      />

      {/* Custom Playlists & Collections Hub */}
      <PlaylistsModal
        isOpen={showPlaylistsModal}
        onClose={() => {
          setShowPlaylistsModal(false);
          setPlaylistMovieToAdd(null);
          setInitialPlaylistId(null);
          setBingrActiveTab('home');
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('playlist');
            window.history.replaceState({}, '', url.toString());
          } catch {}
        }}
        user={user}
        catalogMovies={movies}
        movieToAdd={playlistMovieToAdd}
        initialPlaylistId={initialPlaylistId}
        onPlayMovie={(m) => {
          setShowPlaylistsModal(false);
          handlePlay(m);
        }}
        onSelectMovie={(m) => {
          setShowPlaylistsModal(false);
          handleSelectMovie(m);
        }}
        onStartWatchParty={(m) => {
          setShowPlaylistsModal(false);
          handleStartWatchParty(m, 1, 1);
        }}
      />

      {/* Actor, Director & Franchise Saga Explorer */}
      <PersonFranchiseModal
        target={personFranchiseTarget}
        onClose={() => {
          setPersonFranchiseTarget(null);
          if (bingrActiveTab === 'franchises') setBingrActiveTab('home');
        }}
        onChangeTarget={setPersonFranchiseTarget}
        onSelectMovie={(m) => {
          setPersonFranchiseTarget(null);
          handleSelectMovie(m);
        }}
        onPlayMovie={(m) => {
          setPersonFranchiseTarget(null);
          handlePlay(m);
        }}
      />

      {/* PWA Offline Mode Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
};

export default App;
