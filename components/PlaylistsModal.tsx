import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  ListMusic,
  Globe,
  Lock,
  Share2,
  Check,
  Trash2,
  Play,
  Users,
  Search,
  ArrowLeft,
  FolderPlus,
  Film,
  Loader2,
} from 'lucide-react';
import { CustomPlaylist, Movie, User } from '../types.ts';
import {
  PLAYLIST_ACCENT_COLORS,
  getLocalPlaylists,
  subscribeToPlaylists,
  createPlaylist,
  updatePlaylist,
  deletePlaylist,
  toggleMovieInPlaylist,
  fetchPublicPlaylists,
  fetchSharedPlaylistById,
  hydrateUserPlaylistsFromCloud,
  playlistItemToMovie,
  getPlaylistShareUrl,
} from '../services/playlistService.ts';

interface PlaylistsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  catalogMovies: Movie[];
  movieToAdd?: Movie | null;
  initialPlaylistId?: string | null;
  onPlayMovie: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
  onStartWatchParty?: (movie: Movie) => void;
}

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=600&auto=format&fit=crop';

export const PlaylistsModal: React.FC<PlaylistsModalProps> = ({
  isOpen,
  onClose,
  user,
  catalogMovies,
  movieToAdd = null,
  initialPlaylistId = null,
  onPlayMovie,
  onSelectMovie,
  onStartWatchParty,
}) => {
  const [myPlaylists, setMyPlaylists] = useState<CustomPlaylist[]>(() => getLocalPlaylists());
  const [communityPlaylists, setCommunityPlaylists] = useState<CustomPlaylist[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [activeTab, setActiveTab] = useState<'mine' | 'community'>('mine');
  const [selectedPlaylist, setSelectedPlaylist] = useState<CustomPlaylist | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form fields
  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [accentInput, setAccentInput] = useState(PLAYLIST_ACCENT_COLORS[0].hex);
  const [isPublicInput, setIsPublicInput] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Add titles drawer inside detail view
  const [showAddTitles, setShowAddTitles] = useState(false);
  const [titleSearch, setTitleSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMyPlaylists(getLocalPlaylists());
    void hydrateUserPlaylistsFromCloud().then((lists) => setMyPlaylists(lists));
    const unsub = subscribeToPlaylists((lists) => {
      setMyPlaylists(lists);
      setSelectedPlaylist((prev) => {
        if (!prev) return null;
        return lists.find((l) => l.id === prev.id) || prev;
      });
    });
    return unsub;
  }, [isOpen]);

  // Load deep-linked shared playlist if initialPlaylistId provided
  useEffect(() => {
    if (!isOpen || !initialPlaylistId) return;
    let active = true;
    fetchSharedPlaylistById(initialPlaylistId).then((pl) => {
      if (active && pl) {
        setSelectedPlaylist(pl);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, initialPlaylistId]);

  // Load community public playlists when tab opened
  useEffect(() => {
    if (!isOpen || activeTab !== 'community') return;
    let active = true;
    setLoadingCommunity(true);
    fetchPublicPlaylists()
      .then((list) => {
        if (active) setCommunityPlaylists(list);
      })
      .finally(() => {
        if (active) setLoadingCommunity(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, activeTab]);

  // Reset form state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setShowCreateForm(false);
      setShowAddTitles(false);
      setTitleSearch('');
      if (!initialPlaylistId) setSelectedPlaylist(null);
    }
  }, [isOpen, initialPlaylistId]);

  const searchableMovies = useMemo(() => {
    const q = titleSearch.trim().toLowerCase();
    const list = q
      ? catalogMovies.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            (m.genre || '').toLowerCase().includes(q)
        )
      : catalogMovies;
    return list.slice(0, 24);
  }, [catalogMovies, titleSearch]);

  if (!isOpen) return null;

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    setIsSaving(true);
    try {
      const created = await createPlaylist(
        {
          title: titleInput,
          description: descInput,
          isPublic: isPublicInput,
          accentColor: accentInput,
          initialMovie: movieToAdd || undefined,
        },
        user
      );
      setTitleInput('');
      setDescInput('');
      setShowCreateForm(false);
      if (!movieToAdd) {
        setSelectedPlaylist(created);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyShareLink = async (playlist: CustomPlaylist) => {
    const url = getPlaylistShareUrl(playlist.id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(playlist.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // ignore
    }
  };

  const isOwnPlaylist = (pl: CustomPlaylist) => myPlaylists.some((m) => m.id === pl.id);

  // ── QUICK PICKER MODE (Adding a specific movie into playlists) ──
  if (movieToAdd && !selectedPlaylist) {
    return (
      <div
        className="fixed inset-0 z-[170] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md bg-[#111218] border border-white/15 rounded-2xl shadow-2xl overflow-hidden text-white"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={movieToAdd.thumbnail || movieToAdd.poster || FALLBACK_POSTER}
                alt={movieToAdd.title}
                className="w-10 h-14 rounded-lg object-cover border border-white/10 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white/50">Save to Collection</p>
                <h3 className="text-sm font-bold text-white truncate">{movieToAdd.title}</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
            {myPlaylists.length === 0 && !showCreateForm ? (
              <div className="py-6 text-center space-y-2">
                <ListMusic className="w-8 h-8 text-white/30 mx-auto" />
                <p className="text-sm font-medium text-white/80">No playlists yet</p>
                <p className="text-xs text-white/50">Create your first themed collection below.</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {myPlaylists.map((pl) => {
                  const hasMovie = pl.items.some((i) => i.id === movieToAdd.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => toggleMovieInPlaylist(pl.id, movieToAdd)}
                      className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition ${
                        hasMovie
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-white'
                          : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-white/85'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: pl.accentColor || '#E50914' }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{pl.title}</p>
                          <p className="text-[11px] text-white/50 tabular-nums">
                            {pl.items.length} {pl.items.length === 1 ? 'title' : 'titles'} ·{' '}
                            {pl.isPublic ? 'Public' : 'Private'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          hasMovie ? 'bg-emerald-500 text-black' : 'bg-white/10 text-white/60'
                        }`}
                      >
                        {hasMovie ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Plus className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {showCreateForm ? (
              <form onSubmit={handleCreatePlaylist} className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-3">
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Collection name (e.g. Weekend Sci-Fi)"
                  maxLength={100}
                  autoFocus
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/40"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {PLAYLIST_ACCENT_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setAccentInput(c.hex)}
                        className={`w-5 h-5 rounded-full transition ${
                          accentInput === c.hex ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={c.label}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPublicInput((p) => !p)}
                    className="text-xs text-white/70 hover:text-white flex items-center gap-1"
                  >
                    {isPublicInput ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{isPublicInput ? 'Public' : 'Private'}</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!titleInput.trim() || isSaving}
                    className="flex-1 py-2 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-bold disabled:opacity-50 transition"
                  >
                    {isSaving ? 'Creating...' : 'Create & Add Title'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="px-3 py-2 rounded-lg bg-white/10 text-xs font-medium text-white/80 hover:bg-white/20 transition"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-white/20 hover:border-white/40 text-xs font-semibold text-white/80 hover:text-white flex items-center justify-center gap-2 transition"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Create New Playlist</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── FULL COLLECTIONS HUB MODAL ──
  return (
    <div
      className="fixed inset-0 z-[165] bg-black/85 backdrop-blur-xl flex items-center justify-center p-2 sm:p-6 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-[#0e0f14] border border-white/15 rounded-2xl shadow-[0_32px_90px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#12131a] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {selectedPlaylist ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedPlaylist(null);
                  setShowAddTitles(false);
                }}
                className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-white transition shrink-0"
                aria-label="Back to collections"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <span className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/10 flex items-center justify-center text-white shrink-0">
                <ListMusic className="w-4 h-4" />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                {selectedPlaylist ? selectedPlaylist.title : 'Playlists & Collections'}
              </h2>
              <p className="text-xs text-white/50 truncate">
                {selectedPlaylist
                  ? `Curated by ${selectedPlaylist.creatorName} · ${selectedPlaylist.items.length} titles`
                  : 'Curate themed watchlists and share them with a single link'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!selectedPlaylist && (
              <button
                type="button"
                onClick={() => setShowCreateForm((prev) => !prev)}
                className="px-3.5 h-9 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Playlist</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
              aria-label="Close playlists"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {selectedPlaylist ? (
            /* ── PLAYLIST DETAIL VIEW ── */
            <div className="space-y-6">
              {/* Hero Banner */}
              <div
                className="relative rounded-2xl overflow-hidden border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
                style={{
                  background: `linear-gradient(135deg, ${selectedPlaylist.accentColor || '#E50914'}28 0%, #14151e 70%)`,
                }}
              >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs text-white/65">
                    <span>{selectedPlaylist.isPublic ? 'Public Collection' : 'Private Collection'}</span>
                    <span>·</span>
                    <span className="tabular-nums">{selectedPlaylist.items.length} titles</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    {selectedPlaylist.title}
                  </h3>
                  {selectedPlaylist.description && (
                    <p className="text-sm text-white/70 leading-relaxed">
                      {selectedPlaylist.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selectedPlaylist.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPlayMovie(playlistItemToMovie(selectedPlaylist.items[0]));
                      }}
                      className="px-4 h-10 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Play className="w-4 h-4 fill-black" />
                      <span>Play First</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopyShareLink(selectedPlaylist)}
                    className="px-3.5 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition"
                  >
                    {copiedId === selectedPlaylist.id ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        <span>Share Link</span>
                      </>
                    )}
                  </button>
                  {isOwnPlaylist(selectedPlaylist) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowAddTitles((p) => !p)}
                        className="px-3.5 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Titles</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void updatePlaylist(selectedPlaylist.id, {
                            isPublic: !selectedPlaylist.isPublic,
                          });
                        }}
                        className="px-3 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium text-white/80 flex items-center gap-1.5 transition"
                        title="Toggle Public / Private visibility"
                      >
                        {selectedPlaylist.isPublic ? (
                          <Globe className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Lock className="w-4 h-4 text-white/60" />
                        )}
                        <span>{selectedPlaylist.isPublic ? 'Public' : 'Private'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deletePlaylist(selectedPlaylist.id);
                          setSelectedPlaylist(null);
                        }}
                        className="w-10 h-10 rounded-xl bg-red-500/10 hover:bg-red-500/25 border border-red-500/25 text-red-400 flex items-center justify-center transition"
                        title="Delete Playlist"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Inline Add Titles Panel */}
              {showAddTitles && isOwnPlaylist(selectedPlaylist) && (
                <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                  <div className="flex items-center gap-2.5 bg-black/50 border border-white/15 rounded-xl px-3.5 h-10">
                    <Search className="w-4 h-4 text-white/50 shrink-0" />
                    <input
                      type="text"
                      value={titleSearch}
                      onChange={(e) => setTitleSearch(e.target.value)}
                      placeholder="Search catalog titles to add..."
                      className="bg-transparent flex-1 text-sm text-white placeholder:text-white/40 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5 max-h-60 overflow-y-auto pr-1">
                    {searchableMovies.map((m) => {
                      const inList = selectedPlaylist.items.some((i) => i.id === m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMovieInPlaylist(selectedPlaylist.id, m)}
                          className={`group text-left rounded-xl overflow-hidden border transition ${
                            inList
                              ? 'border-emerald-400/60 bg-emerald-500/10'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/30'
                          }`}
                        >
                          <div className="relative aspect-[2/3] bg-zinc-900">
                            <img
                              src={m.thumbnail || m.poster || FALLBACK_POSTER}
                              alt={m.title}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                            <span
                              className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center ${
                                inList ? 'bg-emerald-500 text-black' : 'bg-black/75 text-white'
                              }`}
                            >
                              {inList ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Plus className="w-3.5 h-3.5" />}
                            </span>
                          </div>
                          <p className="p-1.5 text-[11px] font-medium text-white truncate">{m.title}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Playlist Items Grid */}
              {selectedPlaylist.items.length === 0 ? (
                <div className="py-12 text-center rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                  <Film className="w-8 h-8 text-white/30 mx-auto" />
                  <p className="text-sm font-semibold text-white">This collection is empty</p>
                  {isOwnPlaylist(selectedPlaylist) && (
                    <button
                      type="button"
                      onClick={() => setShowAddTitles(true)}
                      className="px-4 py-2 rounded-lg bg-white text-black text-xs font-bold hover:bg-zinc-200 transition"
                    >
                      Add Movies & Series
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {selectedPlaylist.items.map((item) => {
                    const asMovie = playlistItemToMovie(item);
                    return (
                      <div
                        key={item.id}
                        className="group rounded-xl overflow-hidden bg-white/[0.03] border border-white/10 hover:border-white/30 transition flex flex-col"
                      >
                        <div
                          onClick={() => {
                            onClose();
                            onSelectMovie(asMovie);
                          }}
                          className="relative aspect-[2/3] bg-zinc-900 cursor-pointer overflow-hidden"
                        >
                          <img
                            src={item.thumbnail || FALLBACK_POSTER}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                          {isOwnPlaylist(selectedPlaylist) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleMovieInPlaylist(selectedPlaylist.id, asMovie);
                              }}
                              title="Remove from playlist"
                              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 hover:bg-red-600 text-white/80 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="p-2.5 space-y-2">
                          <div>
                            <h4 className="text-xs font-semibold text-white truncate">{item.title}</h4>
                            <p className="text-[11px] text-white/50 truncate">
                              {item.year} · {item.isTv ? 'Series' : 'Movie'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onPlayMovie(asMovie);
                              }}
                              className="flex-1 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black text-[11px] font-bold flex items-center justify-center gap-1 transition"
                            >
                              <Play className="w-3 h-3 fill-black" />
                              <span>Watch</span>
                            </button>
                            {onStartWatchParty && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onStartWatchParty(asMovie);
                                }}
                                title="Start Watch Party"
                                className="w-8 h-7 rounded-lg bg-white/10 hover:bg-red-600 text-white flex items-center justify-center transition"
                              >
                                <Users className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ── COLLECTIONS OVERVIEW ── */
            <div className="space-y-5">
              {/* Create Form */}
              {showCreateForm && (
                <form
                  onSubmit={handleCreatePlaylist}
                  className="p-4 sm:p-5 rounded-2xl bg-white/[0.04] border border-white/15 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Create New Collection</h3>
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="text-xs text-white/50 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={titleInput}
                      onChange={(e) => setTitleInput(e.target.value)}
                      placeholder="Collection title (e.g. Best Mind-Bending Thrillers)"
                      maxLength={100}
                      required
                      className="px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/40"
                    />
                    <input
                      type="text"
                      value={descInput}
                      onChange={(e) => setDescInput(e.target.value)}
                      placeholder="Short description (optional)"
                      maxLength={400}
                      className="px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-white/50">Theme:</span>
                      {PLAYLIST_ACCENT_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setAccentInput(c.hex)}
                          className={`w-6 h-6 rounded-full transition ${
                            accentInput === c.hex ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.hex }}
                          title={c.label}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setIsPublicInput((p) => !p)}
                        className="px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/10 text-xs text-white/80 flex items-center gap-1.5"
                      >
                        {isPublicInput ? (
                          <Globe className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-white/60" />
                        )}
                        <span>{isPublicInput ? 'Public (Shareable)' : 'Private'}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={!titleInput.trim() || isSaving}
                        className="px-5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-bold disabled:opacity-50 transition"
                      >
                        {isSaving ? 'Creating...' : 'Create Collection'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Tabs */}
              <div className="inline-flex items-center p-1 rounded-xl bg-white/[0.05] border border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveTab('mine')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                    activeTab === 'mine' ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                  }`}
                >
                  My Playlists ({myPlaylists.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('community')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                    activeTab === 'community' ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                  }`}
                >
                  Community Collections
                </button>
              </div>

              {/* Playlists Grid */}
              {activeTab === 'community' && loadingCommunity ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-white/60">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading public collections...</span>
                </div>
              ) : (() => {
                const list = activeTab === 'mine' ? myPlaylists : communityPlaylists;
                if (list.length === 0) {
                  return (
                    <div className="py-14 text-center rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                      <ListMusic className="w-9 h-9 text-white/30 mx-auto" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-white">
                          {activeTab === 'mine' ? 'No custom playlists yet' : 'No community collections shared yet'}
                        </p>
                        <p className="text-xs text-white/50 max-w-sm mx-auto">
                          Create themed collections like &ldquo;Weekend Anime Binge&rdquo; or &ldquo;Top Crime Thrillers&rdquo; and share them via link.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCreateForm(true)}
                        className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-zinc-200 transition"
                      >
                        Create Your First Playlist
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {list.map((pl) => {
                      const posters = pl.items.slice(0, 4).map((i) => i.thumbnail || FALLBACK_POSTER);
                      return (
                        <div
                          key={pl.id}
                          onClick={() => setSelectedPlaylist(pl)}
                          className="group cursor-pointer rounded-2xl overflow-hidden bg-white/[0.03] border border-white/10 hover:border-white/30 transition flex flex-col"
                        >
                          {/* 4-Poster Collage Cover */}
                          <div className="relative h-36 bg-zinc-950 overflow-hidden">
                            {posters.length > 0 ? (
                              <div className="grid grid-cols-4 h-full w-full gap-0.5">
                                {Array.from({ length: 4 }).map((_, idx) => (
                                  <img
                                    key={idx}
                                    src={posters[idx % posters.length]}
                                    alt={pl.title}
                                    className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition duration-500"
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                  />
                                ))}
                              </div>
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center"
                                style={{
                                  background: `linear-gradient(135deg, ${pl.accentColor || '#E50914'}40, #0d0e14)`,
                                }}
                              >
                                <ListMusic className="w-8 h-8 text-white/40" />
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0e0f14] via-black/30 to-transparent" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopyShareLink(pl);
                              }}
                              className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/75 hover:bg-white hover:text-black text-[11px] font-semibold text-white/90 flex items-center gap-1 transition"
                            >
                              {copiedId === pl.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Share2 className="w-3 h-3" />}
                              <span>{copiedId === pl.id ? 'Copied' : 'Share'}</span>
                            </button>
                          </div>

                          <div className="p-4 space-y-1.5 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: pl.accentColor || '#E50914' }}
                                />
                                <h4 className="text-sm font-bold text-white truncate">{pl.title}</h4>
                              </div>
                              {pl.description && (
                                <p className="text-xs text-white/55 line-clamp-2 mt-1">{pl.description}</p>
                              )}
                            </div>
                            <div className="pt-2 flex items-center justify-between text-[11px] text-white/50">
                              <span className="truncate">By {pl.creatorName}</span>
                              <span className="tabular-nums shrink-0">
                                {pl.items.length} {pl.items.length === 1 ? 'title' : 'titles'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlaylistsModal;
