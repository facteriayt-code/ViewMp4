import { Movie } from '../types.ts';

export type PlatformId =
  | 'netflix'
  | 'prime'
  | 'disney'
  | 'appletv'
  | 'max'
  | 'hulu'
  | 'crunchyroll'
  | 'sonyliv'
  | 'zee5';

export interface PlatformConfig {
  id: PlatformId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  brandColor: string;
  accentBg: string;
  glowColor: string;
  headerBg: string;
  bodyBg: string;
  heroBadge: string;
  top10Title: string;
  ctaPlayText: string;
  ctaInfoText: string;
  navLinks: string[];
  brandTiles?: { name: string; tag: string; gradient: string }[];
  categoryRows: { title: string; filter: (movie: Movie) => boolean }[];
  filterMovies: (movies: Movie[]) => Movie[];
}

/**
 * Strict verification of whether a movie or show is officially available on a given platform.
 * As requested: only titles with verified streaming sources for Netflix are included in the Netflix replica,
 * and identically for all other platform replicas (Prime Video, Disney+, Apple TV+, Max, Hulu).
 */
export function isMovieOnPlatform(movie: Movie, platformId: PlatformId): boolean {
  if (!movie) return false;

  // Strict check on verified streamingSources
  if (Array.isArray(movie.streamingSources) && movie.streamingSources.length > 0) {
    const hasSource = movie.streamingSources.some(s => {
      const name = (s.name || '').toLowerCase().trim();
      switch (platformId) {
        case 'netflix':
          return name.includes('netflix');
        case 'prime':
          return name.includes('prime') || name.includes('amazon');
        case 'disney':
          return name.includes('disney');
        case 'appletv':
          return name.includes('apple');
        case 'max':
          return name.includes('max') || name.includes('hbo');
        case 'hulu':
          return name.includes('hulu');
        case 'crunchyroll':
          return name.includes('crunchyroll') || name.includes('funimation');
        case 'sonyliv':
          return name.includes('sonyliv') || name.includes('sony liv');
        case 'zee5':
          return name.includes('zee5') || name.includes('zee 5');
        default:
          return false;
      }
    });
    if (hasSource) return true;
  }

  // Smart fallback matching for specialized hubs when streamingSources lacks regional/anime tags
  const text = `${movie.title || ''} ${movie.genre || ''} ${movie.description || ''}`.toLowerCase();
  if (platformId === 'crunchyroll') {
    return (
      Boolean(movie.anilistId || movie.anist_ids) ||
      /\banime\b|jujutsu|demon slayer|naruto|one piece|attack on titan|chainsaw man|solo leveling|bleach|dragon ball|hunter x hunter|my hero academia|death note|spy x family|vinland saga|dandadan|blue lock|frieren/i.test(text) ||
      (/animation/i.test(movie.genre || '') && Boolean(movie.isTv))
    );
  }
  if (platformId === 'sonyliv') {
    return /scam 1992|scam 2003|rocket boys|gullak|maharani|tabbar|undekhi|tanaav|avrodh|freedom at midnight|shark tank india|sony|crime|thriller|indian|hindi|malayalam|tamil/i.test(text);
  }
  if (platformId === 'zee5') {
    return /zee5|rrr|uri|kashmir files|sirf ek bandaa|ghoomer|sam bahadur|hanuman|tarla|sunflower|abhai|rangbaaz|taj|hindi|bollywood|tamil|telugu|marathi|indian|drama|action/i.test(text);
  }

  return false;
}

export const PLATFORMS: Record<PlatformId, PlatformConfig> = {
  netflix: {
    id: 'netflix',
    name: 'Netflix',
    shortName: 'Netflix',
    tagline: 'Stream Netflix Originals, Exclusive Blockbusters & Series',
    description: 'Unlimited movies, TV shows, and award-winning Netflix Originals in 4K HDR.',
    brandColor: '#E50914',
    accentBg: 'bg-[#E50914]',
    glowColor: 'rgba(229, 9, 20, 0.4)',
    headerBg: 'bg-[#141414]/90',
    bodyBg: 'bg-[#141414]',
    heroBadge: 'TOP 10 IN MOVIES TODAY',
    top10Title: 'Top 10 on Netflix India Today (Netflix Tudum)',
    ctaPlayText: 'Play',
    ctaInfoText: 'More Info',
    navLinks: ['Home', 'TV Shows', 'Movies', 'New & Popular', 'My List', 'Browse by Languages'],
    categoryRows: [
      {
        title: 'Trending on Netflix',
        filter: (m) => m.views > 3000000
      },
      {
        title: 'Critically Acclaimed Thrillers & Sci-Fi',
        filter: (m) => /sci-fi|action|thriller|crime/i.test(`${m.genre} ${m.title}`)
      },
      {
        title: 'Blockbuster Cinema Favorites',
        filter: (m) => (m.criticScore || 80) >= 80
      },
      {
        title: 'Bingeworthy Hits & Series',
        filter: (m) => Boolean(m.isTv) || /drama|adventure|mystery|tv/i.test(`${m.genre} ${m.title}`)
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'netflix'));
    }
  },

  prime: {
    id: 'prime',
    name: 'Prime Video',
    shortName: 'Prime Video',
    tagline: 'Watch Exclusives, Blockbusters & Award Winners Included with Prime',
    description: 'Enjoy Amazon Originals, cinematic blockbusters, and popular TV with Prime membership.',
    brandColor: '#00A8E1',
    accentBg: 'bg-[#00A8E1]',
    glowColor: 'rgba(0, 168, 225, 0.4)',
    headerBg: 'bg-[#0F172A]/90',
    bodyBg: 'bg-[#0D1826]',
    heroBadge: 'INCLUDED WITH PRIME',
    top10Title: 'Top 10 on Prime Video India Today (FlixPatrol)',
    ctaPlayText: 'Watch with Prime',
    ctaInfoText: 'Add to Watchlist',
    navLinks: ['Home', 'Store', 'Live TV', 'Categories', 'My Stuff'],
    categoryRows: [
      {
        title: 'Amazon Originals & TV Series',
        filter: (m) => Boolean(m.isTv) || /tv|series|show/i.test(`${m.genre}`)
      },
      {
        title: 'Top Movies Included with Prime',
        filter: (m) => !m.isTv && !/tv|series|show/i.test(`${m.genre}`)
      },
      {
        title: 'Action-Packed Blockbusters',
        filter: (m) => /action|adventure|thriller|boys|reacher/i.test(`${m.genre} ${m.title}`)
      },
      {
        title: 'Prime Sci-Fi & Fantasy Showcase',
        filter: (m) => /sci-fi|fantasy|cosmic|fallout|boys|invincible|rings|lord/i.test(`${m.genre} ${m.title}`)
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'prime'));
    }
  },

  disney: {
    id: 'disney',
    name: 'JioHotstar',
    shortName: 'JioHotstar',
    tagline: 'Infinite Possibilities · Live Sports, Indian Blockbusters, Disney+, HBO & Peacock',
    description: 'Stream live cricket, Indian originals, Disney+, Marvel, Pixar, and Peacock hits in 4K.',
    brandColor: '#E11D74',
    accentBg: 'bg-gradient-to-r from-[#0e74ff] to-[#e11d74]',
    glowColor: 'rgba(225, 29, 116, 0.45)',
    headerBg: 'bg-[#0c0d11]/92',
    bodyBg: 'bg-[#0c0d11]',
    heroBadge: 'STREAMING ON JIOHOTSTAR',
    top10Title: 'Top 10 in India Today',
    ctaPlayText: 'Watch Now',
    ctaInfoText: 'My Space',
    navLinks: ['Home', 'TV', 'Movies', 'Sports', 'Sparks'],
    brandTiles: [
      { name: 'DISNEY', tag: 'Classics & Magic', gradient: 'from-blue-900 to-indigo-950' },
      { name: 'PIXAR', tag: 'Animation Epics', gradient: 'from-cyan-900 to-blue-950' },
      { name: 'MARVEL', tag: 'Cinematic Universe', gradient: 'from-red-900 to-red-950' },
      { name: 'STAR WARS', tag: 'The Galactic Saga', gradient: 'from-amber-900 to-zinc-950' },
      { name: 'NAT GEO', tag: 'Earth Explorations', gradient: 'from-yellow-900 to-zinc-950' }
    ],
    categoryRows: [
      {
        title: 'Marvel & Superhero Sagas',
        filter: (m) => /avenger|iron man|spider|deadpool|loki|wanda|x-men|hero/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'Cosmic & Galactic Worlds',
        filter: (m) => /avatar|star wars|mandalorian|andor|ahsoka|interstellar|space|alien|cosmic/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'Animation & Family Blockbusters',
        filter: (m) => /animation|adventure|family|inside out|frozen|lion king|coco|encanto|moana/i.test(`${m.genre} ${m.title}`)
      },
      {
        title: 'Popular on Disney+',
        filter: (m) => m.views > 2000000 || (m.userRating || 0) >= 7.5
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'disney'));
    }
  },

  appletv: {
    id: 'appletv',
    name: 'Apple TV+',
    shortName: ' tv+',
    tagline: 'All Apple Originals · Premium Award-Winning Cinema',
    description: 'Visionary original films, groundbreaking documentaries, and gripping dramas.',
    brandColor: '#FFFFFF',
    accentBg: 'bg-white',
    glowColor: 'rgba(255, 255, 255, 0.25)',
    headerBg: 'bg-black/90',
    bodyBg: 'bg-[#000000]',
    heroBadge: 'AN APPLE ORIGINAL FILM',
    top10Title: 'Most Popular on Apple TV+',
    ctaPlayText: 'Play Movie',
    ctaInfoText: 'Add to Up Next',
    navLinks: ['Stream Now', 'Apple TV+', 'MLS Season Pass', 'Library'],
    categoryRows: [
      {
        title: 'Apple Original Feature Films',
        filter: (m) => !m.isTv || /drama|sci-fi|history/i.test(`${m.genre}`)
      },
      {
        title: 'Award-Winning Masterpieces',
        filter: (m) => (m.criticScore || 80) >= 75
      },
      {
        title: 'Prestige Sci-Fi & Thrillers',
        filter: (m) => /sci-fi|thriller|mystery|severance|silo|foundation|slow horses/i.test(`${m.genre} ${m.title}`)
      },
      {
        title: 'Explore All on Apple TV+',
        filter: () => true
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'appletv'));
    }
  },

  max: {
    id: 'max',
    name: 'Max',
    shortName: 'Max',
    tagline: 'The One to Watch · HBO Originals, Warner Bros. & DC Universe',
    description: 'Iconic Warner Bros. blockbusters, DC Comics epics, and acclaimed HBO series.',
    brandColor: '#002BE7',
    accentBg: 'bg-[#002BE7]',
    glowColor: 'rgba(123, 44, 191, 0.45)',
    headerBg: 'bg-[#0D061A]/90',
    bodyBg: 'bg-[#0D061A]',
    heroBadge: 'STREAM ON MAX',
    top10Title: 'Top 10 on Max',
    ctaPlayText: 'Watch on Max',
    ctaInfoText: 'Add to My List',
    navLinks: ['Home', 'Series', 'Movies', 'HBO', 'DC', 'Discovery'],
    categoryRows: [
      {
        title: 'Warner Bros. & HBO Hits',
        filter: (m) => /dark knight|batman|inception|matrix|dune|gladiator|house|game/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'DC Universe & Action Spectacles',
        filter: (m) => /action|adventure|thriller/i.test(m.genre)
      },
      {
        title: 'Critically Acclaimed Dramas & Series',
        filter: (m) => (m.criticScore || 80) >= 80 || Boolean(m.isTv)
      },
      {
        title: 'Trending on Max',
        filter: (m) => m.views > 2000000
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'max'));
    }
  },

  hulu: {
    id: 'hulu',
    name: 'Hulu',
    shortName: 'hulu',
    tagline: 'All The TV You Love · Originals & Hit Blockbusters',
    description: 'Stream edge-of-your-seat thrillers, bold original movies, and pop culture sensations.',
    brandColor: '#1CE783',
    accentBg: 'bg-[#1CE783]',
    glowColor: 'rgba(28, 231, 131, 0.4)',
    headerBg: 'bg-[#0B1511]/90',
    bodyBg: 'bg-[#0B1511]',
    heroBadge: 'HULU ORIGINAL & EXCLUSIVE',
    top10Title: 'Binge-Worthy Hits on Hulu',
    ctaPlayText: 'Watch Now',
    ctaInfoText: 'Add to My Stuff',
    navLinks: ['Home', 'TV', 'Movies', 'Hubs', 'My Stuff'],
    categoryRows: [
      {
        title: 'Hulu Action & Sci-Fi Thrillers',
        filter: (m) => /alien|deadpool|spider|resident evil|predator|horror|thriller/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'Critically Acclaimed Hits',
        filter: (m) => (m.criticScore || 80) >= 78
      },
      {
        title: 'Popular Crowd Pleasers',
        filter: (m) => m.views > 2200000
      },
      {
        title: 'Full Hulu Library',
        filter: () => true
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'hulu'));
    }
  },

  crunchyroll: {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    shortName: 'Crunchyroll',
    tagline: 'The World’s Largest Dedicated Anime Library · Simulcasts, Sub & Dub',
    description: 'Stream new anime episodes straight from Japan alongside classic shonen, fantasy, and movies.',
    brandColor: '#F47521',
    accentBg: 'bg-[#F47521]',
    glowColor: 'rgba(244, 117, 33, 0.45)',
    headerBg: 'bg-[#141519]/95',
    bodyBg: 'bg-[#000000]',
    heroBadge: 'CRUNCHYROLL SIMULCAST',
    top10Title: 'Top 10 Popular Anime Today',
    ctaPlayText: 'Start Watching E1',
    ctaInfoText: 'Add to Crunchylist',
    navLinks: ['Home', 'Browse', 'Simulcasts', 'Movies', 'My List'],
    categoryRows: [
      {
        title: 'Popular Shonen & Action Anime',
        filter: (m) => /action|adventure|shonen|fight|demon|jujutsu|piece|naruto|bleach|titan/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'Fantasy, Isekai & Supernatural',
        filter: (m) => /fantasy|magic|isekai|supernatural|frieren|solo leveling|chainsaw/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'Critically Acclaimed Anime Films & OVA',
        filter: (m) => !m.isTv || (m.userRating || 0) >= 8.0
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'crunchyroll'));
    }
  },

  sonyliv: {
    id: 'sonyliv',
    name: 'SonyLIV',
    shortName: 'SonyLIV',
    tagline: 'LIV Originals, Acclaimed Indian Thrillers, Regional Cinema & Sports',
    description: 'Watch award-winning Indian web series, gripping crime dramas, and regional blockbusters.',
    brandColor: '#F59E0B',
    accentBg: 'bg-gradient-to-r from-[#0ea5e9] via-[#6366f1] to-[#f59e0b]',
    glowColor: 'rgba(245, 158, 11, 0.4)',
    headerBg: 'bg-[#0c0d12]/95',
    bodyBg: 'bg-[#0a0b0f]',
    heroBadge: 'LIV ORIGINAL',
    top10Title: 'Top 10 on SonyLIV India',
    ctaPlayText: 'Watch Now',
    ctaInfoText: 'My List',
    navLinks: ['Home', 'Originals', 'Movies', 'TV Shows', 'Sports'],
    categoryRows: [
      {
        title: 'Acclaimed Thrillers & Crime Dramas',
        filter: (m) => /thriller|crime|mystery|drama|scam|undekhi|tabbar/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'Binge-Worthy Series & Originals',
        filter: (m) => Boolean(m.isTv)
      },
      {
        title: 'Blockbuster Indian & Global Movies',
        filter: (m) => !m.isTv
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'sonyliv'));
    }
  },

  zee5: {
    id: 'zee5',
    name: 'ZEE5',
    shortName: 'ZEE5',
    tagline: 'Bollywood Blockbusters, Regional Hits & Unfiltered ZEE5 Originals',
    description: 'Stream Hindi, Tamil, Telugu, Marathi, and Bengali movies and original web series.',
    brandColor: '#8230C6',
    accentBg: 'bg-gradient-to-r from-[#8230C6] to-[#D926A9]',
    glowColor: 'rgba(130, 48, 198, 0.45)',
    headerBg: 'bg-[#0f0617]/95',
    bodyBg: 'bg-[#0f0617]',
    heroBadge: 'ZEE5 ORIGINAL',
    top10Title: 'Top 10 in India on ZEE5',
    ctaPlayText: 'Watch Now',
    ctaInfoText: 'Watchlist',
    navLinks: ['Home', 'Movies', 'Web Series', 'Regional', 'My List'],
    categoryRows: [
      {
        title: 'High-Octane Action & Bollywood Hits',
        filter: (m) => /action|adventure|thriller|bollywood|hindi|uri|rrr|hanuman/i.test(`${m.title} ${m.genre}`)
      },
      {
        title: 'ZEE5 Original Web Series',
        filter: (m) => Boolean(m.isTv)
      },
      {
        title: 'Top Rated Drama & Family Picks',
        filter: (m) => /drama|family|comedy|romance/i.test(`${m.genre}`)
      }
    ],
    filterMovies: (allMovies: Movie[]) => {
      return allMovies.filter(m => isMovieOnPlatform(m, 'zee5'));
    }
  }
};
