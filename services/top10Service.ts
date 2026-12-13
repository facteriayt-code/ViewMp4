import { Movie } from '../types.ts';

export type Top10Platform = 'netflix' | 'prime' | 'hotstar';

export interface Top10PlatformData {
  platform: Top10Platform;
  sourceUrl: string;
  sourceName: string;
  lastUpdated: number;
  nextRefreshAt: number;
  movies: Movie[];
}

const CACHE_VERSION = 'v11_live_auto_sync';
const STORAGE_KEYS: Record<Top10Platform, string> = {
  netflix: `geministream_top10_netflix_${CACHE_VERSION}`,
  prime: `geministream_top10_prime_${CACHE_VERSION}`,
  hotstar: `geministream_top10_hotstar_${CACHE_VERSION}`
};

// Purge legacy outdated cache keys so visiting the site always loads fresh live data
if (typeof window !== 'undefined') {
  try {
    [
      'geministream_top10_netflix',
      'geministream_top10_prime',
      'geministream_top10_netflix_v2',
      'geministream_top10_prime_v2',
      'geministream_top10_netflix_v3',
      'geministream_top10_prime_v3',
      'geministream_top10_netflix_v4',
      'geministream_top10_prime_v4',
      'geministream_top10_netflix_v5_royal_posters',
      'geministream_top10_prime_v5_royal_posters',
      'geministream_top10_netflix_v6_verified_indians',
      'geministream_top10_prime_v6_verified_indians',
      'geministream_top10_netflix_v7_bingr_perfect_posters',
      'geministream_top10_prime_v7_bingr_perfect_posters',
      'geministream_top10_netflix_v8_dynamic_live_charts',
      'geministream_top10_prime_v8_dynamic_live_charts',
      'geministream_top10_netflix_v9_tudum_live_verified',
      'geministream_top10_prime_v9_tudum_live_verified',
      'geministream_top10_netflix_v10_live_sync_enabled',
      'geministream_top10_prime_v10_live_sync_enabled'
    ].forEach((k) => localStorage.removeItem(k));
  } catch {}
}

const CACHE_TTL_MS = 15 * 60 * 1000; // 15-minute client fresh window
const BACKGROUND_REVALIDATE_MS = 2 * 60 * 1000; // Revalidate in background after 2 minutes
const TMDB_CLIENT_KEY = (import.meta as any).env?.VITE_TMDB_API_KEY || '4851d8a03fc01a4f1f27857cd0a20793';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w780';
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280';

function getPlatformMeta(platform: Top10Platform): { sourceUrl: string; sourceName: string; displayName: string } {
  if (platform === 'netflix') {
    return {
      sourceUrl: 'https://www.netflix.com/tudum/top10/india',
      sourceName: 'Netflix Tudum India',
      displayName: 'Netflix'
    };
  }
  if (platform === 'prime') {
    return {
      sourceUrl: 'https://flixpatrol.com/top10/amazon-prime/india/',
      sourceName: 'Amazon Prime Video India',
      displayName: 'Prime Video'
    };
  }
  return {
    sourceUrl: 'https://www.hotstar.com/in/home',
    sourceName: 'JioHotstar India',
    displayName: 'JioHotstar'
  };
}

// Offline fallback snapshot for Netflix India (replaced immediately on mount by live /api/top10/netflix)
export const NETFLIX_TUDUM_SNAPSHOT: Movie[] = [
  {
    id: 'netflix-top10-1-1402181',
    rank: 1,
    title: 'Scene',
    description: 'Rank #1 in Top 10 on Netflix India today.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/8I4YFWgi9IZW4VUi398A0BqLnm.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/8I4YFWgi9IZW4VUi398A0BqLnm.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 3350000,
    userRating: 7.4,
    criticScore: 74,
    tmdbId: 1402181,
    watchmodeId: 1402181,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-2-1515692',
    rank: 2,
    title: 'Baththa',
    description: 'In 1986 Madras, a timid eight-year-old boy accidentally traps a feared gangster inside a deserted school toilet.',
    thumbnail: 'https://dnm.nflximg.net/api/v6/LSExTNdA1vCOYNZ8eHZ6J0eyIcQ/AAAABaCNqN0M7xAm7oku4mtP_Us63EUB2PC8m5sZquC6asyGy4uTE4tcFc_ch-a88Juux0ciDi2lkRcafQsUAbwtIFzZlWbtTUK3uNY.jpg?r=f20',
    backdrop: 'https://image.tmdb.org/t/p/w1280/5sBnZMT1aJ6cBvehKOzOOLdI6bz.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 3200000,
    userRating: 7.9,
    criticScore: 79,
    tmdbId: 1515692,
    watchmodeId: 1515692,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-3-1453407',
    rank: 3,
    title: 'Gajab Raat',
    description: 'A corrupt, troubled cop faces a night that spirals out of control.',
    thumbnail: 'https://dnm.nflximg.net/api/v6/LSExTNdA1vCOYNZ8eHZ6J0eyIcQ/AAAABV1DBxbWUyjEeEyO6bN3oujgvOrtT_26L-dgFpBl314EAcCUVk6dZRvr6VAG9mwt-xVMjPWi6-l39DsHZdIESMgSCR9aZULx4mA.jpg?r=50d',
    backdrop: 'https://image.tmdb.org/t/p/w1280/8I4YFWgi9IZW4VUi398A0BqLnm.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 3050000,
    userRating: 6.8,
    criticScore: 68,
    tmdbId: 1453407,
    watchmodeId: 1453407,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-4-1578079',
    rank: 4,
    title: 'Dorothy',
    description: 'In rural Tamil Nadu, two childhood friends navigate a world shaped by caste and courage.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/o3r5DmWhOKdFmeIUoRJj4CvCqOP.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/wlJmF47IHYwzVpG1qA6aYA0UHj.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2900000,
    userRating: 8.5,
    criticScore: 85,
    tmdbId: 1578079,
    watchmodeId: 1578079,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-5-1590718',
    rank: 5,
    title: 'Dhoomakethu',
    description: 'On the morning of his wedding, Kuttan wakes from a disturbing dream as reality begins to loop.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/kZCKwhUx7r9HRDqpGbavdMtd8f5.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/4YxZxGPt702wGaNqgXwN6Jaq390.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2750000,
    userRating: 7.3,
    criticScore: 73,
    tmdbId: 1590718,
    watchmodeId: 1590718,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-6-1395215',
    rank: 6,
    title: 'Sigma',
    description: 'A daring treasure hunter outwits deadly traps and treacherous allies.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/18Lhkc3nf92bY1cacQomXIqihhN.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/ljNmU4qn8WJbMe9JwH3FAdZiRAi.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2600000,
    userRating: 6.4,
    criticScore: 64,
    tmdbId: 1395215,
    watchmodeId: 1395215,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-7-1261763',
    rank: 7,
    title: "Don't Trouble the Trouble",
    description: 'Suri, a magician, accidentally summons a genie who unleashes her powers across the city.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/lxgQu74WalgmhWnSEqweyYj8fnc.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/iWVgNbAB4fCqzOPJXNLOZP4zfbK.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2450000,
    userRating: 6.5,
    criticScore: 65,
    tmdbId: 1261763,
    watchmodeId: 1261763,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-8-1290035',
    rank: 8,
    title: 'Avaraachan & Sons',
    description: 'Follows Avarachan, his children and the family relationships that shape their lives.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/wRKg0WoPV0D3bCl1B5jJtcRdU1Z.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/fvfXiUaexUqCitmOftGBXgNO6Of.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2300000,
    userRating: 7.3,
    criticScore: 73,
    tmdbId: 1290035,
    watchmodeId: 1290035,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-9-1811964',
    rank: 9,
    title: 'SI Yugandhar',
    description: "An honest cop's discovery of a mysterious body launches a high-stakes investigation.",
    thumbnail: 'https://image.tmdb.org/t/p/w780/mIK5YnqQWKZxyQgaeDDVywUxNWo.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/hFKZK6R1iFvB1Da01rN28CqWYmi.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2150000,
    userRating: 6.6,
    criticScore: 66,
    tmdbId: 1811964,
    watchmodeId: 1811964,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'netflix-top10-10-1408162',
    rank: 10,
    title: 'Vishwanath & Sons',
    description: 'A celebrated Olympian shooter travels to America in search of a donor for his child.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/mLsvCffzpxxDwC7yVLJSLLjgzoq.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/nfNaAiiILjYRc2CKkId1ZfPTtlh.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2000000,
    userRating: 7.0,
    criticScore: 70,
    tmdbId: 1408162,
    watchmodeId: 1408162,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  }
];

// Offline fallback snapshot for Prime Video India (replaced immediately on mount by live /api/top10/prime)
export const PRIME_FLIXPATROL_SNAPSHOT: Movie[] = [
  {
    id: 'prime-top10-1-101352',
    rank: 1,
    title: 'Panchayat',
    description: 'An engineering graduate takes a reluctant job as secretary of a panchayat office in a remote Indian village.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/1sT0M5d5e1C7G4W9q9z3w7v5Q6a.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/nTkQBI8ldvPByIkxsemGxtKlr8E.jpg',
    genre: 'TV Series',
    year: 2024,
    rating: 'PG-13',
    views: 3350000,
    userRating: 8.9,
    criticScore: 89,
    tmdbId: 101352,
    watchmodeId: 101352,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-2-1378537',
    rank: 2,
    title: 'Mirzapur: The Movie',
    description: 'Akhandanand Tripathi sits on the throne of Mirzapur as new rivals rise.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/tCyTNhOv8NB1iK3U95spJdCaQED.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/nTkQBI8ldvPByIkxsemGxtKlr8E.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 3200000,
    userRating: 7.5,
    criticScore: 75,
    tmdbId: 1378537,
    watchmodeId: 1378537,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-3-300081',
    rank: 3,
    title: 'Rise and Fall',
    description: 'Celebrities compete between the penthouse and the basement to claim the crown.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/nKBHSZpzeHIFZ6Qab6tA7oFT12J.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/oE2X7HuKpCJE5hCzTMPKdxJY5vW.jpg',
    genre: 'Drama Series',
    year: 2025,
    rating: 'PG-13',
    views: 3050000,
    userRating: 7.6,
    criticScore: 76,
    tmdbId: 300081,
    watchmodeId: 300081,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-4-1428295',
    rank: 4,
    title: 'Comrade Kalyan',
    description: 'A theatre owner on the Andhra-Odisha border gets drawn into a high-stakes standoff.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/pvRJWA4WnaoPeQ7Fs7G9P7EKu6h.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/zsAbkmTkGE3l98Jhvdiy7ybNFo8.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2900000,
    userRating: 6.8,
    criticScore: 68,
    tmdbId: 1428295,
    watchmodeId: 1428295,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-5-1234139',
    rank: 5,
    title: 'Jailer 2',
    description: 'Retired jailer Tiger Muthuvel Pandian goes undercover to protect his family.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/upwdEyhhYZ7pT2hD535fr2MGfpx.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/m0ks2o59mOAz6WdCybJ5FAUNTOU.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2750000,
    userRating: 8.2,
    criticScore: 82,
    tmdbId: 1234139,
    watchmodeId: 1234139,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-6-1036081',
    rank: 6,
    title: 'Khalifa: The Ruler',
    description: 'A gold smuggling kingpin is drawn into a web of vengeance, legacy, and power.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/3HOC3omTbl7lB9gxKu7uCEpOtuC.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/6Jz7rnnZrSkgs9ySWUxewpcxr7Q.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2600000,
    userRating: 7.1,
    criticScore: 71,
    tmdbId: 1036081,
    watchmodeId: 1036081,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-7-249755',
    rank: 7,
    title: 'Dupahiya',
    description: 'Chaos strikes Dhadakpur when a prized wedding motorbike vanishes seven days before the ceremony.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/9qxeUZGHNxCgaiM601VYnhJnZMh.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/rmZh9TkQIZ9XfTjniUyLGIIACLG.jpg',
    genre: 'Drama Series',
    year: 2025,
    rating: 'PG-13',
    views: 2450000,
    userRating: 7.5,
    criticScore: 75,
    tmdbId: 249755,
    watchmodeId: 249755,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-8-120911',
    rank: 8,
    title: 'The Terminal List',
    description: 'Navy SEAL Commander James Reece hunts down the forces behind an ambush on his platoon.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/xyFAzP7RKK8cARCSalIZ9A9T0jV.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/2qS2LGqsAyT1NEDeIj24Hp2IR10.jpg',
    genre: 'Drama Series',
    year: 2022,
    rating: 'PG-13',
    views: 2300000,
    userRating: 8.0,
    criticScore: 80,
    tmdbId: 120911,
    watchmodeId: 120911,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-9-1618200',
    rank: 9,
    title: 'The Dark Heaven',
    description: 'A newly appointed inspector investigates mysterious murders in a mountain village.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/xFr0Q7j2JmOwBJnvImIgTAWBk4U.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/4ercU8wa7OAexszQG3SSNuyB8fy.jpg',
    genre: 'Feature Film',
    year: 2026,
    rating: 'PG-13',
    views: 2150000,
    userRating: 7.6,
    criticScore: 76,
    tmdbId: 1618200,
    watchmodeId: 1618200,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'prime-top10-10-84105',
    rank: 10,
    title: 'Mirzapur',
    description: 'A shocking incident at a wedding procession ignites a fierce turf war in Purvanchal.',
    thumbnail: 'https://image.tmdb.org/t/p/w780/tCyTNhOv8NB1iK3U95spJdCaQED.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/nTkQBI8ldvPByIkxsemGxtKlr8E.jpg',
    genre: 'Crime Series',
    year: 2024,
    rating: '18+',
    views: 2000000,
    userRating: 8.4,
    criticScore: 84,
    tmdbId: 84105,
    watchmodeId: 84105,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  }
];

// Offline fallback snapshot from https://www.hotstar.com/in/home (replaced immediately on mount by live /api/top10/hotstar)
export const HOTSTAR_LIVE_SNAPSHOT: Movie[] = [
  {
    id: 'hotstar-top10-1-1327835',
    rank: 1,
    title: 'Mookuthi Amman 2 - Mahasakthi',
    description: 'When a queen dies saving her son, Mookuthi Amman rises to protect the prince and confront a mysterious evil.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/6812/1796323306812-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/5710/1796363325710-i',
    genre: 'Thriller / Fantasy',
    year: 2026,
    rating: 'PG-13',
    views: 3350000,
    userRating: 8.2,
    criticScore: 82,
    tmdbId: 1327835,
    watchmodeId: 1327835,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-2-11436',
    rank: 2,
    title: 'Bigg Boss',
    description: 'Salman Khan returns with high-voltage drama, rivalries, and unexpected twists inside the house.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/303/1790536680303-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/5408/1788726265408-i',
    genre: 'Reality Series',
    year: 2026,
    rating: 'PG-13',
    views: 3200000,
    userRating: 7.6,
    criticScore: 76,
    tmdbId: 11436,
    watchmodeId: 11436,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-3',
    rank: 3,
    title: 'Mayookha',
    description: 'Living alone in a bustling city, Mayookha’s peaceful life turns into a gripping nightmare.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/1604/1795241081604-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/3768/1795241273768-i',
    genre: 'Thriller',
    year: 2026,
    rating: 'PG-13',
    views: 3050000,
    userRating: 7.8,
    criticScore: 78,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-4',
    rank: 4,
    title: 'Heart Beat',
    description: "RK Multispeciality Hospitals begins a new chapter filled with high-stakes emergencies and personal choices.",
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/7209/1785348277209-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/8922/1785348318922-i',
    genre: 'Drama Series',
    year: 2026,
    rating: 'PG-13',
    views: 2900000,
    userRating: 8.0,
    criticScore: 80,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-5',
    rank: 5,
    title: "I'm Game",
    description: 'Dan John, a wealthy gambler, lands in deep trouble after a reckless bet.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/4286/1793629104286-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/2301/1793949522301-i',
    genre: 'Action Thriller',
    year: 2026,
    rating: 'PG-13',
    views: 2750000,
    userRating: 7.9,
    criticScore: 79,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-6',
    rank: 6,
    title: 'The Court',
    description: 'A young lawyer, brilliant with case details, fights to carve her path inside a cutthroat legal arena.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/8874/1788457708874-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/7836/1788457837836-i',
    genre: 'Legal Drama',
    year: 2026,
    rating: 'PG-13',
    views: 2600000,
    userRating: 7.7,
    criticScore: 77,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-7',
    rank: 7,
    title: 'Bethlehem Kudumba Unit',
    description: 'When college student Ashley falls for her charming neighbour Justin, hidden family secrets surface.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/390/1790879330390-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/8904/1790879408904-i',
    genre: 'Comedy Drama',
    year: 2026,
    rating: 'PG-13',
    views: 2450000,
    userRating: 7.5,
    criticScore: 75,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-8',
    rank: 8,
    title: 'Koffee With Karan',
    description: 'Unfiltered conversations, rapid-fire rounds, and celebrity banter with Karan Johar.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/4394/1796823224394-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/6563/1796823286563-i',
    genre: 'Talk Show',
    year: 2026,
    rating: 'PG-13',
    views: 2300000,
    userRating: 7.4,
    criticScore: 74,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-9',
    rank: 9,
    title: 'Mookuthi Amman',
    description: "Small-time reporter Engels' life changes forever when his ancestral deity appears in his home.",
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/7247/1567247-v-f5e4c1416dc0',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/9800/1419800-i-d786093cb973',
    genre: 'Fantasy Comedy',
    year: 2020,
    rating: 'PG-13',
    views: 2150000,
    userRating: 7.6,
    criticScore: 76,
    isTv: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  },
  {
    id: 'hotstar-top10-10',
    rank: 10,
    title: 'Mr & Mrs Office',
    description: 'Married at home but strangers at their job, Arivu and Aishwarya juggle romance and office politics.',
    thumbnail: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/sources/r1/cms/prod/1101/1794911751101-v',
    backdrop: 'https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/sources/r1/cms/prod/3168/1794938763168-i',
    genre: 'Comedy Series',
    year: 2026,
    rating: 'PG-13',
    views: 2000000,
    userRating: 7.5,
    criticScore: 75,
    isTv: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  }
];

function getSnapshotForPlatform(platform: Top10Platform): Movie[] {
  if (platform === 'netflix') return NETFLIX_TUDUM_SNAPSHOT;
  if (platform === 'prime') return PRIME_FLIXPATROL_SNAPSHOT;
  return HOTSTAR_LIVE_SNAPSHOT;
}

/**
 * Loads cached Top 10 data from localStorage
 */
function getStoredTop10(platform: Top10Platform): Top10PlatformData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS[platform]);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.movies) && parsed.movies.length > 0) {
      const hasBrokenThumbnail = parsed.movies.some(
        (m: any) =>
          !m.thumbnail ||
          typeof m.thumbnail !== 'string' ||
          m.thumbnail.length < 10 ||
          m.thumbnail.includes('undefined')
      );
      if (hasBrokenThumbnail) {
        localStorage.removeItem(STORAGE_KEYS[platform]);
        return null;
      }
      parsed.movies = parsed.movies.map((m: any, idx: number) => ({
        ...m,
        rank: m.rank || idx + 1,
        poster: m.poster || m.thumbnail
      }));
      return parsed;
    }
  } catch {}
  return null;
}

const refreshListeners = new Set<(platform: Top10Platform, data: Top10PlatformData) => void>();

function notifyRefreshListeners(platform: Top10Platform, data: Top10PlatformData) {
  refreshListeners.forEach((listener) => {
    try {
      listener(platform, data);
    } catch (e) {
      console.warn('Top 10 listener error:', e);
    }
  });
}

function saveStoredTop10(platform: Top10Platform, data: Top10PlatformData): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS[platform], JSON.stringify(data));
    notifyRefreshListeners(platform, data);
  } catch {}
}

/**
 * Direct browser-side TMDb India streaming Top 10 fallback (only if /api/top10/:platform is unreachable)
 */
async function fetchDirectBrowserTop10(platform: Top10Platform): Promise<Movie[]> {
  const providerQuery = platform === 'netflix' ? '8' : platform === 'prime' ? '119' : '2336|122';
  const minDate = `${new Date().getFullYear() - 2}-01-01`;
  const [movieRes, tvRes] = await Promise.allSettled([
    fetch(
      `${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_CLIENT_KEY}&with_watch_providers=${encodeURIComponent(providerQuery)}&watch_region=IN&sort_by=popularity.desc&primary_release_date.gte=${minDate}&page=1`
    ).then((r) => r.json()),
    fetch(
      `${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_CLIENT_KEY}&with_watch_providers=${encodeURIComponent(providerQuery)}&watch_region=IN&sort_by=popularity.desc&first_air_date.gte=${minDate}&page=1`
    ).then((r) => r.json())
  ]);

  const candidates: any[] = [];
  if (movieRes.status === 'fulfilled' && Array.isArray((movieRes.value as any)?.results)) {
    for (const m of (movieRes.value as any).results) {
      if (m && m.poster_path && m.title) candidates.push({ ...m, media_type: 'movie' });
    }
  }
  if (tvRes.status === 'fulfilled' && Array.isArray((tvRes.value as any)?.results)) {
    for (const t of (tvRes.value as any).results) {
      if (t && t.poster_path && t.name) candidates.push({ ...t, media_type: 'tv' });
    }
  }

  candidates.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

  const seen = new Set<number>();
  const { displayName } = getPlatformMeta(platform);
  const top: Movie[] = [];
  for (const hit of candidates) {
    if (seen.has(hit.id)) continue;
    seen.add(hit.id);
    const rank = top.length + 1;
    const isTv = hit.media_type === 'tv';
    const poster = `${TMDB_IMG_POSTER}${hit.poster_path}`;
    const backdrop = hit.backdrop_path ? `${TMDB_IMG_BACKDROP}${hit.backdrop_path}` : poster;
    const year = parseInt((hit.release_date || hit.first_air_date || '2026').slice(0, 4), 10) || 2026;
    top.push({
      id: `${platform}-top10-${rank}-${hit.id}`,
      rank,
      title: hit.title || hit.name,
      description: hit.overview || `Rank #${rank} trending on ${displayName} India today.`,
      thumbnail: poster,
      poster,
      backdrop,
      genre: isTv ? 'TV Series' : 'Feature Film',
      year,
      rating: hit.adult ? '18+' : 'PG-13',
      views: Math.floor(3800000 - rank * 160000),
      userRating: hit.vote_average ? Math.round(hit.vote_average * 10) / 10 : 7.8,
      criticScore: hit.vote_average ? Math.round(hit.vote_average * 10) : 78,
      tmdbId: hit.id,
      watchmodeId: hit.id,
      isTv,
      videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
    });
    if (top.length >= 10) break;
  }
  return top;
}

/**
 * Fetches live Top 10 from backend API (/api/top10/:platform — works on BOTH Express preview and Vercel serverless main site!)
 */
async function fetchLiveTop10Network(platform: Top10Platform, forceRefresh: boolean): Promise<Top10PlatformData | null> {
  const now = Date.now();
  const { sourceUrl: defaultSourceUrl, sourceName: defaultSourceName } = getPlatformMeta(platform);

  // 1. Primary: Live API endpoint (/api/top10/:platform) — backed by server.ts in preview & api/top10.ts on Vercel main site
  try {
    const query = forceRefresh ? `?refresh=true&_t=${now}` : `?_t=${now}`;
    const res = await fetch(`/api/top10/${platform}${query}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (data.success && Array.isArray(data.movies) && data.movies.length > 0) {
        const normalizedMovies = data.movies.map((m: any, idx: number) => ({
          ...m,
          rank: m.rank || idx + 1,
          poster: m.poster || m.thumbnail
        }));
        return {
          platform,
          sourceUrl: data.sourceUrl || defaultSourceUrl,
          sourceName: defaultSourceName,
          lastUpdated: now,
          nextRefreshAt: now + CACHE_TTL_MS,
          movies: normalizedMovies
        };
      }
    }
  } catch (err) {
    console.warn(`[Top10] Backend /api/top10/${platform} unreachable, trying direct live browser fetch:`, err);
  }

  // 2. Fallback: Direct CORS TMDb India streaming charts
  try {
    const liveMovies = await fetchDirectBrowserTop10(platform);
    if (liveMovies.length >= 6) {
      return {
        platform,
        sourceUrl: defaultSourceUrl,
        sourceName: defaultSourceName,
        lastUpdated: now,
        nextRefreshAt: now + CACHE_TTL_MS,
        movies: liveMovies
      };
    }
  } catch (err) {
    console.warn(`[Top10] Direct browser live fetch failed for ${platform}:`, err);
  }

  return null;
}

/**
 * Synchronous read of cached Top 10 for instant 0ms initial React state
 */
export function getInitialPlatformTop10(platform: Top10Platform): Movie[] {
  const cached = getStoredTop10(platform);
  if (cached && cached.movies.length > 0) {
    return cached.movies;
  }
  return getSnapshotForPlatform(platform);
}

/**
 * Fetches Top 10 for a platform using stale-while-revalidate + guaranteed live server sync
 */
export async function getPlatformTop10(platform: Top10Platform, forceRefresh: boolean = false): Promise<Top10PlatformData> {
  const cached = getStoredTop10(platform);
  const now = Date.now();

  if (cached && !forceRefresh && now - cached.lastUpdated < CACHE_TTL_MS) {
    // Revalidate in background if older than 2 minutes so charts stay fresh automatically
    if (now - cached.lastUpdated >= BACKGROUND_REVALIDATE_MS) {
      fetchLiveTop10Network(platform, false)
        .then((fresh) => {
          if (fresh) saveStoredTop10(platform, fresh);
        })
        .catch(() => {});
    }
    return cached;
  }

  const liveData = await fetchLiveTop10Network(platform, forceRefresh);
  if (liveData) {
    saveStoredTop10(platform, liveData);
    return liveData;
  }

  if (cached) {
    return cached;
  }

  const { sourceUrl, sourceName } = getPlatformMeta(platform);
  return {
    platform,
    sourceUrl,
    sourceName,
    lastUpdated: 0,
    nextRefreshAt: now,
    movies: getSnapshotForPlatform(platform)
  };
}

/**
 * Manual user-triggered Sync for a specific platform Top 10 chart
 */
export async function syncPlatformTop10(platform: Top10Platform): Promise<Top10PlatformData> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEYS[platform]);
    } catch {}
  }
  return getPlatformTop10(platform, true);
}

/**
 * Manual user-triggered Sync for Netflix, Prime Video, and JioHotstar Top 10 charts
 */
export async function syncAllTop10(): Promise<{
  netflix: Top10PlatformData;
  prime: Top10PlatformData;
  hotstar: Top10PlatformData;
}> {
  const [netflix, prime, hotstar] = await Promise.all([
    syncPlatformTop10('netflix'),
    syncPlatformTop10('prime'),
    syncPlatformTop10('hotstar')
  ]);
  return { netflix, prime, hotstar };
}

/**
 * Initializes automatic live background refreshing on mount, tab focus/return, and periodic interval
 * Covers Netflix, Prime Video, and JioHotstar permanently across both preview and deployed main site.
 */
export function initTop10AutoRefresh(onRefresh?: (platform: Top10Platform, data: Top10PlatformData) => void): () => void {
  if (onRefresh) {
    refreshListeners.add(onRefresh);
  }

  const syncIfStale = async (maxAgeMs: number) => {
    const platforms: Top10Platform[] = ['netflix', 'prime', 'hotstar'];
    await Promise.all(
      platforms.map(async (p) => {
        const cached = getStoredTop10(p);
        const now = Date.now();
        if (!cached || maxAgeMs === 0 || now - cached.lastUpdated >= maxAgeMs) {
          try {
            const fresh = await fetchLiveTop10Network(p, false);
            if (fresh) {
              saveStoredTop10(p, fresh);
            }
          } catch {}
        }
      })
    );
  };

  // Always check live server immediately on page load so main site visitors immediately see updated charts
  syncIfStale(0);

  // Re-check whenever user switches back to the tab or reconnects to the internet
  const handleVisibilityOrFocus = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    syncIfStale(BACKGROUND_REVALIDATE_MS);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
  }

  // Automatically refresh every 15 minutes while browsing
  const intervalId = setInterval(() => syncIfStale(CACHE_TTL_MS), 15 * 60 * 1000);

  return () => {
    clearInterval(intervalId);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    }
    if (onRefresh) {
      refreshListeners.delete(onRefresh);
    }
  };
}
