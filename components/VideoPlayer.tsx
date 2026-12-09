import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  ArrowLeft, ShieldCheck, Film, Sparkles, Tv, Play, ChevronLeft, ChevronRight, Layers,
  AlertTriangle, RefreshCw, X, Check, MessageSquare, Maximize2, Minimize2, ChevronDown,
  Globe, Radio, CheckCircle2, Info, ExternalLink, Headphones, Settings, Volume2, Download,
  Copy, HardDrive, VolumeX, Wrench, Smartphone, Search, Loader2, FolderOpen
} from 'lucide-react';
import { Movie } from '../types.ts';
import { incrementMovieView } from '../services/storageService.ts';
import { saveContinueWatching } from '../services/continueWatchingService.ts';
import { 
  getMovieStreamServers, 
  getMovieTmdbId, 
  getMovieImdbId,
  getMovieAnilistId,
  isTvOrSeries,
  isIndianContent,
  getStreamRipUrl,
  StreamServer 
} from '../services/streamService.ts';
import {
  matchMovieInDirectory,
  searchMovieDirectory,
  resolveDirectoryFolder,
  getSubtitleProxyUrl,
  DirectoryItem,
  DirectoryMatchResponse,
  getVlcPlayerUrl,
  getAndroidIntentPlayerUrl,
  getChromeMkvStreamUrl,
  isVerifiedFsPlusUrl,
} from '../services/movieDirectoryService.ts';
import { ReportIssueModal } from './ReportIssueModal.tsx';
import { StreamFixResult } from '../services/streamFixService.ts';
import { AdGuardDnsModal } from './AdGuardDnsModal.tsx';
import {
  fetchMediaInfo,
  fetchStreamLink,
  StreamTrack,
  getStreamApiBaseUrl,
  setStreamApiBaseUrl
} from '../services/streamApiProvider.ts';
import Hls from 'hls.js';

interface VideoPlayerProps {
  movie: Movie;
  onClose: () => void;
  onOpenChat?: () => void;
  onOpenGoogleChat?: () => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ 
  movie, 
  onClose,
  onOpenChat,
  onOpenGoogleChat
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [season, setSeason] = useState<number>(movie.initialSeason || 1);
  const [episode, setEpisode] = useState<number>(movie.initialEpisode || 1);

  // Check if detected as series or user toggled series mode
  const detectedIsSeries = isTvOrSeries(movie) || !!movie.isTv || !!movie.initialSeason;
  const [forceSeriesMode, setForceSeriesMode] = useState<boolean>(detectedIsSeries);

  // Default to Plus Direct HD (#1 Priority Ad-Free Server)
  const [activeServerId, setActiveServerId] = useState<string>('fsplus-direct');
  const [fixRefreshNonce, setFixRefreshNonce] = useState<number>(0);

  const lastMovieIdRef = useRef<string>(movie.id);
  
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showEpisodesModal, setShowEpisodesModal] = useState<boolean>(false);
  const [showServerModal, setShowServerModal] = useState<boolean>(false);
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [showAdGuardModal, setShowAdGuardModal] = useState<boolean>(false);
  const [failoverNotice, setFailoverNotice] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);

  // 8Stream / Multi-Audio HLS State
  const [audioTracks, setAudioTracks] = useState<StreamTrack[]>([]);
  const [selectedAudioLang, setSelectedAudioLang] = useState<string>('Hindi');
  const [streamApiKey, setStreamApiKey] = useState<string>('');
  const [hlsStreamUrl, setHlsStreamUrl] = useState<string | null>(null);
  const [isResolvingStream, setIsResolvingStream] = useState<boolean>(false);
  const [showVercelConfigModal, setShowVercelConfigModal] = useState<boolean>(false);
  const [vercelUrlInput, setVercelUrlInput] = useState<string>(() => getStreamApiBaseUrl());
  const [vercelTestStatus, setVercelTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [vercelTestMessage, setVercelTestMessage] = useState<string>('');
  const [showAudioMenu, setShowAudioMenu] = useState<boolean>(false);

  // Auto-matched Plus.net.bd Direct Server & Chrome MKV Playback State
  const [directoryMatch, setDirectoryMatch] = useState<DirectoryMatchResponse | null>(null);
  const [directoryMatchStatus, setDirectoryMatchStatus] = useState<'checking' | 'matched' | 'not-found'>(
    movie.directorySource === 'fs.plus.net.bd' ? 'matched' : 'checking'
  );
  const [hostCanTranscodeMkv, setHostCanTranscodeMkv] = useState<boolean>(false);
  const [useChromeMkvFix, setUseChromeMkvFix] = useState<boolean>(false);
  const [forceVideoTranscode, setForceVideoTranscode] = useState<boolean>(false);
  const [mkvIssueReason, setMkvIssueReason] = useState<'no-audio' | 'decode-error' | null>(null);
  const [showMkvBanner, setShowMkvBanner] = useState<boolean>(true);
  const [copiedDirectLink, setCopiedDirectLink] = useState<boolean>(false);
  const audioCheckDoneRef = useRef<boolean>(false);
  // Prioritize Plus Direct HD by default unless user explicitly selects another server
  const preferredDirectServerRef = useRef<boolean>(true);

  // Manual Plus.net.bd search inside Server Picker (fallback when auto-match misses an alternate spelling)
  const [showManualDirSearch, setShowManualDirSearch] = useState<boolean>(false);
  const [manualDirQuery, setManualDirQuery] = useState<string>(movie.title || '');
  const [manualDirResults, setManualDirResults] = useState<DirectoryItem[]>([]);
  const [isManualDirSearching, setIsManualDirSearching] = useState<boolean>(false);
  const [manualDirError, setManualDirError] = useState<string | null>(null);
  
  // Default server category tab: 'all' so users immediately see all active servers
  const isIndian = useMemo(() => isIndianContent(movie), [movie]);
  const [serverCategoryTab, setServerCategoryTab] = useState<'all' | 'hindi' | 'global'>('all');

  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Reset auto-hide controls timer
  const resetControlsTimer = () => {
    setControlsVisible(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      // Auto-hide controls only when no modal is open
      if (!showServerModal && !showEpisodesModal && !showReportModal && !showAdGuardModal) {
        setControlsVisible(false);
      }
    }, 4500);
  };

  useEffect(() => {
    resetControlsTimer();
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [showServerModal, showEpisodesModal, showReportModal, showAdGuardModal]);

  // Clean up any legacy popup blocking keys to avoid browser issues
  useEffect(() => {
    try {
      localStorage.removeItem('geministream_block_popups');
    } catch {}
  }, []);

  // Listen to fullscreen changes across all modern browsers
  useEffect(() => {
    const handleFsChange = () => {
      const doc = document as any;
      setIsFullscreen(Boolean(
        doc.fullscreenElement || 
        doc.webkitFullscreenElement || 
        doc.mozFullScreenElement || 
        doc.msFullscreenElement
      ));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    document.addEventListener('mozfullscreenchange', handleFsChange);
    document.addEventListener('MSFullscreenChange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      document.removeEventListener('mozfullscreenchange', handleFsChange);
      document.removeEventListener('MSFullscreenChange', handleFsChange);
    };
  }, []);

  const tmdbId = getMovieTmdbId(movie);
  const anilistId = getMovieAnilistId(movie);
  const isSeries = detectedIsSeries || forceSeriesMode;

  // Declarative base servers (eliminates race conditions where object re-renders wiped fsplus-direct)
  const baseServers = useMemo<StreamServer[]>(
    () => getMovieStreamServers(movie, season, episode),
    [movie.id, movie.title, movie.tmdbId, movie.videoUrl, movie.directorySource, season, episode, isSeries, fixRefreshNonce]
  );

  // Always keep Plus Direct HD at #1 (checking -> matched direct stream -> manual search fallback)
  const plusDirectServer = useMemo<StreamServer>(() => {
    const existingDirect = baseServers.find((s) => s.id === 'fsplus-direct');
    if (existingDirect) {
      return { ...existingDirect, isDirectDirectory: true };
    }

    if (directoryMatch?.found && directoryMatch.video?.directUrl) {
      const autoEnableMkvFix = Boolean(
        directoryMatch.isMkv && directoryMatch.needsAudioFix && directoryMatch.canTranscodeMkv
      );
      const qualityLabel =
        directoryMatch.video.quality ||
        (directoryMatch.video.extension ? directoryMatch.video.extension.toUpperCase() : '1080P');
      return {
        id: 'fsplus-direct',
        name: 'Plus Direct HD',
        url:
          autoEnableMkvFix && directoryMatch.chromeStreamUrl
            ? directoryMatch.chromeStreamUrl
            : directoryMatch.video.directUrl,
        type: 'video',
        description: directoryMatch.isMkv
          ? directoryMatch.canTranscodeMkv
            ? `Priority Direct MKV (${directoryMatch.video.sizeFormatted || qualityLabel}) • Auto Chrome AAC Audio`
            : `Priority Direct MKV (${directoryMatch.video.sizeFormatted || qualityLabel}) • VLC & Download Ready`
          : `Priority Zero-Ads Direct MP4 (${directoryMatch.video.sizeFormatted || qualityLabel})`,
        quality: qualityLabel,
        badge: directoryMatch.isMkv
          ? directoryMatch.canTranscodeMkv
            ? 'Priority #1 • Chrome MKV'
            : 'Priority #1 • Direct MKV'
          : 'Priority #1 • Direct MP4',
        isHindi: isIndian,
        language: isIndian ? 'Hindi' : 'Multi',
        isTv: isSeries,
        isDirectDirectory: true,
        subtitleUrl: directoryMatch.subtitleUrl || undefined,
        rawDirectUrl: directoryMatch.video.directUrl,
        directoryHref: directoryMatch.video.href,
        isMkv: Boolean(directoryMatch.isMkv),
        needsAudioFix: Boolean(directoryMatch.needsAudioFix),
        canTranscodeMkv: Boolean(directoryMatch.canTranscodeMkv),
      };
    }

    if (directoryMatchStatus === 'checking') {
      return {
        id: 'fsplus-direct',
        name: 'Plus Direct HD',
        url: '',
        type: 'video',
        description: 'Checking fs.plus.net.bd for ad-free direct HD file...',
        quality: '1080P',
        badge: 'Priority #1 • Checking...',
        isHindi: isIndian,
        language: isIndian ? 'Hindi' : 'Multi',
        isTv: isSeries,
        isDirectDirectory: true,
      };
    }

    return {
      id: 'fsplus-direct',
      name: 'Plus Direct HD',
      url: '',
      type: 'video',
      description: 'Not auto-matched — tap to search fs.plus.net.bd manually',
      quality: 'Direct',
      badge: 'Search Plus.net.bd',
      isHindi: isIndian,
      language: isIndian ? 'Hindi' : 'Multi',
      isTv: isSeries,
      isDirectDirectory: true,
    };
  }, [baseServers, directoryMatch, directoryMatchStatus, isIndian, isSeries]);

  const servers = useMemo<StreamServer[]>(
    () => [plusDirectServer, ...baseServers.filter((s) => s.id !== 'fsplus-direct')],
    [plusDirectServer, baseServers]
  );

  const fallbackServer = useMemo<StreamServer>(
    () => baseServers.find((s) => s.id !== 'fsplus-direct') || baseServers[0],
    [baseServers]
  );

  const handleFixApplied = (result: StreamFixResult) => {
    setFixRefreshNonce((n) => n + 1);
    preferredDirectServerRef.current = result.preferredServerId === 'fsplus-direct';
    setActiveServerId(result.preferredServerId);
    setIframeKey(k => k + 1);
    setIsLoading(true);
    setFailoverNotice(`Stream Fixed! Switched to ${result.preferredServerName}`);
    setTimeout(() => setFailoverNotice(null), 5000);
  };

  // Update playback tracking & prioritize Plus Direct HD when movie, season or episode changes
  useEffect(() => {
    if (lastMovieIdRef.current !== movie.id) {
      lastMovieIdRef.current = movie.id;
      preferredDirectServerRef.current = true;
      setActiveServerId('fsplus-direct');
      setManualDirQuery(movie.title || '');
      setManualDirResults([]);
      setShowManualDirSearch(false);
    } else if (preferredDirectServerRef.current) {
      setActiveServerId('fsplus-direct');
    }

    setIframeKey(k => k + 1);
    setIsLoading(true);

    if (movie.id) {
      incrementMovieView(movie.id);
      saveContinueWatching(movie, 25, isSeries ? season : undefined, isSeries ? episode : undefined);
    }
  }, [movie.id, season, episode, isSeries]);

  // Auto-match current movie / TV episode against fs.plus.net.bd and prioritize it as #1 server
  useEffect(() => {
    let cancelled = false;
    setDirectoryMatch(null);
    setUseChromeMkvFix(false);
    setForceVideoTranscode(false);
    setMkvIssueReason(null);
    setShowMkvBanner(true);
    audioCheckDoneRef.current = false;

    if (movie.directorySource === 'fs.plus.net.bd') {
      setDirectoryMatchStatus('matched');
      return;
    }

    setDirectoryMatchStatus('checking');

    matchMovieInDirectory({
      title: movie.title,
      year: movie.year,
      tmdbId,
      isTv: isSeries,
      isIndian,
      season,
      episode,
    })
      .then((res) => {
        if (cancelled) return;
        if (typeof res?.canTranscodeMkv === 'boolean') {
          setHostCanTranscodeMkv(res.canTranscodeMkv);
        }
        if (res?.found && res.video?.directUrl && isVerifiedFsPlusUrl(res.video.directUrl)) {
          setDirectoryMatch(res);
          setDirectoryMatchStatus('matched');
          const autoEnableMkvFix = Boolean(res.isMkv && res.needsAudioFix && res.canTranscodeMkv);
          setUseChromeMkvFix(autoEnableMkvFix);

          if (preferredDirectServerRef.current) {
            setActiveServerId('fsplus-direct');
            setIframeKey((k) => k + 1);
          }
          return;
        }

        // Not found on fs.plus.net.bd -> smoothly play fallback #2 server without dead air
        setDirectoryMatchStatus('not-found');
        setActiveServerId((curr) => {
          if (curr === 'fsplus-direct' && fallbackServer) {
            setFailoverNotice(`Not listed on Plus.net.bd — playing on ${fallbackServer.name}`);
            setTimeout(() => setFailoverNotice(null), 3800);
            return fallbackServer.id;
          }
          return curr;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setDirectoryMatchStatus('not-found');
        setActiveServerId((curr) => (curr === 'fsplus-direct' && fallbackServer ? fallbackServer.id : curr));
      });

    return () => {
      cancelled = true;
    };
  }, [movie.id, movie.title, movie.year, movie.directorySource, tmdbId, isSeries, isIndian, season, episode, fallbackServer]);

  // Track progress while watching
  useEffect(() => {
    let currentProgress = 25;
    const progressTimer = setInterval(() => {
      currentProgress = Math.min(95, currentProgress + 10);
      saveContinueWatching(movie, currentProgress, isSeries ? season : undefined, isSeries ? episode : undefined);
    }, 15000);
    return () => clearInterval(progressTimer);
  }, [movie, season, episode, isSeries]);

  // Fast auto-clear for loading state
  useEffect(() => {
    setIsLoading(true);
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [activeServerId, iframeKey]);

  const activeServer = servers.find(s => s.id === activeServerId) || servers[0];
  const activeServerIndex = servers.findIndex(s => s.id === activeServer.id);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Resolve 8Stream / Multi-Audio HLS stream
  useEffect(() => {
    if (activeServer.id !== 'streamapi-hls') return;

    let isMounted = true;
    setIsResolvingStream(true);
    setIsLoading(true);

    const imdbId = getMovieImdbId(movie) || 'tt1877830';

    fetchMediaInfo(imdbId)
      .then(async (info) => {
        if (!isMounted) return;
        if (info.success && info.data && Array.isArray(info.data.playlist) && info.data.playlist.length > 0 && info.data.key) {
          const tracks = info.data.playlist;
          setAudioTracks(tracks);
          setStreamApiKey(info.data.key);

          // Find track matching selectedAudioLang or fallback to first track
          const matched = tracks.find(t => t.title?.toLowerCase().includes(selectedAudioLang.toLowerCase())) || tracks[0];
          setSelectedAudioLang(matched.title || 'Hindi');

          // POST /api/v1/getStream with { file, key }
          const streamRes = await fetchStreamLink(matched.file, info.data.key);
          if (!isMounted) return;
          if (streamRes.success && streamRes.data?.link) {
            setHlsStreamUrl(streamRes.data.link);
            setIsLoading(false);
          } else {
            setFailoverNotice(streamRes.message || 'Stream link unavailable');
            setIsLoading(false);
          }
        } else {
          setFailoverNotice(info.message || 'Could not load media info from Stream API');
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('[StreamAPI] Error:', err);
        setFailoverNotice('Stream API connection error');
        setIsLoading(false);
      })
      .finally(() => {
        if (isMounted) setIsResolvingStream(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeServer.id, movie.id, season, episode, iframeKey]);

  const handleSelectAudioLang = async (track: StreamTrack) => {
    setSelectedAudioLang(track.title);
    setShowAudioMenu(false);
    if (!streamApiKey || !track.file) return;

    setIsLoading(true);
    setFailoverNotice(`Switching audio to ${track.title}...`);
    try {
      const res = await fetchStreamLink(track.file, streamApiKey);
      if (res.success && res.data?.link) {
        setHlsStreamUrl(res.data.link);
        setFailoverNotice(`Audio switched to ${track.title}`);
        setTimeout(() => setFailoverNotice(null), 3000);
      } else {
        setFailoverNotice(`Could not load ${track.title} stream`);
        setTimeout(() => setFailoverNotice(null), 3500);
      }
    } catch (e: any) {
      setFailoverNotice(`Error loading ${track.title}`);
      setTimeout(() => setFailoverNotice(null), 3500);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestVercelUrl = async () => {
    setVercelTestStatus('testing');
    setVercelTestMessage('Testing connection to Stream API...');
    try {
      const urlToTest = vercelUrlInput.trim().replace(/\/+$/, '');
      const testUrl = urlToTest 
        ? (urlToTest.includes('/api/v1') ? `${urlToTest}/mediaInfo?id=tt1877830` : `${urlToTest}/api/v1/mediaInfo?id=tt1877830`)
        : '/api/v1/mediaInfo?id=tt1877830';

      const res = await fetch(testUrl);
      const data = await res.json();
      if (data.success && data.data?.playlist) {
        setVercelTestStatus('success');
        const languages = data.data.playlist.map((t: any) => t.title).join(', ');
        setVercelTestMessage(`Connected successfully! Found tracks: ${languages}`);
      } else {
        setVercelTestStatus('error');
        setVercelTestMessage(data.message || 'API responded but data format was invalid');
      }
    } catch (e: any) {
      setVercelTestStatus('error');
      setVercelTestMessage(`Connection failed: ${e.message}`);
    }
  };

  const handleSaveVercelUrl = () => {
    setStreamApiBaseUrl(vercelUrlInput.trim());
    setShowVercelConfigModal(false);
    setFailoverNotice('Stream API URL saved!');
    setTimeout(() => setFailoverNotice(null), 3500);
    // Refresh active server
    setIframeKey(k => k + 1);
  };

  // Exclude our first-party Chrome MKV remux endpoint from HLS.js so Chrome plays fragmented MP4 natively
  const isHlsStreamUrl = (url: string | null | undefined): boolean => {
    if (!url) return false;
    if (url.startsWith('/api/directory/stream') || url.includes('action=stream')) return false;
    return (
      url.includes('.m3u8') ||
      url.includes('/stream') ||
      url.includes('/playlist') ||
      url.includes('friness-cherlormur')
    );
  };

  const resolvedVideoUrl = useMemo(() => {
    if (activeServer.type !== 'video') return null;
    if (activeServer.id === 'streamapi-hls') return hlsStreamUrl;
    if (activeServer.id === 'fsplus-direct') {
      if (useChromeMkvFix && activeServer.canTranscodeMkv && activeServer.directoryHref) {
        return getChromeMkvStreamUrl(activeServer.directoryHref, 0, forceVideoTranscode);
      }
      return activeServer.rawDirectUrl || activeServer.url || null;
    }
    return activeServer.url || null;
  }, [activeServer, hlsStreamUrl, useChromeMkvFix, forceVideoTranscode]);

  // Reset MKV audio monitor whenever active video source changes
  useEffect(() => {
    audioCheckDoneRef.current = false;
    setMkvIssueReason(null);
  }, [resolvedVideoUrl, activeServerId]);

  // Attach high-performance HLS player for .m3u8 direct streams
  useEffect(() => {
    if (activeServer.type !== 'video' || !videoRef.current) return;
    const video = videoRef.current;
    const url = resolvedVideoUrl;

    if (!url) return;

    if (isHlsStreamUrl(url)) {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false, // Disabled for movies/VOD to enable deep forward buffer
          backBufferLength: 90, // Keep 90s behind in memory for instantaneous rewinding
          maxBufferLength: 60, // Keep 60s ahead in buffer
          maxMaxBufferLength: 180, // Allow up to 3 minutes ahead on fast broadband
          maxBufferSize: 120 * 1024 * 1024, // 120MB buffer limit
          maxBufferHole: 0.5,
          highBufferWatchdogPeriod: 2,
          nudgeOffset: 0.1,
          nudgeMaxRetry: 5,
          fragLoadingTimeOut: 20000,
          fragLoadingMaxRetry: 6,
          fragLoadingRetryDelay: 500,
          manifestLoadingTimeOut: 15000,
          levelLoadingTimeOut: 15000,
          startLevel: -1, // Auto quality selection
          abrEwmaDefaultEstimate: 10000000, // 10 Mbps initial estimate for fast broadband (crisp HD immediately)
          autoStartLoad: true,
          testBandwidth: true,
          progressive: true,
        });

        hls.loadSource(url);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIsLoading(false);
          video.play().catch(() => {});
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR:
                console.warn('[HLS] Network error encountered, auto-recovering buffer...', data.details);
                hls.startLoad();
                break;
              case Hls.ErrorTypes.MEDIA_ERROR:
                console.warn('[HLS] Media decoding glitch, auto-recovering media error...', data.details);
                hls.recoverMediaError();
                break;
              default:
                console.warn('[HLS] Non-recoverable stream error:', data);
                hls.destroy();
                break;
            }
          }
        });

        return () => {
          hls.destroy();
        };
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        setIsLoading(false);
      }
    } else {
      video.src = url;
    }
  }, [resolvedVideoUrl, activeServer.type, activeServer.id, iframeKey]);

  const handleCopyDirectLink = async () => {
    const rawUrl = activeServer.rawDirectUrl || activeServer.url;
    if (!rawUrl || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(rawUrl);
      setCopiedDirectLink(true);
      setTimeout(() => setCopiedDirectLink(false), 2500);
    } catch {
      // Clipboard blocked in iframe context
    }
  };

  // Manual Plus.net.bd search & selection inside Server Picker
  const handleManualDirSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? manualDirQuery).trim();
    if (q.length < 2) return;
    setIsManualDirSearching(true);
    setManualDirError(null);
    try {
      const res = await searchMovieDirectory(q);
      setManualDirResults(res.results || []);
      if (!res.results || res.results.length === 0) {
        setManualDirError(`No matches found on fs.plus.net.bd for "${q}". Try a shorter title.`);
      }
    } catch {
      setManualDirError('Could not search fs.plus.net.bd right now.');
    } finally {
      setIsManualDirSearching(false);
    }
  };

  const handlePickManualDirItem = async (item: DirectoryItem) => {
    setIsManualDirSearching(true);
    setManualDirError(null);
    try {
      let chosenVideo: DirectoryItem | null = null;
      let chosenSub: DirectoryItem | null = null;

      if (item.type === 'video' && item.directUrl) {
        chosenVideo = item;
      } else if (item.type === 'folder') {
        const resolved = await resolveDirectoryFolder(item.href);
        if (resolved.videos.length > 0) {
          chosenVideo = resolved.videos[0];
          chosenSub = resolved.subtitles[0] || null;
        } else if (resolved.folders.length > 0) {
          const seasonRx = new RegExp(`(?:season|s)[\\s._-]*0*${season}\\b`, 'i');
          const subFolder = resolved.folders.find((f) => seasonRx.test(f.name)) || resolved.folders[0];
          const subResolved = await resolveDirectoryFolder(subFolder.href);
          const epRx = new RegExp(`S0*${season}[\\s._-]*E0*${episode}(?!\\d)`, 'i');
          chosenVideo = subResolved.videos.find((v) => epRx.test(v.name)) || subResolved.videos[0] || null;
          chosenSub = subResolved.subtitles[0] || null;
        }
      }

      if (!chosenVideo || !chosenVideo.directUrl || !isVerifiedFsPlusUrl(chosenVideo.directUrl)) {
        setManualDirError('No playable video file found inside that folder.');
        return;
      }

      const isMkv = chosenVideo.extension === 'mkv';
      const needsAudioFix =
        isMkv && /\b(ddp|e-?ac-?3|ac3|dd5\.?1|dts|truehd|atmos|flac|hevc|x265|h\.?265)\b/i.test(chosenVideo.name);
      const canTranscode = Boolean(hostCanTranscodeMkv || directoryMatch?.canTranscodeMkv);
      const manualMatch: DirectoryMatchResponse = {
        success: true,
        found: true,
        matchedFolder: item.displayName,
        video: chosenVideo,
        subtitleUrl: chosenSub ? getSubtitleProxyUrl(chosenSub.href) : null,
        isMkv,
        needsAudioFix,
        canTranscodeMkv: canTranscode,
        chromeStreamUrl: isMkv ? getChromeMkvStreamUrl(chosenVideo.href) : null,
      };

      setDirectoryMatch(manualMatch);
      setDirectoryMatchStatus('matched');
      setUseChromeMkvFix(Boolean(isMkv && needsAudioFix && canTranscode));
      preferredDirectServerRef.current = true;
      setActiveServerId('fsplus-direct');
      setIframeKey((k) => k + 1);
      setIsLoading(true);
      setShowManualDirSearch(false);
      setShowServerModal(false);
      setFailoverNotice(`Playing from Plus Direct HD: ${chosenVideo.displayName}`);
      setTimeout(() => setFailoverNotice(null), 3500);
    } catch {
      setManualDirError('Could not load files from that folder.');
    } finally {
      setIsManualDirSearching(false);
    }
  };

  // Group servers into Hindi vs Global (always keep Plus Direct HD at top of every tab!)
  const hindiServers = useMemo(
    () => servers.filter((s) => s.isDirectDirectory || s.isHindi),
    [servers]
  );
  const globalServers = useMemo(
    () => servers.filter((s) => s.isDirectDirectory || !s.isHindi),
    [servers]
  );

  const handleSelectServer = (serverId: string) => {
    // If user clicks Plus Direct HD when auto-match didn't find a file, open manual search right inside the modal
    if (serverId === 'fsplus-direct' && directoryMatchStatus === 'not-found' && !plusDirectServer.url) {
      setShowServerModal(true);
      setShowManualDirSearch(true);
      if (manualDirResults.length === 0 && movie.title) {
        handleManualDirSearch(movie.title);
      }
      return;
    }

    preferredDirectServerRef.current = serverId === 'fsplus-direct';
    if (serverId !== activeServerId) {
      setActiveServerId(serverId);
      setIframeKey(k => k + 1);
      setIsLoading(true);
      setShowServerModal(false);
      const target = servers.find(s => s.id === serverId);
      if (target) {
        setFailoverNotice(`Switched to ${target.name}`);
        setTimeout(() => setFailoverNotice(null), 3500);
      }
    } else {
      setShowServerModal(false);
    }
  };

  const handleNextServer = () => {
    const playable = servers.filter((s) => s.id !== 'fsplus-direct' || Boolean(s.url));
    if (playable.length <= 1) return;
    const curIdx = playable.findIndex((s) => s.id === activeServer.id);
    const nextIdx = (curIdx + 1) % playable.length;
    handleSelectServer(playable[nextIdx].id);
  };

  const toggleFullscreen = () => {
    const elem = containerRef.current as any;
    const doc = document as any;
    const isFs = Boolean(
      doc.fullscreenElement || 
      doc.webkitFullscreenElement || 
      doc.mozFullScreenElement || 
      doc.msFullscreenElement
    );

    if (!isFs) {
      if (elem?.requestFullscreen) {
        elem.requestFullscreen().catch(() => {});
      } else if (elem?.webkitRequestFullscreen) {
        elem.webkitRequestFullscreen();
      } else if (elem?.mozRequestFullScreen) {
        elem.mozRequestFullScreen();
      } else if (elem?.msRequestFullscreen) {
        elem.msRequestFullscreen();
      }
    } else {
      if (doc.exitFullscreen) {
        doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      } else if (doc.mozCancelFullScreen) {
        doc.mozCancelFullScreen();
      } else if (doc.msExitFullscreen) {
        doc.msExitFullscreen();
      }
    }
  };

  // Keyboard controls (Esc to close, F to fullscreen, N for next server)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      resetControlsTimer();
      if (e.key === 'Escape') {
        if (!document.fullscreenElement) {
          onClose();
        }
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'n' || e.key === 'N') {
        handleNextServer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, activeServerIndex, servers]);

  const handlePrevEpisode = () => {
    if (episode > 1) {
      setEpisode(prev => prev - 1);
    } else if (season > 1) {
      setSeason(prev => prev - 1);
      setEpisode(1);
    }
  };

  const handleNextEpisode = () => {
    setEpisode(prev => prev + 1);
  };

  // Modals visibility check
  const anyModalOpen = showServerModal || showEpisodesModal || showReportModal || showAdGuardModal || showVercelConfigModal;

  return (
    <div 
      ref={containerRef}
      onMouseMove={resetControlsTimer}
      onClick={resetControlsTimer}
      onTouchStart={resetControlsTimer}
      className="fixed inset-0 z-[200] bg-black text-white select-none overflow-hidden animate-in fade-in duration-300"
    >
      {/* Toast Alert for server switches */}
      {failoverNotice && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-[80] bg-amber-500 text-black px-4 py-1.5 rounded-full font-black text-xs shadow-2xl flex items-center space-x-2 animate-in fade-in slide-in-from-top-2 border border-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-black fill-black" />
          <span>{failoverNotice}</span>
        </div>
      )}

      {/* 1. SIMPLIFIED SLEEK TOP HEADER (Floating Overlay) */}
      <header 
        className={`absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/95 via-black/85 to-transparent px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4 transition-all duration-300 backdrop-blur-sm ${
          controlsVisible || anyModalOpen ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
      >
        {/* Left: Back Button & Movie Metadata */}
        <div className="flex items-center space-x-2.5 sm:space-x-3.5 min-w-0">
          <button 
            type="button"
            onClick={onClose} 
            className="flex items-center space-x-1.5 bg-white/10 hover:bg-red-600 text-white font-bold px-3 py-1.5 rounded-full text-xs sm:text-sm transition-all active:scale-95 shadow-lg shrink-0 border border-white/10 hover:border-red-500"
            title="Return to library (Esc)"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden xs:inline">Back</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <h1 className="text-xs sm:text-base font-black text-white tracking-tight uppercase truncate max-w-[120px] xs:max-w-[190px] sm:max-w-xs md:max-w-md">
                {movie.title}
              </h1>
              {isSeries && (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-600/30 text-purple-300 border border-purple-500/40 shrink-0">
                  S{season}:E{episode}
                </span>
              )}
            </div>
            <div className="flex items-center space-x-1.5 text-[10px] sm:text-xs text-gray-400 font-medium truncate">
              {movie.year && <span>{movie.year}</span>}
              {movie.year && movie.genre && <span>•</span>}
              <span className="truncate max-w-[100px] xs:max-w-[150px]">{movie.genre}</span>
              <span>•</span>
              <span className="text-emerald-400 font-bold">{activeServer.quality}</span>
            </div>
          </div>
        </div>

        {/* Right: Clean Consolidated Controls (Direct HD Quick-Switch, Server Picker, Episodes, Fullscreen) */}
        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          {/* 1-Click Direct HD Quick Switch when auto-matched on Plus.net.bd */}
          {directoryMatch?.found && activeServer.id !== 'fsplus-direct' && (
            <button
              type="button"
              onClick={() => handleSelectServer('fsplus-direct')}
              className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-black bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 hover:text-white border border-emerald-500/50 transition shadow-md active:scale-95 shrink-0"
              title="Switch to ad-free direct stream from Plus.net.bd"
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden md:inline">Plus Direct HD</span>
              <span className="md:hidden">Direct</span>
            </button>
          )}

          {/* Main Server Selector Dropdown Button */}
          <button
            type="button"
            onClick={() => setShowServerModal(true)}
            className="flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs font-bold bg-zinc-900/90 hover:bg-zinc-800 text-white border border-white/20 transition-all shadow-md active:scale-95 group"
            title="Choose stream server (Hindi / Global)"
          >
            <span className="flex items-center space-x-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] sm:text-xs font-black text-amber-400">
                {activeServer.isDirectDirectory ? '⚡ Direct' : activeServer.isHindi ? '🇮🇳 Hindi' : '🌐 Multi'}:
              </span>
            </span>
            <span className="truncate max-w-[90px] xs:max-w-[130px] sm:max-w-[180px] text-gray-100 font-extrabold text-[11px] sm:text-xs">
              {activeServer.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 group-hover:text-white transition shrink-0" />
          </button>

          {/* TV Series Episode Navigator (Directly on header, eliminating bulky sub-bars!) */}
          {isSeries && (
            <div className="flex items-center bg-zinc-900/90 border border-purple-500/30 rounded-full p-0.5 shadow-sm">
              <button
                type="button"
                onClick={handlePrevEpisode}
                disabled={season === 1 && episode === 1}
                className="p-1 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none rounded-full transition text-gray-300 hover:text-white"
                title="Previous Episode"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setForceSeriesMode(true);
                  setShowEpisodesModal(true);
                }}
                className="px-2 py-0.5 text-[11px] sm:text-xs font-black text-purple-300 hover:text-white flex items-center space-x-1 transition"
                title="Open Episode Grid"
              >
                <Tv className="w-3 h-3 text-purple-400" />
                <span>S{season}:E{episode}</span>
              </button>
              <button
                type="button"
                onClick={handleNextEpisode}
                className="p-1 hover:bg-white/10 rounded-full transition text-gray-300 hover:text-white"
                title="Next Episode"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Audio Language Selector (for 8Stream Multi-Audio VIP) */}
          {activeServer.id === 'streamapi-hls' && audioTracks.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAudioMenu(!showAudioMenu)}
                className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-black bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border border-purple-500/40 transition shadow-sm active:scale-95"
                title="Select Audio Track (Hindi, English, etc.)"
              >
                <Headphones className="w-3.5 h-3.5 text-purple-300" />
                <span className="text-[11px] sm:text-xs">Audio: {selectedAudioLang}</span>
                <ChevronDown className="w-3 h-3 text-purple-300" />
              </button>

              {showAudioMenu && (
                <div className="absolute top-full right-0 mt-2 w-48 bg-zinc-900 border border-white/20 rounded-2xl shadow-2xl p-1.5 z-[100] flex flex-col space-y-1">
                  <span className="text-[10px] font-bold text-gray-400 px-2 py-1 uppercase tracking-wider">Audio Tracks</span>
                  {audioTracks.map((t) => (
                    <button
                      key={t.id || t.title}
                      type="button"
                      onClick={() => handleSelectAudioLang(t)}
                      className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center justify-between ${
                        selectedAudioLang.toLowerCase() === t.title.toLowerCase()
                          ? 'bg-purple-600 text-white'
                          : 'hover:bg-white/10 text-gray-200'
                      }`}
                    >
                      <span>{t.title}</span>
                      {selectedAudioLang.toLowerCase() === t.title.toLowerCase() && (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 hover:bg-white/15 rounded-full text-gray-300 hover:text-white transition active:scale-95 border border-white/10"
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Direct File Download (always uses raw direct file URL) or StreamRip Download */}
          <a
            href={
              activeServer.id === 'fsplus-direct'
                ? (activeServer.rawDirectUrl || activeServer.url || getStreamRipUrl(movie, season, episode))
                : getStreamRipUrl(movie, season, episode)
            }
            target="_blank"
            rel="noopener noreferrer"
            download={activeServer.id === 'fsplus-direct' ? true : undefined}
            className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-300 hover:text-white transition shadow-sm active:scale-95 shrink-0"
            title={activeServer.id === 'fsplus-direct' ? `Direct Download (${movie.title})` : `Download or Open in StreamRip (${movie.title})`}
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{activeServer.id === 'fsplus-direct' ? 'Download' : 'StreamRip'}</span>
          </a>
        </div>
      </header>

      {/* 2. SERVER SELECTION MODAL / DRAWER (Dedicated Hindi & Global Categories) */}
      {showServerModal && (
        <div className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-[#141414] border border-white/15 w-full sm:max-w-2xl max-h-[85vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-300">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-zinc-900/90">
              <div className="flex items-center space-x-3">
                <div className="bg-red-600/20 p-2.5 rounded-2xl border border-red-500/30">
                  <Radio className="w-5 h-5 text-red-500" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base text-white uppercase tracking-tight flex items-center space-x-2">
                    <span>Select Streaming Server</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      {servers.length} Available
                    </span>
                  </h3>
                  <p className="text-[11px] text-gray-400 font-medium">
                    Choose from dedicated Hindi servers, dual-audio tracks, or global 4K nodes
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowServerModal(false)}
                className="p-2 hover:bg-white/10 rounded-full text-gray-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Language / Category Filter Tabs */}
            <div className="p-3 sm:p-4 border-b border-white/5 bg-zinc-950/70 flex items-center space-x-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setServerCategoryTab('all')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center space-x-1.5 shrink-0 ${
                  serverCategoryTab === 'all'
                    ? 'bg-zinc-700 text-white border border-white/20'
                    : 'bg-zinc-800/80 hover:bg-zinc-700 text-gray-300 border border-white/10'
                }`}
              >
                <span>⚡ All Servers ({servers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setServerCategoryTab('hindi')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center space-x-1.5 shrink-0 ${
                  serverCategoryTab === 'hindi'
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30 border border-red-500'
                    : 'bg-zinc-800/80 hover:bg-zinc-700 text-gray-300 border border-white/10'
                }`}
              >
                <span>🇮🇳 Hindi Dub & Multi</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/40">
                  {hindiServers.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setServerCategoryTab('global')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center space-x-1.5 shrink-0 ${
                  serverCategoryTab === 'global'
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 border border-blue-500'
                    : 'bg-zinc-800/80 hover:bg-zinc-700 text-gray-300 border border-white/10'
                }`}
              >
                <span>🌐 Global & English</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/40">
                  {globalServers.length}
                </span>
              </button>
            </div>

            {/* Server Cards List */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-2.5">
              {/* Inline Manual Plus.net.bd Search Panel (opens when user clicks Plus Direct HD on unmatched title) */}
              {showManualDirSearch && (
                <div className="p-3.5 rounded-2xl bg-emerald-950/35 border border-emerald-500/40 space-y-3 mb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs font-black text-emerald-300 uppercase tracking-wide">
                        Search Plus.net.bd Direct Library
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowManualDirSearch(false)}
                      className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleManualDirSearch();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={manualDirQuery}
                      onChange={(e) => setManualDirQuery(e.target.value)}
                      placeholder="Type movie or series name (e.g. Stree, Interstellar)..."
                      className="flex-1 bg-zinc-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={isManualDirSearching}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition flex items-center space-x-1.5 disabled:opacity-50 shrink-0"
                    >
                      {isManualDirSearching ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      <span>Search</span>
                    </button>
                  </form>

                  {manualDirError && (
                    <p className="text-[11px] text-amber-300 font-medium">{manualDirError}</p>
                  )}

                  {manualDirResults.length > 0 && (
                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {manualDirResults.slice(0, 15).map((item) => (
                        <button
                          key={item.href}
                          type="button"
                          onClick={() => handlePickManualDirItem(item)}
                          disabled={isManualDirSearching}
                          className="w-full text-left px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-500/40 transition flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            {item.type === 'folder' ? (
                              <FolderOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                            <span className="text-xs font-bold text-gray-100 truncate">{item.displayName}</span>
                          </div>
                          <span className="text-[10px] text-gray-400 shrink-0">
                            {item.category || item.sizeFormatted || 'Play'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(serverCategoryTab === 'hindi' ? hindiServers : serverCategoryTab === 'global' ? globalServers : servers).map((s, idx) => {
                const isCurrent = s.id === activeServer.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectServer(s.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition flex items-center justify-between gap-3 active:scale-[0.99] group ${
                      isCurrent
                        ? 'bg-red-600/15 border-red-500/60 ring-1 ring-red-500/50 shadow-md'
                        : 'bg-zinc-900/70 hover:bg-zinc-800/90 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className={`p-2.5 rounded-xl shrink-0 ${
                        isCurrent 
                          ? 'bg-red-600 text-white' 
                          : s.isDirectDirectory
                            ? 'bg-emerald-500/20 text-emerald-400 group-hover:bg-emerald-500/30'
                            : s.isHindi 
                              ? 'bg-amber-500/15 text-amber-400 group-hover:bg-amber-500/25' 
                              : 'bg-blue-500/15 text-blue-400 group-hover:bg-blue-500/25'
                      }`}>
                        {s.isDirectDirectory ? (
                          <HardDrive className="w-4 h-4" />
                        ) : s.isHindi ? (
                          <Sparkles className="w-4 h-4" />
                        ) : (
                          <Film className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <h4 className="font-black text-xs sm:text-sm text-white truncate group-hover:text-amber-300 transition">
                            {s.name}
                          </h4>
                          {s.badge && (
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                              s.isDirectDirectory
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : s.isHindi 
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' 
                                  : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                            }`}>
                              {s.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-400 truncate mt-0.5">
                          {s.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2.5 shrink-0">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-zinc-800 text-emerald-400 border border-emerald-500/20 hidden xs:inline">
                        {s.quality}
                      </span>
                      {isCurrent ? (
                        <div className="flex items-center space-x-1 text-xs font-bold text-emerald-400 bg-emerald-500/15 px-2.5 py-1 rounded-full border border-emerald-500/30">
                          <Check className="w-3.5 h-3.5" />
                          <span>Active</span>
                        </div>
                      ) : (
                        <div className="p-1.5 rounded-full bg-white/5 group-hover:bg-red-600 group-hover:text-white text-gray-400 transition">
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Modal Footer with Quick Switch and Tips */}
            <div className="p-3 sm:p-4 border-t border-white/10 bg-zinc-900/90 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[11px] text-gray-400 flex items-center space-x-1">
                <Info className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                <span>Tip: Switch servers if buffering or for alternate Hindi dub tracks</span>
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowServerModal(false);
                    setShowVercelConfigModal(true);
                  }}
                  className="px-3 py-1.5 bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 font-bold rounded-xl text-xs transition border border-purple-500/30 flex items-center space-x-1.5"
                  title="Configure 8Stream or Vercel API backend URL"
                >
                  <Settings className="w-3.5 h-3.5 text-purple-400" />
                  <span>Stream API / Vercel</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextServer}
                  className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold rounded-xl text-xs transition border border-amber-500/30"
                >
                  Try Next Server
                </button>
                <button
                  type="button"
                  onClick={() => setShowServerModal(false)}
                  className="px-4 py-1.5 bg-white text-black font-bold rounded-xl text-xs hover:bg-gray-200 transition"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. VERCEL / STREAM API SETTINGS MODAL */}
      {showVercelConfigModal && (
        <div className="fixed inset-0 z-[280] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-[#141414] border border-white/15 w-full max-w-lg rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-zinc-900/90">
              <div className="flex items-center space-x-3">
                <div className="bg-purple-600/20 p-2.5 rounded-2xl border border-purple-500/30">
                  <Settings className="w-5 h-5 text-purple-400" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base text-white">Stream API & Vercel Configuration</h3>
                  <p className="text-[11px] text-gray-400">Multi-Audio .m3u8 Stream Provider</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVercelConfigModal(false)}
                className="p-2 hover:bg-white/10 rounded-full text-gray-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="bg-purple-500/10 border border-purple-500/25 rounded-2xl p-3.5 text-xs text-purple-200 space-y-1">
                <p className="font-bold flex items-center space-x-1.5">
                  <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>How it works:</span>
                </p>
                <p className="text-[11px] text-gray-300">
                  1. <code>/api/v1/mediaInfo?id=IMDB_ID</code> gets audio tracks & decryption key.<br />
                  2. <code>/api/v1/getStream</code> (POST) resolves direct .m3u8 stream link with Hindi, English, Bengali, Tamil, Telugu audio.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1.5">
                  Custom Vercel / Stream API URL (Optional)
                </label>
                <input
                  type="text"
                  value={vercelUrlInput}
                  onChange={(e) => setVercelUrlInput(e.target.value)}
                  placeholder="e.g. https://my-stream-api.vercel.app (leave empty for built-in proxy)"
                  className="w-full bg-zinc-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition font-mono"
                />
                <p className="text-[10px] text-gray-400 mt-1">
                  Leave empty to use built-in local Express proxy with sample fallback.
                </p>
              </div>

              {vercelTestMessage && (
                <div className={`p-3 rounded-xl text-xs font-medium border ${
                  vercelTestStatus === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : vercelTestStatus === 'error'
                      ? 'bg-red-500/15 border-red-500/30 text-red-300'
                      : 'bg-zinc-800 text-gray-300 border-white/10'
                }`}>
                  {vercelTestMessage}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-white/10 bg-zinc-900/90 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTestVercelUrl}
                disabled={vercelTestStatus === 'testing'}
                className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-gray-200 font-bold rounded-xl text-xs transition border border-white/10 disabled:opacity-50"
              >
                {vercelTestStatus === 'testing' ? 'Testing...' : 'Test Connection'}
              </button>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setShowVercelConfigModal(false)}
                  className="px-4 py-2 hover:bg-white/10 text-gray-300 font-bold rounded-xl text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveVercelUrl}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-extrabold rounded-xl text-xs transition shadow-lg shadow-purple-600/30"
                >
                  Save URL
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Episode Selection Modal */}
      {showEpisodesModal && (
        <div className="fixed inset-0 z-[250] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-[#181818] border border-white/15 w-full sm:max-w-2xl max-h-[85vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-300">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-zinc-900/90">
              <div className="flex items-center space-x-2">
                <div className="bg-purple-600/20 p-2 rounded-xl border border-purple-500/30">
                  <Tv className="w-5 h-5 text-purple-400" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base text-white uppercase tracking-tight">
                    Select Episode • {movie.title}
                  </h3>
                  <p className="text-[11px] text-gray-400 font-medium">
                    Currently streaming Season {season}, Episode {episode}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowEpisodesModal(false)}
                className="p-2 hover:bg-white/10 rounded-full text-gray-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Season Selector Tabs */}
            <div className="p-3 sm:p-4 border-b border-white/5 bg-zinc-950/60 overflow-x-auto no-scrollbar">
              <div className="flex items-center space-x-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(sNum => (
                  <button
                    key={sNum}
                    onClick={() => {
                      setSeason(sNum);
                      setEpisode(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                      season === sNum 
                        ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30' 
                        : 'bg-zinc-800/80 hover:bg-zinc-700 text-gray-300'
                    }`}
                  >
                    Season {sNum}
                  </button>
                ))}
              </div>
            </div>

            {/* Episode Grid */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  Season {season} Episodes
                </span>
                <span className="text-[11px] text-amber-400 font-bold">
                  Tap any episode to watch instantly
                </span>
              </div>

              <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {Array.from({ length: 24 }, (_, i) => i + 1).map(epNum => {
                  const isCurrent = episode === epNum;
                  return (
                    <button
                      key={epNum}
                      onClick={() => {
                        setEpisode(epNum);
                        setShowEpisodesModal(false);
                      }}
                      className={`p-3 rounded-2xl border text-center transition flex flex-col items-center justify-center space-y-1 active:scale-95 group ${
                        isCurrent 
                          ? 'bg-gradient-to-b from-purple-600 to-purple-700 border-purple-400 text-white shadow-lg ring-2 ring-purple-400/40' 
                          : 'bg-zinc-800/60 hover:bg-zinc-700/80 border-white/10 text-gray-200 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center space-x-1">
                        {isCurrent ? (
                          <Check className="w-3.5 h-3.5 text-white" />
                        ) : (
                          <Play className="w-3 h-3 text-purple-400 group-hover:scale-110 transition" />
                        )}
                        <span className="text-xs font-black">
                          Ep {epNum}
                        </span>
                      </div>
                      <span className="text-[9px] text-gray-400 font-medium">
                        S{season}:E{epNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-4 border-t border-white/10 bg-zinc-900 flex items-center justify-between">
              <span className="text-[11px] text-gray-400">
                Playing on: <strong className="text-white">{activeServer.name}</strong>
              </span>
              <button
                onClick={() => setShowEpisodesModal(false)}
                className="px-4 py-1.5 bg-white text-black font-bold rounded-xl text-xs hover:bg-gray-200 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. MAIN VIDEO STREAMING CANVAS AREA (Full Bleed Viewport) */}
      <main className="absolute inset-0 w-full h-full bg-black flex items-center justify-center overflow-hidden z-10">
        {/* Non-blocking Loading Banner */}
        {isLoading && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-black/80 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/15 flex items-center space-x-2 text-xs font-bold text-gray-200 animate-in fade-in duration-200 shadow-xl">
            <div className="w-3.5 h-3.5 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
            <span>Connecting {activeServer.name}...</span>
          </div>
        )}

        {/* Video Player Render - Priority Direct Checking State / Direct MP4 / Chrome MKV Fix / HLS / Standard Iframe */}
        {activeServer.id === 'fsplus-direct' && !resolvedVideoUrl ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-10 space-y-4 max-w-md z-20">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shadow-lg">
              {directoryMatchStatus === 'checking' ? (
                <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
              ) : (
                <HardDrive className="w-7 h-7 text-emerald-400" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-black text-white">
                {directoryMatchStatus === 'checking'
                  ? 'Connecting Plus Direct HD...'
                  : 'Plus Direct HD Ready to Search'}
              </h3>
              <p className="text-xs sm:text-sm text-gray-400">
                {directoryMatchStatus === 'checking'
                  ? `Finding ad-free direct file for ${movie.title}${isSeries ? ` (S${season}:E${episode})` : ''} on fs.plus.net.bd`
                  : 'Auto-match did not find an exact folder name. Search manually or switch to another server.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {fallbackServer && (
                <button
                  type="button"
                  onClick={() => handleSelectServer(fallbackServer.id)}
                  className="px-4 py-2 rounded-full bg-white text-black font-black text-xs hover:bg-gray-200 transition active:scale-95"
                >
                  Play on {fallbackServer.name}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowServerModal(true);
                  setShowManualDirSearch(true);
                  if (manualDirResults.length === 0 && movie.title) {
                    handleManualDirSearch(movie.title);
                  }
                }}
                className="px-4 py-2 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 font-bold text-xs transition active:scale-95"
              >
                Search Plus.net.bd
              </button>
            </div>
          </div>
        ) : activeServer.type === 'video' ? (
          <>
            <video 
              ref={videoRef}
              key={`${resolvedVideoUrl || activeServer.url}-${iframeKey}`}
              src={
                !resolvedVideoUrl || isHlsStreamUrl(resolvedVideoUrl)
                  ? undefined
                  : resolvedVideoUrl
              }
              controls
              autoPlay
              playsInline
              preload="auto"
              onLoadedData={() => {
                setIsLoading(false);
              }}
              onCanPlay={() => {
                setIsLoading(false);
              }}
              onPlaying={() => {
                setIsLoading(false);
              }}
              onWaiting={() => {
                setIsLoading(true);
              }}
              onTimeUpdate={(e) => {
                if (
                  activeServer.id === 'fsplus-direct' &&
                  activeServer.isMkv &&
                  !useChromeMkvFix &&
                  !audioCheckDoneRef.current
                ) {
                  const vid = e.currentTarget as HTMLVideoElement & {
                    webkitAudioDecodedByteCount?: number;
                    mozHasAudio?: boolean;
                  };
                  if (vid.currentTime >= 1.8 && !vid.paused && !vid.muted && vid.volume > 0) {
                    audioCheckDoneRef.current = true;
                    const silentChromeMkv =
                      (typeof vid.webkitAudioDecodedByteCount === 'number' &&
                        vid.webkitAudioDecodedByteCount === 0) ||
                      vid.mozHasAudio === false;
                    if (silentChromeMkv) {
                      if (activeServer.canTranscodeMkv) {
                        setUseChromeMkvFix(true);
                        setShowMkvBanner(true);
                        setFailoverNotice('Silent MKV audio detected — switched to Chrome AAC Audio Fix');
                        setTimeout(() => setFailoverNotice(null), 4500);
                      } else {
                        setMkvIssueReason('no-audio');
                        setShowMkvBanner(true);
                      }
                    }
                  }
                }
              }}
              onError={() => {
                setIsLoading(false);
                if (activeServer.id === 'fsplus-direct' && activeServer.isMkv) {
                  if (activeServer.canTranscodeMkv && !useChromeMkvFix) {
                    setUseChromeMkvFix(true);
                    setShowMkvBanner(true);
                    setFailoverNotice('MKV incompatible with Chrome — enabling Chrome Audio/Container Fix...');
                    setTimeout(() => setFailoverNotice(null), 4500);
                  } else if (activeServer.canTranscodeMkv && useChromeMkvFix && !forceVideoTranscode) {
                    setForceVideoTranscode(true);
                    setShowMkvBanner(true);
                    setFailoverNotice('HEVC/x265 MKV detected — enabling full Chrome video + audio fix...');
                    setTimeout(() => setFailoverNotice(null), 4500);
                  } else {
                    setMkvIssueReason('decode-error');
                    setShowMkvBanner(true);
                  }
                }
              }}
              className="w-full h-full object-contain"
            >
              {(() => {
                const subSrc = (activeServer.subtitleUrl || movie.subtitleUrl || '').trim();
                return subSrc !== '' ? (
                  <track
                    kind="subtitles"
                    label="English / Directory Subtitles"
                    srcLang="en"
                    src={subSrc}
                    default
                  />
                ) : null;
              })()}
            </video>

            {/* Chrome MKV Compatibility Helper Bar */}
            {activeServer.id === 'fsplus-direct' &&
              activeServer.isMkv &&
              showMkvBanner &&
              (mkvIssueReason || useChromeMkvFix || activeServer.needsAudioFix) && (() => {
                const rawUrl = activeServer.rawDirectUrl || '';
                const vlcUrl = rawUrl ? getVlcPlayerUrl(rawUrl) : null;
                const androidUrl = rawUrl ? getAndroidIntentPlayerUrl(rawUrl, movie.title) : null;
                return (
                  <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-30 w-[94%] max-w-3xl bg-zinc-950/92 backdrop-blur-md border border-amber-500/35 rounded-2xl px-3.5 py-2.5 shadow-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div className={`p-1.5 rounded-lg shrink-0 ${
                        mkvIssueReason
                          ? 'bg-red-500/20 text-red-400'
                          : useChromeMkvFix
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-amber-500/20 text-amber-400'
                      }`}>
                        {mkvIssueReason ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Wrench className="w-4 h-4" />
                        )}
                      </div>
                      <p className="text-[11px] sm:text-xs text-gray-200 font-medium leading-snug">
                        {mkvIssueReason === 'no-audio'
                          ? 'No audio in Chrome? This MKV uses Dolby/DTS audio unsupported by Chrome.'
                          : mkvIssueReason === 'decode-error'
                            ? 'Chrome could not decode this MKV codec (HEVC/Dolby). Open in VLC or switch server.'
                            : useChromeMkvFix
                              ? forceVideoTranscode
                                ? 'Chrome MKV Full Fix active (Live H.264 + Stereo AAC).'
                                : 'Chrome MKV Audio Fix active (Live Stereo AAC for Chrome).'
                              : 'Dolby/DTS MKV detected — if audio is muted in Chrome, open in VLC or switch server.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {activeServer.canTranscodeMkv && (
                        <button
                          type="button"
                          onClick={() => {
                            setUseChromeMkvFix((prev) => !prev);
                            setForceVideoTranscode(false);
                            setMkvIssueReason(null);
                            setIsLoading(true);
                          }}
                          className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition ${
                            useChromeMkvFix
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                              : 'bg-amber-500 text-black border-amber-400 hover:bg-amber-400'
                          }`}
                        >
                          {useChromeMkvFix ? 'Use Raw MKV' : 'Chrome Audio Fix'}
                        </button>
                      )}

                      {activeServer.canTranscodeMkv && useChromeMkvFix && !forceVideoTranscode && (
                        <button
                          type="button"
                          onClick={() => {
                            setForceVideoTranscode(true);
                            setIsLoading(true);
                          }}
                          className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-white/10 hover:bg-white/20 text-gray-200 border border-white/15 transition"
                          title="Use if video is black screen (HEVC/x265 MKV)"
                        >
                          Fix Black Screen
                        </button>
                      )}

                      {vlcUrl && (
                        <a
                          href={vlcUrl}
                          className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-orange-500/20 hover:bg-orange-500/35 text-orange-300 border border-orange-500/40 transition flex items-center space-x-1"
                          title="Open raw MKV in VLC Media Player with all audio tracks"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open in VLC</span>
                        </a>
                      )}

                      {androidUrl && (
                        <a
                          href={androidUrl}
                          className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-blue-500/20 hover:bg-blue-500/35 text-blue-300 border border-blue-500/40 transition flex items-center space-x-1 sm:hidden"
                          title="Open in MX Player / Android Video Player"
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>MX / Android</span>
                        </a>
                      )}

                      {rawUrl && (
                        <button
                          type="button"
                          onClick={handleCopyDirectLink}
                          className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-white/10 hover:bg-white/20 text-gray-200 border border-white/15 transition flex items-center space-x-1"
                        >
                          {copiedDirectLink ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedDirectLink ? 'Copied!' : 'Copy Link'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleNextServer}
                        className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-red-600/25 hover:bg-red-600/40 text-red-200 border border-red-500/40 transition"
                      >
                        Next Server
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowMkvBanner(false)}
                        className="p-1 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition"
                        title="Dismiss MKV tip"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}
          </>
        ) : activeServer.url ? (
          <iframe 
            key={`${activeServer.url}-${iframeKey}`}
            src={activeServer.url}
            title={activeServer.name}
            className="w-full h-full border-0 absolute inset-0 z-10"
            loading="eager"
            referrerPolicy="origin"
            allowFullScreen={true}
            allow="accelerometer *; autoplay *; clipboard-write *; encrypted-media *; gyroscope *; picture-in-picture *; web-share *; fullscreen *"
            {...({
              webkitallowfullscreen: "true",
              mozallowfullscreen: "true"
            } as any)}
            onLoad={() => {
              setIsLoading(false);
            }}
          />
        ) : null}
      </main>

      {/* 4. SIMPLIFIED SLEEK BOTTOM BAR (Floating Overlay) */}
      <footer 
        className={`absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-black/95 via-black/85 to-transparent px-3 sm:px-6 py-2.5 flex items-center justify-between text-[11px] sm:text-xs text-gray-400 border-t border-white/5 transition-all duration-300 backdrop-blur-sm ${
          controlsVisible || anyModalOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* Active Audio Indicator */}
          <div className="flex items-center space-x-1.5 text-gray-300 font-bold bg-white/5 px-2.5 py-1 rounded-full border border-white/10">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>{activeServer.isHindi ? '🇮🇳 Hindi Audio Active' : '🌐 Multi-Audio Active'}</span>
          </div>

          {/* Ad-Block Guide Button */}
          <button
            type="button"
            onClick={() => setShowAdGuardModal(true)}
            className="flex items-center space-x-1.5 text-emerald-400 hover:text-emerald-300 font-bold bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 px-2.5 sm:px-3 py-1 rounded-full transition active:scale-95"
            title="Step-by-step instructions to block all ads with AdGuard DNS"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden xs:inline">Ad-Free (AdGuard DNS)</span>
            <span className="xs:hidden">Ad-Free</span>
          </button>
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-2">
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="text-red-400 hover:text-white font-bold bg-red-600/15 hover:bg-red-600/30 px-2.5 sm:px-3 py-1 rounded-full border border-red-500/30 flex items-center space-x-1.5 transition active:scale-95"
              title="Open Live Stream Community Chat"
            >
              <MessageSquare className="w-3.5 h-3.5 text-red-500" />
              <span className="hidden xs:inline">Live Chat</span>
            </button>
          )}

          {onOpenGoogleChat && (
            <button
              type="button"
              onClick={onOpenGoogleChat}
              className="text-blue-400 hover:text-white font-bold bg-blue-600/15 hover:bg-blue-600/30 px-2.5 sm:px-3 py-1 rounded-full border border-blue-500/30 flex items-center space-x-1.5 transition active:scale-95"
              title="Open Google Workspace Chat"
            >
              <svg className="w-3.5 h-3.5 fill-blue-400" viewBox="0 0 24 24">
                <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z" />
              </svg>
              <span className="hidden sm:inline">Google Chat</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="text-gray-400 hover:text-amber-300 font-bold bg-white/5 hover:bg-amber-500/20 px-2.5 sm:px-3 py-1 rounded-full border border-white/10 flex items-center space-x-1.5 transition active:scale-95"
            title="Report if this movie is buffering or wrong stream"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden xs:inline">Report Stream</span>
          </button>
        </div>
      </footer>

      {/* Instant Stream Fix & Report Modal */}
      <ReportIssueModal
        isOpen={showReportModal}
        movie={movie}
        currentServerId={activeServer.id}
        currentServerName={activeServer.name}
        season={season}
        episode={episode}
        onClose={() => setShowReportModal(false)}
        onFixApplied={handleFixApplied}
      />

      {/* Step-by-Step AdGuard DNS Ad Block Instructions Modal */}
      <AdGuardDnsModal
        isOpen={showAdGuardModal}
        onClose={() => setShowAdGuardModal(false)}
      />
    </div>
  );
};

export default VideoPlayer;
