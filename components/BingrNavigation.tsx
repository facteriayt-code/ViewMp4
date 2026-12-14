import React, { useState } from 'react';
import { Home, Dices, Sparkles, Tv, User as UserIcon, Clapperboard, MessageSquare, Users, ListMusic, Layers } from 'lucide-react';
import { User } from '../types.ts';
import { PlatformId } from '../services/platformCatalog.ts';

export type BingrNavTab = 'home' | 'directory' | 'search' | 'random' | 'recommendations' | 'watchparty' | 'playlists' | 'franchises' | 'hubs' | 'account';

interface BingrNavigationProps {
  activeTab: BingrNavTab;
  onTabChange: (tab: BingrNavTab) => void;
  user: User | null;
  onOpenSearch: () => void;
  onOpenRandom: () => void;
  onOpenRecommendations: () => void;
  onOpenAccount: () => void;
  onOpenDirectory?: () => void;
  onOpenChat?: () => void;
  onOpenGoogleChat?: () => void;
  onOpenWatchParty?: () => void;
  onOpenPlaylists?: () => void;
  onOpenFranchises?: () => void;
  onSelectPlatform?: (platform: PlatformId) => void;
  onGoHome: () => void;
}

export const BingrNavigation: React.FC<BingrNavigationProps> = ({
  activeTab,
  onTabChange,
  user,
  onOpenRandom,
  onOpenRecommendations,
  onOpenAccount,
  onOpenChat,
  onOpenWatchParty,
  onOpenPlaylists,
  onOpenFranchises,
  onSelectPlatform,
  onGoHome
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHubsFlyout, setShowHubsFlyout] = useState(false);

  const navItems = [
    {
      id: 'home' as BingrNavTab,
      label: 'Home',
      icon: Home,
      onClick: () => {
        onTabChange('home');
        onGoHome();
      }
    },
    ...(onOpenWatchParty
      ? [
          {
            id: 'watchparty' as BingrNavTab,
            label: 'Watch Party',
            icon: Users,
            onClick: () => {
              onTabChange('watchparty');
              onOpenWatchParty();
            }
          }
        ]
      : []),
    ...(onOpenPlaylists
      ? [
          {
            id: 'playlists' as BingrNavTab,
            label: 'Playlists',
            icon: ListMusic,
            onClick: () => {
              onTabChange('playlists');
              onOpenPlaylists();
            }
          }
        ]
      : []),
    ...(onOpenFranchises
      ? [
          {
            id: 'franchises' as BingrNavTab,
            label: 'Franchises',
            icon: Layers,
            onClick: () => {
              onTabChange('franchises');
              onOpenFranchises();
            }
          }
        ]
      : []),
    {
      id: 'random' as BingrNavTab,
      label: 'Random Pick',
      icon: Dices,
      onClick: () => {
        onTabChange('random');
        onOpenRandom();
      }
    },
    {
      id: 'recommendations' as BingrNavTab,
      label: 'For You',
      icon: Sparkles,
      onClick: () => {
        onTabChange('recommendations');
        onOpenRecommendations();
      }
    },
    {
      id: 'hubs' as BingrNavTab,
      label: 'Streaming Hubs',
      icon: Tv,
      onClick: () => {
        setShowHubsFlyout((prev) => !prev);
        onTabChange('hubs');
      }
    },
    {
      id: 'account' as BingrNavTab,
      label: user ? user.name.split(' ')[0] : 'Account',
      icon: UserIcon,
      isAvatar: !!user,
      onClick: () => {
        onTabChange('account');
        onOpenAccount();
      }
    }
  ];

  return (
    <>
      {/* Desktop Minimal Dark Left Sidebar */}
      <aside
        className={`hidden md:flex flex-col justify-between fixed left-0 top-0 bottom-0 z-[60] bg-[#08080a]/95 border-r border-white/[0.06] transition-[width] duration-300 ease-out select-none ${
          isExpanded ? 'w-56 shadow-[20px_0_50px_rgba(0,0,0,0.85)] backdrop-blur-2xl' : 'w-20'
        }`}
        onMouseEnter={() => setIsExpanded(true)}
        onMouseLeave={() => {
          setIsExpanded(false);
          setShowHubsFlyout(false);
        }}
      >
        {/* Top Brand Mark */}
        <div className="pt-5 pb-4 w-20 flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={onGoHome}
            className="w-10 h-10 rounded-full bg-white/[0.07] border border-white/15 hover:bg-white/[0.14] flex items-center justify-center text-white transition"
            title="GeminiStream Home"
          >
            <Clapperboard className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="my-auto py-4 w-full flex flex-col space-y-1.5 px-3 relative">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <div key={item.id} className="relative group">
                <button
                  type="button"
                  onClick={item.onClick}
                  className={`w-full flex items-center h-11 rounded-xl px-3 transition-all duration-200 relative ${
                    isActive
                      ? 'bg-white/[0.12] text-white'
                      : 'text-white/55 hover:text-white hover:bg-white/[0.06]'
                  }`}
                  title={item.label}
                >
                  <span className="shrink-0 flex items-center justify-center w-8 h-8">
                    {item.isAvatar && user?.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.name}
                        className="w-6 h-6 rounded-full object-cover border border-white/25"
                      />
                    ) : (
                      <Icon className={`w-5 h-5 ${isActive ? 'text-white stroke-[2.2]' : ''}`} />
                    )}
                  </span>

                  <span
                    className={`ml-3 text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ${
                      isExpanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>

                {!isExpanded && (
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1 bg-[#141418] text-white text-xs font-medium rounded-lg shadow-xl border border-white/10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                    {item.label}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Streaming Hubs Flyout */}
        {showHubsFlyout && (
          <div className="absolute left-20 bottom-16 w-52 bg-[#111114]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl p-1.5 z-[70] space-y-0.5 max-h-[75vh] overflow-y-auto">
            <div className="px-3 py-1.5 text-[11px] font-semibold text-white/45 border-b border-white/10 mb-1">
              Streaming Hubs
            </div>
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
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setShowHubsFlyout(false);
                  onSelectPlatform?.(p.id);
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-white/85 hover:text-white hover:bg-white/10 transition flex items-center gap-2.5"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Bottom Community Chat Trigger */}
        <div className="p-3 w-full shrink-0 border-t border-white/[0.06]">
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="w-full flex items-center h-11 rounded-xl px-3 text-white/60 hover:text-white hover:bg-white/[0.06] transition"
              title="Community Chat"
            >
              <span className="shrink-0 flex items-center justify-center w-8 h-8">
                <MessageSquare className="w-4 h-4" />
              </span>
              <span
                className={`ml-3 text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ${
                  isExpanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
                }`}
              >
                Community
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Minimal Floating Bottom Dock */}
      <div className="md:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] w-[94%] max-w-md">
        <div className="flex items-center justify-around h-14 bg-[#101014]/92 backdrop-blur-2xl border border-white/12 px-1.5 rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.85)]">
          {navItems
            .filter((item) => item.id !== 'hubs' && item.id !== 'random' && item.id !== 'franchises')
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`flex flex-col items-center justify-center min-w-[54px] h-11 rounded-xl transition-all active:scale-95 ${
                    isActive ? 'text-white bg-white/[0.1]' : 'text-white/50 hover:text-white/80'
                  }`}
                  title={item.label}
                >
                  {item.isAvatar && user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-5 h-5 rounded-full object-cover border border-white/30"
                    />
                  ) : (
                    <Icon className={`w-4.5 h-4.5 ${isActive ? 'stroke-[2.2]' : ''}`} />
                  )}
                  <span className="text-[10px] font-medium mt-0.5 leading-none whitespace-nowrap">
                    {item.id === 'watchparty' ? 'Party' : item.label}
                  </span>
                </button>
              );
            })}
        </div>
      </div>
    </>
  );
};

export default BingrNavigation;
