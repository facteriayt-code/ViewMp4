import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  User as UserIcon,
  Plus,
  LogOut,
  X,
  ChevronDown,
  ShieldCheck,
  MessageSquare,
  Clapperboard,
  Play,
  Info,
  Clock,
  TrendingUp,
  Film,
  Tv,
  Loader2,
  ArrowUpRight,
  SlidersHorizontal,
  Users,
  ListMusic
} from 'lucide-react';
import { User, Movie } from '../types.ts';
import { PlatformId } from '../services/platformCatalog.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { WatchmodeSearchResult, convertSearchResultToMovie } from '../services/watchmodeService.ts';
import { matchesMediaType, matchesCategory } from '../services/streamService.ts';

interface NavbarProps {
  user: User | null;
  onUploadClick: () => void;
  onLoginClick: () => void;
  onLogout: () => void;
  onSearch: (term: string) => void;
  onSelectPlatform?: (platform: PlatformId) => void;
  onOpenDirectory?: () => void;
  isDirectoryActive?: boolean;
  onGoHome?: () => void;
  onAdBlockClick?: () => void;
  onChatClick?: () => void;
  onGoogleChatClick?: () => void;
  onOpenAccount?: () => void;
  onJumpToSection?: (sectionId: string) => void;
  searchTerm?: string;
  catalogMovies?: Movie[];
  apiSearchResults?: WatchmodeSearchResult[];
  isSearchingApi?: boolean;
  onSelectMovie?: (movie: Movie) => void;
  onPlayMovie?: (movie: Movie) => void;
  onOpenWatchParty?: () => void;
  onOpenPlaylists?: () => void;
}

const RECENT_SEARCHES_KEY = 'geministream_recent_searches_v1';

const SPOTLIGHT_TRENDING = [
  { id: 'st-1', query: 'Dune: Part Two', meta: 'Sci-Fi Epic' },
  { id: 'st-2', query: 'The Last of Us', meta: 'Drama Series' },
  { id: 'st-3', query: 'Oppenheimer', meta: 'Biography Drama' },
  { id: 'st-4', query: 'House of the Dragon', meta: 'Fantasy Series' },
  { id: 'st-5', query: 'Stranger Things', meta: 'Sci-Fi Series' },
  { id: 'st-6', query: 'Deadpool & Wolverine', meta: 'Action Comedy' },
  { id: 'st-7', query: 'The Penguin', meta: 'Crime Drama' },
  { id: 'st-8', query: 'Shōgun', meta: 'Historical Drama' }
];

const GENRE_FILTERS = [
  'All',
  'Action',
  'Sci-Fi',
  'Drama',
  'Thriller',
  'Comedy',
  'Crime',
  'Animation',
  'Horror'
];

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=600&auto=format&fit=crop';

const resolvePosterUrl = (raw?: string): string => {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('http')) return trimmed;
  return trimmed.startsWith('/')
    ? `https://image.tmdb.org/t/p/w500${trimmed}`
    : `https://image.tmdb.org/t/p/w500/${trimmed}`;
};

const Navbar: React.FC<NavbarProps> = ({
  user,
  onUploadClick,
  onLoginClick,
  onLogout,
  onSearch,
  onSelectPlatform,
  onGoHome,
  onAdBlockClick,
  onChatClick,
  onGoogleChatClick,
  onOpenAccount,
  onJumpToSection,
  searchTerm: parentSearchTerm = '',
  catalogMovies = [],
  apiSearchResults = [],
  isSearchingApi = false,
  onSelectMovie,
  onPlayMovie,
  onOpenWatchParty,
  onOpenPlaylists
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [searchTerm, setSearchTerm] = useState(parentSearchTerm);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showHubsDropdown, setShowHubsDropdown] = useState(false);
  const [isSearchOverlayOpen, setIsSearchOverlayOpen] = useState(false);
  const [adShieldEnabled, setAdShieldEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('geministream_server_ad_shield');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // Enhanced Spotlight Search state
  const [mediaFilter, setMediaFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.slice(0, 6);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const hubsRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const overlayInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSearchTerm(parentSearchTerm);
  }, [parentSearchTerm]);

  const saveRecentSearch = useCallback((query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setRecentSearches((prev) => {
      const next = [trimmed, ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
  };

  const openSearchOverlay = useCallback(() => {
    setShowHubsDropdown(false);
    setShowDropdown(false);
    setIsSearchOverlayOpen(true);
    setTimeout(() => {
      overlayInputRef.current?.focus();
    }, 35);
  }, []);

  const closeSearchOverlay = useCallback(
    (clearQuery = false) => {
      setIsSearchOverlayOpen(false);
      if (clearQuery) {
        setSearchTerm('');
        onSearch('');
        setMediaFilter('all');
        setGenreFilter('All');
      }
    },
    [onSearch]
  );

  // Scroll listener for navbar backdrop
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Lock body scroll when Spotlight Search Overlay is open
  useEffect(() => {
    if (!isSearchOverlayOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isSearchOverlayOpen]);

  // Listen for global shortcuts (Cmd/Ctrl+K, /, Escape) and custom BingrNavigation open event
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (hubsRef.current && !hubsRef.current.contains(e.target as Node)) {
        setShowHubsDropdown(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isSearchOverlayOpen) {
          closeSearchOverlay(false);
        } else {
          openSearchOverlay();
        }
        return;
      }

      if (e.key === '/' && !isSearchOverlayOpen) {
        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea' && activeTag !== 'select') {
          e.preventDefault();
          openSearchOverlay();
        }
        return;
      }

      if (e.key === 'Escape') {
        setShowHubsDropdown(false);
        setShowDropdown(false);
        if (isSearchOverlayOpen) {
          closeSearchOverlay(false);
        }
      }
    };

    const handleExternalOpenSearch = () => {
      openSearchOverlay();
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('geministream_open_search', handleExternalOpenSearch);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('geministream_open_search', handleExternalOpenSearch);
    };
  }, [isSearchOverlayOpen, openSearchOverlay, closeSearchOverlay]);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    onSearch(value);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    onSearch('');
    setGenreFilter('All');
    overlayInputRef.current?.focus();
  };

  const handleSelectSuggestion = (query: string) => {
    setSearchTerm(query);
    onSearch(query);
    saveRecentSearch(query);
    overlayInputRef.current?.focus();
  };

  // Filtered instant results inside the Spotlight Search Overlay
  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    const cleanQ = q.replace(/[^a-z0-9]/g, '');

    return catalogMovies.filter((m) => {
      const title = (m.title || '').toLowerCase();
      const cleanTitle = title.replace(/[^a-z0-9]/g, '');
      const genre = (m.genre || '').toLowerCase();
      const desc = (m.description || '').toLowerCase();
      const matchesQuery =
        title.includes(q) ||
        (cleanQ.length > 2 && cleanTitle.includes(cleanQ)) ||
        genre.includes(q) ||
        (desc.length > 0 && desc.includes(q));

      if (!matchesQuery) return false;
      if (!matchesMediaType(m, mediaFilter)) return false;
      if (genreFilter !== 'All' && !matchesCategory(m, genreFilter)) return false;
      return true;
    });
  }, [catalogMovies, searchTerm, mediaFilter, genreFilter]);

  const filteredApiMovies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];

    const existingIds = new Set(
      filteredCatalog
        .map((m) => m.watchmodeId)
        .filter((id): id is number => typeof id === 'number' && id > 0)
    );
    const existingKeys = new Set(
      filteredCatalog.map((m) => `${m.title.toLowerCase().trim()}_${m.year || ''}`)
    );

    return apiSearchResults
      .filter((item) => {
        const isTv = item.type === 'tv_series' || item.type === 'tv' || (item as any).is_tv;
        if (mediaFilter === 'tv' && !isTv) return false;
        if (mediaFilter === 'movie' && isTv) return false;

        const title = (item.name || item.title || '').toLowerCase().trim();
        const key = `${title}_${item.year || ''}`;
        if ((item.id && existingIds.has(item.id)) || existingKeys.has(key)) return false;

        if (genreFilter !== 'All') {
          const cat = genreFilter.toLowerCase();
          const text = `${title} ${item.overview || ''}`.toLowerCase();
          if (cat === 'sci-fi') {
            if (!/sci-fi|science fiction|space|alien|future/i.test(text)) return false;
          } else if (cat === 'animation') {
            if (!text.includes('anim')) return false;
          } else if (!text.includes(cat)) {
            return false;
          }
        }
        return true;
      })
      .map((item) => {
        const isTv = item.type === 'tv_series' || item.type === 'tv' || (item as any).is_tv;
        const converted = convertSearchResultToMovie(item);
        const posterRaw =
          item.poster_path ||
          item.imageUrl ||
          item.image_url ||
          (item as any).thumbnail ||
          item.backdropUrl ||
          (item as any).backdrop;
        const resolved = resolvePosterUrl(posterRaw) || converted.thumbnail || FALLBACK_POSTER;
        return {
          ...converted,
          thumbnail: resolved,
          isTv: Boolean(isTv)
        };
      });
  }, [apiSearchResults, searchTerm, mediaFilter, genreFilter, filteredCatalog]);

  const combinedResults = useMemo(() => {
    const merged: Movie[] = [...filteredCatalog];
    const seen = new Set(merged.map((m) => m.id));
    for (const m of filteredApiMovies) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        merged.push(m);
      }
    }
    return merged;
  }, [filteredCatalog, filteredApiMovies]);

  const popularNowPicks = useMemo(() => {
    const filtered = catalogMovies.filter((m) => {
      if (!matchesMediaType(m, mediaFilter)) return false;
      if (genreFilter !== 'All' && !matchesCategory(m, genreFilter)) return false;
      return true;
    });
    return [...filtered].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 6);
  }, [catalogMovies, mediaFilter, genreFilter]);

  const handleOpenMovieDetails = (movie: Movie) => {
    if (searchTerm.trim()) saveRecentSearch(searchTerm);
    setIsSearchOverlayOpen(false);
    onSelectMovie?.(movie);
  };

  const handleTriggerPlay = (movie: Movie) => {
    if (searchTerm.trim()) saveRecentSearch(searchTerm);
    setIsSearchOverlayOpen(false);
    onPlayMovie?.(movie);
  };

  const hasActiveQuery = searchTerm.trim().length > 0;

  return (
    <>
      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 px-3.5 sm:px-6 md:px-10 lg:px-12 md:pl-24 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4 ${
          isScrolled || hasActiveQuery
            ? 'bg-[#08080a]/92 backdrop-blur-xl border-b border-white/[0.08]'
            : 'bg-gradient-to-b from-[#08080a]/90 via-[#08080a]/45 to-transparent'
        }`}
      >
        {/* Left: Crisp Monochrome Brand Mark & Minimal Nav Links */}
        <div className="flex items-center gap-5 xl:gap-8 min-w-0 shrink">
          <button
            type="button"
            onClick={() => {
              closeSearchOverlay(true);
              onGoHome?.();
            }}
            className="flex items-center gap-2 sm:gap-2.5 group shrink-0 focus:outline-none min-h-[40px]"
          >
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/[0.08] border border-white/15 flex items-center justify-center text-white group-hover:bg-white/[0.14] transition shrink-0">
              <Clapperboard className="w-4 h-4 text-white" />
            </span>
            <span className="text-white font-bold text-base sm:text-lg lg:text-xl tracking-tight whitespace-nowrap">
              GeminiStream
            </span>
          </button>

          {/* Desktop Minimal Text Links */}
          <div className="hidden lg:flex items-center gap-5 xl:gap-6 text-sm font-medium text-white/65 shrink-0">
            <button
              type="button"
              onClick={() => {
                closeSearchOverlay(true);
                onGoHome?.();
              }}
              className="text-white hover:text-white transition whitespace-nowrap"
            >
              Home
            </button>

            <button
              type="button"
              onClick={() => {
                closeSearchOverlay(true);
                onJumpToSection?.('row-top-rated-movies');
              }}
              className="hover:text-white transition whitespace-nowrap"
            >
              Movies
            </button>

            <button
              type="button"
              onClick={() => {
                closeSearchOverlay(true);
                onJumpToSection?.('row-top-tv-series');
              }}
              className="hover:text-white transition whitespace-nowrap"
            >
              Series
            </button>

            {/* Streaming Hubs Dropdown */}
            <div className="relative" ref={hubsRef}>
              <button
                type="button"
                onClick={() => setShowHubsDropdown((prev) => !prev)}
                className="hover:text-white transition flex items-center gap-1 whitespace-nowrap"
              >
                <span>Hubs</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showHubsDropdown ? 'rotate-180' : ''}`} />
              </button>

              {showHubsDropdown && (
                <div className="absolute left-0 mt-3 w-56 bg-[#111114]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl p-1.5 z-50 space-y-0.5">
                  {[
                    { id: 'netflix' as PlatformId, name: 'Netflix', color: '#E50914' },
                    { id: 'prime' as PlatformId, name: 'Prime Video', color: '#00A8E1' },
                    { id: 'disney' as PlatformId, name: 'JioHotstar', color: '#E11D74' },
                    { id: 'appletv' as PlatformId, name: 'Apple TV+', color: '#FFFFFF' },
                    { id: 'max' as PlatformId, name: 'Max', color: '#7B2CBF' },
                    { id: 'hulu' as PlatformId, name: 'Hulu', color: '#1CE783' },
                    { id: 'crunchyroll' as PlatformId, name: 'Crunchyroll', color: '#F47521' },
                    { id: 'sonyliv' as PlatformId, name: 'SonyLIV', color: '#F59E0B' },
                    { id: 'zee5' as PlatformId, name: 'ZEE5', color: '#8230C6' }
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setShowHubsDropdown(false);
                        onSelectPlatform?.(item.id);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-white/85 hover:text-white hover:bg-white/10 transition flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                        <span>{item.name}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {onOpenPlaylists && (
              <button
                type="button"
                onClick={() => {
                  closeSearchOverlay(false);
                  onOpenPlaylists();
                }}
                className="hover:text-white transition whitespace-nowrap"
              >
                Playlists
              </button>
            )}

            {onOpenWatchParty && (
              <button
                type="button"
                onClick={() => {
                  closeSearchOverlay(false);
                  onOpenWatchParty();
                }}
                className="hover:text-white transition whitespace-nowrap flex items-center gap-1.5 text-white/80"
              >
                <Users className="w-3.5 h-3.5 text-red-400" />
                <span>Watch Party</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Non-Overlapping Search Trigger + Frosted Ads/Chat Capsule + Account */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Mobile (<sm): Compact circular Search Trigger — never expands into logo */}
          <button
            type="button"
            onClick={openSearchOverlay}
            className={`sm:hidden w-10 h-10 rounded-full border flex items-center justify-center transition active:scale-95 shrink-0 ${
              hasActiveQuery
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/15 text-white/90'
            }`}
            aria-label="Open search"
            title="Search movies and shows"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Tablet & Desktop (sm+): Fixed-proportion Search Bar Trigger — zero overlap */}
          <div className="hidden sm:flex items-center">
            <button
              type="button"
              onClick={openSearchOverlay}
              className="group flex items-center justify-between gap-2 h-10 px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 hover:border-white/30 transition w-44 md:w-52 xl:w-64 text-left"
              aria-label="Search movies and shows"
            >
              <span className="flex items-center gap-2 min-w-0 flex-1">
                <Search className="w-4 h-4 text-white/60 group-hover:text-white transition shrink-0" />
                <span
                  className={`text-xs sm:text-sm truncate ${
                    hasActiveQuery ? 'text-white font-medium' : 'text-white/50 group-hover:text-white/75'
                  }`}
                >
                  {hasActiveQuery ? searchTerm : 'Search titles...'}
                </span>
              </span>
              {hasActiveQuery ? (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchTerm('');
                    onSearch('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation();
                      e.preventDefault();
                      setSearchTerm('');
                      onSearch('');
                    }
                  }}
                  className="p-0.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition shrink-0"
                  aria-label="Clear active search"
                >
                  <X className="w-3.5 h-3.5" />
                </span>
              ) : (
                <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/10 text-[10px] font-medium text-white/50 shrink-0">
                  ⌘K
                </kbd>
              )}
            </button>
          </div>

          {/* Clean Community Chat Button */}
          {onChatClick && (
            <button
              type="button"
              onClick={onChatClick}
              className="w-10 h-10 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 flex items-center justify-center text-white/90 hover:text-white transition active:scale-95 shrink-0"
              title="Community Chat"
              aria-label="Open Community Chat"
            >
              <MessageSquare className="w-4 h-4 fill-white/90 text-white" />
            </button>
          )}

          {/* Desktop Compact Account / Utility Dropdown */}
          <div ref={accountRef} className="relative hidden sm:block shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setShowDropdown((prev) => !prev)}
                className="w-10 h-10 rounded-full border border-white/15 hover:border-white/40 overflow-hidden transition flex items-center justify-center bg-white/[0.06]"
                aria-label="Account menu"
              >
                <img
                  src={
                    user.avatar ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || 'User')}&background=18181b&color=fff`
                  }
                  alt={user.name}
                  className="w-full h-full object-cover"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowDropdown((prev) => !prev)}
                className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 flex items-center justify-center text-white/85 hover:text-white transition"
                aria-label="Account & menu"
                title="Account & Options"
              >
                <UserIcon className="w-4 h-4" />
              </button>
            )}

            {showDropdown && (
              <div className="absolute right-0 mt-3 w-56 bg-[#111114]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl p-1.5 z-50 space-y-0.5">
                {user ? (
                  <div className="px-3 py-2.5 border-b border-white/10 mb-1">
                    <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                    <p className="text-[11px] text-white/45 truncate">{user.email}</p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      onLoginClick();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold bg-white text-black hover:bg-zinc-200 transition mb-1"
                  >
                    Sign In
                  </button>
                )}

                {onOpenAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      onOpenAccount();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-white/85 hover:text-white hover:bg-white/10 transition"
                  >
                    Account & Watchlist
                  </button>
                )}

                {onOpenPlaylists && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      onOpenPlaylists();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-white/85 hover:text-white hover:bg-white/10 transition flex items-center gap-2"
                  >
                    <ListMusic className="w-3.5 h-3.5 text-amber-400" />
                    <span>My Playlists &amp; Collections</span>
                  </button>
                )}

                {onOpenWatchParty && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      onOpenWatchParty();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-white/85 hover:text-white hover:bg-white/10 transition flex items-center gap-2"
                  >
                    <Users className="w-3.5 h-3.5 text-red-400" />
                    <span>Watch Party Rooms</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowDropdown(false);
                    onUploadClick();
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs text-white/85 hover:text-white hover:bg-white/10 transition flex items-center gap-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Import / Upload Title</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAdShieldEnabled((prev) => {
                      const next = !prev;
                      try {
                        localStorage.setItem('geministream_server_ad_shield', String(next));
                      } catch {}
                      return next;
                    });
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs text-white/85 hover:text-white hover:bg-white/10 transition flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className={`w-3.5 h-3.5 ${adShieldEnabled ? 'text-emerald-400' : 'text-white/50'}`} />
                    <span>Ad Shield</span>
                  </span>
                  <span className={`text-[11px] font-bold ${adShieldEnabled ? 'text-emerald-400' : 'text-white/45'}`}>
                    {adShieldEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                {onAdBlockClick && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      onAdBlockClick();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-white/85 hover:text-white hover:bg-white/10 transition flex items-center gap-2"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>AdGuard DNS Setup</span>
                  </button>
                )}

                {onGoogleChatClick && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      onGoogleChatClick();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-white/85 hover:text-white hover:bg-white/10 transition flex items-center gap-2"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Google Chat Spaces</span>
                  </button>
                )}

                <div className="px-1 py-1 border-t border-white/10 mt-1">
                  <PWAInstallButton variant="dropdown" />
                </div>

                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      onLogout();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-red-400 hover:bg-red-500/10 transition flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Portaled Spotlight Search Overlay — Zero Navbar/Sidebar Overlap on All Screens */}
      {isSearchOverlayOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-xl flex items-start justify-center sm:pt-12 sm:px-4 md:px-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeSearchOverlay(false);
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Search GeminiStream"
          >
            <div className="w-full h-full sm:h-auto sm:max-h-[84vh] sm:max-w-4xl bg-[#0e0e12] sm:border sm:border-white/15 sm:rounded-2xl shadow-[0_32px_100px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden">
              {/* Top Search Bar */}
              <div className="flex items-center gap-3 px-4 sm:px-5 h-16 border-b border-white/10 bg-[#121217] shrink-0">
                {isSearchingApi ? (
                  <Loader2 className="w-5 h-5 text-white/75 animate-spin shrink-0" />
                ) : (
                  <Search className="w-5 h-5 text-white/55 shrink-0" />
                )}

                <input
                  ref={overlayInputRef}
                  id="main-search-input"
                  type="text"
                  value={searchTerm}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchTerm.trim()) {
                      saveRecentSearch(searchTerm);
                    }
                  }}
                  placeholder="Search movies, series, genres..."
                  className="flex-1 min-w-0 bg-transparent border-none text-base sm:text-lg text-white placeholder:text-white/40 focus:outline-none"
                  autoComplete="off"
                />

                {hasActiveQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition shrink-0"
                    aria-label="Clear search query"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => closeSearchOverlay(false)}
                  className="px-3 h-9 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white/80 hover:text-white transition shrink-0"
                >
                  Close
                </button>
              </div>

              {/* Filter Strip: Media Type Segmented Control + Genre Filters */}
              <div className="px-4 sm:px-5 py-3 border-b border-white/[0.08] bg-[#101015] flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.06] border border-white/10 self-start shrink-0">
                  {[
                    { id: 'all' as const, label: 'All' },
                    { id: 'movie' as const, label: 'Movies', icon: Film },
                    { id: 'tv' as const, label: 'Series', icon: Tv }
                  ].map((tab) => {
                    const active = mediaFilter === tab.id;
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMediaFilter(tab.id)}
                        className={`px-3 h-8 rounded-md text-xs font-medium transition flex items-center gap-1.5 ${
                          active
                            ? 'bg-white text-black font-semibold'
                            : 'text-white/65 hover:text-white'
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
                  {GENRE_FILTERS.map((genre) => {
                    const active = genreFilter === genre;
                    return (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => setGenreFilter(genre)}
                        className={`px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap transition shrink-0 ${
                          active
                            ? 'bg-white/15 text-white border border-white/30'
                            : 'text-white/60 hover:text-white hover:bg-white/[0.06] border border-transparent'
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Results & Discovery Body */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 sm:py-5 space-y-6">
                {!hasActiveQuery ? (
                  <>
                    {/* Recent Searches */}
                    {recentSearches.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Recent Searches</span>
                          </h3>
                          <button
                            type="button"
                            onClick={clearRecentSearches}
                            className="text-xs text-white/50 hover:text-white transition"
                          >
                            Clear
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {recentSearches.map((item) => (
                            <button
                              key={item}
                              type="button"
                              onClick={() => handleSelectSuggestion(item)}
                              className="px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white/85 hover:text-white transition flex items-center gap-2"
                            >
                              <Clock className="w-3 h-3 text-white/45" />
                              <span>{item}</span>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Discovery Two-Column Grid: Trending Searches + Popular Right Now */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      {/* Trending Searches */}
                      <section className="lg:col-span-5 space-y-2.5">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>Trending Searches</span>
                        </h3>

                        <div className="space-y-1">
                          {SPOTLIGHT_TRENDING.map((entry, idx) => (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => handleSelectSuggestion(entry.query)}
                              className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.07] transition text-left group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-5 text-xs font-semibold text-white/40 group-hover:text-white tabular-nums">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-white truncate">
                                    {entry.query}
                                  </p>
                                  <p className="text-xs text-white/45 truncate">
                                    {entry.meta}
                                  </p>
                                </div>
                              </div>
                              <ArrowUpRight className="w-4 h-4 text-white/30 group-hover:text-white transition shrink-0" />
                            </button>
                          ))}
                        </div>
                      </section>

                      {/* Popular Right Now */}
                      <section className="lg:col-span-7 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50">
                            Popular Right Now
                          </h3>
                          <span className="text-xs text-white/40">
                            {genreFilter === 'All' ? 'Ready to stream' : genreFilter}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {popularNowPicks.map((movie) => {
                            const posterSrc =
                              resolvePosterUrl(movie.thumbnail) ||
                              resolvePosterUrl(movie.backdrop) ||
                              FALLBACK_POSTER;
                            return (
                              <div
                                key={movie.id}
                                onClick={() => handleOpenMovieDetails(movie)}
                                className="group cursor-pointer rounded-xl overflow-hidden bg-white/[0.03] border border-white/[0.08] hover:border-white/25 transition flex flex-col"
                              >
                                <div className="relative aspect-[2/3] w-full bg-zinc-900 overflow-hidden">
                                  <img
                                    src={posterSrc}
                                    alt={movie.title}
                                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.src = FALLBACK_POSTER;
                                    }}
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80 group-hover:opacity-100 transition" />
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleTriggerPlay(movie);
                                    }}
                                    className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-lg opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition active:scale-95"
                                    aria-label={`Play ${movie.title}`}
                                  >
                                    <Play className="w-4 h-4 fill-black ml-0.5" />
                                  </button>
                                </div>
                                <div className="p-2.5">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {movie.title}
                                  </p>
                                  <p className="text-[11px] text-white/50 truncate mt-0.5">
                                    {movie.year || 2024} · {movie.genre?.split(/[,/]/)[0]?.trim() || 'Stream'}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    </div>
                  </>
                ) : (
                  /* Active Query Results */
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs sm:text-sm text-white/65">
                        {isSearchingApi && combinedResults.length === 0 ? (
                          <span>Searching catalog &amp; global database for &ldquo;{searchTerm}&rdquo;...</span>
                        ) : (
                          <span>
                            Showing <strong className="text-white">{combinedResults.length}</strong>{' '}
                            {combinedResults.length === 1 ? 'result' : 'results'} for &ldquo;
                            <strong className="text-white">{searchTerm}</strong>&rdquo;
                          </span>
                        )}
                      </p>

                      {combinedResults.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            saveRecentSearch(searchTerm);
                            closeSearchOverlay(false);
                          }}
                          className="text-xs font-medium text-white/75 hover:text-white underline underline-offset-4 shrink-0"
                        >
                          View full page
                        </button>
                      )}
                    </div>

                    {isSearchingApi && combinedResults.length === 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                        {Array.from({ length: 8 }).map((_, i) => (
                          <div
                            key={i}
                            className="rounded-xl overflow-hidden bg-white/[0.04] border border-white/[0.06] animate-pulse"
                          >
                            <div className="aspect-[2/3] bg-white/[0.06]" />
                            <div className="p-2.5 space-y-2">
                              <div className="h-3.5 w-3/4 rounded bg-white/[0.08]" />
                              <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : combinedResults.length === 0 ? (
                      <div className="py-12 px-4 text-center rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-3">
                        <div className="w-11 h-11 rounded-full bg-white/[0.07] flex items-center justify-center mx-auto text-white/60">
                          <Search className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-white">
                            No matches for &ldquo;{searchTerm}&rdquo;
                          </p>
                          <p className="text-xs text-white/50 max-w-sm mx-auto">
                            Try adjusting the media type or genre filter, or search for a different title.
                          </p>
                        </div>
                        {(mediaFilter !== 'all' || genreFilter !== 'All') && (
                          <button
                            type="button"
                            onClick={() => {
                              setMediaFilter('all');
                              setGenreFilter('All');
                            }}
                            className="px-4 py-2 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition"
                          >
                            Reset filters
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                        {combinedResults.slice(0, 24).map((movie) => {
                          const posterSrc =
                            resolvePosterUrl(movie.thumbnail) ||
                            resolvePosterUrl(movie.backdrop) ||
                            FALLBACK_POSTER;
                          const isSeries = Boolean(movie.isTv || movie.type === 'tv_series' || movie.type === 'tv');
                          return (
                            <div
                              key={movie.id}
                              onClick={() => handleOpenMovieDetails(movie)}
                              className="group rounded-xl overflow-hidden bg-white/[0.03] border border-white/[0.08] hover:border-white/25 transition cursor-pointer flex flex-col"
                            >
                              <div className="relative aspect-[2/3] w-full bg-zinc-900 overflow-hidden">
                                <img
                                  src={posterSrc}
                                  alt={movie.title}
                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    e.currentTarget.src = FALLBACK_POSTER;
                                  }}
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20" />
                                {typeof movie.userRating === 'number' && movie.userRating > 0 && (
                                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-amber-300">
                                    ★ {movie.userRating.toFixed(1)}
                                  </span>
                                )}
                              </div>

                              <div className="p-2.5 flex flex-col justify-between flex-1 gap-2">
                                <div>
                                  <h4 className="text-xs sm:text-sm font-semibold text-white truncate">
                                    {movie.title}
                                  </h4>
                                  <p className="text-[11px] text-white/50 truncate mt-0.5">
                                    {movie.year || 'HD'} · {isSeries ? 'Series' : 'Movie'}
                                    {movie.genre ? ` · ${movie.genre.split(/[,/]/)[0].trim()}` : ''}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleTriggerPlay(movie);
                                    }}
                                    className="flex-1 h-8 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-semibold flex items-center justify-center gap-1 transition active:scale-95"
                                  >
                                    <Play className="w-3 h-3 fill-black" />
                                    <span>Play</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenMovieDetails(movie);
                                    }}
                                    className="w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-white/85 flex items-center justify-center transition"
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
                    )}
                  </section>
                )}
              </div>

              {/* Subtle Footer Hint */}
              <div className="hidden sm:flex items-center justify-between px-5 py-2.5 border-t border-white/[0.08] bg-[#0b0b0f] text-[11px] text-white/40 shrink-0">
                <span>Press ESC to close</span>
                <span>{catalogMovies.length + apiSearchResults.length} indexed titles available</span>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default Navbar;
