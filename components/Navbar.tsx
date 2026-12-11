import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  User as UserIcon,
  Plus,
  LogOut,
  X,
  ChevronDown,
  ShieldCheck,
  MessageSquare,
  Clapperboard
} from 'lucide-react';
import { User, Movie } from '../types.ts';
import { PlatformId } from '../services/platformCatalog.ts';
import { SearchBoxResults } from './SearchBoxResults.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { WatchmodeSearchResult } from '../services/watchmodeService.ts';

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
  adsEnabled?: boolean;
  onToggleAds?: () => void;
  searchTerm?: string;
  catalogMovies?: Movie[];
  apiSearchResults?: WatchmodeSearchResult[];
  isSearchingApi?: boolean;
  onSelectMovie?: (movie: Movie) => void;
  onPlayMovie?: (movie: Movie) => void;
}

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
  adsEnabled = true,
  onToggleAds,
  searchTerm: parentSearchTerm = '',
  catalogMovies = [],
  apiSearchResults = [],
  isSearchingApi = false,
  onSelectMovie,
  onPlayMovie
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [searchTerm, setSearchTerm] = useState(parentSearchTerm);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showHubsDropdown, setShowHubsDropdown] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const hubsRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSearchTerm(parentSearchTerm);
    if (parentSearchTerm.trim().length > 0) {
      setIsSearchOpen(true);
    }
  }, [parentSearchTerm]);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (hubsRef.current && !hubsRef.current.contains(e.target as Node)) {
        setShowHubsDropdown(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
        if (!searchTerm.trim()) {
          setIsSearchOpen(false);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowHubsDropdown(false);
        setShowDropdown(false);
        setIsSearchFocused(false);
        if (!searchTerm.trim()) {
          setIsSearchOpen(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [searchTerm]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(value);
    onSearch(value);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    onSearch('');
    setIsSearchFocused(false);
    setIsSearchOpen(false);
  };

  const openSearchBar = () => {
    setIsSearchOpen(true);
    setIsSearchFocused(true);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
  };

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 px-4 sm:px-8 md:px-12 lg:px-14 md:pl-24 py-3.5 sm:py-4 flex items-center justify-between gap-3 ${
        isScrolled || searchTerm.trim().length > 0
          ? 'bg-[#08080a]/90 backdrop-blur-xl border-b border-white/[0.08]'
          : 'bg-gradient-to-b from-[#08080a]/90 via-[#08080a]/45 to-transparent'
      }`}
    >
      {/* Left: Crisp Monochrome Brand Mark & Clean Wordmark */}
      <div className="flex items-center gap-8 min-w-0">
        <button
          type="button"
          onClick={() => {
            handleClearSearch();
            onGoHome?.();
          }}
          className="flex items-center gap-2.5 group shrink-0 focus:outline-none"
        >
          <span className="w-9 h-9 rounded-full bg-white/[0.08] border border-white/15 flex items-center justify-center text-white group-hover:bg-white/[0.14] transition">
            <Clapperboard className="w-4 h-4 text-white" />
          </span>
          <span className="text-white font-bold text-lg sm:text-xl tracking-tight whitespace-nowrap">
            GeminiStream
          </span>
        </button>

        {/* Desktop Minimal Text Links */}
        <div className="hidden lg:flex items-center gap-6 text-sm font-medium text-white/65">
          <button
            type="button"
            onClick={() => {
              handleClearSearch();
              onGoHome?.();
            }}
            className="text-white hover:text-white transition whitespace-nowrap"
          >
            Home
          </button>

          <button
            type="button"
            onClick={() => {
              handleClearSearch();
              onJumpToSection?.('row-top-rated-movies');
            }}
            className="hover:text-white transition whitespace-nowrap"
          >
            Movies
          </button>

          <button
            type="button"
            onClick={() => {
              handleClearSearch();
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
              <div className="absolute left-0 mt-3 w-52 bg-[#111114]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl p-1.5 z-50 space-y-0.5">
                {[
                  { id: 'netflix' as PlatformId, name: 'Netflix', color: '#E50914' },
                  { id: 'prime' as PlatformId, name: 'Prime Video', color: '#00A8E1' },
                  { id: 'disney' as PlatformId, name: 'JioHotstar', color: '#E11D74' },
                  { id: 'appletv' as PlatformId, name: 'Apple TV+', color: '#FFFFFF' },
                  { id: 'max' as PlatformId, name: 'Max', color: '#7B2CBF' },
                  { id: 'hulu' as PlatformId, name: 'Hulu', color: '#1CE783' }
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
        </div>
      </div>

      {/* Right: Search + Signature Dark Frosted Capsule (Chat + Ads Toggle) + Account */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Expandable Search Control */}
        <div ref={searchContainerRef} className="relative flex items-center">
          {isSearchOpen ? (
            <div className="flex items-center h-10 px-3 bg-[#121216]/95 border border-white/20 focus-within:border-white/45 rounded-full w-44 sm:w-64 md:w-72 transition-all">
              <Search className="w-4 h-4 text-white/60 shrink-0" />
              <input
                ref={searchInputRef}
                id="main-search-input"
                type="text"
                placeholder="Search movies & shows..."
                className="bg-transparent border-none focus:outline-none text-xs sm:text-sm ml-2 w-full min-w-0 placeholder:text-white/40 text-white"
                value={searchTerm}
                onChange={handleSearchChange}
                onFocus={() => setIsSearchFocused(true)}
              />
              <button
                type="button"
                onClick={handleClearSearch}
                className="p-1 text-white/55 hover:text-white transition shrink-0"
                aria-label="Close search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openSearchBar}
              className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 flex items-center justify-center text-white/85 hover:text-white transition active:scale-95"
              aria-label="Search movies and shows"
              title="Search"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* Trending Searches Dropdown when open & empty */}
          {isSearchOpen && isSearchFocused && !searchTerm.trim() && (
            <div className="fixed inset-x-3 top-[64px] max-w-[calc(100vw-1.5rem)] mx-auto sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:w-[460px] sm:max-w-[min(460px,calc(100vw-2rem))] mt-2 z-[150] bg-[#101014]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_25px_80px_rgba(0,0,0,0.95)] overflow-hidden">
              <SearchBoxResults
                searchTerm=""
                catalogMovies={catalogMovies}
                apiSearchResults={apiSearchResults}
                isSearchingApi={isSearchingApi}
                onSelectMovie={(movie) => {
                  setIsSearchFocused(false);
                  setIsSearchOpen(false);
                  onSelectMovie?.(movie);
                }}
                onPlay={(movie) => {
                  setIsSearchFocused(false);
                  setIsSearchOpen(false);
                  onPlayMovie?.(movie);
                }}
                onClose={() => {
                  setIsSearchFocused(false);
                  setIsSearchOpen(false);
                }}
                isDropdown={true}
                isInputFocused={true}
                onSelectQuery={(query) => {
                  setSearchTerm(query);
                  onSearch(query);
                  setIsSearchFocused(false);
                }}
              />
            </div>
          )}
        </div>

        {/* Signature Frosted Pill Capsule: Community Chat + Ads On/Off Toggle */}
        <div
          className={`flex items-center gap-2.5 sm:gap-3 h-10 px-3 sm:px-3.5 rounded-full bg-[#121216]/80 backdrop-blur-xl border border-white/15 shadow-lg ${
            isSearchOpen ? 'hidden sm:flex' : 'flex'
          }`}
        >
          {onChatClick && (
            <button
              type="button"
              onClick={onChatClick}
              className="w-7 h-7 rounded-full flex items-center justify-center text-white/90 hover:text-white hover:bg-white/10 transition active:scale-95"
              title="Community Chat"
              aria-label="Open Community Chat"
            >
              <MessageSquare className="w-4 h-4 fill-white/90 text-white" />
            </button>
          )}

          {onToggleAds && (
            <button
              type="button"
              role="switch"
              aria-checked={adsEnabled}
              onClick={onToggleAds}
              className="flex items-center gap-2 focus:outline-none group"
              title={adsEnabled ? 'Turn off homepage ads' : 'Turn on homepage ads'}
            >
              <span className="text-xs font-medium text-white/90 whitespace-nowrap select-none">
                {adsEnabled ? 'Ads on' : 'Ads off'}
              </span>
              <span
                className={`relative inline-flex items-center w-10 h-5.5 rounded-full transition-colors duration-200 p-0.5 ${
                  adsEnabled ? 'bg-white' : 'bg-white/20'
                }`}
              >
                <span
                  className={`inline-block w-4.5 h-4.5 rounded-full transition-transform duration-200 shadow-sm ${
                    adsEnabled ? 'translate-x-[18px] bg-[#141418]' : 'translate-x-0 bg-white'
                  }`}
                />
              </span>
            </button>
          )}
        </div>

        {/* Desktop Compact Account / Utility Dropdown */}
        <div ref={accountRef} className="relative hidden sm:block">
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
  );
};

export default Navbar;
