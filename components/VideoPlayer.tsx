import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  ArrowLeft, ShieldCheck, Film, Sparkles, Tv, Play, Pause, ChevronLeft, ChevronRight, Layers,
  AlertTriangle, RefreshCw, X, Check, MessageSquare, Maximize2, Minimize2, ChevronDown,
  Globe, Radio, CheckCircle2, Info, ExternalLink, Headphones, Settings, Volume2, Volume1, Download,
  Copy, HardDrive, VolumeX, Wrench, Smartphone, Search, Loader2, FolderOpen, Captions, PictureInPicture2, Gauge,
  SkipForward, Users, SlidersHorizontal
} from 'lucide-react';
import { Movie } from '../types.ts';
import { incrementMovieView } from '../services/storageService.ts';
import { saveContinueWatching } from '../services/continueWatchingService.ts';
import {
  isEpisodeWatched,
  markEpisodeWatched,
  toggleEpisodeWatched,
  getSeasonWatchedCount,
  getAutoNextEnabled,
  setAutoNextEnabled,
  subscribeToEpisodeTracker
} from '../services/episodeTrackerService.ts';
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
  DirectStreamQuality,
  DIRECT_QUALITY_OPTIONS,
  getVlcPlayerUrl,
  getAndroidIntentPlayerUrl,
  getChromeMkvStreamUrl,
  isVerifiedFsPlusUrl,
  matchMovieInGhuri,
  searchGhuriServer,
  resolveGhuriItem,
  getGhuriStreamUrl,
  getDirectoryDownloadUrl,
  buildDownloadTitle,
  GhuriMatchResponse,
  GhuriSearchItem,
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
  onStartWatchParty?: (movie: Movie, season: number, episode: number) => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ 
  movie, 
  onClose,
  onOpenChat,
  onOpenGoogleChat,
  onStartWatchParty
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [season, setSeason] = useState<number>(movie.initialSeason || 1);
  const [episode, setEpisode] = useState<number>(movie.initialEpisode || 1);

  // Check if detected as series or user toggled series mode
  const detectedIsSeries = isTvOrSeries(movie) || !!movie.isTv || !!movie.initialSeason;
  const [forceSeriesMode, setForceSeriesMode] = useState<boolean>(detectedIsSeries);

  const isRamayanaPriority =
    movie.id === 'ramayana-2026' || getMovieTmdbId(movie) === 656908;

  // Default to Live Embed if liveStreamUrl is provided, Vidy for Ramayana only, else Ghuri Hindi/HD Direct (#1 Priority Server), else Plus.net.bd
  const [activeServerId, setActiveServerId] = useState<string>(
    movie.liveStreamUrl
      ? 'live-stream-embed'
      : isRamayanaPriority
        ? 'vidy-primary'
        : movie.directorySource === 'fs.plus.net.bd'
          ? 'fsplus-direct'
          : 'ghuri-direct'
  );
  const [fixRefreshNonce, setFixRefreshNonce] = useState<number>(0);

  const lastMovieIdRef = useRef<string>(movie.id);
  
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [adShieldEnabled, setAdShieldEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('geministream_server_ad_shield');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [showEpisodesModal, setShowEpisodesModal] = useState<boolean>(false);
  const [showServerModal, setShowServerModal] = useState<boolean>(false);
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [showAdGuardModal, setShowAdGuardModal] = useState<boolean>(false);
  const [failoverNotice, setFailoverNotice] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isForcedLandscape, setIsForcedLandscape] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);

  // Smart Auto-Next & Episode Tracker state
  const [autoNextEnabled, setAutoNextEnabledState] = useState<boolean>(() => getAutoNextEnabled());
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [episodeTrackerTick, setEpisodeTrackerTick] = useState<number>(0);
  const markedCurrentEpisodeRef = useRef<string>('');
  const autoNextDismissedKeyRef = useRef<string>('');

  useEffect(() => {
    return subscribeToEpisodeTracker(() => setEpisodeTrackerTick((t) => t + 1));
  }, []);

  // Reset watched/auto-next markers whenever episode changes
  useEffect(() => {
    setAutoNextCountdown(null);
    autoNextDismissedKeyRef.current = '';
  }, [movie.id, season, episode]);

  // Countdown tick for Smart Auto-Next Episode overlay
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) {
      markEpisodeWatched(movie, season, episode);
      setAutoNextCountdown(null);
      setEpisode((prev) => prev + 1);
      return;
    }
    const timer = setTimeout(() => {
      setAutoNextCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [autoNextCountdown, movie, season, episode]);

  // Auto-mark iframe series episodes watched after 90s of active viewing
  useEffect(() => {
    if (!forceSeriesMode) return;
    const epKey = `${movie.id}-S${season}E${episode}`;
    const timer = setTimeout(() => {
      if (markedCurrentEpisodeRef.current !== epKey) {
        markedCurrentEpisodeRef.current = epKey;
        markEpisodeWatched(movie, season, episode);
      }
    }, 90000);
    return () => clearTimeout(timer);
  }, [movie, season, episode, forceSeriesMode]);

  const toggleAutoNextPref = () => {
    setAutoNextEnabledState((prev) => {
      const next = !prev;
      setAutoNextEnabled(next);
      if (!next) setAutoNextCountdown(null);
      return next;
    });
  };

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

  // Auto-matched Ghuri Hindi/HD Direct Server (http://103.96.104.6) — Priority #1
  const [ghuriMatch, setGhuriMatch] = useState<GhuriMatchResponse | null>(null);
  const [ghuriMatchStatus, setGhuriMatchStatus] = useState<'checking' | 'matched' | 'not-found'>('checking');
  const [ghuriUseRemux, setGhuriUseRemux] = useState<boolean>(false);
  const [ghuriForceVideoTranscode, setGhuriForceVideoTranscode] = useState<boolean>(false);
  const [ghuriAudioTrack, setGhuriAudioTrack] = useState<number>(0);
  const [showManualGhuriSearch, setShowManualGhuriSearch] = useState<boolean>(false);
  const [manualGhuriQuery, setManualGhuriQuery] = useState<string>(movie.title || '');
  const [manualGhuriResults, setManualGhuriResults] = useState<GhuriSearchItem[]>([]);
  const [isManualGhuriSearching, setIsManualGhuriSearching] = useState<boolean>(false);
  const [manualGhuriError, setManualGhuriError] = useState<string | null>(null);
  const ghuriStatusRef = useRef<'checking' | 'matched' | 'not-found'>('checking');
  const dirStatusRef = useRef<'checking' | 'matched' | 'not-found'>(
    movie.directorySource === 'fs.plus.net.bd' ? 'matched' : 'checking'
  );

  // Auto-matched Plus.net.bd Direct Server & Chrome MKV Playback State — Priority #2
  const [directoryMatch, setDirectoryMatch] = useState<DirectoryMatchResponse | null>(null);
  const [directoryMatchStatus, setDirectoryMatchStatus] = useState<'checking' | 'matched' | 'not-found'>(
    movie.directorySource === 'fs.plus.net.bd' ? 'matched' : 'checking'
  );
  const [hostCanTranscodeMkv, setHostCanTranscodeMkv] = useState<boolean>(false);
  const [useChromeMkvFix, setUseChromeMkvFix] = useState<boolean>(false);
  const [forceVideoTranscode, setForceVideoTranscode] = useState<boolean>(false);
  const [directQuality, setDirectQuality] = useState<DirectStreamQuality>('auto');
  const [hlsLevels, setHlsLevels] = useState<{ index: number; label: string; height: number }[]>([]);
  const [hlsCurrentLevel, setHlsCurrentLevel] = useState<number>(-1);
  const hlsInstanceRef = useRef<Hls | null>(null);
  const [showQualityMenu, setShowQualityMenu] = useState<boolean>(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState<boolean>(false);
  const [mkvIssueReason, setMkvIssueReason] = useState<'no-audio' | 'decode-error' | null>(null);
  const [showMkvBanner, setShowMkvBanner] = useState<boolean>(true);
  const [copiedDirectLink, setCopiedDirectLink] = useState<boolean>(false);
  const audioCheckDoneRef = useRef<boolean>(false);
  // Prioritize Direct HD servers (Ghuri #1 -> Plus Direct #2) unless playing Ramayana (Vidy #1) or user manually picks another server
  const preferredDirectServerRef = useRef<boolean>(!movie.liveStreamUrl && !isRamayanaPriority);

  // Manual Plus.net.bd search inside Server Picker (fallback when auto-match misses an alternate spelling)
  const [showManualDirSearch, setShowManualDirSearch] = useState<boolean>(false);
  const [manualDirQuery, setManualDirQuery] = useState<string>(movie.title || '');
  const [manualDirResults, setManualDirResults] = useState<DirectoryItem[]>([]);
  const [isManualDirSearching, setIsManualDirSearching] = useState<boolean>(false);
  const [manualDirError, setManualDirError] = useState<string | null>(null);
  
  // Default server category tab: 'all' so users immediately see all active servers
  const isIndian = useMemo(() => isIndianContent(movie), [movie]);
  const [serverCategoryTab, setServerCategoryTab] = useState<'all' | 'hindi' | 'global'>('all');

  // Custom Theater HTML5 Player State (matches reference layout — zero overlapping controls)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [bufferedEnd, setBufferedEnd] = useState<number>(0);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState<boolean>(true);
  const [showSettingsMenu, setShowSettingsMenu] = useState<boolean>(false);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [hoverProgress, setHoverProgress] = useState<{ percent: number; time: number } | null>(null);
  const [skipFeedback, setSkipFeedback] = useState<'back' | 'forward' | null>(null);
  const [remuxSeekOffset, setRemuxSeekOffset] = useState<number>(0);
  const [scrubPreviewTime, setScrubPreviewTime] = useState<number | null>(null);
  const scrubTargetRef = useRef<number | null>(null);
  const pendingNativeSeekRef = useRef<number | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Reset auto-hide controls timer
  const resetControlsTimer = () => {
    setControlsVisible(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      // Keep controls visible if paused, scrubbing, or any modal/menu is open
      if (
        !showServerModal &&
        !showEpisodesModal &&
        !showReportModal &&
        !showAdGuardModal &&
        !showVercelConfigModal &&
        !showSettingsMenu &&
        !isScrubbing
      ) {
        setControlsVisible(false);
      }
    }, 3600);
  };

  useEffect(() => {
    resetControlsTimer();
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [showServerModal, showEpisodesModal, showReportModal, showAdGuardModal, showVercelConfigModal, showSettingsMenu, isScrubbing]);

  // Clean up any legacy popup blocking keys to avoid browser issues
  useEffect(() => {
    try {
      localStorage.removeItem('geministream_block_popups');
    } catch {}
  }, []);

  const lockLandscapeOrientation = async (): Promise<boolean> => {
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        return true;
      }
    } catch {
      // Orientation lock blocked or unsupported (e.g. iOS Safari or desktop)
    }
    return false;
  };

  const unlockScreenOrientation = () => {
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        unlock?: () => void;
      };
      if (orientation && typeof orientation.unlock === 'function') {
        orientation.unlock();
      }
    } catch {
      // Ignore unlock errors
    }
  };

  // Listen to fullscreen changes across all modern browsers and sync landscape orientation
  useEffect(() => {
    const handleFsChange = () => {
      const doc = document as any;
      const isNowFs = Boolean(
        doc.fullscreenElement || 
        doc.webkitFullscreenElement || 
        doc.mozFullScreenElement || 
        doc.msFullscreenElement
      );
      setIsFullscreen(isNowFs);
      if (isNowFs) {
        lockLandscapeOrientation();
      } else {
        setIsForcedLandscape(false);
        unlockScreenOrientation();
      }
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
      unlockScreenOrientation();
    };
  }, []);

  // Automatically release CSS forced-landscape if device physically rotates to real landscape
  useEffect(() => {
    if (!isForcedLandscape) return;
    const handleResize = () => {
      if (window.innerWidth > window.innerHeight) {
        setIsForcedLandscape(false);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, [isForcedLandscape]);

  const tmdbId = getMovieTmdbId(movie);
  const anilistId = getMovieAnilistId(movie);
  const isSeries = detectedIsSeries || forceSeriesMode;

  // Declarative base servers (eliminates race conditions where object re-renders wiped fsplus-direct)
  const baseServers = useMemo<StreamServer[]>(
    () => getMovieStreamServers(movie, season, episode),
    [movie.id, movie.title, movie.tmdbId, movie.videoUrl, movie.directorySource, season, episode, isSeries, fixRefreshNonce]
  );

  // Priority #1 Server: Ghuri Hindi/HD Direct (http://103.96.104.6) — Hindi Dubbed, Dual Audio, Zero Ads
  const ghuriDirectServer = useMemo<StreamServer>(() => {
    if (ghuriMatch?.found && ghuriMatch.videoPath && ghuriMatch.streamUrl) {
      const tracks = ghuriMatch.audioTracks || [];
      const trackSummary = tracks.length > 1 ? tracks.map((t) => t.label).join(' + ') : '';
      return {
        id: 'ghuri-direct',
        name: 'Ghuri Hindi/HD Direct',
        url: ghuriMatch.streamUrl,
        type: 'video',
        description: trackSummary
          ? `Zero-Ads Direct (${ghuriMatch.sizeFormatted || ghuriMatch.quality || 'HD'}) • Audio: ${trackSummary}`
          : `${ghuriMatch.category || 'Direct HD'} (${ghuriMatch.sizeFormatted || ghuriMatch.quality || '1080p'}) • Zero Ads`,
        quality: ghuriMatch.quality || '1080P',
        badge: ghuriMatch.isHindiDub ? 'Priority #1 • Hindi Dub' : 'Priority #1 • Direct HD',
        isHindi: true,
        language: ghuriMatch.isHindiDub ? 'Hindi' : 'Multi',
        isTv: isSeries,
        isDirectDirectory: true,
        isGhuriDirect: true,
        ghuriVideoPath: ghuriMatch.videoPath,
        ghuriCategory: ghuriMatch.category,
        ghuriDownloadUrl: ghuriMatch.downloadUrl,
        ghuriAudioTracks: tracks,
        isMkv: Boolean(ghuriMatch.isMkv),
        needsAudioFix: Boolean(ghuriMatch.needsAudioFix),
        canTranscodeMkv: Boolean(ghuriMatch.canTranscodeMkv),
        durationSeconds: ghuriMatch.durationSeconds ?? null,
      };
    }

    if (ghuriMatchStatus === 'checking') {
      return {
        id: 'ghuri-direct',
        name: 'Ghuri Hindi/HD Direct',
        url: '',
        type: 'video',
        description: 'Checking Ghuri (103.96.104.6) for Hindi Dubbed / Dual-Audio HD stream...',
        quality: '1080P',
        badge: 'Priority #1 • Checking...',
        isHindi: true,
        language: 'Hindi',
        isTv: isSeries,
        isDirectDirectory: true,
        isGhuriDirect: true,
      };
    }

    return {
      id: 'ghuri-direct',
      name: 'Ghuri Hindi/HD Direct',
      url: '',
      type: 'video',
      description: 'Not auto-matched — tap to search Ghuri (Hindi Dub / Hollywood) manually',
      quality: 'Direct',
      badge: 'Search Ghuri',
      isHindi: true,
      language: 'Hindi',
      isTv: isSeries,
      isDirectDirectory: true,
      isGhuriDirect: true,
    };
  }, [ghuriMatch, ghuriMatchStatus, isSeries]);

  // Priority #2 Server: Plus Direct HD (fs.plus.net.bd)
  const plusDirectServer = useMemo<StreamServer>(() => {
    const existingDirect = baseServers.find((s) => s.id === 'fsplus-direct');
    if (existingDirect) {
      return {
        ...existingDirect,
        isDirectDirectory: true,
        canTranscodeMkv: existingDirect.canTranscodeMkv ?? hostCanTranscodeMkv,
      };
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
            ? `Direct MKV (${directoryMatch.video.sizeFormatted || qualityLabel}) • Auto Chrome AAC Audio`
            : `Direct MKV (${directoryMatch.video.sizeFormatted || qualityLabel}) • VLC & Download Ready`
          : `Zero-Ads Direct MP4 (${directoryMatch.video.sizeFormatted || qualityLabel})`,
        quality: qualityLabel,
        badge: directoryMatch.isMkv
          ? directoryMatch.canTranscodeMkv
            ? 'Priority #2 • Chrome MKV'
            : 'Priority #2 • Direct MKV'
          : 'Priority #2 • Direct MP4',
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
        durationSeconds: directoryMatch.durationSeconds ?? null,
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
        badge: 'Priority #2 • Checking...',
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
    () =>
      movie.liveStreamUrl
        ? baseServers
        : isRamayanaPriority
          ? [
              ...baseServers.filter((s) => s.id === 'vidy-primary'),
              ghuriDirectServer,
              plusDirectServer,
              ...baseServers.filter(
                (s) => s.id !== 'vidy-primary' && s.id !== 'fsplus-direct' && s.id !== 'ghuri-direct'
              )
            ]
          : [ghuriDirectServer, plusDirectServer, ...baseServers.filter((s) => s.id !== 'fsplus-direct' && s.id !== 'ghuri-direct')],
    [movie.liveStreamUrl, isRamayanaPriority, ghuriDirectServer, plusDirectServer, baseServers]
  );

  const fallbackServer = useMemo<StreamServer>(
    () => baseServers.find((s) => s.id !== 'fsplus-direct' && s.id !== 'ghuri-direct') || baseServers[0],
    [baseServers]
  );

  const handleFixApplied = (result: StreamFixResult) => {
    setFixRefreshNonce((n) => n + 1);
    preferredDirectServerRef.current = result.preferredServerId === 'ghuri-direct' || result.preferredServerId === 'fsplus-direct';
    setActiveServerId(result.preferredServerId);
    setIframeKey(k => k + 1);
    setIsLoading(true);
    setFailoverNotice(`Stream Fixed! Switched to ${result.preferredServerName}`);
    setTimeout(() => setFailoverNotice(null), 5000);
  };

  // Update playback tracking & prioritize Live Embed, Vidy (Ramayana only), or Ghuri Hindi/HD Direct (#1) when movie, season or episode changes
  useEffect(() => {
    const defaultDirectId = movie.liveStreamUrl
      ? 'live-stream-embed'
      : isRamayanaPriority
        ? 'vidy-primary'
        : movie.directorySource === 'fs.plus.net.bd'
          ? 'fsplus-direct'
          : 'ghuri-direct';
    if (lastMovieIdRef.current !== movie.id) {
      lastMovieIdRef.current = movie.id;
      preferredDirectServerRef.current = !movie.liveStreamUrl && !isRamayanaPriority;
      setActiveServerId(defaultDirectId);
      setManualDirQuery(movie.title || '');
      setManualDirResults([]);
      setShowManualDirSearch(false);
      setManualGhuriQuery(movie.title || '');
      setManualGhuriResults([]);
      setShowManualGhuriSearch(false);
    } else if (preferredDirectServerRef.current || movie.liveStreamUrl) {
      setActiveServerId(defaultDirectId);
    }

    setIframeKey(k => k + 1);
    setIsLoading(true);

    if (movie.id) {
      incrementMovieView(movie.id);
      saveContinueWatching(movie, 25, isSeries ? season : undefined, isSeries ? episode : undefined);
    }
  }, [movie.id, movie.liveStreamUrl, isRamayanaPriority, season, episode, isSeries]);

  // Parallel Auto-Match: Priority #1 Ghuri Hindi/HD Direct (103.96.104.6) -> Priority #2 Plus Direct HD (fs.plus.net.bd) -> Embed Fallback
  useEffect(() => {
    let cancelled = false;

    setGhuriMatch(null);
    setGhuriUseRemux(false);
    setGhuriForceVideoTranscode(false);
    setGhuriAudioTrack(0);
    setRemuxSeekOffset(0);
    setScrubPreviewTime(null);
    scrubTargetRef.current = null;
    pendingNativeSeekRef.current = null;

    if (movie.liveStreamUrl) {
      setGhuriMatchStatus('not-found');
      ghuriStatusRef.current = 'not-found';
      setDirectoryMatchStatus('not-found');
      dirStatusRef.current = 'not-found';
      return () => {
        cancelled = true;
      };
    }

    setGhuriMatchStatus('checking');
    ghuriStatusRef.current = 'checking';

    setDirectoryMatch(null);
    setUseChromeMkvFix(false);
    setForceVideoTranscode(false);
    setDirectQuality('auto');
    setShowQualityMenu(false);
    setMkvIssueReason(null);
    setShowMkvBanner(true);
    audioCheckDoneRef.current = false;

    const alreadyFsPlus = movie.directorySource === 'fs.plus.net.bd';
    setDirectoryMatchStatus(alreadyFsPlus ? 'matched' : 'checking');
    dirStatusRef.current = alreadyFsPlus ? 'matched' : 'checking';

    const matchParams = {
      title: movie.title,
      year: movie.year,
      tmdbId,
      imdbId: getMovieImdbId(movie),
      isTv: isSeries,
      isIndian,
      season,
      episode,
    };

    // 1. Check Ghuri Hindi/HD Direct (Priority #1)
    matchMovieInGhuri(matchParams)
      .then((res) => {
        if (cancelled) return;
        if (typeof res?.canTranscodeMkv === 'boolean') {
          setHostCanTranscodeMkv(res.canTranscodeMkv);
        }
        if (res?.found && res.videoPath && res.streamUrl) {
          setGhuriMatch(res);
          setGhuriMatchStatus('matched');
          ghuriStatusRef.current = 'matched';
          setGhuriAudioTrack(typeof res.defaultAudioTrack === 'number' ? res.defaultAudioTrack : 0);
          setGhuriUseRemux(Boolean(res.needsAudioFix && res.canTranscodeMkv));
          setGhuriForceVideoTranscode(Boolean(res.needsVideoTranscode));

          if (preferredDirectServerRef.current && !alreadyFsPlus) {
            setActiveServerId('ghuri-direct');
            setIframeKey((k) => k + 1);
          }
          return;
        }

        setGhuriMatchStatus('not-found');
        ghuriStatusRef.current = 'not-found';
        setActiveServerId((curr) => {
          if (curr !== 'ghuri-direct') return curr;
          if (dirStatusRef.current === 'matched' || dirStatusRef.current === 'checking') {
            return 'fsplus-direct';
          }
          if (fallbackServer) {
            setFailoverNotice(`Playing on ${fallbackServer.name}`);
            setTimeout(() => setFailoverNotice(null), 3200);
            return fallbackServer.id;
          }
          return curr;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setGhuriMatchStatus('not-found');
        ghuriStatusRef.current = 'not-found';
        setActiveServerId((curr) => {
          if (curr !== 'ghuri-direct') return curr;
          if (dirStatusRef.current === 'matched' || dirStatusRef.current === 'checking') {
            return 'fsplus-direct';
          }
          return fallbackServer ? fallbackServer.id : curr;
        });
      });

    // 2. Check Plus Direct HD (Priority #2) in parallel
    if (!alreadyFsPlus) {
      matchMovieInDirectory(matchParams)
        .then((res) => {
          if (cancelled) return;
          if (typeof res?.canTranscodeMkv === 'boolean') {
            setHostCanTranscodeMkv(res.canTranscodeMkv);
          }
          if (res?.found && res.video?.directUrl && isVerifiedFsPlusUrl(res.video.directUrl)) {
            setDirectoryMatch(res);
            setDirectoryMatchStatus('matched');
            dirStatusRef.current = 'matched';
            const autoEnableMkvFix = Boolean(res.isMkv && res.needsAudioFix && res.canTranscodeMkv);
            setUseChromeMkvFix(autoEnableMkvFix);

            // Auto-select Plus Direct HD only if Ghuri did not match
            if (preferredDirectServerRef.current && ghuriStatusRef.current === 'not-found') {
              setActiveServerId('fsplus-direct');
              setIframeKey((k) => k + 1);
            }
            return;
          }

          setDirectoryMatchStatus('not-found');
          dirStatusRef.current = 'not-found';
          setActiveServerId((curr) => {
            if (curr === 'fsplus-direct' && fallbackServer) {
              setFailoverNotice(`Playing on ${fallbackServer.name}`);
              setTimeout(() => setFailoverNotice(null), 3200);
              return fallbackServer.id;
            }
            return curr;
          });
        })
        .catch(() => {
          if (cancelled) return;
          setDirectoryMatchStatus('not-found');
          dirStatusRef.current = 'not-found';
          setActiveServerId((curr) => (curr === 'fsplus-direct' && fallbackServer ? fallbackServer.id : curr));
        });
    }

    return () => {
      cancelled = true;
    };
  }, [movie.id, movie.title, movie.year, movie.directorySource, movie.liveStreamUrl, tmdbId, isSeries, isIndian, season, episode, fallbackServer]);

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

  // Exclude our first-party Chrome MKV / Ghuri HTTPS proxy endpoints from HLS.js so Chrome plays natively
  const isHlsStreamUrl = (url: string | null | undefined): boolean => {
    if (!url) return false;
    if (
      url.startsWith('/api/directory/stream') ||
      url.startsWith('/api/ghuri/stream') ||
      url.includes('action=stream')
    ) {
      return false;
    }
    return (
      url.includes('.m3u8') ||
      url.includes('/stream') ||
      url.includes('/playlist') ||
      url.includes('friness-cherlormur')
    );
  };

  // Resolve Plus Direct HD directory path even when opened straight from Movie Directory
  const getPlusDirectoryHref = (srv: StreamServer): string | null => {
    if (srv.directoryHref) return srv.directoryHref;
    const raw = srv.rawDirectUrl || srv.url;
    if (raw && isVerifiedFsPlusUrl(raw)) {
      try {
        return new URL(raw).pathname;
      } catch {
        return null;
      }
    }
    return null;
  };

  const canServerTranscode = Boolean(activeServer.canTranscodeMkv || hostCanTranscodeMkv);

  const findPlusAlternateForQuality = (q: DirectStreamQuality) => {
    if (q === 'auto') return null;
    const alts = directoryMatch?.alternates || [];
    if (alts.length === 0) return null;
    const targetQ = q.toLowerCase();
    return (
      alts.find(
        (item) =>
          item.directUrl &&
          isVerifiedFsPlusUrl(item.directUrl) &&
          ['mp4', 'm4v', 'webm', 'mkv'].includes(item.extension) &&
          ((item.quality || '').toLowerCase() === targetQ || item.name.toLowerCase().includes(targetQ))
      ) || null
    );
  };

  // Match a native pre-encoded Plus Direct HD alternate file if the folder has one (zero transcode CPU!)
  const matchedPlusAlternate = useMemo(() => {
    if (activeServer.id !== 'fsplus-direct' || directQuality === 'auto') return null;
    return findPlusAlternateForQuality(directQuality);
  }, [activeServer.id, directQuality, directoryMatch]);

  const isQualitySelectableForDirect = (q: DirectStreamQuality): boolean => {
    if (q === 'auto') return true;
    if (canServerTranscode) return true;
    if (activeServer.id === 'fsplus-direct') {
      return Boolean(findPlusAlternateForQuality(q));
    }
    return false;
  };

  const isDirectQualityCapable = useMemo(() => {
    if (activeServer.id === 'ghuri-direct') {
      return Boolean(activeServer.ghuriVideoPath);
    }
    if (activeServer.id === 'fsplus-direct') {
      return Boolean(getPlusDirectoryHref(activeServer) || activeServer.rawDirectUrl || activeServer.url);
    }
    return false;
  }, [activeServer]);

  const availableDirectQualities = useMemo(() => {
    if (!isDirectQualityCapable) return [];
    return DIRECT_QUALITY_OPTIONS;
  }, [isDirectQualityCapable]);

  const isHlsQualityCapable = activeServer.id === 'streamapi-hls' && hlsLevels.length > 0;
  const canScaleDirectQuality = isDirectQualityCapable || isHlsQualityCapable;
  const hasAnyDownloadScale =
    canServerTranscode ||
    (activeServer.id === 'fsplus-direct' &&
      DIRECT_QUALITY_OPTIONS.some((opt) => opt.id !== 'auto' && Boolean(findPlusAlternateForQuality(opt.id))));
  const canShowDirectDownload = Boolean(
    (activeServer.id === 'ghuri-direct' && activeServer.ghuriVideoPath) ||
      (activeServer.id === 'fsplus-direct' &&
        (getPlusDirectoryHref(activeServer) || activeServer.rawDirectUrl || activeServer.url))
  );

  const resolvedVideoUrl = useMemo(() => {
    if (activeServer.type !== 'video') return null;
    if (activeServer.id === 'streamapi-hls') return hlsStreamUrl;
    if (activeServer.id === 'ghuri-direct') {
      if (!activeServer.ghuriVideoPath) return null;
      const needQualityTranscode = directQuality !== 'auto' && canServerTranscode;
      if ((ghuriUseRemux && canServerTranscode) || needQualityTranscode) {
        return getGhuriStreamUrl(activeServer.ghuriVideoPath, {
          transcode: true,
          audioTrack: ghuriAudioTrack,
          startSec: remuxSeekOffset,
          transcodeVideo: ghuriForceVideoTranscode,
          quality: needQualityTranscode ? directQuality : 'auto',
        });
      }
      return getGhuriStreamUrl(activeServer.ghuriVideoPath);
    }
    if (activeServer.id === 'fsplus-direct') {
      if (matchedPlusAlternate?.directUrl) {
        return matchedPlusAlternate.directUrl;
      }
      const dirHref = getPlusDirectoryHref(activeServer);
      const needQualityTranscode = directQuality !== 'auto' && canServerTranscode;
      if (dirHref && ((useChromeMkvFix && canServerTranscode) || needQualityTranscode)) {
        return getChromeMkvStreamUrl(
          dirHref,
          remuxSeekOffset,
          forceVideoTranscode,
          needQualityTranscode ? directQuality : 'auto'
        );
      }
      return activeServer.rawDirectUrl || activeServer.url || null;
    }
    return activeServer.url || null;
  }, [
    activeServer,
    hlsStreamUrl,
    useChromeMkvFix,
    forceVideoTranscode,
    ghuriUseRemux,
    ghuriAudioTrack,
    ghuriForceVideoTranscode,
    remuxSeekOffset,
    directQuality,
    matchedPlusAlternate,
    canServerTranscode,
  ]);

  const getDirectDownloadHref = (quality: DirectStreamQuality): string | null => {
    const filename = buildDownloadTitle(movie.title, {
      year: movie.year,
      isTv: isSeries,
      season,
      episode,
    });
    if (activeServer.id === 'ghuri-direct' && activeServer.ghuriVideoPath) {
      if (quality !== 'auto' && !canServerTranscode) return null;
      return getGhuriStreamUrl(activeServer.ghuriVideoPath, {
        download: true,
        quality: canServerTranscode ? quality : 'auto',
        audioTrack: ghuriAudioTrack,
        filename,
      });
    }
    if (activeServer.id === 'fsplus-direct') {
      if (quality !== 'auto') {
        const alt = findPlusAlternateForQuality(quality);
        if (alt?.directUrl) return alt.directUrl;
        if (!canServerTranscode) return null;
      }
      const dirHref = getPlusDirectoryHref(activeServer);
      if (dirHref) {
        return getDirectoryDownloadUrl(dirHref, { quality: canServerTranscode ? quality : 'auto', filename });
      }
      if (quality === 'auto') {
        return activeServer.rawDirectUrl || activeServer.url || null;
      }
    }
    return null;
  };

  // Reset MKV audio monitor whenever active video source changes
  useEffect(() => {
    audioCheckDoneRef.current = false;
    setMkvIssueReason(null);
    setShowDownloadMenu(false);
  }, [resolvedVideoUrl, activeServerId]);

  // Attach high-performance HLS player for .m3u8 direct streams
  useEffect(() => {
    if (activeServer.type !== 'video' || !videoRef.current) return;
    const video = videoRef.current;
    const url = resolvedVideoUrl;

    setHlsLevels([]);
    setHlsCurrentLevel(-1);
    hlsInstanceRef.current = null;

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

        hlsInstanceRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          const parsedLevels = (hls.levels || [])
            .map((lvl, idx) => ({
              index: idx,
              height: lvl.height || 0,
              label: lvl.height ? `${lvl.height}p` : `Track ${idx + 1}`,
            }))
            .sort((a, b) => b.height - a.height);
          setHlsLevels(parsedLevels);
          setHlsCurrentLevel(-1);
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
          hlsInstanceRef.current = null;
          hls.destroy();
        };
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        setIsLoading(false);
      }
    } else if (video.getAttribute('src') !== url) {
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

  // Manual Ghuri (103.96.104.6) search & selection inside Server Picker
  const handleManualGhuriSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? manualGhuriQuery).trim();
    if (q.length < 2) return;
    setIsManualGhuriSearching(true);
    setManualGhuriError(null);
    try {
      const res = await searchGhuriServer(q);
      setManualGhuriResults(res.results || []);
      if (!res.results || res.results.length === 0) {
        setManualGhuriError(`No matches found on Ghuri for "${q}". Try a shorter title.`);
      }
    } catch {
      setManualGhuriError('Could not search Ghuri right now.');
    } finally {
      setIsManualGhuriSearching(false);
    }
  };

  const handlePickManualGhuriItem = async (item: GhuriSearchItem) => {
    setIsManualGhuriSearching(true);
    setManualGhuriError(null);
    try {
      const resolved = await resolveGhuriItem(item, season, episode);
      if (!resolved?.found || !resolved.videoPath || !resolved.streamUrl) {
        setManualGhuriError('No playable video file found on that Ghuri entry.');
        return;
      }
      setGhuriMatch(resolved);
      setGhuriMatchStatus('matched');
      ghuriStatusRef.current = 'matched';
      setGhuriAudioTrack(typeof resolved.defaultAudioTrack === 'number' ? resolved.defaultAudioTrack : 0);
      setGhuriUseRemux(Boolean(resolved.needsAudioFix && resolved.canTranscodeMkv));
      setGhuriForceVideoTranscode(Boolean(resolved.needsVideoTranscode));
      setRemuxSeekOffset(0);
      setScrubPreviewTime(null);
      scrubTargetRef.current = null;
      preferredDirectServerRef.current = true;
      setActiveServerId('ghuri-direct');
      setIframeKey((k) => k + 1);
      setIsLoading(true);
      setShowManualGhuriSearch(false);
      setShowServerModal(false);
      setFailoverNotice(`Playing from Ghuri Hindi/HD: ${resolved.title || item.title}`);
      setTimeout(() => setFailoverNotice(null), 3500);
    } catch {
      setManualGhuriError('Could not load video from Ghuri.');
    } finally {
      setIsManualGhuriSearching(false);
    }
  };

  // Group servers into Hindi vs Global (always keep Direct HD servers at top of every tab!)
  const hindiServers = useMemo(
    () => servers.filter((s) => s.isDirectDirectory || s.isHindi),
    [servers]
  );
  const globalServers = useMemo(
    () => servers.filter((s) => s.isDirectDirectory || !s.isHindi),
    [servers]
  );

  const handleSelectServer = (serverId: string) => {
    // If user clicks Ghuri Direct when auto-match didn't find a file, open inline Ghuri search
    if (serverId === 'ghuri-direct' && ghuriMatchStatus === 'not-found' && !ghuriDirectServer.url) {
      setShowServerModal(true);
      setShowManualDirSearch(false);
      setShowManualGhuriSearch(true);
      if (manualGhuriResults.length === 0 && movie.title) {
        handleManualGhuriSearch(movie.title);
      }
      return;
    }

    // If user clicks Plus Direct HD when auto-match didn't find a file, open manual search right inside the modal
    if (serverId === 'fsplus-direct' && directoryMatchStatus === 'not-found' && !plusDirectServer.url) {
      setShowServerModal(true);
      setShowManualGhuriSearch(false);
      setShowManualDirSearch(true);
      if (manualDirResults.length === 0 && movie.title) {
        handleManualDirSearch(movie.title);
      }
      return;
    }

    preferredDirectServerRef.current = serverId === 'ghuri-direct' || serverId === 'fsplus-direct';
    if (serverId !== activeServerId) {
      setRemuxSeekOffset(0);
      setScrubPreviewTime(null);
      scrubTargetRef.current = null;
      pendingNativeSeekRef.current = null;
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
    const playable = servers.filter(
      (s) => (s.id !== 'fsplus-direct' && s.id !== 'ghuri-direct') || Boolean(s.url)
    );
    if (playable.length <= 1) return;
    const curIdx = playable.findIndex((s) => s.id === activeServer.id);
    const nextIdx = (curIdx + 1) % playable.length;
    handleSelectServer(playable[nextIdx].id);
  };

  const toggleFullscreen = async () => {
    const elem = containerRef.current as any;
    const doc = document as any;
    const isNativeFs = Boolean(
      doc.fullscreenElement || 
      doc.webkitFullscreenElement || 
      doc.mozFullScreenElement || 
      doc.msFullscreenElement
    );

    if (!isNativeFs && !isForcedLandscape) {
      let enteredNativeFs = false;
      try {
        if (elem?.requestFullscreen) {
          await elem.requestFullscreen();
          enteredNativeFs = true;
        } else if (elem?.webkitRequestFullscreen) {
          await Promise.resolve(elem.webkitRequestFullscreen());
          enteredNativeFs = true;
        } else if (elem?.mozRequestFullScreen) {
          await Promise.resolve(elem.mozRequestFullScreen());
          enteredNativeFs = true;
        } else if (elem?.msRequestFullscreen) {
          await Promise.resolve(elem.msRequestFullscreen());
          enteredNativeFs = true;
        }
      } catch {
        enteredNativeFs = false;
      }

      // Automatically lock screen to landscape when entering fullscreen
      const lockedLandscape = await lockLandscapeOrientation();

      // Fallback: if browser/iOS doesn't support orientation.lock while in portrait, rotate player cleanly to landscape
      if (!lockedLandscape && window.innerHeight > window.innerWidth) {
        setIsForcedLandscape(true);
      } else if (!enteredNativeFs && !lockedLandscape) {
        const vid = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
        if (vid?.webkitEnterFullscreen) {
          try {
            vid.webkitEnterFullscreen();
          } catch {}
        }
      }
    } else {
      setIsForcedLandscape(false);
      unlockScreenOrientation();
      if (isNativeFs) {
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
    }
  };

  const formatPlayerTime = (seconds: number): string => {
    if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  };

  const isLiveRemuxMode =
    (activeServer.id === 'ghuri-direct' &&
      canServerTranscode &&
      (ghuriUseRemux || directQuality !== 'auto')) ||
    (activeServer.id === 'fsplus-direct' &&
      !matchedPlusAlternate &&
      canServerTranscode &&
      (useChromeMkvFix || directQuality !== 'auto'));

  const handleSelectHlsLevel = (levelIndex: number) => {
    const hls = hlsInstanceRef.current;
    if (hls) {
      hls.currentLevel = levelIndex;
    }
    setHlsCurrentLevel(levelIndex);
    setShowQualityMenu(false);
    setShowSettingsMenu(false);
    const label = levelIndex === -1 ? 'Auto' : hlsLevels.find((l) => l.index === levelIndex)?.label || 'HD';
    setFailoverNotice(`Quality: ${label}`);
    setTimeout(() => setFailoverNotice(null), 2400);
  };

  const handleSelectDirectQuality = (nextQuality: DirectStreamQuality) => {
    if (nextQuality === directQuality) {
      setShowQualityMenu(false);
      setShowSettingsMenu(false);
      return;
    }
    const nextMatchedAlternate =
      activeServer.id === 'fsplus-direct' ? findPlusAlternateForQuality(nextQuality) : null;
    if (nextQuality !== 'auto' && !canServerTranscode && !nextMatchedAlternate) {
      setShowQualityMenu(false);
      setShowSettingsMenu(false);
      setFailoverNotice('Live 720p–360p scaling requires FFmpeg server (active in Preview) — playing Original HD');
      setTimeout(() => setFailoverNotice(null), 3800);
      return;
    }

    const resumeAt = Math.floor(displayCurrentTime);
    const willUseLiveRemux =
      !nextMatchedAlternate &&
      canServerTranscode &&
      (nextQuality !== 'auto' ||
        (activeServer.id === 'ghuri-direct' && ghuriUseRemux) ||
        (activeServer.id === 'fsplus-direct' && useChromeMkvFix));

    setDirectQuality(nextQuality);
    if (willUseLiveRemux) {
      setRemuxSeekOffset(resumeAt);
      pendingNativeSeekRef.current = null;
    } else {
      setRemuxSeekOffset(0);
      pendingNativeSeekRef.current = resumeAt > 2 ? resumeAt : null;
    }
    setShowQualityMenu(false);
    setShowSettingsMenu(false);
    setIsLoading(true);
    const opt = DIRECT_QUALITY_OPTIONS.find((o) => o.id === nextQuality);
    setFailoverNotice(`Quality: ${opt ? `${opt.label} (${opt.hint})` : nextQuality}`);
    setTimeout(() => setFailoverNotice(null), 2600);
  };

  const effectiveDuration = isLiveRemuxMode
    ? activeServer.durationSeconds && activeServer.durationSeconds > 0
      ? activeServer.durationSeconds
      : Number.isFinite(duration) && duration > 0
        ? remuxSeekOffset + duration
        : 0
    : Number.isFinite(duration) && duration > 0
      ? duration
      : activeServer.durationSeconds && activeServer.durationSeconds > 0
        ? activeServer.durationSeconds
        : 0;

  const displayCurrentTime =
    scrubPreviewTime !== null
      ? scrubPreviewTime
      : isLiveRemuxMode
        ? remuxSeekOffset + currentTime
        : currentTime;

  const effectiveBufferedEnd = isLiveRemuxMode ? remuxSeekOffset + bufferedEnd : bufferedEnd;

  // Reset playback timeline metrics when source changes
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setIsPlaying(false);
    setShowSettingsMenu(false);
    setShowQualityMenu(false);
  }, [resolvedVideoUrl, activeServerId]);

  useEffect(() => {
    setDirectQuality('auto');
    setRemuxSeekOffset(0);
    pendingNativeSeekRef.current = null;
  }, [activeServerId]);

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    resetControlsTimer();
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const commitTimelineSeek = (targetSeconds: number) => {
    const vid = videoRef.current;
    const maxTime = effectiveDuration > 0 ? Math.max(0, effectiveDuration - 1) : Infinity;
    const clamped = Math.max(0, Math.min(maxTime, targetSeconds));

    if (isLiveRemuxMode) {
      const localMax = Math.max(vid?.currentTime || 0, bufferedEnd);
      if (vid && clamped >= remuxSeekOffset && clamped <= remuxSeekOffset + localMax) {
        vid.currentTime = clamped - remuxSeekOffset;
        setCurrentTime(clamped - remuxSeekOffset);
      } else {
        setRemuxSeekOffset(Math.floor(clamped));
        setCurrentTime(0);
        setBufferedEnd(0);
        setIsLoading(true);
      }
      return;
    }

    if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;
    vid.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const seekBy = (delta: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    resetControlsTimer();
    const baseTime = isLiveRemuxMode ? remuxSeekOffset + (vid.currentTime || 0) : vid.currentTime || 0;
    const maxTime = effectiveDuration > 0 ? Math.max(0, effectiveDuration - 1) : Infinity;
    const target = Math.max(0, Math.min(maxTime, baseTime + delta));
    commitTimelineSeek(target);
    setSkipFeedback(delta < 0 ? 'back' : 'forward');
    setTimeout(() => setSkipFeedback(null), 550);
  };

  const getProgressRatioFromPointer = (clientX: number, clientY: number): number | null => {
    const bar = progressBarRef.current;
    if (!bar) return null;
    const rect = bar.getBoundingClientRect();
    if (isForcedLandscape) {
      if (rect.height <= 0) return null;
      return Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    }
    if (rect.width <= 0) return null;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const seekToPointer = (clientX: number, clientY: number, isDragPreview: boolean = false) => {
    if (effectiveDuration <= 0 || !Number.isFinite(effectiveDuration)) return;
    const ratio = getProgressRatioFromPointer(clientX, clientY);
    if (ratio === null) return;
    const target = ratio * effectiveDuration;

    if (isLiveRemuxMode) {
      if (isDragPreview) {
        scrubTargetRef.current = target;
        setScrubPreviewTime(target);
      } else {
        scrubTargetRef.current = null;
        setScrubPreviewTime(null);
        commitTimelineSeek(target);
      }
      return;
    }

    commitTimelineSeek(target);
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    resetControlsTimer();
    if (vid.muted || vid.volume === 0) {
      vid.muted = false;
      if (vid.volume === 0) vid.volume = 0.8;
      setIsMuted(false);
      setVolume(vid.volume);
    } else {
      vid.muted = true;
      setIsMuted(true);
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const clamped = Math.max(0, Math.min(1, nextVol));
    vid.volume = clamped;
    vid.muted = clamped === 0;
    setVolume(clamped);
    setIsMuted(clamped === 0);
  };

  const handlePlaybackRateChange = (rate: number) => {
    const vid = videoRef.current;
    if (vid) vid.playbackRate = rate;
    setPlaybackRate(rate);
  };

  const toggleSubtitles = () => {
    const vid = videoRef.current;
    const next = !subtitlesEnabled;
    setSubtitlesEnabled(next);
    if (vid && vid.textTracks && vid.textTracks.length > 0) {
      for (let i = 0; i < vid.textTracks.length; i++) {
        vid.textTracks[i].mode = next ? 'showing' : 'hidden';
      }
    }
    setFailoverNotice(next ? 'Subtitles On' : 'Subtitles Off');
    setTimeout(() => setFailoverNotice(null), 1800);
  };

  const togglePictureInPicture = async () => {
    const vid = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<any> }) | null;
    const doc = document as Document & {
      pictureInPictureElement?: Element | null;
      exitPictureInPicture?: () => Promise<void>;
    };
    if (!vid) return;
    try {
      if (doc.pictureInPictureElement && doc.exitPictureInPicture) {
        await doc.exitPictureInPicture();
      } else if (vid.requestPictureInPicture) {
        await vid.requestPictureInPicture();
      }
    } catch {
      // PiP not supported or blocked
    }
  };

  // Drag-scrubbing listeners on window while pointer is held on progress bar
  useEffect(() => {
    if (!isScrubbing) return;
    const onMove = (e: MouseEvent | TouchEvent) => {
      const point = 'touches' in e ? e.touches[0] : e;
      if (point && typeof point.clientX === 'number' && typeof point.clientY === 'number') {
        seekToPointer(point.clientX, point.clientY, true);
      }
    };
    const onUp = () => {
      setIsScrubbing(false);
      if (scrubTargetRef.current !== null) {
        const finalTarget = scrubTargetRef.current;
        scrubTargetRef.current = null;
        setScrubPreviewTime(null);
        commitTimelineSeek(finalTarget);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [isScrubbing, isForcedLandscape, isLiveRemuxMode, effectiveDuration, remuxSeekOffset, bufferedEnd]);

  // Keyboard controls (Space/K play-pause, Left/Right seek 10s, M mute, C captions, F fullscreen, N next server, Esc close)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      resetControlsTimer();
      if (e.key === 'Escape') {
        if (showSettingsMenu) {
          setShowSettingsMenu(false);
        } else if (showServerModal) {
          setShowServerModal(false);
        } else if (showEpisodesModal) {
          setShowEpisodesModal(false);
        } else if (isForcedLandscape) {
          setIsForcedLandscape(false);
          unlockScreenOrientation();
        } else if (!document.fullscreenElement) {
          onClose();
        }
      } else if ((e.key === ' ' || e.key === 'k' || e.key === 'K') && activeServer.type === 'video') {
        e.preventDefault();
        togglePlayPause();
      } else if ((e.key === 'ArrowLeft' || e.key === 'j' || e.key === 'J') && activeServer.type === 'video') {
        e.preventDefault();
        seekBy(-10);
      } else if ((e.key === 'ArrowRight' || e.key === 'l' || e.key === 'L') && activeServer.type === 'video') {
        e.preventDefault();
        seekBy(10);
      } else if ((e.key === 'm' || e.key === 'M') && activeServer.type === 'video') {
        toggleMute();
      } else if ((e.key === 'c' || e.key === 'C') && activeServer.type === 'video') {
        toggleSubtitles();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'n' || e.key === 'N') {
        handleNextServer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, activeServerIndex, servers, activeServer.type, showSettingsMenu, showServerModal, showEpisodesModal, subtitlesEnabled, isForcedLandscape]);

  const handlePrevEpisode = () => {
    if (episode > 1) {
      setEpisode(prev => prev - 1);
    } else if (season > 1) {
      setSeason(prev => prev - 1);
      setEpisode(1);
    }
  };

  const handleNextEpisode = () => {
    if (forceSeriesMode) {
      markEpisodeWatched(movie, season, episode);
    }
    setAutoNextCountdown(null);
    setEpisode(prev => prev + 1);
  };

  // Modals visibility check
  const anyModalOpen = showServerModal || showEpisodesModal || showReportModal || showAdGuardModal || showVercelConfigModal;
  const isCustomTheaterVideo = activeServer.type === 'video' && Boolean(resolvedVideoUrl);
  const showOverlayControls = controlsVisible || anyModalOpen || showSettingsMenu || (isCustomTheaterVideo && (!isPlaying || isLoading));
  const progressPercent =
    effectiveDuration > 0 && Number.isFinite(effectiveDuration)
      ? Math.min(100, Math.max(0, (displayCurrentTime / effectiveDuration) * 100))
      : 0;
  const bufferedPercent =
    effectiveDuration > 0 && Number.isFinite(effectiveDuration)
      ? Math.min(100, Math.max(0, (effectiveBufferedEnd / effectiveDuration) * 100))
      : 0;
  const hasSubtitles = Boolean((activeServer.subtitleUrl || movie.subtitleUrl || '').trim());
  const isEffectivelyFullscreen = isFullscreen || isForcedLandscape;
  const rawDownloadUrl =
    activeServer.id === 'ghuri-direct'
      ? (activeServer.ghuriDownloadUrl || getStreamRipUrl(movie, season, episode))
      : activeServer.id === 'fsplus-direct'
        ? (activeServer.rawDirectUrl || activeServer.url || getStreamRipUrl(movie, season, episode))
        : getStreamRipUrl(movie, season, episode);

  return (
    <div 
      ref={containerRef}
      onMouseMove={resetControlsTimer}
      onClick={resetControlsTimer}
      onTouchStart={resetControlsTimer}
      className={
        isForcedLandscape
          ? 'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[100dvh] h-[100dvw] rotate-90 origin-center z-[200] bg-black text-white select-none overflow-hidden'
          : 'fixed inset-0 z-[200] bg-black text-white select-none overflow-hidden animate-in fade-in duration-300'
      }
    >
      {/* Toast Alert for server switches */}
      {failoverNotice && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-[80] bg-amber-500 text-black px-4 py-1.5 rounded-full font-black text-xs shadow-2xl flex items-center space-x-2 animate-in fade-in slide-in-from-top-2 border border-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-black fill-black" />
          <span>{failoverNotice}</span>
        </div>
      )}

      {/* 1. MINIMAL THEATER TOP OVERLAY (Unobstructed — matches clean reference layout) */}
      <header
        className={`absolute top-0 left-0 right-0 z-40 pointer-events-none px-4 sm:px-6 pt-3 sm:pt-5 pb-10 bg-gradient-to-b from-black/75 via-black/30 to-transparent flex items-start justify-between gap-3 transition-opacity duration-200 ${
          showOverlayControls ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Top-Left: Quiet server & episode access (only shown for iframe embeds or checking state; direct video keeps top-left ultra-clean) */}
        <div className={`flex items-center gap-2 min-w-0 ${showOverlayControls ? 'pointer-events-auto' : 'pointer-events-none'}`}>
          {!isCustomTheaterVideo && (
            <>
              <button
                type="button"
                onClick={() => setShowServerModal(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-black/65 hover:bg-white/15 text-white/90 hover:text-white text-xs font-medium backdrop-blur-md border border-white/10 transition flex items-center gap-2 whitespace-nowrap shrink-0"
                title="Switch Streaming Server"
              >
                <Layers className="w-4 h-4 text-white/80 shrink-0" />
                <span className="truncate max-w-[140px] sm:max-w-[200px]">{activeServer.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-white/60 shrink-0" />
              </button>

              {isSeries && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setForceSeriesMode(true);
                      setShowEpisodesModal(true);
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-black/65 hover:bg-white/15 text-white/90 hover:text-white text-xs font-medium backdrop-blur-md border border-white/10 transition flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums"
                    title="Select Season & Episode"
                  >
                    <Tv className="w-4 h-4 text-white/80 shrink-0" />
                    <span>S{season} · E{episode}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleNextEpisode}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-black/65 hover:bg-white/15 text-white/90 hover:text-white text-xs font-medium backdrop-blur-md border border-white/10 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    title={`Mark S${season}E${episode} watched and play E${episode + 1}`}
                  >
                    <SkipForward className="w-4 h-4 text-white/85 shrink-0" />
                    <span className="hidden sm:inline">Next Ep</span>
                  </button>
                </>
              )}

              {onStartWatchParty && (
                <button
                  type="button"
                  onClick={() => onStartWatchParty(movie, season, episode)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-red-600/85 hover:bg-red-600 text-white text-xs font-semibold backdrop-blur-md border border-red-400/40 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  title="Start a synced Watch Party with friends"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="hidden md:inline">Watch Party</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setAdShieldEnabled((prev) => {
                    const next = !prev;
                    try {
                      localStorage.setItem('geministream_server_ad_shield', String(next));
                    } catch {
                      // ignore
                    }
                    setFailoverNotice(
                      next ? 'Ad Shield ON — Popups & redirects blocked' : 'Ad Shield OFF — Compatibility mode'
                    );
                    setTimeout(() => setFailoverNotice(null), 2800);
                    return next;
                  });
                  setIframeKey((k) => k + 1);
                  setIsLoading(true);
                }}
                className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg backdrop-blur-md border text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  adShieldEnabled
                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/35 text-emerald-200'
                    : 'bg-black/65 hover:bg-white/15 border-white/10 text-white/75'
                }`}
                title={
                  adShieldEnabled
                    ? 'Server Ad & Popup Shield is ON (blocks popups & redirects). Click to toggle.'
                    : 'Server Ad & Popup Shield is OFF. Click to enable popup blocking.'
                }
              >
                <ShieldCheck className={`w-4 h-4 shrink-0 ${adShieldEnabled ? 'text-emerald-400' : 'text-white/60'}`} />
                <span>{adShieldEnabled ? 'Ad Shield' : 'Shield Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettingsMenu((prev) => !prev)}
                className="min-w-[40px] min-h-[40px] rounded-lg bg-black/65 hover:bg-white/15 text-white/90 hover:text-white backdrop-blur-md border border-white/10 transition flex items-center justify-center shrink-0"
                title="Player Options (Download, Chat, Report)"
              >
                <Settings className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Top-Right: Crisp Minimal Close (×) Button exactly like reference screenshot */}
        <button
          type="button"
          onClick={onClose}
          className={`min-w-[44px] min-h-[44px] flex items-center justify-center text-white/85 hover:text-white rounded-full hover:bg-white/10 transition-colors active:scale-95 shrink-0 ${
            showOverlayControls ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          title="Close Player (Esc)"
          aria-label="Close Player"
        >
          <X className="w-7 h-7 stroke-[1.75]" />
        </button>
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
              {/* Inline Manual Ghuri (103.96.104.6) Search Panel */}
              {showManualGhuriSearch && (
                <div className="p-3.5 rounded-2xl bg-amber-950/35 border border-amber-500/40 space-y-3 mb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs font-black text-amber-300 uppercase tracking-wide">
                        Search Ghuri Hindi / HD Server
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowManualGhuriSearch(false)}
                      className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleManualGhuriSearch();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={manualGhuriQuery}
                      onChange={(e) => setManualGhuriQuery(e.target.value)}
                      placeholder="Search Hindi Dub, Bollywood, Hollywood, Series..."
                      className="flex-1 bg-zinc-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={isManualGhuriSearching}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs transition flex items-center space-x-1.5 disabled:opacity-50 shrink-0"
                    >
                      {isManualGhuriSearching ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      <span>Search</span>
                    </button>
                  </form>

                  {manualGhuriError && (
                    <p className="text-[11px] text-amber-300 font-medium">{manualGhuriError}</p>
                  )}

                  {manualGhuriResults.length > 0 && (
                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {manualGhuriResults.slice(0, 15).map((item, idx) => (
                        <button
                          key={`${item.type}-${item.imdbid || item.tvid || idx}-${item.category}`}
                          type="button"
                          onClick={() => handlePickManualGhuriItem(item)}
                          disabled={isManualGhuriSearching}
                          className="w-full text-left px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-amber-500/20 border border-white/10 hover:border-amber-500/40 transition flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            {item.type === 'tv' ? (
                              <Tv className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            ) : (
                              <Play className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span className="text-xs font-bold text-gray-100 truncate">
                              {item.title}{item.year ? ` (${item.year})` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.isHindiDub && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/35">
                                Hindi
                              </span>
                            )}
                            <span className="text-[10px] text-gray-400">
                              {item.quality || item.category || 'Play'}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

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
                          : s.isGhuriDirect
                            ? 'bg-amber-500/20 text-amber-400 group-hover:bg-amber-500/30'
                            : s.isDirectDirectory
                              ? 'bg-emerald-500/20 text-emerald-400 group-hover:bg-emerald-500/30'
                              : s.isHindi 
                                ? 'bg-amber-500/15 text-amber-400 group-hover:bg-amber-500/25' 
                                : 'bg-blue-500/15 text-blue-400 group-hover:bg-blue-500/25'
                      }`}>
                        {s.isGhuriDirect ? (
                          <Sparkles className="w-4 h-4" />
                        ) : s.isDirectDirectory ? (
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
                              s.isGhuriDirect
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : s.isDirectDirectory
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
              {(() => {
                void episodeTrackerTick;
                const stats = getSeasonWatchedCount(movie.id, season, 24);
                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                          Season {season} Episodes
                        </span>
                        <span className="text-[11px] text-emerald-400 font-semibold tabular-nums">
                          {stats.watched} watched
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={toggleAutoNextPref}
                        className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition flex items-center gap-1.5 ${
                          autoNextEnabled
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                            : 'bg-zinc-800 border-white/10 text-gray-400'
                        }`}
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        <span>Auto-Next: {autoNextEnabled ? 'On' : 'Off'}</span>
                      </button>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${stats.percent}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {Array.from({ length: 24 }, (_, i) => i + 1).map(epNum => {
                  const isCurrent = episode === epNum;
                  const watched = isEpisodeWatched(movie.id, season, epNum);
                  return (
                    <div
                      key={epNum}
                      className={`relative rounded-2xl border transition flex flex-col items-center justify-center group ${
                        isCurrent 
                          ? 'bg-gradient-to-b from-purple-600 to-purple-700 border-purple-400 text-white shadow-lg ring-2 ring-purple-400/40' 
                          : watched
                            ? 'bg-emerald-950/35 hover:bg-emerald-900/40 border-emerald-500/35 text-emerald-100'
                            : 'bg-zinc-800/60 hover:bg-zinc-700/80 border-white/10 text-gray-200 hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEpisode(epNum);
                          setShowEpisodesModal(false);
                        }}
                        className="w-full p-3 text-center flex flex-col items-center justify-center space-y-1 active:scale-95"
                      >
                        <div className="flex items-center space-x-1">
                          {isCurrent ? (
                            <Play className="w-3.5 h-3.5 text-white fill-white" />
                          ) : watched ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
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
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleEpisodeWatched(movie, season, epNum);
                        }}
                        title={watched ? 'Mark as unwatched' : 'Mark as watched'}
                        className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center transition ${
                          watched
                            ? 'bg-emerald-500 text-black'
                            : 'bg-black/50 text-white/50 hover:text-white opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>
                    </div>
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
        {/* Non-blocking Loading Banner (iframe embeds only) */}
        {isLoading &&
          !isCustomTheaterVideo &&
          !((activeServer.id === 'ghuri-direct' || activeServer.id === 'fsplus-direct') && !resolvedVideoUrl) && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-black/80 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/15 flex items-center space-x-2 text-xs font-bold text-gray-200 animate-in fade-in duration-200 shadow-xl">
            <div className="w-3.5 h-3.5 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
            <span>Connecting {activeServer.name}...</span>
          </div>
        )}

        {/* Video Player Render - Priority Direct Checking State / Direct MP4 / Chrome MKV Fix / HLS / Standard Iframe */}
        {(activeServer.id === 'ghuri-direct' || activeServer.id === 'fsplus-direct') && !resolvedVideoUrl ? (() => {
          const isGhuri = activeServer.id === 'ghuri-direct';
          const isChecking = isGhuri ? ghuriMatchStatus === 'checking' : directoryMatchStatus === 'checking';
          return (
            <div className="flex flex-col items-center justify-center text-center px-6 py-10 space-y-4 max-w-md z-20">
              <div
                className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-lg ${
                  isGhuri
                    ? 'bg-amber-500/15 border-amber-500/40'
                    : 'bg-emerald-500/15 border-emerald-500/40'
                }`}
              >
                {isChecking ? (
                  <Loader2 className={`w-7 h-7 animate-spin ${isGhuri ? 'text-amber-400' : 'text-emerald-400'}`} />
                ) : isGhuri ? (
                  <Sparkles className="w-7 h-7 text-amber-400" />
                ) : (
                  <HardDrive className="w-7 h-7 text-emerald-400" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-black text-white">
                  {isChecking
                    ? isGhuri
                      ? 'Connecting Ghuri Hindi/HD Direct...'
                      : 'Connecting Plus Direct HD...'
                    : isGhuri
                      ? 'Ghuri Hindi/HD Ready to Search'
                      : 'Plus Direct HD Ready to Search'}
                </h3>
                <p className="text-xs sm:text-sm text-gray-400">
                  {isChecking
                    ? isGhuri
                      ? `Finding Hindi Dubbed & Direct HD stream for ${movie.title}${isSeries ? ` (S${season}:E${episode})` : ''} on Ghuri Server`
                      : `Finding ad-free direct file for ${movie.title}${isSeries ? ` (S${season}:E${episode})` : ''} on fs.plus.net.bd`
                    : isGhuri
                      ? 'Auto-match did not find an exact title on Ghuri. Search Ghuri manually or play on another server.'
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
                {isGhuri ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowServerModal(true);
                      setShowManualGhuriSearch(true);
                      setShowManualDirSearch(false);
                      if (manualGhuriResults.length === 0 && movie.title) {
                        handleManualGhuriSearch(movie.title);
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-500/40 font-bold text-xs transition active:scale-95"
                  >
                    Search Ghuri
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowServerModal(true);
                      setShowManualDirSearch(true);
                      setShowManualGhuriSearch(false);
                      if (manualDirResults.length === 0 && movie.title) {
                        handleManualDirSearch(movie.title);
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 font-bold text-xs transition active:scale-95"
                  >
                    Search Plus.net.bd
                  </button>
                )}
              </div>
            </div>
          );
        })() : activeServer.type === 'video' ? (
          <>
            <video 
              ref={videoRef}
              key={`${resolvedVideoUrl || activeServer.url}-${iframeKey}`}
              src={
                !resolvedVideoUrl || isHlsStreamUrl(resolvedVideoUrl)
                  ? undefined
                  : resolvedVideoUrl
              }
              autoPlay
              playsInline
              preload="auto"
              onClick={(e) => {
                e.stopPropagation();
                if (showSettingsMenu) {
                  setShowSettingsMenu(false);
                  return;
                }
                togglePlayPause();
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                toggleFullscreen();
              }}
              onLoadedMetadata={(e) => {
                const vid = e.currentTarget;
                if (Number.isFinite(vid.duration) && vid.duration > 0) setDuration(vid.duration);
                vid.playbackRate = playbackRate;
                if (
                  pendingNativeSeekRef.current !== null &&
                  !isLiveRemuxMode &&
                  Number.isFinite(vid.duration) &&
                  vid.duration > pendingNativeSeekRef.current
                ) {
                  vid.currentTime = pendingNativeSeekRef.current;
                  setCurrentTime(pendingNativeSeekRef.current);
                  pendingNativeSeekRef.current = null;
                }
                if (vid.textTracks && vid.textTracks.length > 0) {
                  for (let i = 0; i < vid.textTracks.length; i++) {
                    vid.textTracks[i].mode = subtitlesEnabled ? 'showing' : 'hidden';
                  }
                }
              }}
              onDurationChange={(e) => {
                const d = e.currentTarget.duration;
                if (Number.isFinite(d) && d > 0) setDuration(d);
              }}
              onProgress={(e) => {
                const vid = e.currentTarget;
                if (vid.buffered.length > 0) {
                  setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
                }
              }}
              onVolumeChange={(e) => {
                setVolume(e.currentTarget.volume);
                setIsMuted(e.currentTarget.muted || e.currentTarget.volume === 0);
              }}
              onPlay={() => {
                setIsPlaying(true);
                setIsLoading(false);
              }}
              onPause={() => {
                setIsPlaying(false);
              }}
              onLoadedData={() => {
                setIsLoading(false);
              }}
              onCanPlay={() => {
                setIsLoading(false);
              }}
              onPlaying={() => {
                setIsPlaying(true);
                setIsLoading(false);
              }}
              onWaiting={() => {
                setIsLoading(true);
              }}
              onEnded={() => {
                if (isSeries) {
                  markEpisodeWatched(movie, season, episode);
                  if (autoNextEnabled) {
                    setAutoNextCountdown(8);
                  }
                }
              }}
              onTimeUpdate={(e) => {
                const vid = e.currentTarget as HTMLVideoElement & {
                  webkitAudioDecodedByteCount?: number;
                  mozHasAudio?: boolean;
                };
                if (!isScrubbing) {
                  setCurrentTime(vid.currentTime);
                }
                if (Number.isFinite(vid.duration) && vid.duration > 0) {
                  setDuration(vid.duration);
                  if (isSeries) {
                    const epKey = `${movie.id}-S${season}E${episode}`;
                    const ratio = vid.currentTime / vid.duration;
                    if (ratio >= 0.75 && markedCurrentEpisodeRef.current !== epKey) {
                      markedCurrentEpisodeRef.current = epKey;
                      markEpisodeWatched(movie, season, episode);
                    }
                    const remaining = vid.duration - vid.currentTime;
                    if (
                      autoNextEnabled &&
                      vid.duration > 60 &&
                      remaining > 0 &&
                      remaining <= 12 &&
                      autoNextCountdown === null &&
                      autoNextDismissedKeyRef.current !== epKey
                    ) {
                      setAutoNextCountdown(Math.max(3, Math.ceil(remaining)));
                    }
                  }
                }
                if (
                  activeServer.id === 'ghuri-direct' &&
                  !ghuriUseRemux &&
                  !audioCheckDoneRef.current
                ) {
                  if (vid.currentTime >= 1.8 && !vid.paused && !vid.muted && vid.volume > 0) {
                    audioCheckDoneRef.current = true;
                    const silentAudio =
                      (typeof vid.webkitAudioDecodedByteCount === 'number' &&
                        vid.webkitAudioDecodedByteCount === 0) ||
                      vid.mozHasAudio === false;
                    if (silentAudio && activeServer.canTranscodeMkv) {
                      setGhuriUseRemux(true);
                      setFailoverNotice('Silent audio detected — switching to Chrome Stereo AAC...');
                      setTimeout(() => setFailoverNotice(null), 4000);
                    }
                  }
                }
                if (
                  activeServer.id === 'fsplus-direct' &&
                  activeServer.isMkv &&
                  !useChromeMkvFix &&
                  !audioCheckDoneRef.current
                ) {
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
                if (directQuality !== 'auto' && (activeServer.id === 'ghuri-direct' || activeServer.id === 'fsplus-direct')) {
                  const resumeAt = Math.floor(displayCurrentTime);
                  const willStillRemux =
                    canServerTranscode &&
                    ((activeServer.id === 'ghuri-direct' && ghuriUseRemux) ||
                      (activeServer.id === 'fsplus-direct' && useChromeMkvFix));
                  setDirectQuality('auto');
                  if (willStillRemux) {
                    setRemuxSeekOffset(resumeAt);
                    pendingNativeSeekRef.current = null;
                  } else {
                    setRemuxSeekOffset(0);
                    pendingNativeSeekRef.current = resumeAt > 2 ? resumeAt : null;
                  }
                  setIsLoading(true);
                  setFailoverNotice('Selected quality unavailable — restored Original HD stream');
                  setTimeout(() => setFailoverNotice(null), 4000);
                  return;
                }
                if (activeServer.id === 'ghuri-direct') {
                  if (canServerTranscode && !ghuriUseRemux) {
                    setGhuriUseRemux(true);
                    setIsLoading(true);
                    setFailoverNotice('Optimizing Ghuri stream for Chrome playback...');
                    setTimeout(() => setFailoverNotice(null), 4000);
                  } else if (canServerTranscode && ghuriUseRemux && !ghuriForceVideoTranscode) {
                    setGhuriForceVideoTranscode(true);
                    setIsLoading(true);
                    setFailoverNotice('HEVC/x265 detected — enabling full Chrome video + audio fix...');
                    setTimeout(() => setFailoverNotice(null), 4000);
                  } else {
                    const nextFallback = plusDirectServer.url ? plusDirectServer : fallbackServer;
                    if (nextFallback) {
                      preferredDirectServerRef.current = nextFallback.id === 'fsplus-direct';
                      setActiveServerId(nextFallback.id);
                      setIframeKey((k) => k + 1);
                      setFailoverNotice(`Ghuri stream unavailable — switched to ${nextFallback.name}`);
                      setTimeout(() => setFailoverNotice(null), 4000);
                    }
                  }
                  return;
                }
                if (activeServer.id === 'fsplus-direct' && activeServer.isMkv) {
                  if (canServerTranscode && !useChromeMkvFix) {
                    setUseChromeMkvFix(true);
                    setShowMkvBanner(true);
                    setFailoverNotice('MKV incompatible with Chrome — enabling Chrome Audio/Container Fix...');
                    setTimeout(() => setFailoverNotice(null), 4500);
                  } else if (canServerTranscode && useChromeMkvFix && !forceVideoTranscode) {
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
              className="w-full h-full object-contain cursor-pointer"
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

            {/* CENTER THEATER CONTROLS: Replay 10s · Play/Pause · Forward 10s (matches reference screenshot) */}
            <div
              className={`absolute inset-0 z-20 flex items-center justify-center pointer-events-none transition-opacity duration-200 ${
                showOverlayControls ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div
                className={`flex items-center justify-center ${
                  isForcedLandscape ? 'gap-20' : 'gap-10 sm:gap-20 md:gap-24'
                } ${
                  showOverlayControls ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                {/* Replay 10s */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    seekBy(-10);
                  }}
                  className={`min-w-[56px] min-h-[56px] sm:min-w-[68px] sm:min-h-[68px] flex items-center justify-center text-white/75 hover:text-white transition-transform duration-150 active:scale-90 ${
                    skipFeedback === 'back' ? 'scale-95 text-white' : ''
                  }`}
                  title="Rewind 10 seconds (Left Arrow)"
                  aria-label="Rewind 10 seconds"
                >
                  <svg className="w-12 h-12 sm:w-14 sm:h-14" viewBox="0 0 48 48" fill="none">
                    <path
                      d="M12.5 16.5C15.5 12.2 20.5 9.5 26 9.5C34.5 9.5 41.5 16.5 41.5 25C41.5 33.5 34.5 40.5 26 40.5C17.5 40.5 10.5 33.5 10.5 25"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M12 10.5L11.5 17.5L18.5 17"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <text
                      x="25.5"
                      y="29.5"
                      textAnchor="middle"
                      fill="currentColor"
                      fontSize="13.5"
                      fontWeight="700"
                      fontFamily="system-ui, -apple-system, sans-serif"
                    >
                      10
                    </text>
                  </svg>
                </button>

                {/* Center Play / Pause */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlayPause();
                  }}
                  className="min-w-[68px] min-h-[68px] sm:min-w-[80px] sm:min-h-[80px] flex items-center justify-center text-white hover:scale-105 transition-transform duration-150 active:scale-95"
                  title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isLoading ? (
                    <Loader2 className="w-14 h-14 sm:w-16 sm:h-16 text-white/90 animate-spin stroke-[2]" />
                  ) : isPlaying ? (
                    <svg className="w-14 h-14 sm:w-16 sm:h-16" viewBox="0 0 48 48" fill="currentColor">
                      <rect x="11" y="8" width="9" height="32" rx="1.5" />
                      <rect x="28" y="8" width="9" height="32" rx="1.5" />
                    </svg>
                  ) : (
                    <svg className="w-14 h-14 sm:w-16 sm:h-16 translate-x-1" viewBox="0 0 48 48" fill="currentColor">
                      <path d="M12 8.5C12 7.2 13.4 6.4 14.5 7.1L40.5 22.6C41.6 23.2 41.6 24.8 40.5 25.4L14.5 40.9C13.4 41.6 12 40.8 12 39.5V8.5Z" />
                    </svg>
                  )}
                </button>

                {/* Forward 10s */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    seekBy(10);
                  }}
                  className={`min-w-[56px] min-h-[56px] sm:min-w-[68px] sm:min-h-[68px] flex items-center justify-center text-white/75 hover:text-white transition-transform duration-150 active:scale-90 ${
                    skipFeedback === 'forward' ? 'scale-95 text-white' : ''
                  }`}
                  title="Forward 10 seconds (Right Arrow)"
                  aria-label="Forward 10 seconds"
                >
                  <svg className="w-12 h-12 sm:w-14 sm:h-14" viewBox="0 0 48 48" fill="none">
                    <path
                      d="M35.5 16.5C32.5 12.2 27.5 9.5 22 9.5C13.5 9.5 6.5 16.5 6.5 25C6.5 33.5 13.5 40.5 22 40.5C30.5 40.5 37.5 33.5 37.5 25"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M36 10.5L36.5 17.5L29.5 17"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <text
                      x="22.5"
                      y="29.5"
                      textAnchor="middle"
                      fill="currentColor"
                      fontSize="13.5"
                      fontWeight="700"
                      fontFamily="system-ui, -apple-system, sans-serif"
                    >
                      10
                    </text>
                  </svg>
                </button>
              </div>
            </div>

            {/* Chrome MKV Alert Banner — positioned cleanly at top so it NEVER overlaps bottom scrub/controls */}
            {activeServer.id === 'fsplus-direct' &&
              activeServer.isMkv &&
              showMkvBanner &&
              (mkvIssueReason || activeServer.needsAudioFix) && (() => {
                const rawUrl = activeServer.rawDirectUrl || '';
                const vlcUrl = rawUrl ? getVlcPlayerUrl(rawUrl) : null;
                const androidUrl = rawUrl ? getAndroidIntentPlayerUrl(rawUrl, movie.title) : null;
                return (
                  <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-2xl bg-zinc-950/92 backdrop-blur-md border border-white/15 rounded-xl px-3.5 py-2 shadow-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {mkvIssueReason ? (
                        <VolumeX className="w-4 h-4 text-red-400 shrink-0" />
                      ) : (
                        <Wrench className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      <p className="text-[11px] sm:text-xs text-white/90 leading-snug">
                        {mkvIssueReason === 'no-audio'
                          ? 'No audio in Chrome? This MKV uses Dolby/DTS audio.'
                          : mkvIssueReason === 'decode-error'
                            ? 'Chrome could not decode this MKV codec (HEVC/Dolby).'
                            : useChromeMkvFix
                              ? forceVideoTranscode
                                ? 'Chrome MKV Fix active (H.264 + Stereo AAC).'
                                : 'Chrome MKV Audio Fix active (Live Stereo AAC).'
                              : 'Dolby/DTS MKV detected — open in VLC or switch server if muted.'}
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
                          className="px-2.5 py-1 rounded-lg font-semibold text-[11px] bg-white/15 hover:bg-white/25 text-white transition"
                        >
                          {useChromeMkvFix ? 'Use Raw MKV' : 'Chrome Audio Fix'}
                        </button>
                      )}
                      {vlcUrl && (
                        <a
                          href={vlcUrl}
                          className="px-2.5 py-1 rounded-lg font-semibold text-[11px] bg-orange-500/25 hover:bg-orange-500/40 text-orange-200 transition flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>VLC</span>
                        </a>
                      )}
                      {androidUrl && (
                        <a
                          href={androidUrl}
                          className="px-2.5 py-1 rounded-lg font-semibold text-[11px] bg-blue-500/25 hover:bg-blue-500/40 text-blue-200 transition flex items-center gap-1 sm:hidden"
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>MX</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={handleNextServer}
                        className="px-2.5 py-1 rounded-lg font-semibold text-[11px] bg-red-600/35 hover:bg-red-600/50 text-white transition"
                      >
                        Next Server
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMkvBanner(false)}
                        className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition"
                        aria-label="Dismiss notice"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

            {/* BOTTOM THEATER CONTROL BAR (Exact reference layout in landscape + clean zero-overlap layout in portrait) */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute bottom-0 left-0 right-0 z-30 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-12 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 px-3 sm:px-5 transition-opacity duration-200 ${
                showOverlayControls ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
            >
              {/* Portrait-only Title & Timecode Row above scrub bar so controls below never collide */}
              {!isForcedLandscape && (
                <div className="flex sm:hidden items-center justify-between gap-3 px-0.5 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-semibold text-white truncate tracking-tight">
                      {movie.title}
                    </span>
                    {isSeries && (
                      <span className="text-[11px] font-medium text-white/60 tabular-nums whitespace-nowrap shrink-0">
                        S{season} · E{episode}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-medium text-white/90 tabular-nums whitespace-nowrap shrink-0">
                    {formatPlayerTime(displayCurrentTime)}
                    {effectiveDuration > 0 && Number.isFinite(effectiveDuration) ? (
                      <>
                        <span className="text-white/45 mx-1">/</span>
                        <span className="text-white/75">{formatPlayerTime(effectiveDuration)}</span>
                      </>
                    ) : null}
                  </span>
                </div>
              )}

              {/* Full-width Crisp Red Seek Progress Bar */}
              <div
                ref={progressBarRef}
                role="slider"
                aria-label="Seek timeline"
                aria-valuemin={0}
                aria-valuemax={Math.floor(effectiveDuration || 0)}
                aria-valuenow={Math.floor(displayCurrentTime || 0)}
                tabIndex={0}
                onMouseDown={(e) => {
                  setIsScrubbing(true);
                  seekToPointer(e.clientX, e.clientY, isLiveRemuxMode);
                }}
                onTouchStart={(e) => {
                  setIsScrubbing(true);
                  if (e.touches[0]) seekToPointer(e.touches[0].clientX, e.touches[0].clientY, isLiveRemuxMode);
                }}
                onMouseMove={(e) => {
                  if (!effectiveDuration || !Number.isFinite(effectiveDuration)) return;
                  const ratio = getProgressRatioFromPointer(e.clientX, e.clientY);
                  if (ratio === null) return;
                  setHoverProgress({ percent: ratio * 100, time: ratio * effectiveDuration });
                }}
                onMouseLeave={() => setHoverProgress(null)}
                className="relative w-full h-5 flex items-center cursor-pointer group mb-1.5"
              >
                {/* Hover Time Preview Tooltip */}
                {hoverProgress && effectiveDuration > 0 && (
                  <div
                    style={{ left: `${Math.max(4, Math.min(96, hoverProgress.percent))}%` }}
                    className="absolute -top-8 -translate-x-1/2 px-2 py-0.5 rounded bg-black/90 border border-white/15 text-[11px] font-medium text-white tabular-nums pointer-events-none whitespace-nowrap"
                  >
                    {formatPlayerTime(hoverProgress.time)}
                  </div>
                )}

                {/* Track Rail */}
                <div className="relative w-full h-[4px] group-hover:h-[6px] bg-white/25 rounded-full overflow-hidden transition-all duration-150">
                  {/* Buffered Bar */}
                  <div
                    style={{ width: `${bufferedPercent}%` }}
                    className="absolute inset-y-0 left-0 bg-white/35"
                  />
                  {/* Red Played Bar */}
                  <div
                    style={{ width: `${progressPercent}%` }}
                    className="absolute inset-y-0 left-0 bg-[#e50914]"
                  />
                </div>

                {/* Scrubber Thumb */}
                {effectiveDuration > 0 && Number.isFinite(effectiveDuration) && (
                  <div
                    style={{ left: `${progressPercent}%` }}
                    className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#e50914] shadow-md scale-0 group-hover:scale-100 transition-transform duration-150 pointer-events-none"
                  />
                )}
              </div>

              {/* Control Row: Flex space-between in Portrait (< sm); 3-column Grid in Landscape / Forced-Landscape */}
              <div
                className={
                  isForcedLandscape
                    ? 'grid grid-cols-[1fr_auto_1fr] items-center gap-2'
                    : 'flex items-center justify-between gap-1 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-2'
                }
              >
                {/* Left Cluster */}
                <div className="flex items-center gap-0.5 sm:gap-2 shrink-0 min-w-0">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="min-w-[38px] min-h-[40px] sm:min-w-[40px] flex items-center justify-center text-white hover:text-white/80 transition active:scale-90 shrink-0"
                    title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 sm:w-6 sm:h-6 fill-white" />
                    ) : (
                      <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-white translate-x-[1px]" />
                    )}
                  </button>

                  {/* Volume Button + Smooth Desktop Hover Slider */}
                  <div className="flex items-center group/vol shrink-0">
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="min-w-[38px] min-h-[40px] sm:min-w-[40px] flex items-center justify-center text-white hover:text-white/80 transition active:scale-90"
                      title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-5 h-5 sm:w-6 sm:h-6" />
                      ) : volume < 0.5 ? (
                        <Volume1 className="w-5 h-5 sm:w-6 sm:h-6" />
                      ) : (
                        <Volume2 className="w-5 h-5 sm:w-6 sm:h-6" />
                      )}
                    </button>

                    <div className="hidden md:flex items-center w-0 overflow-hidden group-hover/vol:w-20 group-focus-within/vol:w-20 transition-all duration-200">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isMuted ? 0 : volume}
                        onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                        aria-label="Volume"
                        className="w-16 h-1 accent-[#e50914] cursor-pointer ml-1"
                      />
                    </div>
                  </div>

                  {/* Clean Tabular Timecode (Landscape / Desktop / Forced-Landscape) */}
                  <span
                    className={`${
                      isForcedLandscape ? 'inline-flex' : 'hidden sm:inline-flex'
                    } items-center text-xs sm:text-sm font-medium text-white/90 tabular-nums whitespace-nowrap ml-1`}
                  >
                    {formatPlayerTime(displayCurrentTime)}
                    {effectiveDuration > 0 && Number.isFinite(effectiveDuration) ? (
                      <>
                        <span className="text-white/45 mx-1.5">/</span>
                        <span className="text-white/75">{formatPlayerTime(effectiveDuration)}</span>
                      </>
                    ) : null}
                  </span>
                </div>

                {/* Center: Crisp Movie Title (Landscape / Desktop / Forced-Landscape) */}
                <div
                  className={`${
                    isForcedLandscape ? 'flex' : 'hidden sm:flex'
                  } items-center justify-center gap-2 min-w-0 px-2`}
                >
                  <span
                    className={`text-sm md:text-base font-semibold text-white truncate tracking-tight ${
                      isForcedLandscape ? 'max-w-[36dvh]' : 'max-w-[32vw] md:max-w-[36vw]'
                    }`}
                  >
                    {movie.title}
                  </span>
                  {isSeries && (
                    <span className="text-xs font-medium text-white/60 tabular-nums whitespace-nowrap shrink-0">
                      S{season} · E{episode}
                    </span>
                  )}
                </div>

                {/* Right Cluster: Clean Monochrome Icon Row matching Reference Screenshot */}
                <div className="flex items-center justify-end gap-0.5 sm:gap-1.5 shrink-0">
                  {onOpenChat && (
                    <button
                      type="button"
                      onClick={onOpenChat}
                      className={`min-w-[38px] min-h-[40px] sm:min-w-[40px] ${
                        isForcedLandscape ? 'flex' : 'hidden sm:flex'
                      } items-center justify-center text-white/85 hover:text-white transition active:scale-90`}
                      title="Live Chat"
                      aria-label="Live Chat"
                    >
                      <MessageSquare className="w-5 h-5 stroke-[1.9]" />
                    </button>
                  )}

                  {/* Switch Server (Stacked Layers icon — always 1 tap away) */}
                  <button
                    type="button"
                    onClick={() => setShowServerModal(true)}
                    className="min-w-[38px] min-h-[40px] sm:min-w-[40px] flex items-center justify-center text-white/85 hover:text-white transition active:scale-90"
                    title={`Switch Server (${activeServer.name})`}
                    aria-label="Switch Server"
                  >
                    <Layers className="w-5 h-5 stroke-[1.9]" />
                  </button>

                  {/* Episodes (TV Series) or Picture-in-Picture (Movie) */}
                  {isSeries ? (
                    <button
                      type="button"
                      onClick={() => {
                        setForceSeriesMode(true);
                        setShowEpisodesModal(true);
                      }}
                      className="min-w-[38px] min-h-[40px] sm:min-w-[40px] flex items-center justify-center text-white/85 hover:text-white transition active:scale-90"
                      title={`Episodes (S${season}:E${episode})`}
                      aria-label="Episodes"
                    >
                      <Tv className="w-5 h-5 stroke-[1.9]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={togglePictureInPicture}
                      className={`min-w-[38px] min-h-[40px] sm:min-w-[40px] ${
                        isForcedLandscape ? 'flex' : 'hidden sm:flex'
                      } items-center justify-center text-white/85 hover:text-white transition active:scale-90`}
                      title="Picture-in-Picture"
                      aria-label="Picture-in-Picture"
                    >
                      <PictureInPicture2 className="w-5 h-5 stroke-[1.9]" />
                    </button>
                  )}

                  {/* Subtitles CC Toggle */}
                  <button
                    type="button"
                    onClick={toggleSubtitles}
                    className={`min-w-[38px] min-h-[40px] sm:min-w-[40px] flex items-center justify-center transition active:scale-90 relative ${
                      hasSubtitles && subtitlesEnabled ? 'text-white' : 'text-white/55 hover:text-white/85'
                    }`}
                    title={hasSubtitles ? (subtitlesEnabled ? 'Disable Subtitles (C)' : 'Enable Subtitles (C)') : 'No subtitles attached'}
                    aria-label="Subtitles"
                  >
                    <Captions className="w-5 h-5 sm:w-[22px] sm:h-[22px] stroke-[1.9]" />
                    {hasSubtitles && subtitlesEnabled && (
                      <span className="absolute bottom-1.5 w-4 h-[2px] bg-[#e50914] rounded-full" />
                    )}
                  </button>

                  {/* Quick Video Quality Selector (Ghuri Direct HD, Plus Direct HD & Multi-Audio HLS) */}
                  {canScaleDirectQuality && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setShowSettingsMenu(false);
                          setShowDownloadMenu(false);
                          setShowQualityMenu((prev) => !prev);
                        }}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition active:scale-95 whitespace-nowrap ${
                          (isHlsQualityCapable ? hlsCurrentLevel !== -1 : directQuality !== 'auto')
                            ? 'bg-[#e50914] border-[#e50914] text-white'
                            : 'bg-white/10 hover:bg-white/20 border-white/15 text-white/90'
                        }`}
                        title="Change Video Quality"
                        aria-label="Video Quality"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>
                          {isHlsQualityCapable
                            ? hlsCurrentLevel === -1
                              ? 'Auto'
                              : hlsLevels.find((l) => l.index === hlsCurrentLevel)?.label || 'HD'
                            : directQuality === 'auto'
                              ? 'HD'
                              : directQuality}
                        </span>
                      </button>

                      {showQualityMenu && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-11 right-0 z-[80] w-56 bg-[#141414]/95 backdrop-blur-xl border border-white/15 rounded-xl shadow-2xl p-1.5 space-y-0.5 text-xs"
                        >
                          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-white/60 border-b border-white/10 flex items-center justify-between">
                            <span>Video Quality</span>
                            {!isHlsQualityCapable && !canServerTranscode && (
                              <span className="text-[10px] text-amber-300/80 font-normal">Source HD</span>
                            )}
                          </div>
                          {isHlsQualityCapable ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSelectHlsLevel(-1)}
                                className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-left transition ${
                                  hlsCurrentLevel === -1
                                    ? 'bg-[#e50914] text-white font-bold'
                                    : 'text-white/85 hover:bg-white/10 font-medium'
                                }`}
                              >
                                <span>Auto</span>
                                <span className="text-[10px] text-white/70">Adaptive</span>
                              </button>
                              {hlsLevels.map((lvl) => (
                                <button
                                  key={lvl.index}
                                  type="button"
                                  onClick={() => handleSelectHlsLevel(lvl.index)}
                                  className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-left transition ${
                                    hlsCurrentLevel === lvl.index
                                      ? 'bg-[#e50914] text-white font-bold'
                                      : 'text-white/85 hover:bg-white/10 font-medium'
                                  }`}
                                >
                                  <span>{lvl.label}</span>
                                  <span className="text-[10px] text-white/60">HLS</span>
                                </button>
                              ))}
                            </>
                          ) : (
                            <>
                              {availableDirectQualities.map((opt) => {
                                const selectable = isQualitySelectableForDirect(opt.id);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleSelectDirectQuality(opt.id)}
                                    className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-left transition ${
                                      directQuality === opt.id
                                        ? 'bg-[#e50914] text-white font-bold'
                                        : selectable
                                          ? 'text-white/85 hover:bg-white/10 font-medium'
                                          : 'text-white/40 hover:bg-white/5 font-medium'
                                    }`}
                                  >
                                    <span>{opt.label}</span>
                                    <span
                                      className={`text-[10px] ${
                                        directQuality === opt.id
                                          ? 'text-white/90'
                                          : selectable
                                            ? 'text-white/50'
                                            : 'text-amber-300/60'
                                      }`}
                                    >
                                      {selectable ? opt.hint : 'FFmpeg Host'}
                                    </span>
                                  </button>
                                );
                              })}
                              {!canServerTranscode && (
                                <div className="px-2.5 py-1.5 mt-1 border-t border-white/10 text-[10px] leading-snug text-white/50">
                                  Live 720p–360p scaling needs FFmpeg server (active in Preview).
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Direct Download / Save Episode Quality Picker (Ghuri & Plus Direct HD) */}
                  {canShowDirectDownload && (
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSettingsMenu(false);
                          setShowQualityMenu(false);
                          setShowDownloadMenu((prev) => !prev);
                        }}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition active:scale-95 whitespace-nowrap ${
                          showDownloadMenu
                            ? 'bg-amber-500 border-amber-400 text-black'
                            : 'bg-white/10 hover:bg-amber-500/25 border-white/15 text-amber-300'
                        }`}
                        title={isSeries ? `Save S${season} E${episode}` : 'Direct Download'}
                        aria-label="Download Video"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{isSeries ? 'Save Ep' : 'Save'}</span>
                      </button>

                      {showDownloadMenu && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-11 right-0 z-[80] w-56 bg-[#141414]/95 backdrop-blur-xl border border-white/15 rounded-xl shadow-2xl p-1.5 space-y-0.5 text-xs"
                        >
                          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 border-b border-white/10 flex items-center justify-between">
                            <span>{isSeries ? `Save S${season} · E${episode}` : 'Direct Download'}</span>
                            <span className="text-[10px] text-white/45 font-normal">MP4 / Original</span>
                          </div>
                          {(hasAnyDownloadScale ? availableDirectQualities : [DIRECT_QUALITY_OPTIONS[0]]).map((opt) => {
                            const href = getDirectDownloadHref(opt.id);
                            if (!href) return null;
                            return (
                              <a
                                key={opt.id}
                                href={href}
                                download
                                onClick={() => setShowDownloadMenu(false)}
                                className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-left text-white/90 hover:bg-white/10 transition font-medium"
                              >
                                <span className="flex items-center gap-1.5">
                                  <Download className="w-3 h-3 text-amber-400" />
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
                  )}

                  {/* Settings Gear (Speed, Quality, Servers, Audio Tracks, MKV Fix, Download, Report) */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowQualityMenu(false);
                      setShowDownloadMenu(false);
                      setShowSettingsMenu((prev) => !prev);
                    }}
                    className={`min-w-[38px] min-h-[40px] sm:min-w-[40px] flex items-center justify-center transition active:scale-90 ${
                      showSettingsMenu ? 'text-white rotate-45' : 'text-white/85 hover:text-white'
                    }`}
                    title="Player Settings"
                    aria-label="Player Settings"
                  >
                    <Settings className="w-5 h-5 stroke-[1.9] transition-transform duration-200" />
                  </button>

                  {/* Fullscreen Toggle (Auto-locks to Landscape) */}
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="min-w-[38px] min-h-[40px] sm:min-w-[40px] flex items-center justify-center text-white/85 hover:text-white transition active:scale-90"
                    title={isEffectivelyFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen Landscape (F)'}
                    aria-label={isEffectivelyFullscreen ? 'Exit Fullscreen' : 'Fullscreen Landscape'}
                  >
                    {isEffectivelyFullscreen ? (
                      <Minimize2 className="w-5 h-5 stroke-[1.9]" />
                    ) : (
                      <Maximize2 className="w-5 h-5 stroke-[1.9]" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : activeServer.url ? (
          <iframe 
            key={`${activeServer.url}-${iframeKey}-${adShieldEnabled ? 'shielded' : 'open'}`}
            src={activeServer.url}
            title={activeServer.name}
            className="w-full h-full border-0 absolute inset-0 z-10"
            loading="eager"
            referrerPolicy="origin"
            sandbox={
              adShieldEnabled && activeServer.id !== 'trailer-stream'
                ? 'allow-scripts allow-same-origin allow-forms allow-presentation allow-orientation-lock allow-pointer-lock'
                : undefined
            }
            allowFullScreen={true}
            allow={
              activeServer.id === 'vidy-primary'
                ? 'encrypted-media; autoplay *; fullscreen *'
                : 'accelerometer *; autoplay *; clipboard-write *; encrypted-media *; gyroscope *; picture-in-picture *; web-share *; fullscreen *'
            }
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

      {/* 4. SLEEK UNIFIED SETTINGS POPOVER (Consolidates Speed, Server, Episodes, Audio, MKV Fix, Download, Chat, AdGuard, Report) */}
      {showSettingsMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-[75] w-72 sm:w-80 max-h-[75%] overflow-y-auto bg-[#141414]/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl p-2 space-y-1 text-xs animate-in fade-in duration-150 ${
            isCustomTheaterVideo
              ? 'bottom-20 right-3 sm:right-6'
              : 'top-16 left-3 sm:left-6'
          }`}
        >
          <div className="px-3 py-2 flex items-center justify-between border-b border-white/10">
            <span className="font-semibold text-white text-xs truncate">{movie.title}</span>
            <button
              type="button"
              onClick={() => setShowSettingsMenu(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white"
              aria-label="Close settings"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Switch Server */}
          <button
            type="button"
            onClick={() => {
              setShowSettingsMenu(false);
              setShowServerModal(true);
            }}
            className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between text-left transition"
          >
            <span className="flex items-center gap-2.5 text-white/90 font-medium">
              <Layers className="w-4 h-4 text-white/70" />
              <span>Server</span>
            </span>
            <span className="text-white/60 truncate max-w-[130px]">{activeServer.name}</span>
          </button>

          {/* Episodes (Series) */}
          {isSeries && (
            <button
              type="button"
              onClick={() => {
                setShowSettingsMenu(false);
                setForceSeriesMode(true);
                setShowEpisodesModal(true);
              }}
              className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between text-left transition"
            >
              <span className="flex items-center gap-2.5 text-white/90 font-medium">
                <Tv className="w-4 h-4 text-white/70" />
                <span>Episodes</span>
              </span>
              <span className="text-white/60 tabular-nums">S{season} · E{episode}</span>
            </button>
          )}

          {/* Video Quality (Ghuri Direct HD, Plus Direct HD & Multi-Audio HLS) */}
          {canScaleDirectQuality && (
            <div className="px-3 py-2 space-y-1.5 border-t border-white/5">
              <div className="flex items-center justify-between text-white/70 font-medium">
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Video Quality</span>
                </span>
                <span className="text-[11px] text-white/50">
                  {isHlsQualityCapable
                    ? hlsCurrentLevel === -1
                      ? 'Auto'
                      : hlsLevels.find((l) => l.index === hlsCurrentLevel)?.label || 'HD'
                    : DIRECT_QUALITY_OPTIONS.find((o) => o.id === directQuality)?.label || 'Original'}
                </span>
              </div>
              {isHlsQualityCapable ? (
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => handleSelectHlsLevel(-1)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                      hlsCurrentLevel === -1 ? 'bg-[#e50914] text-white' : 'bg-white/5 hover:bg-white/15 text-white/80'
                    }`}
                  >
                    Auto
                  </button>
                  {hlsLevels.map((lvl) => (
                    <button
                      key={lvl.index}
                      type="button"
                      onClick={() => handleSelectHlsLevel(lvl.index)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold tabular-nums transition ${
                        hlsCurrentLevel === lvl.index
                          ? 'bg-[#e50914] text-white'
                          : 'bg-white/5 hover:bg-white/15 text-white/80'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-5 gap-1">
                    {availableDirectQualities.map((opt) => {
                      const selectable = isQualitySelectableForDirect(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectDirectQuality(opt.id)}
                          className={`py-1.5 rounded-lg text-[11px] font-semibold tabular-nums transition ${
                            directQuality === opt.id
                              ? 'bg-[#e50914] text-white'
                              : selectable
                                ? 'bg-white/5 hover:bg-white/15 text-white/80'
                                : 'bg-white/[0.03] text-white/35'
                          }`}
                          title={selectable ? `${opt.label} (${opt.hint})` : `${opt.label} (FFmpeg server only)`}
                        >
                          {opt.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  {!canServerTranscode && (
                    <p className="text-[10px] text-white/45 leading-snug">
                      Live 720p–360p scaling requires FFmpeg server (active in Preview).
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Playback Speed (for Direct Video) */}
          {isCustomTheaterVideo && (
            <div className="px-3 py-2 space-y-1.5 border-t border-white/5">
              <div className="flex items-center gap-2 text-white/70 font-medium">
                <Gauge className="w-4 h-4" />
                <span>Playback Speed</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => handlePlaybackRateChange(rate)}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold tabular-nums transition ${
                      playbackRate === rate
                        ? 'bg-[#e50914] text-white'
                        : 'bg-white/5 hover:bg-white/15 text-white/80'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Multi-Audio Tracks (for 8Stream) */}
          {activeServer.id === 'streamapi-hls' && audioTracks.length > 0 && (
            <div className="px-3 py-2 space-y-1.5 border-t border-white/5">
              <div className="flex items-center gap-2 text-white/70 font-medium">
                <Headphones className="w-4 h-4" />
                <span>Audio Track</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {audioTracks.map((t) => (
                  <button
                    key={t.id || t.title}
                    type="button"
                    onClick={() => {
                      handleSelectAudioLang(t);
                      setShowSettingsMenu(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      selectedAudioLang.toLowerCase() === t.title.toLowerCase()
                        ? 'bg-[#e50914] text-white'
                        : 'bg-white/5 hover:bg-white/15 text-white/80'
                    }`}
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Multi-Audio Tracks (for Ghuri Hindi / Dual-Audio Direct) */}
          {activeServer.id === 'ghuri-direct' &&
            activeServer.ghuriAudioTracks &&
            activeServer.ghuriAudioTracks.length > 0 && (
              <div className="px-3 py-2 space-y-1.5 border-t border-white/5">
                <div className="flex items-center gap-2 text-white/70 font-medium">
                  <Headphones className="w-4 h-4" />
                  <span>Audio Track</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeServer.ghuriAudioTracks.map((track) => (
                    <button
                      key={track.index}
                      type="button"
                      onClick={() => {
                        const resumeAt = Math.floor(displayCurrentTime);
                        setGhuriAudioTrack(track.index);
                        const needsRemuxForTrack =
                          track.index > 0 || Boolean(activeServer.needsAudioFix);
                        const willRemux = needsRemuxForTrack && Boolean(activeServer.canTranscodeMkv);
                        setGhuriUseRemux(willRemux);
                        if (willRemux) {
                          setRemuxSeekOffset(resumeAt);
                          pendingNativeSeekRef.current = null;
                        } else {
                          setRemuxSeekOffset(0);
                          pendingNativeSeekRef.current = resumeAt > 2 ? resumeAt : null;
                        }
                        setGhuriForceVideoTranscode(false);
                        audioCheckDoneRef.current = false;
                        setIsLoading(true);
                        setShowSettingsMenu(false);
                        setFailoverNotice(`Audio: ${track.label}`);
                        setTimeout(() => setFailoverNotice(null), 2500);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        ghuriAudioTrack === track.index
                          ? 'bg-[#e50914] text-white'
                          : 'bg-white/5 hover:bg-white/15 text-white/80'
                      }`}
                    >
                      {track.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Ghuri Chrome Playback Fix & Release Search */}
          {activeServer.id === 'ghuri-direct' && (
            <div className="px-3 py-2 space-y-1.5 border-t border-white/5">
              <div className="flex items-center gap-2 text-white/70 font-medium">
                <Wrench className="w-4 h-4" />
                <span>Ghuri Playback Tools</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeServer.canTranscodeMkv && (
                  <button
                    type="button"
                    onClick={() => {
                      const resumeAt = Math.floor(displayCurrentTime);
                      const nextRemux = !ghuriUseRemux;
                      setGhuriUseRemux(nextRemux);
                      if (nextRemux) {
                        setRemuxSeekOffset(resumeAt);
                        pendingNativeSeekRef.current = null;
                      } else {
                        setRemuxSeekOffset(0);
                        pendingNativeSeekRef.current = resumeAt > 2 ? resumeAt : null;
                      }
                      setGhuriForceVideoTranscode(false);
                      audioCheckDoneRef.current = false;
                      setIsLoading(true);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                      ghuriUseRemux ? 'bg-emerald-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                  >
                    {ghuriUseRemux ? 'AAC Fix: On' : 'Enable AAC Fix'}
                  </button>
                )}
                {activeServer.canTranscodeMkv && ghuriUseRemux && !ghuriForceVideoTranscode && (
                  <button
                    type="button"
                    onClick={() => {
                      setGhuriForceVideoTranscode(true);
                      setIsLoading(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition"
                  >
                    Fix Black Screen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsMenu(false);
                    setShowServerModal(true);
                    setShowManualGhuriSearch(true);
                    setShowManualDirSearch(false);
                    if (manualGhuriResults.length === 0 && movie.title) {
                      handleManualGhuriSearch(movie.title);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 transition"
                >
                  Change Ghuri Release
                </button>
              </div>
            </div>
          )}

          {/* Chrome MKV Tools (when playing an MKV file) */}
          {activeServer.id === 'fsplus-direct' && activeServer.isMkv && (
            <div className="px-3 py-2 space-y-1.5 border-t border-white/5">
              <div className="flex items-center gap-2 text-white/70 font-medium">
                <Wrench className="w-4 h-4" />
                <span>MKV Chrome Playback</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeServer.canTranscodeMkv && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseChromeMkvFix((prev) => !prev);
                      setForceVideoTranscode(false);
                      setMkvIssueReason(null);
                      setIsLoading(true);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                      useChromeMkvFix ? 'bg-emerald-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                  >
                    {useChromeMkvFix ? 'AAC Fix: On' : 'Enable AAC Fix'}
                  </button>
                )}
                {activeServer.canTranscodeMkv && useChromeMkvFix && !forceVideoTranscode && (
                  <button
                    type="button"
                    onClick={() => {
                      setForceVideoTranscode(true);
                      setIsLoading(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition"
                  >
                    Fix Black Screen
                  </button>
                )}
                {activeServer.rawDirectUrl && getVlcPlayerUrl(activeServer.rawDirectUrl) && (
                  <a
                    href={getVlcPlayerUrl(activeServer.rawDirectUrl)!}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-orange-500/25 hover:bg-orange-500/40 text-orange-200 transition"
                  >
                    Open in VLC
                  </a>
                )}
                {activeServer.rawDirectUrl && (
                  <button
                    type="button"
                    onClick={handleCopyDirectLink}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition"
                  >
                    {copiedDirectLink ? 'Copied!' : 'Copy Link'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Utility Actions: Download, Live Chat, AdGuard DNS, Report */}
          <div className="pt-1 border-t border-white/10 space-y-0.5">
            <a
              href={rawDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={activeServer.id === 'ghuri-direct' || activeServer.id === 'fsplus-direct' ? true : undefined}
              onClick={() => setShowSettingsMenu(false)}
              className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-white/90 font-medium transition"
            >
              <Download className="w-4 h-4 text-white/70" />
              <span>
                {activeServer.id === 'ghuri-direct' || activeServer.id === 'fsplus-direct'
                  ? 'Direct Download'
                  : 'Download via StreamRip'}
              </span>
            </a>

            {onOpenChat && (
              <button
                type="button"
                onClick={() => {
                  setShowSettingsMenu(false);
                  onOpenChat();
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-white/90 font-medium transition"
              >
                <MessageSquare className="w-4 h-4 text-white/70" />
                <span>Live Community Chat</span>
              </button>
            )}

            {onOpenGoogleChat && (
              <button
                type="button"
                onClick={() => {
                  setShowSettingsMenu(false);
                  onOpenGoogleChat();
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-white/90 font-medium transition"
              >
                <Globe className="w-4 h-4 text-white/70" />
                <span>Google Workspace Chat</span>
              </button>
            )}

            {!isCustomTheaterVideo && activeServer.id !== 'trailer-stream' && (
              <button
                type="button"
                onClick={() => {
                  setAdShieldEnabled((prev) => {
                    const next = !prev;
                    try {
                      localStorage.setItem('geministream_server_ad_shield', String(next));
                    } catch {
                      // ignore
                    }
                    return next;
                  });
                  setIframeKey((k) => k + 1);
                  setIsLoading(true);
                  setShowSettingsMenu(false);
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between text-left transition"
              >
                <span className="flex items-center gap-2.5 text-white/90 font-medium">
                  <ShieldCheck className={`w-4 h-4 ${adShieldEnabled ? 'text-emerald-400' : 'text-white/60'}`} />
                  <span>Server Popup &amp; Ad Shield</span>
                </span>
                <span className={`text-xs font-semibold ${adShieldEnabled ? 'text-emerald-400' : 'text-white/50'}`}>
                  {adShieldEnabled ? 'On' : 'Off'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowSettingsMenu(false);
                setShowAdGuardModal(true);
              }}
              className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-white/90 font-medium transition"
            >
              <ShieldCheck className="w-4 h-4 text-white/70" />
              <span>Ad-Free Guide (AdGuard DNS)</span>
            </button>

            {isSeries && (
              <button
                type="button"
                onClick={() => {
                  toggleAutoNextPref();
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between text-left transition"
              >
                <span className="flex items-center gap-2.5 text-white/90 font-medium">
                  <SkipForward className={`w-4 h-4 ${autoNextEnabled ? 'text-emerald-400' : 'text-white/60'}`} />
                  <span>Smart Auto-Next Episode</span>
                </span>
                <span className={`text-xs font-semibold ${autoNextEnabled ? 'text-emerald-400' : 'text-white/50'}`}>
                  {autoNextEnabled ? 'On' : 'Off'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowSettingsMenu(false);
                setShowReportModal(true);
              }}
              className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-white/90 font-medium transition"
            >
              <AlertTriangle className="w-4 h-4 text-white/70" />
              <span>Report Stream Issue</span>
            </button>
          </div>
        </div>
      )}

      {/* Smart Auto-Next Episode Countdown Overlay */}
      {isSeries && autoNextCountdown !== null && (
        <div className="fixed bottom-20 sm:bottom-24 right-4 sm:right-8 z-[240] w-[300px] sm:w-[340px] rounded-2xl bg-[#111218]/95 backdrop-blur-2xl border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.9)] p-4 space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
                Up Next in {autoNextCountdown}s
              </p>
              <h4 className="text-sm font-bold text-white truncate mt-0.5">
                {movie.title}
              </h4>
              <p className="text-xs text-white/60 tabular-nums">
                Season {season} · Episode {episode + 1}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                autoNextDismissedKeyRef.current = `${movie.id}-S${season}E${episode}`;
                setAutoNextCountdown(null);
              }}
              className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition shrink-0"
              aria-label="Cancel auto-next"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-1000 ease-linear"
              style={{ width: `${Math.max(0, Math.min(100, (autoNextCountdown / 12) * 100))}%` }}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleNextEpisode}
              className="flex-1 py-2 px-3 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Play Next Now</span>
            </button>
            <button
              type="button"
              onClick={() => {
                autoNextDismissedKeyRef.current = `${movie.id}-S${season}E${episode}`;
                setAutoNextCountdown(null);
              }}
              className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white/85 text-xs font-semibold transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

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
