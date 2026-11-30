import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Folder,
  Film,
  FileText,
  File,
  Play,
  Download,
  ChevronRight,
  ArrowLeft,
  RefreshCw,
  Search,
  X,
  HardDrive,
  ExternalLink,
  Loader2,
  AlertCircle,
  Subtitles,
  ArrowUpDown,
} from 'lucide-react';
import { Movie } from '../types.ts';
import {
  browseMovieDirectory,
  resolveDirectoryFolder,
  searchMovieDirectory,
  directoryVideoToMovie,
  DIRECTORY_QUICK_SECTIONS,
  DirectoryItem,
  DirectoryBrowseResponse,
} from '../services/movieDirectoryService.ts';

interface MovieDirectoryViewProps {
  onPlay: (movie: Movie) => void;
  onBackHome: () => void;
}

type SortMode = 'default' | 'name-asc' | 'newest' | 'size-desc';

function formatDate(ts: number | null): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

export const MovieDirectoryView: React.FC<MovieDirectoryViewProps> = ({
  onPlay,
  onBackHome,
}) => {
  const [currentPath, setCurrentPath] = useState<string>('/Movies/');
  const [directoryData, setDirectoryData] = useState<DirectoryBrowseResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [sortMode, setSortMode] = useState<SortMode>('default');

  // Full directory search state
  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');
  const [isGlobalSearching, setIsGlobalSearching] = useState<boolean>(false);
  const [globalSearchResults, setGlobalSearchResults] = useState<DirectoryItem[] | null>(null);
  const [indexedTotal, setIndexedTotal] = useState<number>(0);
  const [globalSearchError, setGlobalSearchError] = useState<string | null>(null);

  // Quick-play resolving state (for 1-click playing a movie folder)
  const [resolvingHref, setResolvingHref] = useState<string | null>(null);
  const [resolveNotice, setResolveNotice] = useState<string | null>(null);

  const loadDirectory = useCallback(async (pathToLoad: string, forceRefresh = false) => {
    setIsLoading(true);
    setError(null);
    setResolveNotice(null);
    try {
      const data = await browseMovieDirectory(pathToLoad, forceRefresh);
      setDirectoryData(data);
      setCurrentPath(data.path);
    } catch (err: any) {
      setError(err?.message || 'Unable to load directory from fs.plus.net.bd');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory('/Movies/');
  }, [loadDirectory]);

  const handleNavigate = (path: string) => {
    setGlobalSearchResults(null);
    setGlobalSearchError(null);
    setFilterQuery('');
    loadDirectory(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGlobalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearchQuery.trim();
    if (q.length < 2) {
      setGlobalSearchResults(null);
      setGlobalSearchError(null);
      return;
    }
    setIsGlobalSearching(true);
    setGlobalSearchError(null);
    try {
      const res = await searchMovieDirectory(q);
      setGlobalSearchResults(res.results);
      setIndexedTotal(res.indexedCount);
    } catch (err: any) {
      setGlobalSearchError(err?.message || 'Directory search failed.');
    } finally {
      setIsGlobalSearching(false);
    }
  };

  const clearGlobalSearch = () => {
    setGlobalSearchQuery('');
    setGlobalSearchResults(null);
    setGlobalSearchError(null);
  };

  // Find a matching subtitle in the current folder when playing a direct video file
  const findSiblingSubtitle = (videoItem: DirectoryItem): string | null => {
    if (!directoryData?.items) return null;
    const subtitles = directoryData.items.filter((i) => i.type === 'subtitle');
    if (subtitles.length === 0) return null;
    const baseName = videoItem.name.replace(/\.[^.]+$/, '').toLowerCase();
    const exact = subtitles.find((s) => s.name.replace(/\.[^.]+$/, '').toLowerCase() === baseName);
    return (exact || subtitles[0]).href;
  };

  const handlePlayFile = (item: DirectoryItem) => {
    if (!item.directUrl) return;
    const siblingSub = findSiblingSubtitle(item);
    const parentCrumb = directoryData?.breadcrumbs?.[directoryData.breadcrumbs.length - 1];
    const parentLooksLikeMovieFolder =
      parentCrumb &&
      parentCrumb.path !== '/' &&
      !/^\/(Movies|TV-Series|Video%20%26%20Documentary)\/([^/]+\/)?(\d{4}(-\d{4})?\/)?$/i.test(parentCrumb.path);

    const movie = directoryVideoToMovie(item, {
      titleOverride: parentLooksLikeMovieFolder ? parentCrumb.label : undefined,
      subtitleHref: siblingSub,
    });
    onPlay(movie);
  };

  const handleQuickPlayFolder = async (folderItem: DirectoryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setResolvingHref(folderItem.href);
    setResolveNotice(null);
    try {
      const resolved = await resolveDirectoryFolder(folderItem.href);
      if (resolved.videos.length > 0) {
        const primaryVideo = resolved.videos[0];
        const primarySub = resolved.subtitles[0]?.href || null;
        const movie = directoryVideoToMovie(primaryVideo, {
          titleOverride: resolved.title || folderItem.displayName,
          yearOverride: resolved.year || folderItem.year,
          tmdbIdOverride: resolved.tmdbId || folderItem.tmdbId,
          subtitleHref: primarySub,
        });
        onPlay(movie);
      } else {
        // Folder has subfolders (e.g. seasons or years) — navigate into it instead
        handleNavigate(folderItem.href);
      }
    } catch {
      setResolveNotice(`Could not inspect "${folderItem.displayName}". Opening folder instead.`);
      handleNavigate(folderItem.href);
    } finally {
      setResolvingHref(null);
    }
  };

  // Detect whether folders in the current directory look like playable title folders (depth >= 3 or search results)
  const canQuickPlayFolders = useMemo(() => {
    if (globalSearchResults !== null) return true;
    const segments = currentPath.split('/').filter(Boolean);
    return segments.length >= 3;
  }, [currentPath, globalSearchResults]);

  const displayedItems = useMemo(() => {
    const sourceList = globalSearchResults !== null ? globalSearchResults : directoryData?.items || [];
    const q = filterQuery.trim().toLowerCase();
    const filtered = q
      ? sourceList.filter(
          (item) =>
            item.displayName.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q) ||
            (item.category || '').toLowerCase().includes(q)
        )
      : sourceList;

    if (sortMode === 'default') return filtered;

    const copy = [...filtered];
    if (sortMode === 'name-asc') {
      copy.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { numeric: true }));
    } else if (sortMode === 'newest') {
      copy.sort((a, b) => (b.modifiedAt || 0) - (a.modifiedAt || 0));
    } else if (sortMode === 'size-desc') {
      copy.sort((a, b) => (b.size || 0) - (a.size || 0));
    }
    return copy;
  }, [directoryData, globalSearchResults, filterQuery, sortMode]);

  const folderCount = useMemo(
    () => displayedItems.filter((i) => i.type === 'folder').length,
    [displayedItems]
  );
  const videoCount = useMemo(
    () => displayedItems.filter((i) => i.type === 'video').length,
    [displayedItems]
  );

  return (
    <section className="min-h-screen bg-[#090b10] text-zinc-100 pt-20 sm:pt-24 pb-24 px-4 sm:px-8 lg:px-12">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-white/10">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white transition whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Home</span>
              </button>
              <a
                href={`https://fs.plus.net.bd${currentPath}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition whitespace-nowrap shrink-0"
              >
                <HardDrive className="w-3.5 h-3.5 text-red-500" />
                <span className="font-mono">fs.plus.net.bd</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Plus.net.bd Movie Directory
            </h1>
            <p className="text-sm text-zinc-400 max-w-2xl">
              Direct HTTP media index connected via server cache. Browse movies, TV series, and documentaries or stream MP4/MKV files directly with zero ads.
            </p>
          </div>

          {/* Global Directory Search Form */}
          <form onSubmit={handleGlobalSearch} className="w-full md:w-96 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={globalSearchQuery}
                  onChange={(e) => setGlobalSearchQuery(e.target.value)}
                  placeholder="Search 2024–2026 movies & series..."
                  className="w-full bg-[#11141d] border border-white/15 focus:border-red-500 rounded-lg pl-9 pr-8 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition"
                />
                {globalSearchQuery && (
                  <button
                    type="button"
                    onClick={clearGlobalSearch}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                    aria-label="Clear directory search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={isGlobalSearching || globalSearchQuery.trim().length < 2}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-sm font-semibold transition whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                {isGlobalSearching ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching</span>
                  </>
                ) : (
                  <span>Search</span>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Quick Section Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {DIRECTORY_QUICK_SECTIONS.map((sec) => {
            const isActive =
              globalSearchResults === null &&
              (currentPath === sec.path || currentPath.startsWith(sec.path));
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleNavigate(sec.path)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 border ${
                  isActive
                    ? 'bg-red-600 text-white border-red-500'
                    : 'bg-[#11141d] text-zinc-300 border-white/10 hover:border-white/25 hover:text-white'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        {/* Breadcrumb + Filter + Sort Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#11141d] border border-white/10 rounded-xl px-4 py-3">
          {/* Breadcrumbs or Search Header */}
          {globalSearchResults !== null ? (
            <div className="flex items-center flex-wrap gap-2 text-sm">
              <span className="font-semibold text-white">
                Search results for “{globalSearchQuery}”
              </span>
              <span className="text-zinc-500">·</span>
              <span className="text-xs text-zinc-400 font-mono tabular-nums">
                {displayedItems.length} matches across {indexedTotal.toLocaleString()} indexed titles
              </span>
              <button
                type="button"
                onClick={clearGlobalSearch}
                className="ml-2 text-xs text-red-400 hover:text-red-300 font-semibold"
              >
                Exit search
              </button>
            </div>
          ) : (
            <nav className="flex items-center flex-wrap gap-1 text-sm min-w-0" aria-label="Directory breadcrumb">
              {directoryData?.parentPath && (
                <button
                  type="button"
                  onClick={() => handleNavigate(directoryData.parentPath!)}
                  className="mr-1.5 p-1.5 rounded-md bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition"
                  title="Up one folder"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              )}
              {(directoryData?.breadcrumbs || [{ label: 'Directory', path: '/' }]).map((crumb, idx, arr) => {
                const isLast = idx === arr.length - 1;
                return (
                  <React.Fragment key={crumb.path}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />}
                    <button
                      type="button"
                      onClick={() => handleNavigate(crumb.path)}
                      disabled={isLast}
                      className={`px-1.5 py-0.5 rounded transition truncate max-w-[220px] ${
                        isLast
                          ? 'text-white font-semibold cursor-default'
                          : 'text-zinc-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {crumb.label}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
          )}

          {/* Right Controls: In-Folder Filter, Sort, Refresh */}
          <div className="flex items-center flex-wrap gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter list..."
                className="bg-[#090b10] border border-white/10 focus:border-white/30 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none w-40 sm:w-48"
              />
            </div>

            <div className="flex items-center gap-1 bg-[#090b10] border border-white/10 rounded-lg px-2 py-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-zinc-500" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="bg-transparent text-xs text-zinc-200 focus:outline-none cursor-pointer"
                aria-label="Sort directory items"
              >
                <option value="default" className="bg-[#11141d]">Default Order</option>
                <option value="name-asc" className="bg-[#11141d]">Name (A–Z)</option>
                <option value="newest" className="bg-[#11141d]">Recently Modified</option>
                <option value="size-desc" className="bg-[#11141d]">Largest Size</option>
              </select>
            </div>

            {globalSearchResults === null && (
              <button
                type="button"
                onClick={() => loadDirectory(currentPath, true)}
                disabled={isLoading}
                className="p-1.5 rounded-lg bg-[#090b10] hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition disabled:opacity-50"
                title="Refresh folder from fs.plus.net.bd"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Summary Metadata Line (clean unboxed text) */}
        <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span>{displayedItems.length} items</span>
            {folderCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{folderCount} folders</span>
              </>
            )}
            {videoCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{videoCount} video files</span>
              </>
            )}
          </div>
          {resolveNotice && <span className="text-amber-400">{resolveNotice}</span>}
        </div>

        {/* Error Banner */}
        {(error || globalSearchError) && (
          <div className="flex items-center justify-between gap-4 bg-red-950/30 border border-red-500/30 rounded-xl px-4 py-3 text-sm text-red-200">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error || globalSearchError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadDirectory(currentPath, true)}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Directory Table */}
        <div className="bg-[#11141d] border border-white/10 rounded-xl overflow-hidden">
          {/* Table Header */}
          <div className="grid grid-cols-12 gap-3 px-4 py-2.5 border-b border-white/10 bg-white/[0.02] text-xs font-semibold text-zinc-400">
            <div className="col-span-7 sm:col-span-6">Name</div>
            <div className="hidden sm:block sm:col-span-2 text-right">Modified</div>
            <div className="col-span-2 sm:col-span-1 text-right">Size</div>
            <div className="col-span-3 text-right">Action</div>
          </div>

          {/* Loading Skeleton */}
          {isLoading || isGlobalSearching ? (
            <div className="divide-y divide-white/[0.06]">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-3 px-4 py-3.5 items-center animate-pulse">
                  <div className="col-span-7 sm:col-span-6 flex items-center gap-3">
                    <div className="w-4 h-4 rounded bg-white/10 shrink-0" />
                    <div className="h-3.5 bg-white/10 rounded w-2/3" />
                  </div>
                  <div className="hidden sm:block sm:col-span-2">
                    <div className="h-3 bg-white/5 rounded w-20 ml-auto" />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <div className="h-3 bg-white/5 rounded w-12 ml-auto" />
                  </div>
                  <div className="col-span-3">
                    <div className="h-7 bg-white/10 rounded w-20 ml-auto" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayedItems.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-3">
              <Folder className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-zinc-200">No matching files or folders found</p>
              <p className="text-xs text-zinc-500">
                Try clearing your filter or switching to another movie category above.
              </p>
              {(filterQuery || globalSearchResults !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterQuery('');
                    clearGlobalSearch();
                  }}
                  className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {displayedItems.map((item) => {
                const isFolder = item.type === 'folder';
                const isVideo = item.type === 'video';
                const isSub = item.type === 'subtitle';
                const isResolving = resolvingHref === item.href;

                return (
                  <div
                    key={item.href}
                    onClick={() => {
                      if (isFolder) handleNavigate(item.href);
                      else if (isVideo) handlePlayFile(item);
                    }}
                    className={`grid grid-cols-12 gap-3 px-4 py-3 items-center transition-colors ${
                      isFolder || isVideo ? 'hover:bg-white/[0.04] cursor-pointer' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    {/* Name + inline metadata */}
                    <div className="col-span-7 sm:col-span-6 flex items-center gap-3 min-w-0">
                      <span className="shrink-0">
                        {isFolder ? (
                          <Folder className="w-4 h-4 text-amber-400" />
                        ) : isVideo ? (
                          <Film className="w-4 h-4 text-red-500" />
                        ) : isSub ? (
                          <Subtitles className="w-4 h-4 text-sky-400" />
                        ) : (
                          <File className="w-4 h-4 text-zinc-500" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-zinc-100 truncate">
                          {item.displayName}
                        </p>
                        {(item.category || item.quality || item.extension || item.year) && (
                          <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 truncate mt-0.5">
                            {item.category && <span>{item.category}</span>}
                            {item.category && (item.quality || item.extension || item.year) && (
                              <span aria-hidden="true">·</span>
                            )}
                            {item.year && <span className="font-mono tabular-nums">{item.year}</span>}
                            {item.year && (item.quality || item.extension) && (
                              <span aria-hidden="true">·</span>
                            )}
                            {item.quality && <span>{item.quality}</span>}
                            {item.quality && item.extension && <span aria-hidden="true">·</span>}
                            {item.extension && <span className="uppercase font-mono">{item.extension}</span>}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Last Modified */}
                    <div className="hidden sm:block sm:col-span-2 text-right text-xs text-zinc-400 font-mono tabular-nums">
                      {formatDate(item.modifiedAt)}
                    </div>

                    {/* File Size */}
                    <div className="col-span-2 sm:col-span-1 text-right text-xs text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                      {item.sizeFormatted || '—'}
                    </div>

                    {/* Actions */}
                    <div
                      className="col-span-3 flex items-center justify-end gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isFolder ? (
                        <>
                          {canQuickPlayFolders && (
                            <button
                              type="button"
                              onClick={(e) => handleQuickPlayFolder(item, e)}
                              disabled={isResolving}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0 disabled:opacity-60"
                              title="Find video inside folder and play immediately"
                            >
                              {isResolving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              <span>Play</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleNavigate(item.href)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-medium transition whitespace-nowrap shrink-0"
                          >
                            <span>Open</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </>
                      ) : isVideo && item.directUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handlePlayFile(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Watch</span>
                          </button>
                          <a
                            href={item.directUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                            className="inline-flex items-center justify-center p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition shrink-0"
                            title="Direct download from fs.plus.net.bd"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </>
                      ) : item.directUrl ? (
                        <a
                          href={item.directUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white text-xs font-medium transition whitespace-nowrap shrink-0"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Download</span>
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default MovieDirectoryView;
