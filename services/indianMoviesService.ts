import { Movie } from '../types.ts';

const INDIAN_CACHE_KEY = 'geministream_indian_blockbusters_v1';
const INDIAN_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

// Curated Indian Cinema: Pan-India Blockbusters, Big-Scale Epics & Critically Acclaimed Masterpieces
export const RAMAYANA_FEATURED: Movie = {
  id: 'ramayana-2026',
  title: 'Ramayana',
  description:
    "An ancient epic follows a young prince and princess whose marriage and subsequent exile mark the beginning of a legendary journey. Directed by Nitesh Tiwari and produced by Namit Malhotra.",
  thumbnail: '/assets/ramayana-poster.jpg',
  poster: '/assets/ramayana-poster.jpg',
  backdrop: '/assets/ramayana-poster.jpg',
  genre: 'Mythology / Action',
  year: 2026,
  rating: 'Extended Version',
  views: 18500000,
  userRating: 7.4,
  criticScore: 74,
  tmdbId: 656908,
  watchmodeId: 656908,
  imdbId: 'tt27988879',
  isTv: false,
  isUserUploaded: false,
};

export const CURATED_INDIAN_BLOCKBUSTERS: Movie[] = [
  RAMAYANA_FEATURED,
  {
    "id": "tmdb_579974",
    "title": "RRR",
    "description": "A fictional history of two legendary revolutionaries' journey away from home before they began fighting for their country in the 1920s.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/wE0I6efAW4cDDmZQWtwZMOW44EJ.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/i0Y0wP8H6SRgjr6QmuwbtQbS24D.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / History",
    "year": 2022,
    "rating": "PG-13",
    "views": 3996144,
    "userRating": 7.7,
    "criticScore": 77,
    "tmdbId": 579974,
    "watchmodeId": 579974,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_350312",
    "title": "Bāhubali 2: The Conclusion",
    "description": "When Mahendra, the son of Bāhubali, learns about his heritage, he begins to look for answers. His story is juxtaposed with past events that unfolded in the Mahishmati Kingdom.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/21sC2assImQIYCEDA84Qh9d1RsK.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/whNjsTOUVg2lZLCKgGhnACnmV8E.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Adventure",
    "year": 2017,
    "rating": "PG-13",
    "views": 3596211,
    "userRating": 7.5,
    "criticScore": 75,
    "tmdbId": 350312,
    "watchmodeId": 350312,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_587412",
    "title": "K.G.F: Chapter 2",
    "description": "The blood-soaked land of Kolar Gold Fields (KGF) has a new overlord now - Rocky, whose name strikes fear in the heart of his foes. His allies look up to Rocky as their Savior, the government sees him as a threat to law and order; enemies are clamoring for revenge and conspiring for his downfall. Bloodier battles and darker days await as Rocky continues on his quest for unchallenged supremacy.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/khNVygolU0TxLIDWff5tQlAhZ23.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/nsV5Mfi9FAV4w8eDsdr7uqVswOk.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Thriller",
    "year": 2022,
    "rating": "PG-13",
    "views": 3350153,
    "userRating": 7.4,
    "criticScore": 74,
    "tmdbId": 587412,
    "watchmodeId": 587412,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_801688",
    "title": "Kalki 2898-AD",
    "description": "In the year 2898 AD, around 6000 years after Kurukshetra war, Ashwatthama gears up for his final battle of redemption at the sign of hope in a dystopian world and Bhairava, a wisecracking and self-interested bounty hunter, tired of the perilous life becomes the hurdle in the process.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/rstcAnBeCkxNQjNp3YXrF6IP1tW.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/seAIZLEq2Il2psjMUREDbSdRmbu.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Drama / Action",
    "year": 2024,
    "rating": "PG-13",
    "views": 15147573,
    "userRating": 6.4,
    "criticScore": 64,
    "tmdbId": 801688,
    "watchmodeId": 801688,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_857598",
    "title": "Pushpa 2 - The Rule",
    "description": "As his smuggling empire grows, a brazen Pushpa longs for power and respect on his vengeful journey, while facing old rivals and new.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/1T21FblunT0y8fz7YaW8JMYgUKm.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/7jGItf7idJsBm9QTNoTNTU3KiGe.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Drama / Action",
    "year": 2024,
    "rating": "PG-13",
    "views": 3304093,
    "userRating": 6.2,
    "criticScore": 62,
    "tmdbId": 857598,
    "watchmodeId": 857598,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_872906",
    "title": "Jawan",
    "description": "An emotional journey of a prison warden, driven by a personal vendetta while keeping up to a promise made years ago, recruits inmates to commit outrageous crimes that shed light on corruption and injustice, in an attempt to get even with his past,  and that leads him to an unexpected reunion.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/jFt1gS4BGHlK8xt76Y81Alp4dbt.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/5LtSjMNw6j3LkG29Oa4O0iY5U8.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Thriller",
    "year": 2023,
    "rating": "PG-13",
    "views": 3392506,
    "userRating": 7,
    "criticScore": 70,
    "tmdbId": 872906,
    "watchmodeId": 872906,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_1196943",
    "title": "Chhaava",
    "description": "Shivaji's death sparks the Maratha-Mughal conflict. His son Sambhaji leads resistance against Aurangzeb's forces. Amid battles and intrigue, both sides face challenges in a struggle for power.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/ubRsrzb6NRW8YhVTJ6jG1kpNvCi.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/s37s21YPqS7txyB0x0TRel24vgi.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "History / Action",
    "year": 2025,
    "rating": "PG-13",
    "views": 3259013,
    "userRating": 6.9,
    "criticScore": 69,
    "tmdbId": 1196943,
    "watchmodeId": 1196943,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_360814",
    "title": "Dangal",
    "description": "Dangal is an extraordinary true story based on the life of Mahavir Singh and his two daughters, Geeta and Babita Phogat. The film traces the inspirational journey of a father who trains his daughters to become world class wrestlers.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/cJRPOLEexI7qp2DKtFfCh7YaaUG.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/l0fNAHLOFReQJsxCOmGWvJDnimn.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Drama / Family",
    "year": 2016,
    "rating": "PG-13",
    "views": 3747901,
    "userRating": 7.9,
    "criticScore": 79,
    "tmdbId": 360814,
    "watchmodeId": 360814,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_20453",
    "title": "3 Idiots",
    "description": "Rascal. Joker. Dreamer. Genius... You've never met a college student quite like \"Rancho.\" From the moment he arrives at India's most prestigious university, Rancho's outlandish schemes turn the campus upside down—along with the lives of his two newfound best friends. Together, they make life miserable for \"Virus,\" the school’s uptight and heartless dean. But when Rancho catches the eye of the dean's daughter, Virus sets his sights on flunking out the \"3 idiots\" once and for all.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/66A9MqXOyVFCssoloscw79z8Tew.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/u7kuUaySqXBVAtqEl9vkTkAzHV9.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Drama / Comedy",
    "year": 2009,
    "rating": "PG-13",
    "views": 4375645,
    "userRating": 8,
    "criticScore": 80,
    "tmdbId": 20453,
    "watchmodeId": 20453,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_1163258",
    "title": "12th Fail",
    "description": "Based on the true story of IPS officer Manoj Kumar Sharma, 12th Fail sheds limelight on fearlessly embracing the idea of restarting the academic journey despite the setbacks and challenges and reclaiming one's destiny at a place where millions of students attempt the world's toughest competitive exam: UPSC.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/eebUPRI4Z5e1Z7Hev4JZAwMIFkX.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/6RV2o8PBCEyw9ylOWViV1CtULIF.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Drama",
    "year": 2023,
    "rating": "PG-13",
    "views": 3379965,
    "userRating": 8,
    "criticScore": 80,
    "tmdbId": 1163258,
    "watchmodeId": 1163258,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_858485",
    "title": "Kantara",
    "description": "Shiva, a tribal vagabond lives with his mother in hamlet, stays away from the traditional Daivaradhane and Bhoota Kola legacy due to an unforgettable childhood incident. He is happy loafing around with his friends and doing petty jobs for his landlord. When Forest officer Murali enters the scene, it gives a fresh dimension to the man-vs-nature fight. Can Shiva save the forest from Murali? Or is Murali just a dummy bait cast by bigger fish?",
    "thumbnail": "https://image.tmdb.org/t/p/w780/jIsKmkxMzdCZ0Ux1GVSnu8m6Na6.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/kXElm7wt2kAXEVwJqW4cFhP43nW.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Adventure",
    "year": 2022,
    "rating": "PG-13",
    "views": 3310082,
    "userRating": 7.2,
    "criticScore": 72,
    "tmdbId": 858485,
    "watchmodeId": 858485,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_256040",
    "title": "Bāhubali: The Beginning",
    "description": "The young Shivudu is left as a foundling in a small village by his mother. By the time he’s grown up, it has become apparent that he possesses exceptional gifts. He meets the beautiful warrior princess Avanthika and learns that her queen has been held captive for the last 25 years. Shividu sets off to rescue her, discovering his own origins in the process.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/9BAjt8nSSms62uOVYn1t3C3dVto.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/e9ZEuHGHZ06AToHlfN1L7nejJ7W.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Drama",
    "year": 2015,
    "rating": "PG-13",
    "views": 3630525,
    "userRating": 7.6,
    "criticScore": 76,
    "tmdbId": 256040,
    "watchmodeId": 256040,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_743563",
    "title": "Vikram",
    "description": "Amar is assigned to investigate a case of serial killings. When Amar investigates the case, he realizes it is not what it seems to be and following down this path will lead to nothing but war between everyone involved.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/774UV1aCURb4s4JfEFg3IEMu5Zj.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/dkIX4dSMuVqjfrPGunBJUR7K3LQ.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Crime",
    "year": 2022,
    "rating": "PG-13",
    "views": 3315799,
    "userRating": 7.6,
    "criticScore": 76,
    "tmdbId": 743563,
    "watchmodeId": 743563,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_864692",
    "title": "Pathaan",
    "description": "A soldier caught by enemies and presumed dead comes back to complete his mission, accompanied by old companions and foes.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/arf00BkwvXo0CFKbaD9OpqdE4Nu.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/o0nLkPesXPugGw0rB15hDhZd1DX.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Adventure",
    "year": 2023,
    "rating": "PG-13",
    "views": 3352896,
    "userRating": 6.3,
    "criticScore": 63,
    "tmdbId": 864692,
    "watchmodeId": 864692,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_781732",
    "title": "Animal",
    "description": "The hardened son of a powerful industrialist returns home after years abroad and vows to take bloody revenge on those threatening his father's life.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/hr9rjR3J0xBBKmlJ4n3gHId9ccx.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/lprsAHkwMxk2iC6VZxNmV0H7g1t.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Crime",
    "year": 2023,
    "rating": "PG-13",
    "views": 3353419,
    "userRating": 6.1,
    "criticScore": 61,
    "tmdbId": 781732,
    "watchmodeId": 781732,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_1112426",
    "title": "Stree 2",
    "description": "Following the events of 'Stree', the town of Chanderi is being haunted again. This time, women are mysteriously abducted by a terrifying headless entity. Once again, it's up to Vicky and friends to save their town and loved ones.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/nfnhwfUEFuSOxxf4jDdBlY6Lccw.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/fVV0A67kDjTTQ4CvUn8LoletRmI.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Horror / Comedy",
    "year": 2024,
    "rating": "PG-13",
    "views": 3264209,
    "userRating": 6.7,
    "criticScore": 67,
    "tmdbId": 1112426,
    "watchmodeId": 1112426,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_770906",
    "title": "Salaar: Part 1 - Ceasefire",
    "description": "The fate of a violently contested kingdom hangs on the fraught bond between two friends-turned-foes.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/wjyUcWRVvXaZQ4iahA3TNvrsDls.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/xtOCTmGemASooRkAxRorYODig1p.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Crime",
    "year": 2023,
    "rating": "PG-13",
    "views": 3286731,
    "userRating": 6.8,
    "criticScore": 68,
    "tmdbId": 770906,
    "watchmodeId": 770906,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_1118224",
    "title": "Maharaja",
    "description": "A barber seeks vengeance after his home is burglarized, cryptically telling police his \"Lakshmi\" has been taken, leaving them uncertain if it's a person or object, jeer at his request until they learn what they're really looking for.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/s0m4TM1XRAftQStgKpw024RvkJo.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/ot1UteJ1TL3xWuhkLRNzBULw4KJ.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Thriller",
    "year": 2024,
    "rating": "PG-13",
    "views": 3348909,
    "userRating": 7.7,
    "criticScore": 77,
    "tmdbId": 1118224,
    "watchmodeId": 1118224,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_538858",
    "title": "Tumbbad",
    "description": "India, 1918. On the outskirts of Tumbbad, a cursed village where it always rains, Vinayak, along with his mother and his brother, care of a mysterious old woman who keeps the secret of an ancestral treasure that Vinayak gets obsessed with.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/z1xOCxw780WFJC5uCTMfCkQ4Agi.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/l0YKBu3LaehIFzBNjseLjx7MbaN.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Fantasy / Horror",
    "year": 2018,
    "rating": "PG-13",
    "views": 3378326,
    "userRating": 7.6,
    "criticScore": 76,
    "tmdbId": 538858,
    "watchmodeId": 538858,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_690957",
    "title": "Pushpa: The Rise",
    "description": "As Pushpa, a labourer, rises in the world of red sandalwood smuggling, he ends up making many enemies. However, violence ensues when the police try to topple his illegal business.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/4DpNRjV7ITZ1GzCvrvCk86th0w.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/jQIcn51nsvMrpB9NFwEOb9QHhFt.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Drama",
    "year": 2021,
    "rating": "PG-13",
    "views": 3318059,
    "userRating": 6.8,
    "criticScore": 68,
    "tmdbId": 690957,
    "watchmodeId": 690957,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_564147",
    "title": "K.G.F: Chapter 1",
    "description": "A period drama set in the 1970s, KGF follows the story of a fierce rebel who rises against the brutal oppression in Kolar Gold Fields and becomes the symbol of hope to legions of downtrodden people.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/ltHlJwvxKv7d0ooCiKSAvfwV9tX.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/4i1ofsSpfTuswHXcgPtXbZrSnoe.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Thriller",
    "year": 2018,
    "rating": "PG-13",
    "views": 3371196,
    "userRating": 7.5,
    "criticScore": 75,
    "tmdbId": 564147,
    "watchmodeId": 564147,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_348892",
    "title": "Bajrangi Bhaijaan",
    "description": "A young mute girl from Pakistan loses herself in India with no way to head back. A devoted man with a magnanimous spirit undertakes the task to get her back to her motherland and unite her with her family.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/vhlliI7HZZlWfo5d6CiyfBAGLrW.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/n9QCm8uagvmXH476u5qFQsW8HkU.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Music / Drama",
    "year": 2015,
    "rating": "PG-13",
    "views": 3457912,
    "userRating": 7.8,
    "criticScore": 78,
    "tmdbId": 348892,
    "watchmodeId": 348892,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_297222",
    "title": "PK",
    "description": "A stranger in the city asks questions no one has asked before. Known only by his initials, the man's innocent questions and childlike curiosity take him on a journey of love, laughter and letting go.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/z2x2Y4tncefsIU7h82gmUM5vnBJ.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/gxfvtq5eYiClS2X7hxAAPBNrbWA.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Comedy / Drama",
    "year": 2014,
    "rating": "PG-13",
    "views": 3722048,
    "userRating": 7.7,
    "criticScore": 77,
    "tmdbId": 297222,
    "watchmodeId": 297222,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_894803",
    "title": "Sita Ramam",
    "description": "Afreen, a rebellious Pakistani student sets ablaze the car of an Indian in London. Angered Afreen returns to Pakistan to ask for money from her grandfather that she has to pay in a month's time as damages. However, she gets to know that he is no more and the only thing he has left for her is a letter-delivering task, written by Ram to Sita. As Afreen sets out to find Ram, there begins her journey of discovering the secret behind the 20-year-old letter.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/t1O94ZBzsQXJihtVkrsStRLyUDR.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/28EqsZDeEAy4VMZfrYbiyJZznKn.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "History / Romance",
    "year": 2022,
    "rating": "PG-13",
    "views": 3279903,
    "userRating": 7.8,
    "criticScore": 78,
    "tmdbId": 894803,
    "watchmodeId": 894803,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_534780",
    "title": "Andhadhun",
    "description": "A series of mysterious events changes the life of a blind pianist who now must report a crime that was actually never witnessed by him.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/dy3K6hNvwE05siGgiLJcEiwgpdO.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/73aKTjdQ46jpv3InqNVnV76Nl0K.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Crime / Mystery",
    "year": 2018,
    "rating": "PG-13",
    "views": 3479965,
    "userRating": 7.6,
    "criticScore": 76,
    "tmdbId": 534780,
    "watchmodeId": 534780,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_352173",
    "title": "Drishyam",
    "description": "When his family stares down the barrel of criminal charges, a commoner channels his street smarts and knowledge of action films to tie the long arm of the law into an investigative Gordian knot.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/gIClWRv5OSe8rl5Koi0AeUcCZ9Z.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/5jxesZtbjNtsDitSBvK1amtd7o2.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Mystery / Thriller",
    "year": 2015,
    "rating": "PG-13",
    "views": 3423973,
    "userRating": 7.6,
    "criticScore": 76,
    "tmdbId": 352173,
    "watchmodeId": 352173,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_937020",
    "title": "Jailer",
    "description": "Muthuvel Pandian, a retired, stern yet compassionate jailer lives a peaceful life with his family, but trouble knocks his door when his cop son’s tryst with an antique mafia gang goes awry and forces Muthu to step back into a dark world he had voluntarily took a break from.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/pTmMxAHqX4vsIDE6HPPxOR0Q6TN.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/ownDZBS9ecoPbWjW5V5L8jknGF.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Comedy",
    "year": 2023,
    "rating": "PG-13",
    "views": 3313560,
    "userRating": 6.6,
    "criticScore": 66,
    "tmdbId": 937020,
    "watchmodeId": 937020,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_949229",
    "title": "Leo",
    "description": "Parthiban, a cafe owner, lives with his family in Himachal Pradesh. Things take an absurd turn for him when he gets in the way of a drug cartel.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/2XUHC4lp3tDsgfFLFygNZ2x2Um9.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/vBVYYc5PgXCICNlBmS7cCvxOc3H.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Action / Crime",
    "year": 2023,
    "rating": "PG-13",
    "views": 3304402,
    "userRating": 6.8,
    "criticScore": 68,
    "tmdbId": 949229,
    "watchmodeId": 949229,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_1069945",
    "title": "Manjummel Boys",
    "description": "A carefree vacation turns into a desperate race against time when a group of lifelong friends must unite to save one of their own from a notoriously perilous, uncharted abyss deep within the Guna Caves.",
    "thumbnail": "https://image.tmdb.org/t/p/w780/bswrtewwthpsh6nABiqKevU4UBI.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/zGsHpuMN412VyzJZZnQeq4lMdjF.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Adventure / Thriller",
    "year": 2024,
    "rating": "PG-13",
    "views": 3261365,
    "userRating": 7.9,
    "criticScore": 79,
    "tmdbId": 1069945,
    "watchmodeId": 1069945,
    "isTv": false,
    "isUserUploaded": false
  },
  {
    "id": "tmdb_61202",
    "title": "Zindagi Na Milegi Dobara",
    "description": "Three friends who were inseparable in childhood decide to go on a three-week-long bachelor road trip to Spain, in order to re-establish their bond and explore thrilling adventures, before one of them gets married. What will they learn of themselves and each other during the adventure?",
    "thumbnail": "https://image.tmdb.org/t/p/w780/hKO9O715wYxjkQSEv47giCYcyO8.jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/z4k7b66jAHP8sQbEahxss6Ct8BW.jpg",
    "videoUrl": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "genre": "Drama / Comedy",
    "year": 2011,
    "rating": "PG-13",
    "views": 3402803,
    "userRating": 7.6,
    "criticScore": 76,
    "tmdbId": 61202,
    "watchmodeId": 61202,
    "isTv": false,
    "isUserUploaded": false
  }
];

function mergeUniqueIndianMovies(primary: Movie[], secondary: Movie[]): Movie[] {
  const seenIds = new Set<string>();
  const seenTmdb = new Set<number>();
  const seenTitles = new Set<string>();
  const merged: Movie[] = [];

  for (const m of [...primary, ...secondary]) {
    if (!m || !m.title || !m.thumbnail) continue;
    const normTitle = m.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const tmdb = m.tmdbId || m.watchmodeId;
    if (seenIds.has(m.id) || (tmdb && seenTmdb.has(tmdb)) || seenTitles.has(normTitle)) {
      continue;
    }
    seenIds.add(m.id);
    if (tmdb) seenTmdb.add(tmdb);
    seenTitles.add(normTitle);
    merged.push(m);
  }
  return merged;
}

export function getCachedIndianBlockbusters(): Movie[] {
  if (typeof window === 'undefined') return CURATED_INDIAN_BLOCKBUSTERS;
  try {
    const raw = localStorage.getItem(INDIAN_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.movies) && parsed.movies.length > 0) {
        return mergeUniqueIndianMovies(CURATED_INDIAN_BLOCKBUSTERS, parsed.movies);
      }
    }
  } catch {}
  return CURATED_INDIAN_BLOCKBUSTERS;
}

export async function fetchIndianBlockbusters(): Promise<Movie[]> {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(INDIAN_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.movies) && parsed.movies.length > 0 && Date.now() - (parsed.lastUpdated || 0) < INDIAN_CACHE_TTL_MS) {
          return mergeUniqueIndianMovies(CURATED_INDIAN_BLOCKBUSTERS, parsed.movies);
        }
      }
    } catch {}
  }

  try {
    const res = await fetch('/api/indian-movies', { headers: { Accept: 'application/json' } });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      if (data.success && Array.isArray(data.movies) && data.movies.length > 0) {
        const combined = mergeUniqueIndianMovies(CURATED_INDIAN_BLOCKBUSTERS, data.movies);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(INDIAN_CACHE_KEY, JSON.stringify({
              lastUpdated: Date.now(),
              movies: combined
            }));
          } catch {}
        }
        return combined;
      }
    }
  } catch (err) {
    console.warn('Could not refresh live Indian blockbusters, using curated collection:', err);
  }

  return CURATED_INDIAN_BLOCKBUSTERS;
}
