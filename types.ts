
export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
}

export interface StreamingSource {
  source_id: number;
  name: string;
  type: string;
  region?: string;
  web_url: string;
  format?: string;
  price?: number | null;
}

export interface Movie {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  videoUrl?: string;
  genre: string;
  year: number;
  rating: string;
  views: number;
  isUserUploaded?: boolean;
  uploaderId?: string;
  uploaderName?: string;
  watchmodeId?: number;
  backdrop?: string;
  trailer?: string;
  userRating?: number;
  criticScore?: number;
  streamingSources?: StreamingSource[];
  initialSeason?: number;
  initialEpisode?: number;
  isTv?: boolean;
  tmdbId?: number;
  imdbId?: string;
  rank?: number;
  poster?: string;
  weeksInTop10?: number;
  anilistId?: number;
  anist_ids?: number;
  subtitleUrl?: string;
  directorySource?: string;
  isLive?: boolean;
  liveStreamUrl?: string;
}

export interface UserUpload {
  title: string;
  video: File | null;
  thumbnail: File | null;
  description: string;
}

export interface ContinueWatchingItem {
  movie: Movie;
  progress: number;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  lastWatchedAt: number;
  season?: number;
  episode?: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  userEmail?: string;
  text: string;
  createdAt: number;
  expiresAt: number;
}

export interface GoogleChatSpace {
  name: string; // "spaces/{spaceId}"
  displayName?: string;
  type?: 'SPACE' | 'GROUP_CHAT' | 'DIRECT_MESSAGE';
  spaceType?: 'SPACE' | 'GROUP_CHAT' | 'DIRECT_MESSAGE';
  singleUserBotDm?: boolean;
  spaceThreadingState?: string;
}

export interface GoogleChatMessage {
  name: string; // "spaces/{spaceId}/messages/{messageId}"
  sender?: {
    name?: string;
    displayName?: string;
    avatarUrl?: string;
    type?: string;
  };
  createTime?: string;
  text?: string;
  formattedText?: string;
}

export interface WatchPartyRoom {
  id: string;
  roomCode: string;
  hostId: string;
  hostName: string;
  movieId: string;
  movieTitle: string;
  moviePoster: string;
  movieBackdrop: string;
  movieGenre: string;
  movieYear: number;
  movieIsTv: boolean;
  movieTmdbId?: number;
  season: number;
  episode: number;
  isPlaying: boolean;
  currentTimeSeconds: number;
  serverId: string;
  allowGuestControl: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface WatchPartyMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  isSystem?: boolean;
  createdAt: number;
}

export interface WatchPartyReaction {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  createdAt: number;
}

export interface WatchPartyParticipant {
  id: string;
  userId: string;
  name: string;
  avatar?: string;
  isHost: boolean;
  lastSeenAt: number;
}

export interface PlaylistMovieItem {
  id: string;
  title: string;
  thumbnail: string;
  backdrop?: string;
  year: number;
  genre: string;
  isTv?: boolean;
  tmdbId?: number;
  userRating?: number;
  addedAt: number;
}

export interface CustomPlaylist {
  id: string;
  title: string;
  description: string;
  creatorId: string;
  creatorName: string;
  isPublic: boolean;
  accentColor: string;
  coverPoster?: string;
  items: PlaylistMovieItem[];
  createdAt: number;
  updatedAt: number;
}

export interface WatchedEpisodeEntry {
  season: number;
  episode: number;
  watchedAt: number;
  progressPercent?: number;
}

export interface ShowEpisodeProgress {
  showId: string;
  showTitle: string;
  poster?: string;
  watchedKeys: string[]; // e.g. ["S1E1", "S1E2"]
  lastSeason: number;
  lastEpisode: number;
  totalSeasons?: number;
  updatedAt: number;
}

export interface WatchPartyPollOption {
  id: string;
  movieId: string;
  title: string;
  poster?: string;
  year?: number;
  isTv?: boolean;
  tmdbId?: number;
}

export interface WatchPartyPoll {
  id: string;
  question: string;
  creatorId: string;
  creatorName: string;
  status: 'open' | 'closed';
  winnerOptionId?: string;
  options: WatchPartyPollOption[];
  createdAt: number;
  updatedAt: number;
}

export interface WatchPartyPollVote {
  id: string;
  voterId: string;
  voterName: string;
  optionId: string;
  updatedAt: number;
}

export interface TitleReview {
  id: string;
  movieId: string;
  movieTitle: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  rating: number;
  text: string;
  hasSpoiler: boolean;
  createdAt: number;
}


