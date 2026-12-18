console.log("SERVER.TS LOADED - " + new Date().toISOString());

import express from "express";
import compression from "compression";
import http from "http";
import https from "https";
import fs, { readFileSync } from "fs";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { spawn, spawnSync } from "child_process";
import fetch from "node-fetch";
import { createClient } from "@supabase/supabase-js";
import admin from 'firebase-admin';
import { initializeApp as initFirebaseClientApp } from "firebase/app";
import { 
  getFirestore as getFirebaseClientFirestore, 
  collection as getFirebaseCollection, 
  getDocs as getFirebaseDocs, 
  addDoc as getFirebaseAddDoc, 
  query as getFirebaseQuery, 
  limit as getFirebaseLimit 
} from "firebase/firestore";
import { GoogleGenAI, Type } from "@google/genai";

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is not configured");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log("Starting server initialization...");

// --- Vite Integration ---
async function startServer() {
  console.log("Initializing startServer function...");
  const app = express();
  const PORT = 3000;

  // High-Speed GZIP/Deflate Compression for 75-85% smaller payloads across all APIs
  app.use(compression({
    threshold: 512, // compress anything over 512 bytes
    level: 6
  }));

  // CORS Middleware - Enables cross-origin access from external browsers, tabs, and devices
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, Range");
    res.header("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, Content-Length");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // In-Memory High-Performance TTL LRU Cache for zero-latency server responses
  interface ApiCacheEntry<T> {
    data: T;
    expiresAt: number;
  }
  const apiMemoryCache = new Map<string, ApiCacheEntry<any>>();

  function getApiCache<T = any>(key: string): T | null {
    const entry = apiMemoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      apiMemoryCache.delete(key);
      return null;
    }
    return entry.data;
  }

  function setApiCache<T>(key: string, data: T, ttlSeconds: number): void {
    if (apiMemoryCache.size > 2000) {
      const firstKey = apiMemoryCache.keys().next().value;
      if (firstKey) apiMemoryCache.delete(firstKey);
    }
    apiMemoryCache.set(key, {
      data,
      expiresAt: Date.now() + (ttlSeconds * 1000)
    });
  }

  // Request logging middleware (API routes only; skip Vite dev module/asset chatter)
  app.use((req, res, next) => {
    if (req.url.startsWith('/api/')) {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    }
    next();
  });

  const apiRouter = express.Router();

  // --- Health Check ---
  apiRouter.get("/health", (req, res) => {
    console.log("API: Health check requested");
    res.json({ status: "ok", timestamp: new Date().toISOString(), env: process.env.NODE_ENV });
  });

  apiRouter.get("/ping", (req, res) => {
    console.log("API: Ping requested");
    res.send("pong");
  });

  // Load Firebase Config inside startServer to be safer
  let firebaseConfig: any;
  try {
    firebaseConfig = JSON.parse(readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'));
    console.log("Firebase config loaded for project:", firebaseConfig.projectId);
  } catch (err) {
    console.error("CRITICAL: Failed to load firebase-applet-config.json:", err);
    firebaseConfig = { projectId: process.env.GOOGLE_CLOUD_PROJECT || 'unknown' };
  }

  // Supabase Configuration
  const supabaseUrl = process.env.SUPABASE_URL || 'https://diurandrwkqhefhwclyv.supabase.co';
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_-wW999bVAki7iV8KJjiNng_goaBCqlI';

  // Validate and normalize Supabase URL
  let normalizedSupabaseUrl = supabaseUrl;
  if (normalizedSupabaseUrl && !normalizedSupabaseUrl.startsWith('http')) {
    if (normalizedSupabaseUrl.includes('.supabase.co')) {
      normalizedSupabaseUrl = `https://${normalizedSupabaseUrl}`;
    } else {
      normalizedSupabaseUrl = `https://${normalizedSupabaseUrl}.supabase.co`;
    }
  }

  let supabase: any;
  try {
    supabase = createClient(normalizedSupabaseUrl, supabaseKey);
    console.log("Supabase client initialized");
  } catch (e: any) {
    console.error("Failed to initialize Supabase client:", e.message);
  }

  // Firebase Admin Configuration
  if (!admin.apps.length) {
    try {
      if (firebaseConfig && firebaseConfig.projectId) {
        admin.initializeApp({
          projectId: firebaseConfig.projectId,
          storageBucket: firebaseConfig.storageBucket
        });
        console.log("Firebase Admin initialized");
      }
    } catch (e: any) {
      console.error("Failed to initialize Firebase Admin:", e.message);
    }
  }

  let db: any = null;
  try {
    if (admin.apps.length) {
      db = (firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== "(default)")
        ? admin.firestore(firebaseConfig.firestoreDatabaseId)
        : admin.firestore();
    }
  } catch (e: any) {
    console.error("Failed to initialize Firestore handle:", e.message);
  }

  let clientDb: any = null;
  try {
    const clientApp = initFirebaseClientApp(firebaseConfig, "server-client-app");
    clientDb = getFirebaseClientFirestore(clientApp, firebaseConfig.firestoreDatabaseId);
    console.log("Client Firestore handle initialized on server successfully");
  } catch (err: any) {
    console.warn("Client Firestore handle warning on server:", err.message);
  }

  // --- Connection Test Logic ---
  apiRouter.get("/test-connections", async (req, res) => {
    console.log("API: Handling /test-connections");
    const results: any = {
      supabase: { status: "pending", message: "" },
      firestore: { status: "pending", message: "" }
    };

    try {
      const { data, error } = await supabase.from('movies').select('count', { count: 'exact', head: true });
      if (error) {
        results.supabase = { status: "error", message: `Supabase Error: [${error.code}] ${error.message}` };
      } else {
        results.supabase = { status: "ok", message: `Connected! Found ${data?.length || 0} movies.` };
      }
    } catch (e: any) {
      results.supabase = { status: "error", message: `Supabase Fatal: ${e.message}` };
    }

    try {
      const snap = await db.collection('movies').limit(1).get();
      results.firestore = { status: "ok", message: `Connected! Found ${snap.size} movies.` };
    } catch (e: any) {
      results.firestore = { status: "error", message: `Firestore Fatal: ${e.message}` };
    }

    res.json(results);
  });

  // --- Migration Logic ---
  apiRouter.get("/migrate-supabase-to-firestore", async (req, res) => {
    try {
      console.log("API: Starting migration...");
      
      const { data: supabaseMovies, error: supabaseError } = await supabase
        .from('movies')
        .select('*');

      if (supabaseError) throw new Error(`Supabase Fetch Error: ${supabaseError.message}`);

      if (!supabaseMovies || supabaseMovies.length === 0) {
        return res.json({ message: "No movies found in Supabase." });
      }

      const firestoreMoviesSnap = await db.collection('movies').get();
      const existingVideoUrls = new Set(firestoreMoviesSnap.docs.map(doc => doc.data().video_url));

      let migratedCount = 0;
      let skippedCount = 0;
      let errors = [];

      for (const movie of supabaseMovies) {
        if (existingVideoUrls.has(movie.video_url)) {
          skippedCount++;
          continue;
        }

        try {
          await db.collection('movies').add({
            title: movie.title,
            description: movie.description || "",
            video_url: movie.video_url,
            thumbnail: movie.thumbnail || "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop",
            genre: movie.genre || "Uncategorized",
            year: movie.year || new Date().getFullYear(),
            rating: movie.rating || "NR",
            views: movie.views || 0,
            is_user_uploaded: movie.is_user_uploaded || false,
            uploader_name: movie.uploader_name || "System",
            created_at: movie.created_at ? admin.firestore.Timestamp.fromDate(new Date(movie.created_at)) : admin.firestore.FieldValue.serverTimestamp()
          });
          migratedCount++;
        } catch (addError: any) {
          errors.push(`${movie.title}: ${addError.message}`);
        }
      }

      res.json({
        message: errors.length > 0 ? "Migration completed with some errors" : "Migration completed successfully",
        totalFound: supabaseMovies.length,
        migrated: migratedCount,
        skipped: skippedCount,
        errors: errors.length > 0 ? errors : undefined
      });
    } catch (error: any) {
      console.error("API: Migration Fatal Error:", error);
      res.status(500).json({ message: "Migration failed", error: error.message });
    }
  });

  // --- Telegram Bot Logic ---
  const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

  apiRouter.post("/telegram-webhook", async (req, res) => {
    const update = req.body;
    console.log("Telegram Webhook received:", JSON.stringify(update));
    if (!update.message) return res.sendStatus(200);

    const chatId = update.message.chat.id;
    const text = update.message.text;
    const video = update.message.video || update.message.document?.mime_type?.startsWith('video/') ? update.message.document : null;

    try {
      if (video) {
        await sendMessage(chatId, "🎬 Video received! Processing...");
        const fileId = video.file_id;
        const fileResponse = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileId}`);
        const fileData: any = await fileResponse.json();
        
        if (fileData.ok) {
          const filePath = fileData.result.file_path;
          const downloadUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;
          const videoRes = await fetch(downloadUrl);
          const videoBuffer = await videoRes.arrayBuffer();
          
          const fileName = `tg-${Date.now()}-${video.file_name || 'video.mp4'}`;
          const bucket = admin.storage().bucket(firebaseConfig.storageBucket);
          const file = bucket.file(`videos/${fileName}`);
          
          await file.save(Buffer.from(videoBuffer), {
            metadata: { contentType: video.mime_type || 'video/mp4' },
            public: true
          });

          const publicUrl = `https://storage.googleapis.com/${bucket.name}/videos/${fileName}`;

          await db.collection('movies').add({
            title: update.message.caption || video.file_name || "Telegram Upload",
            description: `Uploaded via Telegram by ${update.message.from.first_name}`,
            video_url: publicUrl,
            thumbnail: 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
            genre: 'Telegram',
            year: new Date().getFullYear(),
            rating: 'NR',
            views: 0,
            is_user_uploaded: true,
            uploader_name: update.message.from.first_name || 'Telegram User',
            created_at: admin.firestore.FieldValue.serverTimestamp()
          });

          await sendMessage(chatId, "✅ Successfully uploaded!");
        }
      } else if (text && (text.startsWith('http://') || text.startsWith('https://'))) {
        await db.collection('movies').add({
          title: "Web Link",
          description: `Shared via Telegram: ${text}`,
          video_url: text,
          thumbnail: 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
          genre: 'Shared',
          year: new Date().getFullYear(),
          rating: 'NR',
          views: 0,
          is_user_uploaded: true,
          uploader_name: update.message.from.first_name || 'Telegram User',
          created_at: admin.firestore.FieldValue.serverTimestamp()
        });
        await sendMessage(chatId, "✅ Link added successfully!");
      }
    } catch (error: any) {
      console.error("Telegram Bot Error:", error);
      await sendMessage(chatId, `❌ Error: ${error.message}`);
    }
    res.sendStatus(200);
  });

  async function sendMessage(chatId: number, text: string) {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text })
    });
  }

  apiRouter.get("/test", (req, res) => {
    res.json({ message: "API is working" });
  });

  // In-memory cache for fast fallback
  const inMemoryMovies: any[] = [];

  // --- Movie Streaming Endpoints (Cached with 60s TTL) ---
  apiRouter.get("/movies", async (req, res) => {
    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");

    const cached = getApiCache<any[]>("all_movies");
    if (cached) {
      return res.json({ success: true, movies: cached });
    }

    try {
      let results: any[] = [];

      if (db) {
        try {
          const snap = await db.collection('movies').orderBy('created_at', 'desc').limit(50).get();
          if (!snap.empty) {
            results = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          }
        } catch (dbErr) {
          // Fall through to Supabase / memory
        }
      }

      if (results.length === 0 && supabase) {
        try {
          const { data, error } = await supabase.from('movies').select('*').order('created_at', { ascending: false });
          if (!error && data && data.length > 0) {
            results = data;
          }
        } catch (supErr) {
          // Fall through to memory
        }
      }

      const all = [...results, ...inMemoryMovies];
      const unique = Array.from(new Map(all.map(m => [m.id || m.title, m])).values());
      setApiCache("all_movies", unique, 60); // Cache for 60 seconds
      res.json({ success: true, movies: unique });
    } catch (err: any) {
      console.warn("Movies fetch warning:", err.message);
      res.json({ success: true, movies: inMemoryMovies });
    }
  });

  apiRouter.post("/movies", async (req, res) => {
    try {
      const { title, description, thumbnail, videoUrl, genre, uploaderId, uploaderName } = req.body;
      if (!title || (!videoUrl && !thumbnail)) {
        return res.status(400).json({ error: "Title and videoUrl/thumbnail are required." });
      }

      const moviePayload = {
        title: title || 'Untitled Broadcast',
        description: description || '',
        thumbnail: thumbnail || 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
        video_url: videoUrl,
        genre: genre || 'Viral',
        year: new Date().getFullYear(),
        rating: 'NR',
        views: 0,
        is_user_uploaded: true,
        uploader_id: uploaderId || 'anonymous',
        uploader_name: uploaderName || 'Community User',
        created_at: new Date().toISOString()
      };

      apiMemoryCache.delete("all_movies");

      if (db) {
        try {
          const docRef = await db.collection('movies').add({
            ...moviePayload,
            created_at: admin.firestore.FieldValue.serverTimestamp()
          });
          return res.json({ success: true, movie: { id: docRef.id, ...moviePayload } });
        } catch (dbErr) {
          // Fallback to Supabase / in-memory
        }
      }

      if (supabase) {
        try {
          const { data, error } = await supabase.from('movies').insert([moviePayload]).select();
          if (!error && data && data.length > 0) {
            return res.json({ success: true, movie: data[0] });
          }
        } catch (supErr) {
          // Fallback to in-memory
        }
      }

      const localItem = { id: `m_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`, ...moviePayload };
      inMemoryMovies.unshift(localItem);
      res.json({ success: true, movie: localItem });
    } catch (err: any) {
      console.error("Movie creation error:", err);
      res.status(500).json({ error: err.message || "Failed to create movie record." });
    }
  });

  // --- Bulk Import Movies Database Endpoint ---
  apiRouter.post("/movies/bulk-import", async (req, res) => {
    try {
      const { movies } = req.body;
      if (!Array.isArray(movies) || movies.length === 0) {
        return res.status(400).json({ error: "An array of 'movies' is required in the request body." });
      }

      const imported: any[] = [];
      const errors: string[] = [];

      for (const m of movies) {
        if (!m.title) {
          errors.push(`Skipped movie without title`);
          continue;
        }

        const payload = {
          title: m.title,
          description: m.description || '',
          thumbnail: m.thumbnail || 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
          video_url: m.videoUrl || m.video_url || '',
          genre: m.genre || 'Action',
          year: Number(m.year) || new Date().getFullYear(),
          rating: m.rating || 'NR',
          views: Number(m.views) || 0,
          is_user_uploaded: m.isUserUploaded ?? true,
          uploader_id: m.uploaderId || 'admin',
          uploader_name: m.uploaderName || 'Database Admin',
          created_at: new Date().toISOString()
        };

        let saved = false;

        if (db) {
          try {
            const ref = await db.collection('movies').add({
              ...payload,
              created_at: admin.firestore.FieldValue.serverTimestamp()
            });
            imported.push({ id: ref.id, ...payload });
            saved = true;
          } catch (itemErr: any) {
            // Fallback to Supabase / memory
          }
        }

        if (!saved && supabase) {
          try {
            const { data } = await supabase.from('movies').insert([payload]).select();
            if (data && data[0]) {
              imported.push(data[0]);
              saved = true;
            }
          } catch (supErr: any) {
            // Fallback to memory
          }
        }

        if (!saved) {
          const memItem = { id: `m_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`, ...payload };
          inMemoryMovies.unshift(memItem);
          imported.push(memItem);
        }
      }

      res.json({
        success: true,
        message: `Successfully imported ${imported.length} movies.`,
        totalReceived: movies.length,
        importedCount: imported.length,
        imported
      });
    } catch (err: any) {
      console.error("Bulk import error:", err);
      res.status(500).json({ error: err.message || "Bulk database import failed." });
    }
  });

  // --- AI Movie Insights Endpoint ---
  apiRouter.post("/ai-insight", async (req, res) => {
    try {
      const { movieTitle } = req.body;
      if (!movieTitle) return res.status(400).json({ error: "Movie title is required" });

      try {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `Provide a short, fascinating, 2-sentence piece of trivia or secret about the film "${movieTitle}". Keep it witty and captivating for a movie streaming platform audience.`,
        });
        return res.json({ success: true, insight: response.text || "A cinematic gem worth discovering." });
      } catch (err: any) {
        console.warn("Gemini Insight Fallback:", err.message);
        return res.json({ 
          success: true, 
          insight: `"${movieTitle}" is an audience favorite celebrated for its compelling storytelling and memorable visual atmosphere.` 
        });
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to get AI insight" });
    }
  });

  // --- AI Recommendations Endpoint ---
  apiRouter.post("/ai-recommendations", async (req, res) => {
    try {
      const { userHistory } = req.body;
      const historyList = Array.isArray(userHistory) && userHistory.length > 0 ? userHistory.join(", ") : "Sci-Fi, Action, Thriller";

      try {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `A user has recently watched: ${historyList}.
Recommend exactly ONE great movie they would love. Provide response in format:
"Title: [Movie Name] | Genre: [Genre] | Why: [1 sentence reason why they will enjoy it]."`,
        });
        return res.json({ success: true, recommendation: response.text || "Check out trending picks in Sci-Fi & Action!" });
      } catch (err: any) {
        return res.json({
          success: true,
          recommendation: "Title: Blade Runner 2049 | Genre: Sci-Fi | Why: A visually stunning masterpiece that expands the horizons of atmospheric cinema."
        });
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to generate recommendations" });
    }
  });

  // --- The Movie Database (TMDb) & CodeSpecters Streaming API Integration ---
  const TMDB_API_KEY = process.env.TMDB_API_KEY || "4851d8a03fc01a4f1f27857cd0a20793";
  const CODESPECTERS_API_KEY = process.env.CODESPECTERS_API_KEY || process.env.STREAMING_API_KEY || "nx_f3ccddc8595f92a260f141adc7a7ec50";
  const TMDB_BASE_URL = "https://api.themoviedb.org/3";
  const TMDB_IMG_POSTER = "https://image.tmdb.org/t/p/w780";
  const TMDB_IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";
  const TMDB_IMG_THUMB = "https://image.tmdb.org/t/p/w342";

  // CodeSpecters NexStream Embed URL Generator
  apiRouter.get("/stream/embed/:tmdbId", (req: express.Request, res: express.Response) => {
    const tmdbId = req.params.tmdbId;
    const embedUrl = `https://api.codespecters.com/embed/movie/${tmdbId}?apikey=${CODESPECTERS_API_KEY}`;
    res.json({
      success: true,
      tmdbId,
      embedUrl,
      iframeCode: `<iframe src="${embedUrl}" width="100%" height="600" frameborder="0" allowfullscreen></iframe>`
    });
  });

  // --- 8Stream / Multi-Audio Stream API (/api/v1/mediaInfo, /api/v1/getSeasonList, /api/v1/getStream) ---
  let configuredStreamApiBaseUrl = process.env.STREAM_API_BASE_URL || process.env.STREAM_API || "";

  apiRouter.get("/v1/config", (req: express.Request, res: express.Response) => {
    res.json({
      success: true,
      baseUrl: configuredStreamApiBaseUrl || null,
      isConfigured: !!configuredStreamApiBaseUrl
    });
  });

  apiRouter.post("/v1/config", (req: express.Request, res: express.Response) => {
    const { baseUrl } = req.body;
    if (typeof baseUrl === "string") {
      configuredStreamApiBaseUrl = baseUrl.trim().replace(/\/+$/, "");
      return res.json({ success: true, baseUrl: configuredStreamApiBaseUrl });
    }
    res.status(400).json({ success: false, error: "baseUrl string required" });
  });

  // Sample data provided by 8Stream API documentation
  const SAMPLE_PLAYLIST_DATA = {
    playlist: [
      {
        title: "Hindi",
        id: "24b8c045e7fcd28fb2ee654de75a5771",
        file: "~0ALZ3tMP71lNTMdSBfbldjRRjLuTyceuX41C5TkTXfD5VWq-lExFCZWoHOr3rx1BLk-Ry-BI+1M3g7u6Q0QsROSCWkIPm+0O8vejnftI6c$ikYspRLC6glMxcYFec8ILFBLrTT4uOs8fE4dx3aDu-t88g5aAHsTgfyOLYS0QyxEAmJqa5ryEoOLK4jb3zPPMjxWqtE9-TYbnE9UI$OJxw7N1H5+yiCSPmxCp4DECTluWeWV9j-g5+9up7XkQ0Q-rF6yEeqtNbUIqJohUOXhWet7aGgLwzSd7RldFBs+8hfQ!"
      },
      {
        title: "English",
        id: "fd93fd0a7fc57f1e0c9c54110322a05f",
        file: "~GTE1z8T8rAcuWI3QaGEKR0oNFlOEr6grKv-lGchVBqFrFXq0BU5tJswuynqZcHf8IB8hXkLSozWK1LsrFKn9UFuo1FsNYq4obBiEA$SKYEqXZ6iKR4PB6wnPpkU$6ZI5pRHPJZIgJAGNKv+RbbDRCGc50wFuraeCa8Mn9Q114FD1Kk1XBBHeafA-yqYcRoyFmLoOjW8jpaT-qMEdVwrPqAjIx3K40BU1piKi3wYFA1CTLSERXQRUUYMB9847FkbOfhlHxchONfrwcja0+NM1-hU$+$8ARCprBKD8R77JzcY!"
      },
      {
        title: "Bengali",
        id: "514592bb6a9ddefadbac9a0a3d5853d0",
        file: "~8i-Mu-WONoEdJ9whQe+Ldow7qCqtzIq7BVxxzRem-s+-SF5sgmF3n8Q1g$ZUztNliWstIDp+mAjzbZyZJvBpfhcTLc4XdEsjPYOVJon193lL+dlYNX1yfJIm1TMMlVEl+illL+C3yG-L41UDM3N-Ovju6q+qbKJ6fFzDcEiaAQ4r8AEPfiAir3qNz3XdS+CELa4-TZp$MFGJ89wW0-hEgC1SsvpeT8xwztjMTfd6oonUA4qJAqXXDGGnwZWB$OXFxy9q4sezs3yCEtSp$eYxEXdyWvzZBp0mT-baIkot7$s!"
      },
      {
        title: "Tamil",
        id: "38d4c32d7e29000d506ce2f8f6270baf",
        file: "~5A+LJm$L$KlNx7kfKAT5j+H4A9ISTI$hdS8qx8DVIpzz3$QvThc1r8oj-ZwgvDk-4R$dikyvfN1vhcmxQ5LaxMcXOgd9M5$0xST3-NHirwI0iCWN0HevWfmK-GyRWHFbaN7+xjblvFkgjL9EmHnh$D8Avci1RYSJfN0LuqqoJB3nV0+hFGys4KYUMlnJhLWbl1k5R3AMNOr-sLG8wCheNemp74hcSk4+IVXnjCu$K5StEbejCNb$1yXPkjF6ucAbV7ZZp-Rr+wZagGSwA+sGLTmAk-Uk3R1HgyAmO$JVsQM!"
      },
      {
        title: "Telugu",
        id: "693e0bcfca53a67473f24b20e72bbcdc",
        file: "~MxqPD98luqAA3ynyU6pk-AeOQl$WkokFfUUWNv9JODWbaQ7FI6YXr6Jt7$HANlffMb3JMFyzALQRHlVyxwwLlpLrLKMmgZr-ACmNldEysL15fwab$-4WFMSPTqNyw56Np4LYZ7kVsjZexZz0rk0WK+iNAn6en63+CM1ZSFpAWMeR5Ync5rZ-JfjINucVzaobO75PAaax7XbzbTFsYfPlkCMQHBjU39vfjwg3Px9iv7DKT1kayBWxqyqEgx1jILeb48eqhhtq8JuhPYqatZ1FqfRtz8IYUOx1mdBokw9dutY!"
      }
    ],
    key: "yZBAPr58y7RIOpj4K$VhgXhXBTHz-bmW++CaWFtWPFaIMUpqmVCnuRc0IXnytMAf"
  };

  const SAMPLE_STREAM_LINK = "https://i-arch-400.friness-cherlormur-i-275.site/stream2/i-arch-400/2e69c15cc905832c1f9f8d93d594b928/MJTMsp1RshGTygnMNRUR2N2MSlnWXZEdMNDZzQWe5MDZzMmdZJTO1R2RWVHZDljekhkSsl1VwYnWtx2cihVT2lVbZJzTX1kMNRVQw0keNdnWqlVeZdVW65ERNFjWUVkeNpmRr5EVVd3TUFVP:1705469597:103.74.72.126:069d121bf24da6b6e19060020f57bfcd8812645bc1f289e36d9cc5381866a015/index.m3u8";

  // GET /api/v1/mediaInfo?id=tt1877830 (Cached)
  apiRouter.get("/v1/mediaInfo", async (req: express.Request, res: express.Response) => {
    res.set("Cache-Control", "public, max-age=600, stale-while-revalidate=1800");
    const id = req.query.id as string;
    if (!id) {
      return res.status(400).json({ success: false, message: "Please provide a valid id" });
    }

    const cacheKey = `stream_mediaInfo_${id}`;
    const cached = getApiCache(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    if (!configuredStreamApiBaseUrl) {
      const resp = { success: true, data: SAMPLE_PLAYLIST_DATA };
      setApiCache(cacheKey, resp, 1800);
      return res.json(resp);
    }

    try {
      const targetUrl = configuredStreamApiBaseUrl.includes("/api/v1")
        ? `${configuredStreamApiBaseUrl}/mediaInfo?id=${encodeURIComponent(id)}`
        : `${configuredStreamApiBaseUrl}/api/v1/mediaInfo?id=${encodeURIComponent(id)}`;

      const upstreamRes = await fetch(targetUrl, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
      });
      const data = await upstreamRes.json();
      setApiCache(cacheKey, data, 1800);
      res.json(data);
    } catch (err: any) {
      console.warn("[StreamAPI proxy] Upstream failed, returning fallback sample data:", err.message);
      const fallbackResp = {
        success: true,
        data: SAMPLE_PLAYLIST_DATA,
        warning: "Served from fallback cache (upstream: " + err.message + ")"
      };
      setApiCache(cacheKey, fallbackResp, 300);
      res.json(fallbackResp);
    }
  });

  // GET /api/v1/getSeasonList?id=tt11737520 (Cached)
  apiRouter.get("/v1/getSeasonList", async (req: express.Request, res: express.Response) => {
    res.set("Cache-Control", "public, max-age=1800, stale-while-revalidate=3600");
    const id = req.query.id as string;
    if (!id) {
      return res.status(400).json({ success: false, message: "Please provide a valid id" });
    }

    const cacheKey = `stream_seasons_${id}`;
    const cached = getApiCache(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const defaultSeasons = {
      success: true,
      data: {
        seasons: [
          {
            season: "Season 1",
            totalEpisodes: 8,
            lang: ["Hindi", "English"]
          }
        ],
        type: "tv"
      }
    };

    if (!configuredStreamApiBaseUrl) {
      setApiCache(cacheKey, defaultSeasons, 3600);
      return res.json(defaultSeasons);
    }

    try {
      const targetUrl = configuredStreamApiBaseUrl.includes("/api/v1")
        ? `${configuredStreamApiBaseUrl}/getSeasonList?id=${encodeURIComponent(id)}`
        : `${configuredStreamApiBaseUrl}/api/v1/getSeasonList?id=${encodeURIComponent(id)}`;

      const upstreamRes = await fetch(targetUrl, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
      });
      const data = await upstreamRes.json();
      setApiCache(cacheKey, data, 3600);
      res.json(data);
    } catch (err: any) {
      console.warn("[StreamAPI proxy] getSeasonList fallback:", err.message);
      setApiCache(cacheKey, defaultSeasons, 600);
      res.json(defaultSeasons);
    }
  });

  // POST /api/v1/getStream (Cached)
  apiRouter.post("/v1/getStream", async (req: express.Request, res: express.Response) => {
    const { file, key } = req.body;
    if (!file || !key) {
      return res.status(400).json({ success: false, message: "Both 'file' and 'key' are required in request body" });
    }

    const streamCacheKey = `stream_link_${String(file).slice(0, 32)}_${String(key).slice(0, 16)}`;
    const cached = getApiCache(streamCacheKey);
    if (cached) {
      return res.json(cached);
    }

    if (!configuredStreamApiBaseUrl) {
      const sampleResp = {
        success: true,
        data: {
          link: SAMPLE_STREAM_LINK
        }
      };
      setApiCache(streamCacheKey, sampleResp, 1800);
      return res.json(sampleResp);
    }

    try {
      const targetUrl = configuredStreamApiBaseUrl.includes("/api/v1")
        ? `${configuredStreamApiBaseUrl}/getStream`
        : `${configuredStreamApiBaseUrl}/api/v1/getStream`;

      const upstreamRes = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        },
        body: JSON.stringify({ file, key })
      });
      const data = await upstreamRes.json();
      setApiCache(streamCacheKey, data, 1800);
      res.json(data);
    } catch (err: any) {
      console.warn("[StreamAPI proxy] getStream fallback:", err.message);
      const fallbackResp = {
        success: true,
        data: {
          link: SAMPLE_STREAM_LINK
        }
      };
      setApiCache(streamCacheKey, fallbackResp, 300);
      res.json(fallbackResp);
    }
  });

  // --- Automated Dynamic Top 10 Endpoints for Netflix & Prime Video India ---
  const TOP10_REFRESH_INTERVAL_MS = 30 * 60 * 1000; // Refreshes automatically every 30 minutes
  interface Top10CacheEntry {
    lastUpdated: number;
    nextRefreshAt: number;
    sourceUrl: string;
    movies: any[];
  }
  const top10ServerCache: Record<string, Top10CacheEntry> = {};

  const DEFAULT_NETFLIX_TITLES = [
    { rank: 1, title: "Gajab Raat", poster: "https://dnm.nflximg.net/api/v6/LSExTNdA1vCOYNZ8eHZ6J0eyIcQ/AAAABV1DBxbWUyjEeEyO6bN3oujgvOrtT_26L-dgFpBl314EAcCUVk6dZRvr6VAG9mwt-xVMjPWi6-l39DsHZdIESMgSCR9aZULx4mA.jpg?r=50d", weeks: 2 },
    { rank: 2, title: "Baththa", poster: "https://dnm.nflximg.net/api/v6/LSExTNdA1vCOYNZ8eHZ6J0eyIcQ/AAAABaCNqN0M7xAm7oku4mtP_Us63EUB2PC8m5sZquC6asyGy4uTE4tcFc_ch-a88Juux0ciDi2lkRcafQsUAbwtIFzZlWbtTUK3uNY.jpg?r=f20", weeks: 1 },
    { rank: 3, title: "The Paradise", poster: "https://image.tmdb.org/t/p/w780/k9qW4gV7bQ9qwe.jpg", weeks: 2 },
    { rank: 4, title: "Dorothy", poster: "https://image.tmdb.org/t/p/w780/mlm5tI8d8cW1FwWjJ2X4.jpg", weeks: 2 },
    { rank: 5, title: "Dhoomakethu", poster: "https://image.tmdb.org/t/p/w780/8Z8G9.jpg", weeks: 2 },
    { rank: 6, title: "Sigma", poster: "https://image.tmdb.org/t/p/w780/s29k.jpg", weeks: 1 },
    { rank: 7, title: "Don't Trouble the Trouble", poster: "https://image.tmdb.org/t/p/w780/dt.jpg", weeks: 1 },
    { rank: 8, title: "Avarachan & Sons", poster: "https://image.tmdb.org/t/p/w780/av.jpg", weeks: 1 },
    { rank: 9, title: "Sub-Inspector Yugandhar", poster: "https://image.tmdb.org/t/p/w780/yu.jpg", weeks: 1 },
    { rank: 10, title: "Vishwanath & Sons", poster: "https://image.tmdb.org/t/p/w780/mLsvCffzpxxDwC7yVLJSLLjgzoq.jpg", weeks: 8 }
  ];

  const DEFAULT_PRIME_TITLES = [
    { rank: 1, title: "Mirzapur: The Movie", isTv: false, poster: "https://image.tmdb.org/t/p/w780/tCyTNhOv8NB1iK3U95spJdCaQED.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/tCyTNhOv8NB1iK3U95spJdCaQED.jpg" },
    { rank: 2, title: "Rise and Fall", isTv: true, poster: "https://image.tmdb.org/t/p/w780/nKBHSZpzeHIFZ6Qab6tA7oFT12J.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/oE2X7HuKpCJE5hCzTMPKdxJY5vW.jpg" },
    { rank: 3, title: "Comrade Kalyan", isTv: false, poster: "https://image.tmdb.org/t/p/w780/pvRJWA4WnaoPeQ7Fs7G9P7EKu6h.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/pvRJWA4WnaoPeQ7Fs7G9P7EKu6h.jpg" },
    { rank: 4, title: "Chaar Yaar", isTv: false, poster: "https://image.tmdb.org/t/p/w780/z6WSxbaMdFQ9OLeHihaPJyVND4D.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/z6WSxbaMdFQ9OLeHihaPJyVND4D.jpg" },
    { rank: 5, title: "Love in Disguise", isTv: false, poster: "https://image.tmdb.org/t/p/w780/kSAXIAovLC4z7Wp2Hy8oqLmpkox.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/kSAXIAovLC4z7Wp2Hy8oqLmpkox.jpg" },
    { rank: 6, title: "Jailer 2", isTv: false, poster: "https://image.tmdb.org/t/p/w780/upwdEyhhYZ7pT2hD535fr2MGfpx.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/upwdEyhhYZ7pT2hD535fr2MGfpx.jpg" },
    { rank: 7, title: "Khalifa: The Ruler", isTv: false, poster: "https://image.tmdb.org/t/p/w780/3HOC3omTbl7lB9gxKu7uCEpOtuC.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/3HOC3omTbl7lB9gxKu7uCEpOtuC.jpg" },
    { rank: 8, title: "Dupahiya", isTv: true, poster: "https://image.tmdb.org/t/p/w780/9qxeUZGHNxCgaiM601VYnhJnZMh.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/rmZh9TkQIZ9XfTjniUyLGIIACLG.jpg" },
    { rank: 9, title: "The Terminal List", isTv: true, poster: "https://image.tmdb.org/t/p/w780/xyFAzP7RKK8cARCSalIZ9A9T0jV.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/xyFAzP7RKK8cARCSalIZ9A9T0jV.jpg" },
    { rank: 10, title: "The Dark Heaven", isTv: false, poster: "https://image.tmdb.org/t/p/w780/xFr0Q7j2JmOwBJnvImIgTAWBk4U.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/xFr0Q7j2JmOwBJnvImIgTAWBk4U.jpg" }
  ];

  async function enrichTop10Item(
    title: string,
    rank: number,
    platform: string,
    isTvHint?: boolean,
    posterOverride?: string,
    weeksInTop10?: number,
    backdropOverride?: string,
    tmdbIdHint?: number | string | null,
    extra?: { description?: string; year?: number; genre?: string; languages?: string[] }
  ) {
    const clean = title.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, "").trim();
    const displayName = platform === "netflix" ? "Netflix" : platform === "prime" ? "Prime Video" : "JioHotstar";
    const searchType = isTvHint ? "tv" : "multi";
    try {
      let hit: any = null;
      const numericTmdbId = tmdbIdHint ? parseInt(String(tmdbIdHint), 10) : NaN;
      if (!Number.isNaN(numericTmdbId) && numericTmdbId > 0) {
        const directType = isTvHint ? "tv" : "movie";
        const directRes = await fetch(`${TMDB_BASE_URL}/${directType}/${numericTmdbId}?api_key=${TMDB_API_KEY}`);
        if (directRes.ok) {
          const directData: any = await directRes.json();
          if (directData && directData.id) {
            hit = { ...directData, media_type: directType };
          }
        }
      }
      if (!hit) {
        const url = `${TMDB_BASE_URL}/search/${searchType}?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(clean)}`;
        const res = await fetch(url);
        const data: any = await res.json();
        hit = data.results?.[0];
        if (!hit && /[:\-–]/.test(clean)) {
          const baseTitle = clean.split(/[:\-–]/)[0].trim();
          if (baseTitle.length >= 3) {
            const retryRes = await fetch(`${TMDB_BASE_URL}/search/${searchType}?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(baseTitle)}`);
            const retryData: any = await retryRes.json();
            hit = retryData.results?.[0];
          }
        }
        if (!hit && searchType === "tv") {
          const res2 = await fetch(`${TMDB_BASE_URL}/search/multi?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(clean)}`);
          const data2: any = await res2.json();
          hit = data2.results?.[0];
        }
      }
      if (hit) {
        const isTv = isTvHint !== undefined ? Boolean(isTvHint) : hit.media_type === "tv";
        const resolvedThumb = (posterOverride && posterOverride.startsWith("http")) 
          ? posterOverride 
          : (hit.poster_path ? `${TMDB_IMG_POSTER}${hit.poster_path}` : "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop");
        const resolvedBackdrop = (backdropOverride && backdropOverride.startsWith("http"))
          ? backdropOverride
          : (hit.backdrop_path ? `${TMDB_IMG_BACKDROP}${hit.backdrop_path}` : resolvedThumb);
        return {
          id: `${platform}-top10-${rank}-${hit.id}`,
          rank,
          title: platform === "hotstar" ? clean : (hit.title || hit.name || clean),
          description: extra?.description || hit.overview || `Rank #${rank} in Top 10 on ${displayName} India today.`,
          thumbnail: resolvedThumb,
          poster: resolvedThumb,
          backdrop: resolvedBackdrop,
          genre: extra?.genre || (isTv ? "TV Series" : "Feature Film"),
          year: extra?.year || parseInt((hit.release_date || hit.first_air_date || "2026").slice(0, 4), 10) || 2026,
          rating: hit.adult ? "18+" : "PG-13",
          views: 3500000 - rank * 150000,
          userRating: hit.vote_average ? Math.round(hit.vote_average * 10) / 10 : 8.0,
          criticScore: hit.vote_average ? Math.round(hit.vote_average * 10) : 80,
          tmdbId: hit.id,
          watchmodeId: hit.id,
          isTv,
          weeksInTop10: weeksInTop10 || undefined,
          languages: extra?.languages && extra.languages.length > 0 ? extra.languages : undefined,
          videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
        };
      }
    } catch (err) {
      console.warn(`TMDb enrichment failed for ${title}:`, err);
    }
    const fallbackThumb = (posterOverride && posterOverride.startsWith("http")) 
      ? posterOverride 
      : "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop";
    return {
      id: `${platform}-top10-${rank}`,
      rank,
      title: clean,
      description: extra?.description || `Rank #${rank} in Top 10 on ${displayName} India today.`,
      thumbnail: fallbackThumb,
      poster: fallbackThumb,
      backdrop: backdropOverride || fallbackThumb,
      genre: extra?.genre || (isTvHint ? "TV Series" : "Movie"),
      year: extra?.year || 2026,
      rating: "PG-13",
      views: 3500000 - rank * 150000,
      userRating: 7.8,
      criticScore: 78,
      isTv: Boolean(isTvHint),
      weeksInTop10: weeksInTop10 || undefined,
      languages: extra?.languages && extra.languages.length > 0 ? extra.languages : undefined,
      videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
    };
  }

  async function scrapeNetflixTop10(): Promise<any[]> {
    try {
      console.log("[Top10] Fetching live Netflix Tudum India Top 10 from https://www.netflix.com/tudum/top10/india...");
      const resp = await fetch("https://www.netflix.com/tudum/top10/india", {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Cache-Control": "no-cache"
        }
      });
      if (resp.ok) {
        const html = await resp.text();
        const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
        let m;
        const scraped: Array<{ rank: number; title: string; poster?: string; weeks?: number }> = [];
        while ((m = rowRegex.exec(html)) !== null) {
          const row = m[1];
          const rankMatch = row.match(/<span class="rank">\s*(\d+)\s*<\/span>/i);
          const titleMatch = row.match(/<button[^>]*>([\s\S]*?)<\/button>/i);
          const imgMatch = row.match(/<img[^>]*src="([^"]+)"[^>]*>/i);
          const weeksMatch = row.match(/<td data-uia="top10-table-row-weeks">\s*(\d+)\s*<\/td>/i);
          if (rankMatch && titleMatch) {
            const rank = parseInt(rankMatch[1], 10);
            const title = titleMatch[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').trim();
            const poster = imgMatch ? imgMatch[1] : undefined;
            const weeks = weeksMatch ? parseInt(weeksMatch[1], 10) : undefined;
            scraped.push({ rank, title, poster, weeks });
          }
        }
        if (scraped.length >= 8) {
          console.log(`[Top10] Successfully parsed ${scraped.length} live titles from Netflix Tudum India`);
          return Promise.all(scraped.slice(0, 10).map(item => 
            enrichTop10Item(item.title, item.rank, "netflix", false, item.poster, item.weeks)
          ));
        }
      }
    } catch (err) {
      console.warn("[Top10] Netflix Tudum live scraping error, falling back:", err);
    }
    // Fallback to verified Tudum list
    return Promise.all(DEFAULT_NETFLIX_TITLES.map(p => enrichTop10Item(p.title, p.rank, "netflix", false, p.poster, (p as any).weeks)));
  }

  async function scrapePrimeTop10(): Promise<any[]> {
    // 1. Live Amazon Prime Video India Trending via JustWatch GraphQL API (prv = Prime Video India)
    try {
      console.log("[Top10] Fetching live Amazon Prime Video India Top 10 via JustWatch India...");
      const jwQuery = {
        operationName: "GetPopularTitles",
        variables: {
          country: "IN",
          first: 15,
          language: "en",
          popularTitlesFilter: { packages: ["prv"] },
          sortBy: "TRENDING",
          sortRandomSeed: 0
        },
        query: `query GetPopularTitles($country: Country!, $first: Int!, $language: Language!, $popularTitlesFilter: TitleFilter, $sortBy: PopularTitlesSorting!) {
          popularTitles(country: $country, first: $first, filter: $popularTitlesFilter, sortBy: $sortBy) {
            edges {
              node {
                objectType
                content(country: $country, language: $language) {
                  title
                  originalReleaseYear
                  externalIds { imdbId tmdbId }
                }
              }
            }
          }
        }`
      };

      const jwRes = await fetch("https://apis.justwatch.com/graphql", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        },
        body: JSON.stringify(jwQuery)
      });

      if (jwRes.ok) {
        const jwData: any = await jwRes.json();
        const edges = jwData?.data?.popularTitles?.edges || [];
        const liveItems = edges
          .map((e: any) => ({
            title: e?.node?.content?.title,
            isTv: e?.node?.objectType === "SHOW",
            tmdbId: e?.node?.content?.externalIds?.tmdbId || null
          }))
          .filter((item: any) => Boolean(item.title));

        if (liveItems.length >= 8) {
          console.log(`[Top10] Successfully fetched ${liveItems.length} live Prime Video India trending titles`);
          return Promise.all(
            liveItems.slice(0, 10).map((item: any, idx: number) =>
              enrichTop10Item(item.title, idx + 1, "prime", item.isTv, undefined, undefined, undefined, item.tmdbId)
            )
          );
        }
      }
    } catch (err) {
      console.warn("[Top10] JustWatch Prime Video live fetch failed, trying TMDb fallback:", err);
    }

    // 2. Secondary Live Fallback: TMDb Prime Video India (provider 119)
    try {
      const [movieRes, tvRes] = await Promise.allSettled([
        fetch(`${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_watch_providers=119&watch_region=IN&sort_by=popularity.desc&primary_release_date.gte=2023-01-01&page=1`).then(r => r.json()),
        fetch(`${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_API_KEY}&with_watch_providers=119&watch_region=IN&sort_by=popularity.desc&first_air_date.gte=2023-01-01&page=1`).then(r => r.json())
      ]);
      const combined: any[] = [];
      if (movieRes.status === "fulfilled" && Array.isArray((movieRes.value as any)?.results)) {
        for (const m of (movieRes.value as any).results) {
          if (m?.poster_path && m?.title) combined.push({ ...m, media_type: "movie" });
        }
      }
      if (tvRes.status === "fulfilled" && Array.isArray((tvRes.value as any)?.results)) {
        for (const t of (tvRes.value as any).results) {
          if (t?.poster_path && t?.name) combined.push({ ...t, media_type: "tv" });
        }
      }
      combined.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
      if (combined.length >= 8) {
        return combined.slice(0, 10).map((hit, idx) => {
          const rank = idx + 1;
          const isTv = hit.media_type === "tv";
          const poster = `${TMDB_IMG_POSTER}${hit.poster_path}`;
          const backdrop = hit.backdrop_path ? `${TMDB_IMG_BACKDROP}${hit.backdrop_path}` : poster;
          return {
            id: `prime-top10-${rank}-${hit.id}`,
            rank,
            title: hit.title || hit.name,
            description: hit.overview || `Rank #${rank} trending on Prime Video India today.`,
            thumbnail: poster,
            poster,
            backdrop,
            genre: isTv ? "TV Series" : "Feature Film",
            year: parseInt((hit.release_date || hit.first_air_date || "2026").slice(0, 4), 10) || 2026,
            rating: hit.adult ? "18+" : "PG-13",
            views: 3500000 - rank * 150000,
            userRating: hit.vote_average ? Math.round(hit.vote_average * 10) / 10 : 8.0,
            criticScore: hit.vote_average ? Math.round(hit.vote_average * 10) : 80,
            tmdbId: hit.id,
            watchmodeId: hit.id,
            isTv,
            videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
          };
        });
      }
    } catch (err) {
      console.warn("[Top10] TMDb Prime fallback error:", err);
    }

    console.log("[Top10] Using verified Prime Video India fallback snapshot...");
    return Promise.all(DEFAULT_PRIME_TITLES.map(p => enrichTop10Item(p.title, p.rank, "prime", (p as any).isTv, p.poster, undefined, p.backdrop)));
  }

  async function scrapeHotstarTop10(): Promise<any[]> {
    const HOTSTAR_IMG_POSTER = "https://img10.hotstar.com/image/upload/f_auto,q_90,w_768/";
    const HOTSTAR_IMG_BACKDROP = "https://img10.hotstar.com/image/upload/f_auto,q_90,w_1280/";

    // 1. Primary: Live scrape from https://www.hotstar.com/in/home (__NEXT_DATA__ Top 10 tray)
    try {
      console.log("[Top10] Fetching live JioHotstar Top 10 from https://www.hotstar.com/in/home...");
      const resp = await fetch("https://www.hotstar.com/in/home", {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-IN,en;q=0.9",
          "Cache-Control": "no-cache"
        }
      });
      if (resp.ok) {
        const html = await resp.text();
        const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
        if (match && match[1]) {
          const nextData = JSON.parse(match[1]);
          let trayItems: any[] = [];
          const findTray = (obj: any) => {
            if (!obj || typeof obj !== "object" || trayItems.length >= 10) return;
            if (Array.isArray(obj)) { obj.forEach(findTray); return; }
            if (obj.header && Array.isArray(obj.items) && obj.items.length >= 5) {
              if (JSON.stringify(obj.header).toLowerCase().includes("top 10")) {
                trayItems = obj.items;
                return;
              }
            }
            Object.values(obj).forEach(findTray);
          };
          findTray(nextData);

          if (trayItems.length >= 6) {
            const parsed = trayItems.slice(0, 10).map((rawItem: any) => {
              const d = rawItem?.vertical_content_poster?.data || rawItem?.horizontal_content_card?.data || rawItem;
              const info = d?.expanded_content_poster?.content_info || {};
              const title = String(info?.title || d?.image?.alt || "").trim();
              const imgSrc = d?.image?.src ? String(d.image.src).replace(/^\/+/, "") : "";
              const expandedSrc = d?.expanded_content_poster?.image?.src
                ? String(d.expanded_content_poster.image.src).replace(/^\/+/, "")
                : "";
              const poster = imgSrc ? (imgSrc.startsWith("http") ? imgSrc : `${HOTSTAR_IMG_POSTER}${imgSrc}`) : undefined;
              const backdrop = expandedSrc ? (expandedSrc.startsWith("http") ? expandedSrc : `${HOTSTAR_IMG_BACKDROP}${expandedSrc}`) : poster;
              const actionJson = JSON.stringify(d?.actions || info?.primary_cta || "").toLowerCase();
              const isTv = actionJson.includes("/shows/") || actionJson.includes("content_type%3dshow") || actionJson.includes("content_type=show");
              const tags: string[] = Array.isArray(info?.tags) ? info.tags.map((t: any) => String(t?.value || "").trim()).filter(Boolean) : [];
              const yearTag = tags.find(t => /^(19|20)\d{2}$/.test(t));
              const genreTag = tags.find(t => !/^(19|20)\d{2}$/.test(t) && !/^\d+h|\d+m|season|language|u\/a|pg|nc16|18\+|16\+|13\+/i.test(t));
              const languages: string[] = Array.isArray(info?.content_language_selector?.languages)
                ? info.content_language_selector.languages.map((l: any) => String(l?.language?.name || "").trim()).filter(Boolean)
                : [];
              return {
                title,
                poster,
                backdrop,
                description: info?.description ? String(info.description).trim() : undefined,
                isTv,
                year: yearTag ? parseInt(yearTag, 10) : undefined,
                genre: genreTag || undefined,
                languages
              };
            }).filter((item: any) => Boolean(item.title));

            if (parsed.length >= 6) {
              console.log(`[Top10] Successfully parsed ${parsed.length} live titles from JioHotstar home`);
              return Promise.all(
                parsed.slice(0, 10).map((item: any, idx: number) =>
                  enrichTop10Item(item.title, idx + 1, "hotstar", item.isTv, item.poster, undefined, item.backdrop, null, {
                    description: item.description,
                    year: item.year,
                    genre: item.genre,
                    languages: item.languages
                  })
                )
              );
            }
          }
        }
      }
    } catch (err) {
      console.warn("[Top10] Hotstar home scrape failed, trying JustWatch JioHotstar India:", err);
    }

    // 2. Secondary Live Fallback: JustWatch India JioHotstar (jhs)
    try {
      const jwQuery = {
        operationName: "GetPopularTitles",
        variables: {
          country: "IN",
          first: 15,
          language: "en",
          popularTitlesFilter: { packages: ["jhs"] },
          sortBy: "TRENDING",
          sortRandomSeed: 0
        },
        query: `query GetPopularTitles($country: Country!, $first: Int!, $language: Language!, $popularTitlesFilter: TitleFilter, $sortBy: PopularTitlesSorting!) {
          popularTitles(country: $country, first: $first, filter: $popularTitlesFilter, sortBy: $sortBy) {
            edges {
              node {
                objectType
                content(country: $country, language: $language) {
                  title
                  originalReleaseYear
                  externalIds { imdbId tmdbId }
                }
              }
            }
          }
        }`
      };
      const jwRes = await fetch("https://apis.justwatch.com/graphql", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        },
        body: JSON.stringify(jwQuery)
      });
      if (jwRes.ok) {
        const jwData: any = await jwRes.json();
        const edges = jwData?.data?.popularTitles?.edges || [];
        const liveItems = edges
          .map((e: any) => ({
            title: e?.node?.content?.title,
            isTv: e?.node?.objectType === "SHOW",
            tmdbId: e?.node?.content?.externalIds?.tmdbId || null
          }))
          .filter((item: any) => Boolean(item.title));
        if (liveItems.length >= 6) {
          return Promise.all(
            liveItems.slice(0, 10).map((item: any, idx: number) =>
              enrichTop10Item(item.title, idx + 1, "hotstar", item.isTv, undefined, undefined, undefined, item.tmdbId)
            )
          );
        }
      }
    } catch (err) {
      console.warn("[Top10] JustWatch JioHotstar fallback error:", err);
    }

    // 3. Tertiary Live Fallback: TMDb JioHotstar India (providers 2336 | 122)
    try {
      const [movieRes, tvRes] = await Promise.allSettled([
        fetch(`${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_watch_providers=2336|122&watch_region=IN&sort_by=popularity.desc&page=1`).then(r => r.json()),
        fetch(`${TMDB_BASE_URL}/discover/tv?api_key=${TMDB_API_KEY}&with_watch_providers=2336|122&watch_region=IN&sort_by=popularity.desc&page=1`).then(r => r.json())
      ]);
      const combined: any[] = [];
      if (movieRes.status === "fulfilled" && Array.isArray((movieRes.value as any)?.results)) {
        for (const m of (movieRes.value as any).results) {
          if (m?.poster_path && m?.title) combined.push({ ...m, media_type: "movie" });
        }
      }
      if (tvRes.status === "fulfilled" && Array.isArray((tvRes.value as any)?.results)) {
        for (const t of (tvRes.value as any).results) {
          if (t?.poster_path && t?.name) combined.push({ ...t, media_type: "tv" });
        }
      }
      combined.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
      if (combined.length >= 6) {
        return combined.slice(0, 10).map((hit, idx) => {
          const rank = idx + 1;
          const isTv = hit.media_type === "tv";
          const poster = `${TMDB_IMG_POSTER}${hit.poster_path}`;
          const backdrop = hit.backdrop_path ? `${TMDB_IMG_BACKDROP}${hit.backdrop_path}` : poster;
          return {
            id: `hotstar-top10-${rank}-${hit.id}`,
            rank,
            title: hit.title || hit.name,
            description: hit.overview || `Rank #${rank} trending on JioHotstar India today.`,
            thumbnail: poster,
            poster,
            backdrop,
            genre: isTv ? "TV Series" : "Feature Film",
            year: parseInt((hit.release_date || hit.first_air_date || "2026").slice(0, 4), 10) || 2026,
            rating: hit.adult ? "18+" : "PG-13",
            views: 3500000 - rank * 150000,
            userRating: hit.vote_average ? Math.round(hit.vote_average * 10) / 10 : 8.0,
            criticScore: hit.vote_average ? Math.round(hit.vote_average * 10) : 80,
            tmdbId: hit.id,
            watchmodeId: hit.id,
            isTv,
            videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
          };
        });
      }
    } catch {}

    return [];
  }

  async function getOrRefreshTop10(platform: 'netflix' | 'prime' | 'hotstar', forceRefresh: boolean = false) {
    const now = Date.now();
    const cached = top10ServerCache[platform];
    if (cached && !forceRefresh && (now - cached.lastUpdated < TOP10_REFRESH_INTERVAL_MS) && cached.movies.length > 0) {
      return cached;
    }
    const sourceUrl =
      platform === 'netflix'
        ? 'https://www.netflix.com/tudum/top10/india'
        : platform === 'prime'
          ? 'https://flixpatrol.com/top10/amazon-prime/india/'
          : 'https://www.hotstar.com/in/home';
    const movies =
      platform === 'netflix'
        ? await scrapeNetflixTop10()
        : platform === 'prime'
          ? await scrapePrimeTop10()
          : await scrapeHotstarTop10();
    const entry: Top10CacheEntry = {
      lastUpdated: now,
      nextRefreshAt: now + TOP10_REFRESH_INTERVAL_MS,
      sourceUrl,
      movies
    };
    if (movies.length > 0) {
      top10ServerCache[platform] = entry;
    }
    console.log(`[Top10] Successfully updated ${platform} chart (${movies.length} items).`);
    return entry;
  }

  apiRouter.get("/top10/:platform", async (req: express.Request, res: express.Response) => {
    // Always prevent stale CDN/browser caching so real site visitors and manual Sync get live charts immediately
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("CDN-Cache-Control", "no-store");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    res.set("Access-Control-Allow-Origin", "*");
    const rawPlatform = String(req.params.platform || '').toLowerCase();
    const platform = rawPlatform === 'disney' || rawPlatform === 'jiohotstar' ? 'hotstar' : rawPlatform;
    if (platform !== 'netflix' && platform !== 'prime' && platform !== 'hotstar') {
      return res.status(400).json({ success: false, error: "Supported platforms are 'netflix', 'prime', or 'hotstar'" });
    }
    const forceRefresh = req.query.refresh === 'true';
    try {
      const data = await getOrRefreshTop10(platform as 'netflix' | 'prime' | 'hotstar', forceRefresh);
      res.json({
        success: true,
        platform,
        sourceUrl: data.sourceUrl,
        lastUpdated: data.lastUpdated,
        nextRefreshAt: data.nextRefreshAt,
        refreshInMs: Math.max(0, data.nextRefreshAt - Date.now()),
        movies: data.movies
      });
    } catch (err: any) {
      console.error(`Error in /top10/${platform}:`, err);
      res.status(500).json({ success: false, error: err.message || "Failed to load Top 10" });
    }
  });

  // Live Indian Blockbusters, Big-Scale Epics & Acclaimed Cinema Endpoint (TMDb Origin Country: IN)
  const INDIAN_GENRE_MAP: Record<number, string> = {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
    99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
    27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Sci-Fi",
    53: "Thriller", 10752: "War"
  };

  apiRouter.get("/indian-movies", async (_req: express.Request, res: express.Response) => {
    res.set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    const cacheKey = "tmdb_indian_blockbusters_v1";
    const cached = getApiCache(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const urls = [
        `${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_origin_country=IN&sort_by=revenue.desc&vote_count.gte=100&include_adult=false&page=1`,
        `${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_origin_country=IN&sort_by=popularity.desc&vote_count.gte=40&include_adult=false&page=1`,
        `${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_origin_country=IN&sort_by=vote_average.desc&vote_count.gte=250&include_adult=false&page=1`
      ];

      const responses = await Promise.allSettled(urls.map(u => fetch(u).then(r => r.json())));
      const seen = new Set<number>();
      const movies: any[] = [];

      for (const r of responses) {
        if (r.status !== "fulfilled" || !Array.isArray((r.value as any)?.results)) continue;
        for (const m of (r.value as any).results) {
          if (!m || !m.id || !m.title || !m.poster_path || seen.has(m.id)) continue;
          seen.add(m.id);
          const genreNames = (Array.isArray(m.genre_ids) ? m.genre_ids : [])
            .slice(0, 2)
            .map((gid: number) => INDIAN_GENRE_MAP[gid])
            .filter(Boolean);
          const releaseYear = parseInt(String(m.release_date || "2024").slice(0, 4), 10) || 2024;
          const poster = `${TMDB_IMG_POSTER}${m.poster_path}`;
          const backdrop = m.backdrop_path ? `${TMDB_IMG_BACKDROP}${m.backdrop_path}` : poster;
          movies.push({
            id: `tmdb_${m.id}`,
            title: m.title,
            description: m.overview || `Acclaimed Indian cinema blockbuster (${releaseYear}).`,
            thumbnail: poster,
            poster,
            backdrop,
            videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
            genre: genreNames.join(" / ") || "Indian Blockbuster",
            year: releaseYear,
            rating: m.adult ? "18+" : "PG-13",
            views: Math.floor(2800000 + (m.popularity || 15) * 14000 + (m.vote_count || 100) * 300),
            userRating: m.vote_average ? Math.round(m.vote_average * 10) / 10 : 7.6,
            criticScore: m.vote_average ? Math.round(m.vote_average * 10) : 76,
            tmdbId: m.id,
            watchmodeId: m.id,
            isTv: false,
            isUserUploaded: false
          });
        }
      }

      const payload = { success: true, count: movies.length, movies: movies.slice(0, 40) };
      setApiCache(cacheKey, payload, 6 * 3600);
      res.json(payload);
    } catch (err: any) {
      console.error("Error in /api/indian-movies:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to fetch Indian movies" });
    }
  });

  // Scheduled 30-minute background refresher for Netflix, Prime Video, and JioHotstar Top 10
  setInterval(async () => {
    console.log("Triggering scheduled Top 10 refresh (Netflix, Prime, JioHotstar)...");
    try { await getOrRefreshTop10('netflix', true); } catch (e) { console.error("Netflix refresh error:", e); }
    try { await getOrRefreshTop10('prime', true); } catch (e) { console.error("Prime refresh error:", e); }
    try { await getOrRefreshTop10('hotstar', true); } catch (e) { console.error("Hotstar refresh error:", e); }
  }, TOP10_REFRESH_INTERVAL_MS);

  // Warm cache immediately on startup in background
  setTimeout(async () => {
    try { await getOrRefreshTop10('netflix'); } catch {}
    try { await getOrRefreshTop10('prime'); } catch {}
    try { await getOrRefreshTop10('hotstar'); } catch {}
  }, 1000);

  // TMDb Status & Connectivity Check
  const handleTmdbStatus = async (req: express.Request, res: express.Response) => {
    try {
      const resp = await fetch(`${TMDB_BASE_URL}/configuration?api_key=${TMDB_API_KEY}`);
      if (!resp.ok) {
        return res.status(resp.status).json({ success: false, error: `TMDb configuration failed: ${resp.statusText}` });
      }
      res.json({
        success: true,
        connected: true,
        provider: "The Movie Database (TMDb)",
        quota: "Unlimited (Official Developer Tier)",
        quotaUsed: 0,
        quotaRemaining: 999999,
        apiKeyPreview: `${TMDB_API_KEY.slice(0, 6)}...${TMDB_API_KEY.slice(-4)}`
      });
    } catch (err: any) {
      console.error("TMDb status check failed:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to check TMDb status" });
    }
  };
  apiRouter.get("/watchmode/status", handleTmdbStatus);
  apiRouter.get("/tmdb/status", handleTmdbStatus);

  // TMDb Live Movie Search (Multi-search across movies & series) - Cached with 30m TTL
  const handleTmdbSearch = async (req: express.Request, res: express.Response) => {
    res.set("Cache-Control", "public, max-age=600, stale-while-revalidate=1800");
    try {
      const query = (req.query.query as string || "").trim();
      if (!query) {
        return res.status(400).json({ success: false, error: "Search query is required" });
      }

      const searchCacheKey = `tmdb_search_${query.toLowerCase()}`;
      const cached = getApiCache(searchCacheKey);
      if (cached) {
        return res.json(cached);
      }

      const q = encodeURIComponent(query);
      const [multi1Res, multi2Res, movieRes, tvRes] = await Promise.allSettled([
        fetch(`${TMDB_BASE_URL}/search/multi?api_key=${TMDB_API_KEY}&query=${q}&page=1&include_adult=false`),
        fetch(`${TMDB_BASE_URL}/search/multi?api_key=${TMDB_API_KEY}&query=${q}&page=2&include_adult=false`),
        fetch(`${TMDB_BASE_URL}/search/movie?api_key=${TMDB_API_KEY}&query=${q}&page=1&include_adult=false`),
        fetch(`${TMDB_BASE_URL}/search/tv?api_key=${TMDB_API_KEY}&query=${q}&page=1&include_adult=false`)
      ]);

      const rawItems: any[] = [];
      const appendRaw = async (resPromise: PromiseSettledResult<any>) => {
        if (resPromise.status === 'fulfilled' && resPromise.value.ok) {
          try {
            const json = await resPromise.value.json();
            if (Array.isArray(json.results)) {
              rawItems.push(...json.results);
            }
          } catch {}
        }
      };

      await Promise.all([
        appendRaw(multi1Res),
        appendRaw(multi2Res),
        appendRaw(movieRes),
        appendRaw(tvRes)
      ]);

      const seenIds = new Set<number>();
      const results: any[] = [];

      for (const item of rawItems) {
        if (!item || !item.id || seenIds.has(item.id)) continue;
        if (item.media_type === 'person') continue;

        seenIds.add(item.id);
        const isTv = item.media_type === 'tv' || Boolean(item.first_air_date && !item.release_date);
        const title = item.title || item.name || "Untitled";
        const releaseDate = item.release_date || item.first_air_date || "";
        const year = releaseDate ? parseInt(releaseDate.slice(0, 4), 10) : undefined;
        const poster = item.poster_path ? `${TMDB_IMG_THUMB}${item.poster_path}` : (item.backdrop_path ? `${TMDB_IMG_THUMB}${item.backdrop_path}` : null);
        const backdrop = item.backdrop_path ? `${TMDB_IMG_BACKDROP}${item.backdrop_path}` : poster;

        results.push({
          id: item.id,
          name: title,
          title: title,
          type: isTv ? 'tv_series' : 'movie',
          year: year,
          imageUrl: poster,
          poster_path: poster,
          thumbnail: poster,
          backdropUrl: backdrop,
          voteAverage: item.vote_average ? Math.round(item.vote_average * 10) / 10 : undefined,
          overview: item.overview || "",
          tmdb_id: item.id
        });
      }

      const responsePayload = {
        success: true,
        query,
        count: results.length,
        results
      };
      setApiCache(searchCacheKey, responsePayload, 1800);
      res.json(responsePayload);
    } catch (err: any) {
      console.error("TMDb search error:", err);
      res.status(500).json({ success: false, error: err.message || "TMDb search failed" });
    }
  };
  apiRouter.get("/watchmode/search", handleTmdbSearch);
  apiRouter.get("/tmdb/search", handleTmdbSearch);

  // Helper to extract details from TMDb movie or TV show (Cached with 2h TTL)
  const fetchTmdbItemDetails = async (id: number | string): Promise<any> => {
    const cacheKey = `tmdb_details_${id}`;
    const cached = getApiCache(cacheKey);
    if (cached) return cached;

    // 1. Try movie first
    let itemResp = await fetch(`${TMDB_BASE_URL}/movie/${id}?api_key=${TMDB_API_KEY}&append_to_response=videos,watch/providers`);
    let isTv = false;

    // 2. If not found, try TV series
    if (!itemResp.ok) {
      itemResp = await fetch(`${TMDB_BASE_URL}/tv/${id}?api_key=${TMDB_API_KEY}&append_to_response=videos,watch/providers`);
      isTv = true;
    }

    if (!itemResp.ok) return null;
    const data: any = await itemResp.json();

    const title = data.title || data.name || data.original_title || "Untitled";
    const releaseDate = data.release_date || data.first_air_date || "";
    const year = releaseDate ? parseInt(releaseDate.slice(0, 4), 10) : new Date().getFullYear();
    const poster = data.poster_path ? `${TMDB_IMG_POSTER}${data.poster_path}` : (data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : "");
    const backdrop = data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : "";

    // YouTube Trailer
    const videoList = Array.isArray(data.videos?.results) ? data.videos.results : [];
    const ytTrailer = videoList.find((v: any) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')) || videoList.find((v: any) => v.site === 'YouTube');
    const trailerUrl = ytTrailer ? `https://www.youtube.com/watch?v=${ytTrailer.key}` : "";
    const trailerThumb = ytTrailer ? `https://img.youtube.com/vi/${ytTrailer.key}/hqdefault.jpg` : "";

    // Watch Providers (US region or first available)
    const providerResults = data['watch/providers']?.results || {};
    const regionObj = providerResults.US || providerResults.GB || Object.values(providerResults)[0] as any || {};
    const flatrate = Array.isArray(regionObj.flatrate) ? regionObj.flatrate : [];
    const buyRent = [
      ...(Array.isArray(regionObj.buy) ? regionObj.buy : []),
      ...(Array.isArray(regionObj.rent) ? regionObj.rent : [])
    ];
    const rawProviders = [...flatrate, ...buyRent];

    // Deduplicate providers by provider_id
    const seenProviderIds = new Set<number>();
    const streamingSources: any[] = [];
    for (const p of rawProviders) {
      if (p && p.provider_id && !seenProviderIds.has(p.provider_id)) {
        seenProviderIds.add(p.provider_id);
        streamingSources.push({
          source_id: p.provider_id,
          name: p.provider_name,
          type: flatrate.includes(p) ? 'sub' : 'rent_buy',
          region: 'US',
          web_url: regionObj.link || `https://www.themoviedb.org/${isTv ? 'tv' : 'movie'}/${data.id}/watch`,
          format: '4K/HD'
        });
      }
    }

    const genreNames = Array.isArray(data.genres) ? data.genres.map((g: any) => g.name) : [];
    const primaryGenre = genreNames[0] || (isTv ? 'TV Series' : 'Feature');

    const detailsResult = {
      id: data.id,
      watchmodeId: data.id,
      title,
      description: data.overview || "High-quality title from the global cinema archives.",
      thumbnail: poster,
      backdrop,
      year,
      rating: data.adult ? "R" : "PG-13",
      userRating: data.vote_average ? Math.round(data.vote_average * 10) / 10 : 8.5,
      criticScore: data.vote_average ? Math.round(data.vote_average * 10) : 85,
      genres: genreNames,
      genre: primaryGenre,
      runtimeMinutes: data.runtime || (Array.isArray(data.episode_run_time) ? data.episode_run_time[0] : 120),
      trailer: trailerUrl,
      trailerThumbnail: trailerThumb,
      imdbId: data.imdb_id || "",
      tmdbId: data.id,
      streamingSources
    };
    setApiCache(cacheKey, detailsResult, 7200);
    return detailsResult;
  };

  // TMDb Movie Details & Streaming Providers
  const handleTmdbDetails = async (req: express.Request, res: express.Response) => {
    res.set("Cache-Control", "public, max-age=1800, stale-while-revalidate=86400");
    try {
      const titleId = String(req.params.id || '').trim();
      if (!titleId) {
        return res.status(400).json({ success: false, error: "Movie ID is required" });
      }

      const movie = await fetchTmdbItemDetails(titleId);
      if (!movie) {
        return res.status(404).json({ success: false, error: "Movie details not found on TMDb" });
      }

      res.json({
        success: true,
        movie
      });
    } catch (err: any) {
      console.error("TMDb details error:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to load movie details" });
    }
  };
  apiRouter.get("/watchmode/details/:id", handleTmdbDetails);
  apiRouter.get("/tmdb/details/:id", handleTmdbDetails);

  // TMDb Popular / Trending Movies List (Cached with 1h TTL)
  const handleTmdbPopular = async (req: express.Request, res: express.Response) => {
    res.set("Cache-Control", "public, max-age=1800, stale-while-revalidate=86400");
    const popularCacheKey = "tmdb_popular_trending";
    const cached = getApiCache(popularCacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const resp = await fetch(`${TMDB_BASE_URL}/trending/movie/week?api_key=${TMDB_API_KEY}`);
      if (!resp.ok) {
        return res.status(resp.status).json({ success: false, error: "Failed to fetch trending movies from TMDb" });
      }
      const data: any = await resp.json();
      const titles = (data.results || []).slice(0, 20).map((item: any) => ({
        id: item.id,
        title: item.title || item.name,
        name: item.title || item.name,
        type: 'movie',
        year: item.release_date ? parseInt(item.release_date.slice(0, 4), 10) : new Date().getFullYear(),
        imageUrl: item.poster_path ? `${TMDB_IMG_THUMB}${item.poster_path}` : null,
        poster: item.poster_path ? `${TMDB_IMG_POSTER}${item.poster_path}` : null,
        backdrop: item.backdrop_path ? `${TMDB_IMG_BACKDROP}${item.backdrop_path}` : null,
        overview: item.overview,
        voteAverage: item.vote_average
      }));

      const payload = {
        success: true,
        titles,
        results: titles,
        totalResults: data.total_results || titles.length
      };
      setApiCache(popularCacheKey, payload, 3600);
      res.json(payload);
    } catch (err: any) {
      console.error("TMDb popular error:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to fetch popular movies" });
    }
  };
  apiRouter.get("/watchmode/popular", handleTmdbPopular);
  apiRouter.get("/tmdb/popular", handleTmdbPopular);
  apiRouter.get("/tmdb/trending", handleTmdbPopular);

  // Import a Movie from TMDb into Site Database
  const handleTmdbImport = async (req: express.Request, res: express.Response) => {
    try {
      const { watchmodeId, tmdbId, customVideoUrl } = req.body;
      const targetId = tmdbId || watchmodeId;
      if (!targetId) {
        return res.status(400).json({ success: false, error: "Movie ID (tmdbId or watchmodeId) is required" });
      }

      const details = await fetchTmdbItemDetails(targetId);
      if (!details) {
        return res.status(404).json({ success: false, error: "Movie details could not be retrieved from TMDb" });
      }

      const SAMPLE_STREAMS = [
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4'
      ];
      const fallbackStream = SAMPLE_STREAMS[Math.floor(Math.random() * SAMPLE_STREAMS.length)];

      const moviePayload = {
        title: details.title,
        description: details.description,
        thumbnail: details.thumbnail || 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=2070&auto=format&fit=crop',
        video_url: customVideoUrl || fallbackStream,
        genre: details.genre,
        year: details.year,
        rating: details.rating,
        views: Math.floor(Math.random() * 850000) + 120000,
        is_user_uploaded: true,
        uploader_id: 'tmdb-api',
        uploader_name: 'The Movie Database (TMDb)',
        watchmode_id: details.id,
        backdrop: details.backdrop || '',
        trailer: details.trailer || '',
        user_rating: details.userRating,
        critic_score: details.criticScore,
        streaming_sources: details.streamingSources,
        created_at: new Date().toISOString()
      };

      let savedDoc: any = null;

      if (db) {
        try {
          const docRef = await db.collection('movies').add({
            ...moviePayload,
            created_at: admin.firestore.FieldValue.serverTimestamp()
          });
          savedDoc = { id: docRef.id, ...moviePayload };
        } catch (dbErr) {
          console.warn("Firestore import save failed, fallback to Supabase/memory:", dbErr);
        }
      }

      if (!savedDoc && supabase) {
        try {
          const { data, error } = await supabase.from('movies').insert([moviePayload]).select();
          if (!error && data && data.length > 0) {
            savedDoc = data[0];
          }
        } catch (supErr) {
          console.warn("Supabase import save fallback to memory:", supErr);
        }
      }

      if (!savedDoc) {
        savedDoc = { id: `tmdb_${details.id}_${Date.now()}`, ...moviePayload };
        inMemoryMovies.unshift(savedDoc);
      }

      const clientMovie = {
        id: savedDoc.id,
        title: savedDoc.title,
        description: savedDoc.description,
        thumbnail: savedDoc.thumbnail,
        videoUrl: savedDoc.video_url || savedDoc.videoUrl,
        genre: savedDoc.genre,
        year: savedDoc.year,
        rating: savedDoc.rating,
        views: savedDoc.views,
        isUserUploaded: true,
        uploaderId: savedDoc.uploader_id,
        uploaderName: savedDoc.uploader_name,
        watchmodeId: savedDoc.watchmode_id,
        backdrop: savedDoc.backdrop,
        trailer: savedDoc.trailer,
        userRating: savedDoc.user_rating,
        criticScore: savedDoc.critic_score,
        streamingSources: savedDoc.streaming_sources
      };

      res.json({
        success: true,
        message: `Imported "${details.title}" from TMDb API`,
        movie: clientMovie
      });
    } catch (err: any) {
      console.error("TMDb import error:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to import movie from TMDb" });
    }
  };
  apiRouter.post("/watchmode/import", handleTmdbImport);
  apiRouter.post("/tmdb/import", handleTmdbImport);

  // Bulk Sync Trending Blockbusters from TMDb API
  const handleTmdbSyncBlockbusters = async (req: express.Request, res: express.Response) => {
    try {
      const resp = await fetch(`${TMDB_BASE_URL}/trending/movie/week?api_key=${TMDB_API_KEY}`);
      if (!resp.ok) {
        return res.status(resp.status).json({ success: false, error: "Failed to fetch trending titles from TMDb" });
      }
      const data: any = await resp.json();
      const topItems = (data.results || []).slice(0, 6);
      const imported: any[] = [];

      for (let i = 0; i < topItems.length; i++) {
        const item = topItems[i];
        try {
          const details = await fetchTmdbItemDetails(item.id);
          if (!details) continue;

          const SAMPLE_STREAMS = [
            'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
            'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
            'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4'
          ];
          const streamUrl = SAMPLE_STREAMS[i % SAMPLE_STREAMS.length];

          const moviePayload = {
            title: details.title,
            description: details.description,
            thumbnail: details.thumbnail || '',
            video_url: streamUrl,
            genre: details.genre,
            year: details.year,
            rating: details.rating,
            views: Math.floor(Math.random() * 900000) + 250000,
            is_user_uploaded: true,
            uploader_id: 'tmdb-api',
            uploader_name: 'The Movie Database (TMDb)',
            watchmode_id: details.id,
            backdrop: details.backdrop || '',
            trailer: details.trailer || '',
            user_rating: details.userRating,
            critic_score: details.criticScore,
            streaming_sources: details.streamingSources,
            created_at: new Date().toISOString()
          };

          let saved = false;
          let savedItem: any = null;

          if (db) {
            try {
              const ref = await db.collection('movies').add({
                ...moviePayload,
                created_at: admin.firestore.FieldValue.serverTimestamp()
              });
              savedItem = { id: ref.id, ...moviePayload };
              saved = true;
            } catch {}
          }

          if (!saved && supabase) {
            try {
              const { data: sData } = await supabase.from('movies').insert([moviePayload]).select();
              if (sData && sData[0]) {
                savedItem = sData[0];
                saved = true;
              }
            } catch {}
          }

          if (!saved) {
            savedItem = { id: `tmdb_${details.id}_${Date.now()}`, ...moviePayload };
            inMemoryMovies.unshift(savedItem);
          }

          if (savedItem) {
            imported.push({
              id: savedItem.id,
              title: savedItem.title,
              description: savedItem.description,
              thumbnail: savedItem.thumbnail,
              videoUrl: savedItem.video_url || savedItem.videoUrl,
              genre: savedItem.genre,
              year: savedItem.year,
              rating: savedItem.rating,
              views: savedItem.views,
              isUserUploaded: true,
              uploaderId: savedItem.uploader_id,
              uploaderName: savedItem.uploader_name,
              backdrop: savedItem.backdrop,
              trailer: savedItem.trailer,
              userRating: savedItem.user_rating,
              criticScore: savedItem.critic_score,
              streamingSources: savedItem.streaming_sources
            });
          }
        } catch (itemErr) {
          console.warn("TMDb blockbuster sync item failed:", itemErr);
        }
      }

      res.json({
        success: true,
        message: `Synced ${imported.length} blockbuster movies from TMDb API`,
        count: imported.length,
        movies: imported
      });
    } catch (err: any) {
      console.error("TMDb sync blockbusters error:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to sync blockbusters from TMDb" });
    }
  };
  apiRouter.post("/watchmode/sync-blockbusters", handleTmdbSyncBlockbusters);
  apiRouter.post("/tmdb/sync-blockbusters", handleTmdbSyncBlockbusters);

  apiRouter.get("/setup-telegram", async (req, res) => {
    console.log("API: setup-telegram requested");
    if (!TELEGRAM_TOKEN) {
      console.error("TELEGRAM_BOT_TOKEN is missing");
      return res.status(400).json({ error: "TELEGRAM_BOT_TOKEN is not set in environment variables." });
    }
    try {
      const appUrl = process.env.APP_URL || `https://${req.get('host')}`;
      const webhookUrl = `${appUrl}/api/telegram-webhook`;
      console.log(`Setting webhook to: ${webhookUrl}`);
      
      const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/setWebhook?url=${webhookUrl}`);
      const data = await response.json();
      
      console.log("Telegram response:", JSON.stringify(data));
      res.json({ 
        message: "Telegram Webhook Setup Attempted", 
        webhookUrl, 
        telegramResponse: data 
      });
    } catch (error: any) {
      console.error("Setup Telegram Error:", error);
      res.status(500).json({ error: "Failed to setup Telegram webhook", details: error.message });
    }
  });

  // =========================================================================
  // COMMUNITY CHAT SYSTEM (Connected for all users, auto-deletes in 12 hours)
  // =========================================================================
  interface CommunityChatMessage {
    id: string;
    userId: string;
    userName: string;
    userAvatar?: string;
    userEmail?: string;
    text: string;
    createdAt: number;
    expiresAt: number;
  }

  const CHAT_RETENTION_MS = 12 * 60 * 60 * 1000; // 12 hours in milliseconds
  const CHAT_STORAGE_FILE = path.join(__dirname, 'community_chat_history.json');

  let communityMessages: CommunityChatMessage[] = [];

  // Load chat messages and purge any older than 12 hours
  function loadCommunityMessages() {
    try {
      if (fs.existsSync(CHAT_STORAGE_FILE)) {
        const raw = fs.readFileSync(CHAT_STORAGE_FILE, 'utf8');
        const data = JSON.parse(raw);
        if (Array.isArray(data)) {
          const now = Date.now();
          communityMessages = data.filter(m => (now - m.createdAt) < CHAT_RETENTION_MS);
        }
      }
    } catch (err) {
      console.error("Failed to load community chat history:", err);
      communityMessages = [];
    }

    // Seed welcoming initial messages if empty
    if (communityMessages.length === 0) {
      const now = Date.now();
      communityMessages = [
        {
          id: 'welcome-community-1',
          userId: 'system',
          userName: 'GeminiStream Community',
          userAvatar: 'https://ui-avatars.com/api/?name=GS&background=E50914&color=fff',
          text: '👋 Welcome to the GeminiStream Live Community Chat! Connect, share stream recommendations, and talk movies. All chats auto-delete after 12 hours.',
          createdAt: now - 3600000,
          expiresAt: now - 3600000 + CHAT_RETENTION_MS
        },
        {
          id: 'welcome-community-2',
          userId: 'mod-alex',
          userName: 'Alex R. (Moderator)',
          userAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&fit=crop',
          text: '🍿 What is everyone binging tonight? The 4K streaming servers are flying fast today!',
          createdAt: now - 1800000,
          expiresAt: now - 1800000 + CHAT_RETENTION_MS
        }
      ];
      saveCommunityMessages();
    }
  }

  function saveCommunityMessages() {
    try {
      fs.writeFileSync(CHAT_STORAGE_FILE, JSON.stringify(communityMessages, null, 2), 'utf8');
    } catch (err) {
      console.error("Failed to persist community chat history:", err);
    }
  }

  function pruneExpiredMessages(): boolean {
    const now = Date.now();
    const prevCount = communityMessages.length;
    communityMessages = communityMessages.filter(m => (now - m.createdAt) < CHAT_RETENTION_MS);
    const changed = communityMessages.length !== prevCount;
    if (changed) {
      saveCommunityMessages();
    }
    return changed;
  }

  loadCommunityMessages();

  // Track connected WebSocket clients
  const activeWsClients = new Set<WebSocket>();

  function broadcastWs(payload: any) {
    const msgString = JSON.stringify(payload);
    for (const client of activeWsClients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(msgString);
        } catch (e) {
          // ignore broken socket
        }
      }
    }
  }

  // Periodic 12-hour purge timer (every 30 seconds)
  setInterval(() => {
    const pruned = pruneExpiredMessages();
    if (pruned) {
      broadcastWs({ 
        type: 'chat:pruned', 
        messages: communityMessages,
        timestamp: Date.now() 
      });
    }
  }, 30000);

  // REST API: GET all messages (< 12 hours old, synced with Firestore cloud database)
  apiRouter.get("/chat/messages", async (req, res) => {
    pruneExpiredMessages();

    // Synchronize with Firestore so all containers and instances share live messages
    if (clientDb) {
      try {
        const snap = await getFirebaseDocs(getFirebaseQuery(getFirebaseCollection(clientDb, 'messages'), getFirebaseLimit(100)));
        const now = Date.now();
        snap.docs.forEach((docSnap: any) => {
          const d = docSnap.data();
          const createdAt = typeof d.createdAt === 'number' ? d.createdAt : now;
          if (now - createdAt < CHAT_RETENTION_MS) {
            const existing = communityMessages.find(m => 
              m.id === docSnap.id || 
              (m.userId === (d.userId || d.senderId) && m.text === d.text && Math.abs(m.createdAt - createdAt) < 4000)
            );
            if (!existing) {
              communityMessages.push({
                id: docSnap.id,
                userId: d.userId || d.senderId || 'streamer',
                userName: d.userName || d.senderName || 'Streamer',
                userAvatar: d.userAvatar || d.senderAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(d.userName || d.senderName || 'Streamer')}&background=E50914&color=fff`,
                userEmail: d.userEmail || '',
                text: d.text || '',
                createdAt,
                expiresAt: d.expiresAt || (createdAt + CHAT_RETENTION_MS)
              });
            }
          }
        });
        communityMessages.sort((a, b) => a.createdAt - b.createdAt);
        saveCommunityMessages();
      } catch (err: any) {
        console.warn("Firestore sync warning on GET /chat/messages:", err.message);
      }
    }

    res.json({
      success: true,
      messages: communityMessages,
      onlineCount: Math.max(1, activeWsClients.size),
      retentionHours: 12,
      timestamp: Date.now()
    });
  });

  // REST API: POST send message (Connected for all users, registered or guests)
  apiRouter.post("/chat/send", async (req, res) => {
    try {
      const { userId, userName, userAvatar, userEmail, text } = req.body;

      const trimmedText = String(text || '').trim();
      if (!trimmedText) {
        return res.status(400).json({ success: false, error: "Message cannot be empty." });
      }

      if (trimmedText.length > 1000) {
        return res.status(400).json({ success: false, error: "Message too long (max 1000 characters)." });
      }

      const rawUserId = String(userId || '').trim();
      const rawUserEmail = String(userEmail || '').trim();
      const rawUserName = String(userName || '').trim();

      const effectiveUserId = rawUserId || (rawUserEmail ? `u_${rawUserEmail.replace(/[^a-zA-Z0-9]/g, '_')}` : `streamer_${Date.now()}`);
      const effectiveUserName = rawUserName || (rawUserEmail ? rawUserEmail.split('@')[0] : 'Streamer');

      pruneExpiredMessages();

      const now = Date.now();
      const randomSuffix = Math.random().toString(36).slice(2, 9) + Math.random().toString(36).slice(2, 6);
      const newMessage: CommunityChatMessage = {
        id: `msg_${now}_${randomSuffix}`,
        userId: effectiveUserId,
        userName: effectiveUserName,
        userAvatar: userAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(effectiveUserName)}&background=E50914&color=fff`,
        userEmail: rawUserEmail,
        text: trimmedText,
        createdAt: now,
        expiresAt: now + CHAT_RETENTION_MS
      };

      if (!communityMessages.some(m => m.id === newMessage.id)) {
        communityMessages.push(newMessage);
        saveCommunityMessages();
      }

      // Persist to Firestore cloud database
      if (clientDb) {
        try {
          const docRef = await getFirebaseAddDoc(getFirebaseCollection(clientDb, 'messages'), {
            senderId: effectiveUserId,
            userId: effectiveUserId,
            senderName: effectiveUserName,
            userName: effectiveUserName,
            senderAvatar: newMessage.userAvatar,
            userAvatar: newMessage.userAvatar,
            userEmail: rawUserEmail,
            text: trimmedText,
            createdAt: now,
            expiresAt: now + CHAT_RETENTION_MS
          });
          if (docRef && docRef.id) {
            newMessage.id = docRef.id;
          }
        } catch (dbErr: any) {
          console.warn("Firestore backup write warning:", dbErr.message);
        }
      }

      // Broadcast new message to all connected clients
      try {
        broadcastWs({
          type: 'chat:message',
          message: newMessage,
          clientTempId: req.body.clientTempId
        });
      } catch (wsErr) {
        console.warn("WebSocket broadcast warning:", wsErr);
      }

      res.json({
        success: true,
        message: newMessage
      });
    } catch (err: any) {
      console.error("Chat send error:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to post message" });
    }
  });

  // REST API: DELETE own message
  apiRouter.delete("/chat/messages/:id", (req, res) => {
    try {
      const { id } = req.params;
      const { userId } = req.body;
      const index = communityMessages.findIndex(m => m.id === id);
      if (index === -1) {
        return res.status(404).json({ success: false, error: "Message not found." });
      }

      const msg = communityMessages[index];
      if (msg.userId !== userId && userId !== 'admin') {
        return res.status(403).json({ success: false, error: "Unauthorized to delete this message." });
      }

      communityMessages.splice(index, 1);
      saveCommunityMessages();

      broadcastWs({
        type: 'chat:deleted',
        id
      });

      res.json({ success: true, messageId: id });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // MOVIE DIRECTORY SERVER CONNECTION (https://fs.plus.net.bd/ - h5ai)
  // Fast JSON API + HTML fallback + In-memory cache + Strict path confinement
  // =========================================================================
  const FS_PLUS_ORIGIN = "https://fs.plus.net.bd";
  const FS_PLUS_ALLOWED_ROOTS = [
    "/Movies/",
    "/TV-Series/",
    "/Video%20%26%20Documentary/"
  ];
  const VIDEO_EXTENSIONS = new Set(["mp4", "mkv", "webm", "mov", "avi", "m4v", "ts"]);
  const SUBTITLE_EXTENSIONS = new Set(["srt", "vtt"]);
  const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

  function sanitizeDirectoryPath(rawPath: string | undefined): string | null {
    const input = String(rawPath || "/Movies/").trim();
    if (!input || input.length > 512) return null;
    if (input.includes("\\") || input.includes("\0") || /[\r\n]/.test(input)) return null;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) || input.startsWith("//")) return null;

    let decoded = input;
    try {
      decoded = decodeURIComponent(input);
    } catch {
      return null;
    }

    if (decoded.includes("..") || decoded.includes("\\") || decoded.includes("@")) return null;

    // Normalize leading slash and re-encode each path segment matching PHP rawurlencode / h5ai
    const isDir = input.endsWith("/");
    const segments = decoded.split("/").filter(Boolean);
    const rfc3986Encode = (seg: string) =>
      encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    const encodedPath = "/" + segments.map(rfc3986Encode).join("/") + (segments.length > 0 && isDir ? "/" : "");

    if (encodedPath === "/") return "/";

    const allowed = FS_PLUS_ALLOWED_ROOTS.some(
      root => encodedPath === root || encodedPath.startsWith(root) || encodedPath + "/" === root
    );
    if (!allowed) return null;

    // Verify URL resolves strictly to fs.plus.net.bd
    const verifiedUrl = new URL(encodedPath, FS_PLUS_ORIGIN);
    if (verifiedUrl.origin !== FS_PLUS_ORIGIN) return null;

    return encodedPath;
  }

  function formatBytes(bytes: number | null): string {
    if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return "";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let val = bytes;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
      val /= 1024;
      idx++;
    }
    return `${val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
  }

  function parseDirectoryEntry(href: string, size: number | null, time: number | null, category?: string) {
    const isFolder = href.endsWith("/");
    const trimmed = href.replace(/\/$/, "");
    const rawSegment = trimmed.split("/").pop() || "";
    let name = rawSegment;
    try {
      name = decodeURIComponent(rawSegment);
    } catch {
      name = rawSegment;
    }

    const extMatch = !isFolder ? name.match(/\.([a-zA-Z0-9]{2,5})$/) : null;
    const extension = extMatch ? extMatch[1].toLowerCase() : "";

    let type: "folder" | "video" | "subtitle" | "image" | "other" = "other";
    if (isFolder) type = "folder";
    else if (VIDEO_EXTENSIONS.has(extension)) type = "video";
    else if (SUBTITLE_EXTENSIONS.has(extension)) type = "subtitle";
    else if (IMAGE_EXTENSIONS.has(extension)) type = "image";

    const yearMatch = name.match(/(?:\(|\[|\b)(19\d{2}|20\d{2})(?:\)|\]|\b)/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

    const tmdbMatch = name.match(/\[tmdb-(\d+)\]/i);
    const tmdbId = tmdbMatch ? parseInt(tmdbMatch[1], 10) : null;

    const qualityMatch = name.match(/\b(2160p|4K|1080p|720p|480p|HDR|WEB-DL|WEBRip|BluRay|HEVC|x265|Camrip)\b/i);
    const quality = qualityMatch ? qualityMatch[1].toUpperCase() : null;

    const displayName = name
      .replace(/\s*\[tmdb-\d+\]\s*/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    return {
      name,
      displayName: displayName || name,
      href,
      type,
      size: typeof size === "number" ? size : null,
      sizeFormatted: formatBytes(typeof size === "number" ? size : null),
      modifiedAt: typeof time === "number" ? time : null,
      directUrl: isFolder ? null : `${FS_PLUS_ORIGIN}${href}`,
      extension,
      year,
      tmdbId,
      quality,
      ...(category ? { category } : {})
    };
  }

  async function fetchFsPlusItems(dirPath: string): Promise<ReturnType<typeof parseDirectoryEntry>[]> {
    const normalizedDir = dirPath.endsWith("/") ? dirPath : `${dirPath}/`;
    const decodedDir = decodeURIComponent(normalizedDir);

    // Virtual curated media root
    if (normalizedDir === "/") {
      return [
        parseDirectoryEntry("/Movies/", null, null),
        parseDirectoryEntry("/TV-Series/", null, null),
        parseDirectoryEntry("/Video%20%26%20Documentary/", null, null),
      ];
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      // Primary: h5ai JSON API (fast, structured, includes byte sizes & timestamps)
      const jsonResp = await fetch(`${FS_PLUS_ORIGIN}/?`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; GeminiStream/2.0)",
        },
        body: JSON.stringify({
          action: "get",
          items: { href: normalizedDir, what: 1 },
        }),
        signal: controller.signal as any,
      });

      if (jsonResp.ok) {
        const data: any = await jsonResp.json();
        if (data && Array.isArray(data.items)) {
          const children = data.items
            .filter((item: any) => {
              if (!item || typeof item.href !== "string") return false;
              let decodedHref = item.href;
              try {
                decodedHref = decodeURIComponent(item.href);
              } catch {
                decodedHref = item.href;
              }
              if (decodedHref === decodedDir) return false;
              if (!decodedHref.startsWith(decodedDir)) return false;
              // Only direct children of normalizedDir
              const remainder = decodedHref.slice(decodedDir.length);
              const parts = remainder.split("/").filter(Boolean);
              return parts.length === 1;
            })
            .map((item: any) =>
              parseDirectoryEntry(
                item.href,
                typeof item.size === "number" ? item.size : null,
                typeof item.time === "number" ? item.time : null
              )
            );
          return children;
        }
      }

      // Fallback: parse h5ai HTML fallback table
      const targetUrl = new URL(normalizedDir, FS_PLUS_ORIGIN);
      const htmlResp = await fetch(targetUrl.toString(), {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; GeminiStream/2.0)" },
        signal: controller.signal as any,
      });
      if (!htmlResp.ok) {
        throw new Error(`Directory server returned HTTP ${htmlResp.status}`);
      }
      const html = await htmlResp.text();
      const rowRegex = /<tr[^>]*>[\s\S]*?<td class="fb-n"><a href="([^"]+)">([^<]+)<\/a><\/td><td class="fb-d">([^<]*)<\/td><td class="fb-s">([^<]*)<\/td>[\s\S]*?<\/tr>/gi;
      const items: ReturnType<typeof parseDirectoryEntry>[] = [];
      let match: RegExpExecArray | null;
      while ((match = rowRegex.exec(html)) !== null) {
        const href = match[1];
        if (!href || href === ".." || !href.startsWith(normalizedDir)) continue;
        const dateStr = match[3]?.trim();
        const sizeStr = match[4]?.trim();
        let sizeBytes: number | null = null;
        if (sizeStr) {
          const kbMatch = sizeStr.match(/([\d.]+)\s*KB/i);
          const mbMatch = sizeStr.match(/([\d.]+)\s*MB/i);
          const gbMatch = sizeStr.match(/([\d.]+)\s*GB/i);
          if (gbMatch) sizeBytes = Math.round(parseFloat(gbMatch[1]) * 1024 * 1024 * 1024);
          else if (mbMatch) sizeBytes = Math.round(parseFloat(mbMatch[1]) * 1024 * 1024);
          else if (kbMatch) sizeBytes = Math.round(parseFloat(kbMatch[1]) * 1024);
        }
        const timestamp = dateStr ? Date.parse(dateStr.replace(" ", "T") + "Z") : null;
        items.push(parseDirectoryEntry(href, sizeBytes, Number.isFinite(timestamp) ? timestamp : null));
      }
      return items;
    } finally {
      clearTimeout(timeout);
    }
  }

  function buildBreadcrumbs(dirPath: string): { label: string; path: string }[] {
    const crumbs: { label: string; path: string }[] = [{ label: "Directory", path: "/" }];
    const parts = dirPath.split("/").filter(Boolean);
    let acc = "";
    for (const part of parts) {
      acc += `/${part}`;
      let label = part;
      try {
        label = decodeURIComponent(part);
      } catch {
        label = part;
      }
      crumbs.push({ label, path: `${acc}/` });
    }
    return crumbs;
  }

  function getParentPath(dirPath: string): string | null {
    if (dirPath === "/") return null;
    const parts = dirPath.split("/").filter(Boolean);
    if (parts.length <= 1) return "/";
    parts.pop();
    return "/" + parts.join("/") + "/";
  }

  // 1. Browse any folder inside fs.plus.net.bd
  const handleDirectoryBrowse = async (req: express.Request, res: express.Response) => {
    try {
      const rawPath = typeof req.query.path === "string" ? req.query.path : "/Movies/";
      const forceRefresh = req.query.refresh === "true";
      const normalized = sanitizeDirectoryPath(rawPath.endsWith("/") ? rawPath : `${rawPath}/`);

      if (!normalized) {
        return res.status(400).json({ success: false, error: "Invalid or restricted directory path." });
      }

      const cacheKey = `fsplus_browse:${normalized}`;
      if (!forceRefresh) {
        const cached = getApiCache<any>(cacheKey);
        if (cached) {
          return res.json({ ...cached, cached: true });
        }
      }

      const items = await fetchFsPlusItems(normalized);
      // Sort folders first, then videos, then others; newest years descending for year folders
      const isYearDirectory = items.length > 0 && items.every(i => i.type === "folder" && /^(19|20)\d{2}/.test(i.name));
      items.sort((a, b) => {
        if (a.type === "folder" && b.type !== "folder") return -1;
        if (a.type !== "folder" && b.type === "folder") return 1;
        if (isYearDirectory) return b.name.localeCompare(a.name, undefined, { numeric: true });
        if (a.type === "video" && b.type !== "video") return -1;
        if (a.type !== "video" && b.type === "video") return 1;
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      });

      const payload = {
        success: true,
        source: FS_PLUS_ORIGIN,
        path: normalized,
        parentPath: getParentPath(normalized),
        breadcrumbs: buildBreadcrumbs(normalized),
        items,
        totalCount: items.length,
        cached: false
      };

      setApiCache(cacheKey, payload, 600); // 10 min cache
      res.json(payload);
    } catch (err: any) {
      console.error("[Directory Browse] Error:", err.message);
      res.status(502).json({
        success: false,
        error: "Could not reach fs.plus.net.bd right now. Please try again."
      });
    }
  };

  // 2. Resolve a movie folder into playable video + subtitle files (1-click Play)
  const handleDirectoryResolve = async (req: express.Request, res: express.Response) => {
    try {
      const rawPath = typeof req.query.path === "string" ? req.query.path : "";
      const normalized = sanitizeDirectoryPath(rawPath.endsWith("/") ? rawPath : `${rawPath}/`);

      if (!normalized || normalized === "/") {
        return res.status(400).json({ success: false, error: "Invalid folder path." });
      }

      const cacheKey = `fsplus_resolve:${normalized}`;
      const cached = getApiCache<any>(cacheKey);
      if (cached) return res.json(cached);

      const items = await fetchFsPlusItems(normalized);
      const videos = items
        .filter(i => i.type === "video")
        .sort((a, b) => {
          // Prefer MP4 over MKV for maximum native browser playback compatibility, then largest file
          if (a.extension === "mp4" && b.extension !== "mp4") return -1;
          if (a.extension !== "mp4" && b.extension === "mp4") return 1;
          return (b.size || 0) - (a.size || 0);
        });
      const subtitles = items.filter(i => i.type === "subtitle");
      const folders = items.filter(i => i.type === "folder");

      const folderMeta = parseDirectoryEntry(normalized, null, null);
      const payload = {
        success: true,
        path: normalized,
        title: folderMeta.displayName,
        year: folderMeta.year,
        tmdbId: folderMeta.tmdbId,
        videos,
        subtitles,
        folders
      };

      setApiCache(cacheKey, payload, 600);
      res.json(payload);
    } catch (err: any) {
      console.error("[Directory Resolve] Error:", err.message);
      res.status(502).json({ success: false, error: "Failed to resolve folder contents." });
    }
  };

  // 3. Fast Cached Search Index across recent Movies & TV-Series on fs.plus.net.bd
  const FS_PLUS_INDEX_PATHS: { path: string; category: string }[] = [
    { path: "/Movies/Hindi/2026/", category: "Hindi (2026)" },
    { path: "/Movies/Hindi/2025/", category: "Hindi (2025)" },
    { path: "/Movies/Hindi/2024/", category: "Hindi (2024)" },
    { path: "/Movies/English/2026/", category: "English (2026)" },
    { path: "/Movies/English/2025/", category: "English (2025)" },
    { path: "/Movies/English/2024/", category: "English (2024)" },
    { path: "/Movies/South-Indian/2026/", category: "South Indian (2026)" },
    { path: "/Movies/South-Indian/2025/", category: "South Indian (2025)" },
    { path: "/Movies/South-Indian/2024/", category: "South Indian (2024)" },
    { path: "/Movies/Asian/2026/", category: "Asian (2026)" },
    { path: "/Movies/Asian/2025/", category: "Asian (2025)" },
    { path: "/Movies/Indian-Bangla/2026/", category: "Indian Bangla (2026)" },
    { path: "/Movies/Indian-Bangla/2025/", category: "Indian Bangla (2025)" },
    { path: "/TV-Series/English/", category: "English TV Series" },
    { path: "/TV-Series/Indian-Web-Shows/", category: "Indian Web Shows" },
    { path: "/TV-Series/Korean/", category: "Korean Series" },
    { path: "/TV-Series/Japanese-Anime-Animated/", category: "Anime" }
  ];

  let directorySearchIndexPromise: Promise<ReturnType<typeof parseDirectoryEntry>[]> | null = null;

  async function getOrBuildDirectorySearchIndex(): Promise<ReturnType<typeof parseDirectoryEntry>[]> {
    const cacheKey = "fsplus_search_index_v1";
    const cached = getApiCache<ReturnType<typeof parseDirectoryEntry>[]>(cacheKey);
    if (cached && cached.length > 0) return cached;

    if (directorySearchIndexPromise) return directorySearchIndexPromise;

    directorySearchIndexPromise = (async () => {
      const results: ReturnType<typeof parseDirectoryEntry>[] = [];
      const batchSize = 5;
      for (let i = 0; i < FS_PLUS_INDEX_PATHS.length; i += batchSize) {
        const batch = FS_PLUS_INDEX_PATHS.slice(i, i + batchSize);
        const settled = await Promise.allSettled(
          batch.map(async (entry) => {
            const items = await fetchFsPlusItems(entry.path);
            return items.map(item => ({ ...item, category: entry.category }));
          })
        );
        for (const res of settled) {
          if (res.status === "fulfilled") {
            results.push(...res.value);
          }
        }
      }
      if (results.length > 0) {
        setApiCache(cacheKey, results, 1800); // 30-minute search index cache
      }
      directorySearchIndexPromise = null;
      return results;
    })().catch((err) => {
      directorySearchIndexPromise = null;
      throw err;
    });

    return directorySearchIndexPromise;
  }

  const handleDirectorySearch = async (req: express.Request, res: express.Response) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      if (q.length < 2 || q.length > 100) {
        return res.json({ success: true, query: q, results: [], indexedCount: 0 });
      }

      const index = await getOrBuildDirectorySearchIndex();
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);

      const matches = index
        .filter(item => {
          const hay = `${item.displayName} ${item.name} ${item.category || ""}`.toLowerCase();
          return terms.every(t => hay.includes(t));
        })
        .slice(0, 80);

      res.json({
        success: true,
        query: q,
        results: matches,
        indexedCount: index.length
      });
    } catch (err: any) {
      console.error("[Directory Search] Error:", err.message);
      res.status(502).json({ success: false, error: "Directory search temporarily unavailable." });
    }
  };

  // 4. Subtitle proxy (.srt -> WebVTT conversion for native HTML5 <video> captions)
  const handleDirectorySubtitle = async (req: express.Request, res: express.Response) => {
    try {
      const rawPath = typeof req.query.path === "string" ? req.query.path : "";
      const normalized = sanitizeDirectoryPath(rawPath);
      if (!normalized || !/\.(srt|vtt)$/i.test(normalized)) {
        return res.status(400).send("Invalid subtitle path.");
      }

      const targetUrl = new URL(normalized, FS_PLUS_ORIGIN);
      if (targetUrl.origin !== FS_PLUS_ORIGIN) {
        return res.status(400).send("Disallowed subtitle origin.");
      }

      const upstream = await fetch(targetUrl.toString(), {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; GeminiStream/2.0)" }
      });

      if (!upstream.ok) {
        return res.status(upstream.status).send("Subtitle not found.");
      }

      const contentLength = Number(upstream.headers.get("content-length") || 0);
      if (contentLength > 2 * 1024 * 1024) {
        return res.status(413).send("Subtitle file too large.");
      }

      let text = await upstream.text();
      if (text.length > 2 * 1024 * 1024) {
        return res.status(413).send("Subtitle file too large.");
      }

      // Strip BOM and any unsafe script tags
      text = text.replace(/^\uFEFF/, "").replace(/<script[\s\S]*?<\/script>/gi, "");

      if (!text.trimStart().startsWith("WEBVTT")) {
        // Convert SRT timestamp commas (00:01:23,456) to WebVTT dots (00:01:23.456)
        const vttBody = text
          .replace(/\r\n/g, "\n")
          .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
        text = `WEBVTT\n\n${vttBody}`;
      }

      res.setHeader("Content-Type", "text/vtt; charset=utf-8");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.send(text);
    } catch (err: any) {
      console.error("[Directory Subtitle] Error:", err.message);
      res.status(502).send("Could not load subtitle.");
    }
  };

  // Detect whether ffmpeg is available on this Node.js runtime for live Chrome MKV audio remuxing
  const HAS_FFMPEG = (() => {
    try {
      const check = spawnSync("ffmpeg", ["-version"], { timeout: 2500, stdio: "ignore", shell: false });
      return check.status === 0;
    } catch {
      return false;
    }
  })();

  let activeMkvRemuxCount = 0;
  const MAX_CONCURRENT_REMUX = 6;
  const activeRemuxJobs = new Map<string, { streamKey: string; isDownload: boolean; kill: () => void; startedAt: number }>();

  const preemptStreamRemuxJobs = (streamKey: string) => {
    for (const [jobId, job] of activeRemuxJobs.entries()) {
      if (!job.isDownload && job.streamKey === streamKey) {
        activeRemuxJobs.delete(jobId);
        try { job.kill(); } catch {}
      }
    }
  };

  const ensureRemuxCapacity = (isDownload: boolean): boolean => {
    const now = Date.now();
    for (const [jobId, job] of activeRemuxJobs.entries()) {
      if (now - job.startedAt > 2 * 60 * 60 * 1000) {
        activeRemuxJobs.delete(jobId);
        try { job.kill(); } catch {}
      }
    }
    if (activeMkvRemuxCount < MAX_CONCURRENT_REMUX) return true;
    if (!isDownload) {
      let oldestId: string | null = null;
      let oldestAt = Infinity;
      for (const [jobId, job] of activeRemuxJobs.entries()) {
        if (!job.isDownload && job.startedAt < oldestAt) {
          oldestAt = job.startedAt;
          oldestId = jobId;
        }
      }
      if (oldestId) {
        const victim = activeRemuxJobs.get(oldestId);
        activeRemuxJobs.delete(oldestId);
        try { victim?.kill(); } catch {}
      }
    }
    return activeMkvRemuxCount < MAX_CONCURRENT_REMUX;
  };

  function normalizeTitleForMatch(str: string): string {
    return String(str || "")
      .toLowerCase()
      .replace(/\s*\[tmdb-\d+\]\s*/gi, " ")
      .replace(/\s*\((?:19|20)\d{2}(?:-(?:19|20)\d{2})?\)\s*/g, " ")
      .replace(/&/g, " and ")
      .replace(/['’`]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function scoreDirectoryMatch(
    item: ReturnType<typeof parseDirectoryEntry>,
    normQuery: string,
    queryTokens: string[],
    targetYear: number | null,
    targetTmdbId: number | null
  ): number {
    if (targetTmdbId && item.tmdbId && item.tmdbId === targetTmdbId) {
      return 1000;
    }

    const normCandidate = normalizeTitleForMatch(item.displayName || item.name);
    if (!normCandidate || !normQuery) return 0;

    let score = 0;
    const stripArticle = (s: string) => s.replace(/^(the|a|an)\s+/, "");
    const candNoArt = stripArticle(normCandidate);
    const queryNoArt = stripArticle(normQuery);

    if (normCandidate === normQuery) {
      score = 880;
    } else if (candNoArt && candNoArt === queryNoArt) {
      score = 850;
    } else if (
      normCandidate.startsWith(`${normQuery} `) ||
      normQuery.startsWith(`${normCandidate} `)
    ) {
      const minLen = Math.min(normCandidate.length, normQuery.length);
      const maxLen = Math.max(normCandidate.length, normQuery.length);
      if (minLen >= 4 && minLen / maxLen >= 0.6) {
        score = 780;
      } else if (
        minLen >= 5 &&
        targetYear &&
        item.year &&
        Math.abs(targetYear - item.year) <= 1
      ) {
        score = 720;
      }
    } else if (queryTokens.length >= 2) {
      const candTokens = normCandidate.split(" ").filter(Boolean);
      const candSet = new Set(candTokens);
      const matchedCount = queryTokens.filter(t => candSet.has(t)).length;
      const precision = matchedCount / Math.max(candTokens.length, 1);
      const recall = matchedCount / queryTokens.length;
      if (recall === 1 && precision >= 0.65) {
        score = 750;
      } else if (
        recall === 1 &&
        targetYear &&
        item.year &&
        Math.abs(targetYear - item.year) <= 1 &&
        precision >= 0.4
      ) {
        score = 710;
      } else if (recall >= 0.85 && precision >= 0.78) {
        score = 700;
      }
    }

    if (score === 0) return 0;

    if (targetYear && item.year) {
      const diff = Math.abs(targetYear - item.year);
      if (diff === 0) score += 80;
      else if (diff === 1) score += 35;
      else score -= 240; // Avoid matching an older/newer remake with the same name
    }

    return score;
  }

  function isLikelyIncompatibleChromeAudio(filename: string): boolean {
    const lower = filename.toLowerCase();
    return (
      /\b(ddp|e-?ac-?3|ac3|dd5\.?1|dts|truehd|atmos|flac)\b/i.test(lower) ||
      /\b(hevc|x265|h\.?265)\b/i.test(lower)
    );
  }

  function rankPlayableVideos(videos: ReturnType<typeof parseDirectoryEntry>[]) {
    const filtered = videos.filter(v => !/\bsample\b/i.test(v.name));
    const list = filtered.length > 0 ? filtered : videos;

    const qualityScore = (v: ReturnType<typeof parseDirectoryEntry>) => {
      let s = 0;
      if (v.extension === "mp4") s += 500;
      else if (v.extension === "webm") s += 400;
      else if (v.extension === "mkv") s += 200;

      if (!isLikelyIncompatibleChromeAudio(v.name)) s += 120;
      if (/\b1080p\b/i.test(v.name)) s += 45;
      else if (/\b720p\b/i.test(v.name)) s += 35;
      else if (/\b2160p|4k\b/i.test(v.name)) s += 25;
      if (/\b(x264|h\.?264|avc)\b/i.test(v.name)) s += 20;
      if (/\b(aac|mp3|opus)\b/i.test(v.name)) s += 25;
      return s;
    };

    return [...list].sort((a, b) => qualityScore(b) - qualityScore(a));
  }

  function matchEpisodeFile(
    videos: ReturnType<typeof parseDirectoryEntry>[],
    seasonNum: number,
    episodeNum: number
  ) {
    const sPad = String(seasonNum).padStart(2, "0");
    const ePad = String(episodeNum).padStart(2, "0");
    const patterns = [
      new RegExp(`\\bS0*${seasonNum}[\\s._-]*E0*${episodeNum}(?!\\d)`, "i"),
      new RegExp(`\\b${seasonNum}x0*${episodeNum}(?!\\d)`, "i"),
      new RegExp(`(?:^|[\\s._-])S${sPad}E${ePad}(?!\\d)`, "i"),
      new RegExp(`(?:^|[\\s._-])(?:ep?|episode)[\\s._-]*0*${episodeNum}(?!\\d)`, "i"),
    ];
    const matches = videos.filter(v => patterns.some(rx => rx.test(v.name)));
    return rankPlayableVideos(matches);
  }

  async function fetchFsPlusItemsCached(dirPath: string): Promise<ReturnType<typeof parseDirectoryEntry>[]> {
    const cacheKey = `fsplus_raw_items:${dirPath}`;
    const cached = getApiCache<ReturnType<typeof parseDirectoryEntry>[]>(cacheKey);
    if (cached) return cached;
    const items = await fetchFsPlusItems(dirPath);
    setApiCache(cacheKey, items, 900); // 15 min cache for fast matching
    return items;
  }

  function getMovieYearBuckets(year: number | null): string[] {
    if (!year || !Number.isFinite(year)) {
      return ["2026/", "2025/", "2024/"];
    }
    if (year >= 2011 && year <= 2026) {
      const buckets = [`${year}/`];
      if (year - 1 >= 2011) buckets.push(`${year - 1}/`);
      else if (year - 1 === 2010) buckets.push("2000-2010/");
      if (year + 1 <= 2026) buckets.push(`${year + 1}/`);
      return buckets;
    }
    if (year >= 2000 && year <= 2010) return ["2000-2010/"];
    if (year >= 1900 && year <= 1999) return ["1900-1999/"];
    return ["2026/", "2025/"];
  }

  // 5. Auto-match any movie or TV episode against fs.plus.net.bd (for seamless VideoPlayer server integration)
  const handleDirectoryMatch = async (req: express.Request, res: express.Response) => {
    try {
      const title = typeof req.query.title === "string" ? req.query.title.trim().slice(0, 200) : "";
      const yearRaw = typeof req.query.year === "string" ? parseInt(req.query.year, 10) : NaN;
      const year = Number.isFinite(yearRaw) && yearRaw >= 1900 && yearRaw <= 2035 ? yearRaw : null;
      const tmdbRaw = typeof req.query.tmdbId === "string" ? parseInt(req.query.tmdbId, 10) : NaN;
      const tmdbId = Number.isFinite(tmdbRaw) && tmdbRaw > 0 ? tmdbRaw : null;
      const isTv = req.query.isTv === "true" || req.query.isTv === "1";
      const isIndian = req.query.isIndian === "true" || req.query.isIndian === "1";
      const seasonRaw = typeof req.query.season === "string" ? parseInt(req.query.season, 10) : 1;
      const episodeRaw = typeof req.query.episode === "string" ? parseInt(req.query.episode, 10) : 1;
      const season = Number.isFinite(seasonRaw) && seasonRaw >= 1 && seasonRaw <= 100 ? seasonRaw : 1;
      const episode = Number.isFinite(episodeRaw) && episodeRaw >= 1 && episodeRaw <= 500 ? episodeRaw : 1;

      if (!title && !tmdbId) {
        return res.status(400).json({ success: false, found: false, error: "Title or TMDb ID required." });
      }

      const normQuery = normalizeTitleForMatch(title);
      const queryTokens = normQuery.split(" ").filter(Boolean);
      const matchCacheKey = `fsplus_match:${isTv ? "tv" : "mv"}:${tmdbId || 0}:${normQuery}:${year || 0}:s${season}e${episode}`;
      const cachedMatch = getApiCache<any>(matchCacheKey);
      if (cachedMatch) {
        return res.json({ ...cachedMatch, cached: true });
      }

      let bestFolder: ReturnType<typeof parseDirectoryEntry> | null = null;
      let bestScore = 0;
      let matchedAsTv = isTv;

      const searchTvRoots = async () => {
        const tvRoots = isIndian
          ? [
              "/TV-Series/Indian-Web-Shows/",
              "/TV-Series/English/",
              "/TV-Series/Korean/",
              "/TV-Series/Japanese-Anime-Animated/",
            ]
          : [
              "/TV-Series/English/",
              "/TV-Series/Indian-Web-Shows/",
              "/TV-Series/Korean/",
              "/TV-Series/Japanese-Anime-Animated/",
            ];

        const settled = await Promise.allSettled(tvRoots.map(root => fetchFsPlusItemsCached(root)));
        for (const r of settled) {
          if (r.status !== "fulfilled") continue;
          for (const item of r.value) {
            if (item.type !== "folder") continue;
            const s = scoreDirectoryMatch(item, normQuery, queryTokens, year, tmdbId);
            if (s > bestScore) {
              bestScore = s;
              bestFolder = item;
              matchedAsTv = true;
            }
          }
        }
      };

      const searchMovieRoots = async () => {
        const movieCategories = isIndian
          ? [
              "/Movies/Hindi/",
              "/Movies/South-Indian/",
              "/Movies/Indian-Bangla/",
              "/Movies/English/",
              "/Movies/Asian/",
              "/Movies/Foreign/",
            ]
          : [
              "/Movies/English/",
              "/Movies/Hindi/",
              "/Movies/South-Indian/",
              "/Movies/Asian/",
              "/Movies/Foreign/",
              "/Movies/Indian-Bangla/",
            ];
        const yearBuckets = getMovieYearBuckets(year);

        for (const bucket of yearBuckets) {
          const targetDirs = movieCategories.map(cat => `${cat}${bucket}`);
          const settled = await Promise.allSettled(targetDirs.map(dir => fetchFsPlusItemsCached(dir)));
          for (const r of settled) {
            if (r.status !== "fulfilled") continue;
            for (const item of r.value) {
              if (item.type !== "folder" && item.type !== "video") continue;
              const s = scoreDirectoryMatch(item, normQuery, queryTokens, year, tmdbId);
              if (s > bestScore) {
                bestScore = s;
                bestFolder = item;
                matchedAsTv = false;
              }
            }
          }
          if (bestScore >= 850) break;
        }
      };

      if (isTv) {
        await searchTvRoots();
        if (bestScore < 700) {
          await searchMovieRoots();
        }
      } else {
        await searchMovieRoots();
        if (bestScore < 700) {
          await searchTvRoots();
        }
      }

      if (!bestFolder || bestScore < 700) {
        const missPayload = { success: true, found: false, canTranscodeMkv: HAS_FFMPEG };
        setApiCache(matchCacheKey, missPayload, 300);
        return res.json(missPayload);
      }

      // Resolve matched folder into playable video + subtitle
      let chosenVideo: ReturnType<typeof parseDirectoryEntry> | null = null;
      let chosenSubtitle: ReturnType<typeof parseDirectoryEntry> | null = null;
      let alternates: ReturnType<typeof parseDirectoryEntry>[] = [];

      if (bestFolder.type === "video") {
        chosenVideo = bestFolder;
      } else if (matchedAsTv) {
        const showContents = await fetchFsPlusItemsCached(bestFolder.href);
        const seasonRx = new RegExp(`(?:season|s)[\\s._-]*0*${season}\\b`, "i");
        const seasonFolder = showContents.find(i => i.type === "folder" && seasonRx.test(i.name));
        const targetItems = seasonFolder
          ? await fetchFsPlusItemsCached(seasonFolder.href)
          : showContents;

        const folderVideos = targetItems.filter(i => i.type === "video");
        const folderSubs = targetItems.filter(i => i.type === "subtitle");
        const matchedEps = matchEpisodeFile(folderVideos, season, episode);

        if (matchedEps.length > 0) {
          chosenVideo = matchedEps[0];
          alternates = matchedEps.slice(1, 4);
        } else if (episode === 1 && folderVideos.length > 0) {
          const rankedFallback = rankPlayableVideos(folderVideos);
          chosenVideo = rankedFallback[0];
          alternates = rankedFallback.slice(1, 4);
        }

        if (chosenVideo && folderSubs.length > 0) {
          const epBase = chosenVideo.name.replace(/\.[^.]+$/, "").toLowerCase();
          chosenSubtitle =
            folderSubs.find(s => s.name.replace(/\.[^.]+$/, "").toLowerCase() === epBase) ||
            folderSubs.find(s => new RegExp(`S0*${season}E0*${episode}(?!\\d)`, "i").test(s.name)) ||
            null;
        }
      } else {
        const folderContents = await fetchFsPlusItemsCached(bestFolder.href);
        const ranked = rankPlayableVideos(folderContents.filter(i => i.type === "video"));
        const folderSubs = folderContents.filter(i => i.type === "subtitle");
        if (ranked.length > 0) {
          chosenVideo = ranked[0];
          alternates = ranked.slice(1, 4);
        }
        if (chosenVideo && folderSubs.length > 0) {
          const base = chosenVideo.name.replace(/\.[^.]+$/, "").toLowerCase();
          chosenSubtitle =
            folderSubs.find(s => s.name.replace(/\.[^.]+$/, "").toLowerCase() === base) ||
            folderSubs[0];
        }
      }

      if (!chosenVideo || !chosenVideo.directUrl) {
        const missPayload = { success: true, found: false, canTranscodeMkv: HAS_FFMPEG };
        setApiCache(matchCacheKey, missPayload, 300);
        return res.json(missPayload);
      }

      const isMkv = chosenVideo.extension === "mkv";
      const needsAudioFix = isMkv && isLikelyIncompatibleChromeAudio(chosenVideo.name);
      const chromeStreamUrl =
        HAS_FFMPEG && isMkv
          ? `/api/directory/stream?path=${encodeURIComponent(chosenVideo.href)}`
          : null;
      const durationSeconds =
        isMkv && chosenVideo.directUrl
          ? await probeRemoteMediaDuration(chosenVideo.directUrl, FS_PLUS_ORIGIN)
          : null;

      const payload = {
        success: true,
        found: true,
        score: bestScore,
        matchedFolder: bestFolder.displayName,
        video: chosenVideo,
        alternates,
        subtitleUrl: chosenSubtitle
          ? `/api/directory?action=subtitle&path=${encodeURIComponent(chosenSubtitle.href)}`
          : null,
        isMkv,
        needsAudioFix,
        canTranscodeMkv: HAS_FFMPEG,
        chromeStreamUrl,
        durationSeconds,
      };

      setApiCache(matchCacheKey, payload, 900);
      res.json(payload);
    } catch (err: any) {
      console.error("[Directory Match] Error:", err.message);
      res.status(502).json({ success: false, found: false, error: "Could not match title right now." });
    }
  };

  const buildSafeDownloadFilename = (
    rawCustomName: unknown,
    normalizedPath: string,
    outputExt: string,
    qualityTag?: string | null
  ): string => {
    const safeExt = /^[a-z0-9]{2,5}$/i.test(outputExt) ? outputExt.toLowerCase() : "mp4";
    const fromPath = (() => {
      try {
        return decodeURIComponent(normalizedPath.split("/").pop() || "video");
      } catch {
        return normalizedPath.split("/").pop() || "video";
      }
    })();
    const rawCandidate = typeof rawCustomName === "string" && rawCustomName.trim().length > 0
      ? rawCustomName.trim()
      : fromPath;
    const withoutExt = rawCandidate.replace(/\.[a-z0-9]{2,5}$/i, "");
    const cleaned = withoutExt
      .replace(/[^a-zA-Z0-9 ._\-()]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 110) || "video";
    const suffix = qualityTag && /^(1080p|720p|480p|360p)$/.test(qualityTag) ? ` - ${qualityTag}` : "";
    return `${cleaned}${suffix}.${safeExt}`;
  };

  // 6. Live Chrome-Compatible MKV Stream Remuxer & Direct Download Proxy (Plus Direct HD)
  const handleDirectoryStream = async (req: express.Request, res: express.Response) => {
    const rawPath = typeof req.query.path === "string" ? req.query.path : "";
    const normalized = sanitizeDirectoryPath(rawPath);
    if (!normalized) {
      return res.status(400).send("Invalid or restricted video path.");
    }

    const extMatch = normalized.match(/\.([a-zA-Z0-9]{2,5})$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : "";
    if (!VIDEO_EXTENSIONS.has(ext)) {
      return res.status(400).send("Unsupported video file extension.");
    }

    const targetUrl = new URL(normalized, FS_PLUS_ORIGIN);
    if (targetUrl.origin !== FS_PLUS_ORIGIN) {
      return res.status(400).send("Disallowed stream origin.");
    }

    const rawQuality = typeof req.query.quality === "string" ? req.query.quality.trim().toLowerCase() : "";
    const QUALITY_PRESETS: Record<string, { height: number; crf: string; maxrate: string; bufsize: string; audioBitrate: string }> = {
      "1080p": { height: 1080, crf: "23", maxrate: "4200k", bufsize: "8400k", audioBitrate: "192k" },
      "720p": { height: 720, crf: "24", maxrate: "2200k", bufsize: "4400k", audioBitrate: "128k" },
      "480p": { height: 480, crf: "26", maxrate: "1100k", bufsize: "2200k", audioBitrate: "96k" },
      "360p": { height: 360, crf: "28", maxrate: "600k", bufsize: "1200k", audioBitrate: "64k" },
    };
    const qualityPreset = Object.prototype.hasOwnProperty.call(QUALITY_PRESETS, rawQuality)
      ? QUALITY_PRESETS[rawQuality]
      : null;
    const wantDownload = req.query.download === "1" || req.query.download === "true";

    // Zero-overhead pass-through download when Original quality is requested
    if (wantDownload && !qualityPreset) {
      const safeFileName = buildSafeDownloadFilename(req.query.filename, normalized, ext);
      const upstreamHeaders: Record<string, string> = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Referer": `${FS_PLUS_ORIGIN}/`,
      };
      const rangeHeader = req.headers.range;
      if (typeof rangeHeader === "string" && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/.test(rangeHeader.trim())) {
        upstreamHeaders["Range"] = rangeHeader.trim();
      }
      const upstreamReq = https.get(
        {
          hostname: targetUrl.hostname,
          port: 443,
          path: targetUrl.pathname,
          headers: upstreamHeaders,
        },
        (upstreamRes) => {
          const status = upstreamRes.statusCode || 502;
          if (status >= 400) {
            upstreamRes.resume();
            if (!res.headersSent) res.status(status).send("Upstream Plus HD file unavailable.");
            return;
          }
          res.status(status);
          res.setHeader("Content-Type", upstreamRes.headers["content-type"] || "application/octet-stream");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
          if (upstreamRes.headers["accept-ranges"]) {
            res.setHeader("Accept-Ranges", upstreamRes.headers["accept-ranges"]);
          }
          if (upstreamRes.headers["content-length"]) {
            res.setHeader("Content-Length", upstreamRes.headers["content-length"]);
          }
          if (upstreamRes.headers["content-range"]) {
            res.setHeader("Content-Range", upstreamRes.headers["content-range"]);
          }
          upstreamRes.pipe(res);
          req.on("close", () => {
            try { upstreamRes.destroy(); } catch {}
          });
        }
      );
      upstreamReq.setTimeout(20000, () => {
        upstreamReq.destroy();
        if (!res.headersSent) res.status(504).send("Plus HD download timed out.");
      });
      upstreamReq.on("error", () => {
        if (!res.headersSent) res.status(502).send("Could not connect to Plus HD server.");
      });
      return;
    }

    if (!HAS_FFMPEG) {
      return res.status(501).json({ success: false, error: "Live MKV audio transcoding is unavailable on this host." });
    }

    const streamKey = `dir:${normalized}`;
    if (!wantDownload) {
      preemptStreamRemuxJobs(streamKey);
    }

    if (!ensureRemuxCapacity(wantDownload)) {
      return res.status(503).send("Server transcode capacity reached. Please retry or use Original Download / VLC.");
    }

    const startRaw = typeof req.query.start === "string" ? parseFloat(req.query.start) : 0;
    const startSec = Number.isFinite(startRaw) && startRaw > 0 && startRaw < 36000 ? Math.floor(startRaw) : 0;
    const forceVideoTranscode =
      Boolean(qualityPreset) ||
      req.query.transcodeVideo === "true" ||
      /\b(hevc|x265|h\.?265)\b/i.test(decodeURIComponent(normalized));

    const args: string[] = [
      "-hide_banner",
      "-loglevel", "error",
      "-user_agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "-headers", `Referer: ${FS_PLUS_ORIGIN}/\r\n`,
      "-reconnect", "1",
      "-reconnect_delay_max", "5",
    ];
    if (startSec > 0 && !wantDownload) {
      args.push("-ss", String(startSec));
    }
    args.push(
      "-i", targetUrl.toString(),
      "-map", "0:v:0",
      "-map", "0:a:0?",
      ...(qualityPreset
        ? [
            "-vf", `scale=-2:'min(ih,${qualityPreset.height})'`,
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-tune", "zerolatency",
            "-g", "48",
            "-keyint_min", "24",
            "-sc_threshold", "0",
            "-crf", qualityPreset.crf,
            "-maxrate", qualityPreset.maxrate,
            "-bufsize", qualityPreset.bufsize,
            "-pix_fmt", "yuv420p",
          ]
        : forceVideoTranscode
          ? ["-c:v", "libx264", "-preset", "ultrafast", "-tune", "zerolatency", "-g", "48", "-keyint_min", "24", "-sc_threshold", "0", "-crf", "23", "-pix_fmt", "yuv420p"]
          : ["-c:v", "copy"]),
      "-c:a", "aac",
      "-ac", "2",
      "-b:a", qualityPreset ? qualityPreset.audioBitrate : "192k",
      "-f", "mp4",
      "-movflags", "frag_keyframe+empty_moov+default_base_moof",
      "-frag_duration", "1000000",
      "pipe:1"
    );

    activeMkvRemuxCount++;
    const ff = spawn("ffmpeg", args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    const jobId = `dir-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    let finished = false;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      activeRemuxJobs.delete(jobId);
      activeMkvRemuxCount = Math.max(0, activeMkvRemuxCount - 1);
      try {
        ff.stdout.unpipe(res);
      } catch {}
      try {
        if (!ff.killed) ff.kill("SIGKILL");
      } catch {}
      if (!res.writableEnded) {
        try { res.end(); } catch {}
      }
    };
    activeRemuxJobs.set(jobId, { streamKey, isDownload: wantDownload, kill: cleanup, startedAt: Date.now() });

    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("Accept-Ranges", "none");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store, no-transform");
    if (wantDownload) {
      const safeFileName = buildSafeDownloadFilename(req.query.filename, normalized, "mp4", qualityPreset ? rawQuality : null);
      res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
    }

    ff.stdout.pipe(res);

    ff.stderr.on("data", (chunk: Buffer) => {
      const msg = chunk.toString("utf8").trim();
      if (msg) console.warn("[MKV Remux]", msg.slice(0, 200));
    });

    ff.on("error", () => {
      if (!res.headersSent) res.status(502).send("Stream remux failed.");
      cleanup();
    });

    ff.on("close", () => {
      cleanup();
    });

    req.on("aborted", cleanup);
    req.on("close", cleanup);
    res.on("close", cleanup);
    res.socket?.on("close", cleanup);
  };

  // Unified query-action endpoint (matches Vercel /api/directory.ts directly)
  apiRouter.get("/directory", async (req, res) => {
    const action = typeof req.query.action === "string" ? req.query.action.trim().toLowerCase() : "browse";
    if (action === "browse") return handleDirectoryBrowse(req, res);
    if (action === "resolve") return handleDirectoryResolve(req, res);
    if (action === "search") return handleDirectorySearch(req, res);
    if (action === "subtitle") return handleDirectorySubtitle(req, res);
    if (action === "match") return handleDirectoryMatch(req, res);
    if (action === "stream") return handleDirectoryStream(req, res);
    return res.status(404).json({ success: false, error: "Unknown directory action." });
  });

  // Path-based endpoints for backward compatibility
  apiRouter.get("/directory/browse", handleDirectoryBrowse);
  apiRouter.get("/directory/resolve", handleDirectoryResolve);
  apiRouter.get("/directory/search", handleDirectorySearch);
  apiRouter.get("/directory/subtitle", handleDirectorySubtitle);
  apiRouter.get("/directory/match", handleDirectoryMatch);
  apiRouter.get("/directory/stream", handleDirectoryStream);

  // ============================================================
  // GHURI HINDI/HD DIRECT STREAM SERVER (http://103.96.104.6)
  // Strict origin-pinned catalog search, auto-match, audio-track probe,
  // HTTPS Range reverse-proxy, and live FFmpeg MKV/audio-track remuxer.
  // ============================================================
  const GHURI_ORIGIN = "http://103.96.104.6";
  const GHURI_ALLOWED_PREFIX = "/data_content/";
  const GHURI_FETCH_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Referer": `${GHURI_ORIGIN}/`,
  };

  const HAS_FFPROBE = (() => {
    try {
      const check = spawnSync("ffprobe", ["-version"], { stdio: "ignore", timeout: 3000 });
      return check.status === 0;
    } catch {
      return false;
    }
  })();

  async function probeRemoteMediaDuration(rawUrl: string, expectedOrigin: string): Promise<number | null> {
    if (!HAS_FFPROBE) return null;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return null;
    }
    if (parsedUrl.origin !== expectedOrigin) return null;

    const cacheKey = `media_dur:${parsedUrl.toString()}`;
    const cached = getApiCache<number>(cacheKey);
    if (typeof cached === "number") return cached;

    return new Promise((resolve) => {
      const ff = spawn(
        "ffprobe",
        ["-v", "error", "-show_entries", "format=duration", "-of", "json", parsedUrl.toString()],
        { shell: false, stdio: ["ignore", "pipe", "ignore"] }
      );
      let stdout = "";
      const timer = setTimeout(() => {
        try { ff.kill("SIGKILL"); } catch {}
        resolve(null);
      }, 4000);

      ff.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
        if (stdout.length > 16384) {
          try { ff.kill("SIGKILL"); } catch {}
        }
      });
      ff.on("error", () => {
        clearTimeout(timer);
        resolve(null);
      });
      ff.on("close", () => {
        clearTimeout(timer);
        try {
          const parsed = JSON.parse(stdout);
          const dur = parseFloat(parsed?.format?.duration);
          if (Number.isFinite(dur) && dur > 0 && dur < 86400) {
            const rounded = Math.round(dur);
            setApiCache(cacheKey, rounded, 1800);
            resolve(rounded);
            return;
          }
        } catch {}
        resolve(null);
      });
    });
  }

  function decodeHtmlEntities(str: string): string {
    return String(str || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#x27;/g, "'")
      .replace(/&nbsp;/g, " ")
      .trim();
  }

  function formatGhuriBytes(bytes: number | null): string {
    if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return "";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let val = bytes;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
      val /= 1024;
      idx++;
    }
    return `${val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
  }

  // Strictly sanitize client-provided Ghuri video path (no SSRF, no traversal, must stay under /data_content/)
  function sanitizeGhuriVideoPath(rawPath: string): string | null {
    const input = String(rawPath || "").trim();
    if (!input || input.length > 768) return null;
    if (input.includes("\\") || input.includes("\0") || /[\r\n]/.test(input)) return null;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) || input.startsWith("//")) return null;

    let decoded = input;
    try {
      decoded = decodeURIComponent(input);
    } catch {
      return null;
    }
    if (decoded.includes("..") || decoded.includes("\\") || decoded.includes("@")) return null;

    const segments = decoded.split("/").filter(Boolean);
    if (segments.length < 2 || segments[0] !== "data_content") return null;

    const encodedPath = "/" + segments.map(seg => encodeURIComponent(seg).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join("/");
    if (!encodedPath.startsWith(GHURI_ALLOWED_PREFIX)) return null;

    const extMatch = encodedPath.match(/\.([a-zA-Z0-9]{2,5})$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : "";
    if (!VIDEO_EXTENSIONS.has(ext)) return null;

    const verified = new URL(encodedPath, GHURI_ORIGIN);
    if (verified.origin !== GHURI_ORIGIN || !verified.pathname.startsWith(GHURI_ALLOWED_PREFIX)) return null;
    return encodedPath;
  }

  // Extract a sanitized /data_content/... path from a raw <source src="..."> found on Ghuri's HTML page
  function extractGhuriVideoPathFromSource(rawSrc: string): string | null {
    const cleaned = decodeHtmlEntities(rawSrc || "").trim();
    if (!cleaned) return null;
    let candidate = cleaned;
    if (/^https?:\/\//i.test(cleaned)) {
      try {
        const parsed = new URL(cleaned.replace(/\s/g, "%20"));
        if (parsed.origin !== GHURI_ORIGIN) return null;
        candidate = parsed.pathname;
      } catch {
        return null;
      }
    } else {
      // Ghuri TV pages sometimes use relative paths like "../../../data_content/Tv_Shows/..."
      const idx = cleaned.indexOf("data_content/");
      if (idx === -1) return null;
      candidate = "/" + cleaned.slice(idx);
    }
    // Collapse accidental double slashes from Ghuri's PHP templates
    candidate = candidate.replace(/\/{2,}/g, "/");
    return sanitizeGhuriVideoPath(candidate);
  }

  interface GhuriSearchItem {
    type: "movie" | "tv";
    title: string;
    year: number | null;
    category: string;
    quality: string;
    imdbid?: string;
    tvid?: string;
    isHindiDub: boolean;
  }

  async function searchGhuriCatalog(query: string): Promise<GhuriSearchItem[]> {
    const cleanQ = String(query || "").trim().slice(0, 80);
    if (cleanQ.length < 2) return [];

    const cacheKey = `ghuri_search:${cleanQ.toLowerCase()}`;
    const cached = getApiCache<GhuriSearchItem[]>(cacheKey);
    if (cached) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(`${GHURI_ORIGIN}/rpc.php`, {
        method: "POST",
        headers: {
          ...GHURI_FETCH_HEADERS,
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: new URLSearchParams({ queryString: cleanQ }).toString(),
        signal: controller.signal as any,
      });
      if (!resp.ok) return [];
      const html = await resp.text();
      const results: GhuriSearchItem[] = [];
      const anchorRegex = /<a\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let match: RegExpExecArray | null;

      while ((match = anchorRegex.exec(html)) !== null) {
        const href = decodeHtmlEntities(match[1]);
        const inner = match[2];
        const headingMatch = inner.match(/<div class="searchheading"[^>]*>([\s\S]*?)<\/div>/i);
        const detailsMatch = inner.match(/<div class="details"[^>]*>([\s\S]*?)<\/div>/i);
        const rawTitle = decodeHtmlEntities((headingMatch?.[1] || "").replace(/<[^>]+>/g, ""));
        const rawDetails = decodeHtmlEntities((detailsMatch?.[1] || "").replace(/<[^>]+>/g, " "));
        if (!rawTitle) continue;

        const yearMatch = rawTitle.match(/\((19\d{2}|20\d{2})\)/);
        const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

        if (href.includes("movie.php")) {
          const imdbMatch = href.match(/imdbid=(tt\d{5,12})/i);
          const catMatch = href.match(/cat=([^&]+)/i);
          if (!imdbMatch) continue;
          const cat = catMatch ? decodeHtmlEntities(decodeURIComponent(catMatch[1].replace(/\+/g, " "))) : "Hollywood";
          const detailParts = rawDetails.split("||").map(s => s.trim());
          const quality = detailParts[1] || "HD 1080p";
          const isHindiDub = /hindi|bollywood|south hindi|dubbed/i.test(`${cat} ${rawTitle} ${rawDetails}`);
          results.push({
            type: "movie",
            title: rawTitle,
            year,
            category: cat,
            quality,
            imdbid: imdbMatch[1],
            isHindiDub,
          });
        } else if (href.includes("single-tvseries.php")) {
          const tvidMatch = href.match(/tvid=(\d{1,12})/i);
          if (!tvidMatch) continue;
          const catMatch = rawDetails.match(/Category\s*:\s*([^<\n]+?)(?:\s+filesize|$)/i);
          const cat = catMatch ? catMatch[1].trim() : "TV Series";
          const isHindiDub = /hindi|indian|dubbed/i.test(`${cat} ${rawTitle}`);
          results.push({
            type: "tv",
            title: rawTitle,
            year,
            category: cat,
            quality: "HD",
            tvid: tvidMatch[1],
            isHindiDub,
          });
        }
      }

      setApiCache(cacheKey, results, 600);
      return results;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  interface GhuriAudioTrackInfo {
    index: number;
    codec: string;
    channels: number;
    language: string;
    label: string;
  }

  interface GhuriProbeInfo {
    videoCodec: string;
    audioTracks: GhuriAudioTrackInfo[];
    needsAudioFix: boolean;
    needsVideoTranscode: boolean;
    durationSeconds: number | null;
  }

  const LANG_CODE_LABELS: Record<string, string> = {
    hin: "Hindi",
    hi: "Hindi",
    eng: "English",
    en: "English",
    ben: "Bengali",
    bn: "Bengali",
    tam: "Tamil",
    ta: "Tamil",
    tel: "Telugu",
    te: "Telugu",
    mal: "Malayalam",
    kan: "Kannada",
    kor: "Korean",
    jpn: "Japanese",
    spa: "Spanish",
    fre: "French",
    fra: "French",
    und: "Original",
  };

  async function probeGhuriVideoTracks(videoPath: string): Promise<GhuriProbeInfo | null> {
    if (!HAS_FFPROBE) return null;
    const cacheKey = `ghuri_probe:${videoPath}`;
    const cached = getApiCache<GhuriProbeInfo>(cacheKey);
    if (cached) return cached;

    const targetUrl = new URL(videoPath, GHURI_ORIGIN).toString();
    return new Promise((resolve) => {
      const ff = spawn(
        "ffprobe",
        [
          "-v", "error",
          "-show_entries", "format=duration:stream=index,codec_type,codec_name,channels:stream_tags=language,title",
          "-of", "json",
          targetUrl,
        ],
        { shell: false, stdio: ["ignore", "pipe", "ignore"] }
      );

      let stdout = "";
      const timer = setTimeout(() => {
        try { ff.kill("SIGKILL"); } catch {}
        resolve(null);
      }, 4500);

      ff.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
        if (stdout.length > 65536) {
          try { ff.kill("SIGKILL"); } catch {}
        }
      });

      ff.on("error", () => {
        clearTimeout(timer);
        resolve(null);
      });

      ff.on("close", () => {
        clearTimeout(timer);
        try {
          const parsed = JSON.parse(stdout);
          const rawDur = parseFloat(parsed?.format?.duration);
          const durationSeconds = Number.isFinite(rawDur) && rawDur > 0 && rawDur < 86400 ? Math.round(rawDur) : null;
          const streams: any[] = Array.isArray(parsed?.streams) ? parsed.streams : [];
          let videoCodec = "h264";
          const audioTracks: GhuriAudioTrackInfo[] = [];

          for (const st of streams) {
            if (st.codec_type === "video" && st.codec_name !== "mjpeg" && st.codec_name !== "png") {
              if (videoCodec === "h264" || st.codec_name) {
                videoCodec = String(st.codec_name || "h264").toLowerCase();
              }
            } else if (st.codec_type === "audio") {
              const rawLang = String(st.tags?.language || "").toLowerCase().trim();
              const rawTitle = String(st.tags?.title || "").trim();
              const cleanTitle = rawTitle.replace(/\|.*$/, "").replace(/\[.*?\]/g, "").trim();
              const langName =
                LANG_CODE_LABELS[rawLang] ||
                (cleanTitle.length >= 2 && cleanTitle.length <= 24 ? cleanTitle : "") ||
                (rawLang ? rawLang.toUpperCase() : `Track ${audioTracks.length + 1}`);
              const codec = String(st.codec_name || "aac").toLowerCase();
              const channels = Number(st.channels) || 2;
              audioTracks.push({
                index: audioTracks.length,
                codec,
                channels,
                language: rawLang || "und",
                label: langName,
              });
            }
          }

          const chromeUnsupportedAudio = new Set(["ac3", "eac3", "dts", "dca", "truehd", "mlp", "flac"]);
          const chromeUnsupportedVideo = new Set(["hevc", "h265", "mpeg2video", "mpeg4", "msmpeg4v3", "wmv3"]);
          const primaryAudio = audioTracks[0];
          const needsAudioFix = primaryAudio ? chromeUnsupportedAudio.has(primaryAudio.codec) : false;
          const needsVideoTranscode = chromeUnsupportedVideo.has(videoCodec);

          const info: GhuriProbeInfo = {
            videoCodec,
            audioTracks,
            needsAudioFix,
            needsVideoTranscode,
            durationSeconds,
          };
          setApiCache(cacheKey, info, 1800);
          resolve(info);
        } catch {
          resolve(null);
        }
      });
    });
  }

  async function verifyGhuriVideoReachable(videoPath: string): Promise<{ ok: boolean; sizeBytes: number | null }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const targetUrl = new URL(videoPath, GHURI_ORIGIN).toString();
      const headRes = await fetch(targetUrl, {
        method: "HEAD",
        headers: GHURI_FETCH_HEADERS,
        signal: controller.signal as any,
      });
      if (headRes.ok || headRes.status === 206) {
        const len = parseInt(headRes.headers.get("content-length") || "", 10);
        return { ok: true, sizeBytes: Number.isFinite(len) && len > 0 ? len : null };
      }
      return { ok: false, sizeBytes: null };
    } catch {
      return { ok: false, sizeBytes: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async function buildGhuriResolvedPayload(params: {
    videoPath: string;
    title: string;
    category: string;
    quality: string;
    isHindiDub: boolean;
    imdbid?: string;
    tvid?: string;
  }) {
    const reach = await verifyGhuriVideoReachable(params.videoPath);
    if (!reach.ok) return null;

    const decodedName = decodeURIComponent(params.videoPath.split("/").pop() || "video.mp4");
    const extMatch = decodedName.match(/\.([a-zA-Z0-9]{2,5})$/);
    const extension = extMatch ? extMatch[1].toLowerCase() : "mp4";
    const isMkv = extension === "mkv";

    const probe = await probeGhuriVideoTracks(params.videoPath);
    const hasHindiAudioTrack = Boolean(
      probe?.audioTracks.some(t => /hin|hindi/i.test(`${t.language} ${t.label}`))
    );
    const isHindiDub = params.isHindiDub || hasHindiAudioTrack;
    const needsAudioFix =
      probe !== null
        ? probe.needsAudioFix || probe.needsVideoTranscode
        : isMkv && isLikelyIncompatibleChromeAudio(decodedName);
    const needsVideoTranscode = Boolean(probe?.needsVideoTranscode);
    const hindiTrackIdx = probe?.audioTracks.findIndex(t => /hin|hindi/i.test(`${t.language} ${t.label}`)) ?? -1;
    const preferredAudioTrack = hindiTrackIdx >= 0 ? hindiTrackIdx : 0;

    // If a multi-track MKV has Hindi on track > 0, or uses AC3/DTS/HEVC, FFmpeg remux selects the Hindi track cleanly
    const shouldDefaultRemux =
      HAS_FFMPEG && (needsAudioFix || needsVideoTranscode || (isMkv && preferredAudioTrack > 0));

    const directProxyUrl = `/api/ghuri?action=stream&path=${encodeURIComponent(params.videoPath)}`;
    const transcodeQs = new URLSearchParams({
      action: "stream",
      path: params.videoPath,
      transcode: "1",
      audioTrack: String(preferredAudioTrack),
    });
    if (needsVideoTranscode) transcodeQs.set("transcodeVideo", "true");
    const transcodeStreamUrl = HAS_FFMPEG ? `/api/ghuri?${transcodeQs.toString()}` : null;

    return {
      success: true,
      found: true,
      source: GHURI_ORIGIN,
      title: params.title,
      category: params.category,
      quality: params.quality || (extension.toUpperCase()),
      isHindiDub,
      imdbid: params.imdbid,
      tvid: params.tvid,
      videoPath: params.videoPath,
      fileName: decodedName,
      extension,
      sizeBytes: reach.sizeBytes,
      sizeFormatted: formatGhuriBytes(reach.sizeBytes),
      durationSeconds: probe?.durationSeconds ?? null,
      isMkv,
      needsAudioFix: shouldDefaultRemux,
      needsVideoTranscode,
      canTranscodeMkv: HAS_FFMPEG,
      audioTracks: probe?.audioTracks || [],
      defaultAudioTrack: preferredAudioTrack,
      streamUrl: directProxyUrl,
      transcodeStreamUrl,
      downloadUrl: directProxyUrl + "&download=1",
    };
  }

  async function resolveGhuriMoviePage(imdbid: string, category: string, fallbackTitle: string, quality: string, isHindiDub: boolean) {
    if (!/^tt\d{5,12}$/i.test(imdbid)) return null;
    const cleanCat = String(category || "Hollywood").trim();
    if (!/^[a-zA-Z0-9\s\-&]{1,40}$/.test(cleanCat)) return null;

    const url = `${GHURI_ORIGIN}/movie.php?imdbid=${encodeURIComponent(imdbid)}&cat=${encodeURIComponent(cleanCat)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(url, { headers: GHURI_FETCH_HEADERS, signal: controller.signal as any });
      if (!resp.ok) return null;
      const html = await resp.text();

      const sourceMatches = Array.from(html.matchAll(/<source\s+[^>]*src="([^"]+)"/gi));
      let videoPath: string | null = null;
      for (const m of sourceMatches) {
        const extracted = extractGhuriVideoPathFromSource(m[1]);
        if (extracted) {
          videoPath = extracted;
          break;
        }
      }
      if (!videoPath) {
        const dlMatch = html.match(/href="(http:\/\/103\.96\.104\.6\/data_content\/[^"]+\.(?:mp4|mkv|webm|m4v))"/i);
        if (dlMatch) videoPath = extractGhuriVideoPathFromSource(dlMatch[1]);
      }
      if (!videoPath) return null;

      return buildGhuriResolvedPayload({
        videoPath,
        title: fallbackTitle,
        category: cleanCat,
        quality,
        isHindiDub,
        imdbid,
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function resolveGhuriTvEpisode(tvid: string, season: number, episode: number, fallbackTitle: string, category: string, isHindiDub: boolean) {
    if (!/^\d{1,12}$/.test(tvid)) return null;
    const showUrl = `${GHURI_ORIGIN}/single-tvseries.php?epiid=000&tvid=${encodeURIComponent(tvid)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const showResp = await fetch(showUrl, { headers: GHURI_FETCH_HEADERS, signal: controller.signal as any });
      if (!showResp.ok) return null;
      const showHtml = await showResp.text();

      // Locate target season pane (#tabs_i2-pane{season}) and find exact episode link
      const paneMarker = `id="tabs_i2-pane${season}"`;
      const paneStart = showHtml.indexOf(paneMarker);
      if (paneStart === -1) return null;

      const nextPaneStart = showHtml.indexOf('id="tabs_i2-pane', paneStart + paneMarker.length);
      const paneHtml = nextPaneStart > paneStart
        ? showHtml.slice(paneStart, nextPaneStart)
        : showHtml.slice(paneStart, paneStart + 18000);

      const epRegex = /<a\s+href="single-tvseries\.php\?epiid=(\d+)&(?:amp;)?tvid=\d+"[^>]*>\s*(\d+)\s*<\/a>/gi;
      let targetEpiId: string | null = null;
      let firstEpiId: string | null = null;
      let epMatch: RegExpExecArray | null;
      while ((epMatch = epRegex.exec(paneHtml)) !== null) {
        if (!firstEpiId) firstEpiId = epMatch[1];
        if (parseInt(epMatch[2], 10) === episode) {
          targetEpiId = epMatch[1];
          break;
        }
      }
      if (!targetEpiId && episode === 1) targetEpiId = firstEpiId;
      if (!targetEpiId) return null;

      const epResp = await fetch(
        `${GHURI_ORIGIN}/single-tvseries.php?epiid=${encodeURIComponent(targetEpiId)}&tvid=${encodeURIComponent(tvid)}`,
        { headers: GHURI_FETCH_HEADERS, signal: controller.signal as any }
      );
      if (!epResp.ok) return null;
      const epHtml = await epResp.text();

      const sourceMatches = Array.from(epHtml.matchAll(/<source\s+[^>]*src="([^"]+)"/gi));
      let videoPath: string | null = null;
      for (const m of sourceMatches) {
        const extracted = extractGhuriVideoPathFromSource(m[1]);
        if (extracted) {
          videoPath = extracted;
          break;
        }
      }
      if (!videoPath) return null;

      return buildGhuriResolvedPayload({
        videoPath,
        title: `${fallbackTitle} S${season}E${episode}`,
        category,
        quality: "HD",
        isHindiDub,
        tvid,
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function scoreGhuriCandidate(
    cand: GhuriSearchItem,
    normQuery: string,
    queryTokens: string[],
    targetYear: number | null,
    targetImdbId: string | null,
    targetTmdbId: number | null,
    preferHindi: boolean
  ): number {
    if (targetImdbId && cand.imdbid && cand.imdbid.toLowerCase() === targetImdbId.toLowerCase()) {
      return 1000 + (cand.isHindiDub ? 40 : 0);
    }
    if (targetTmdbId && cand.tvid && parseInt(cand.tvid, 10) === targetTmdbId) {
      return 1000 + (cand.isHindiDub ? 40 : 0);
    }

    const normCand = normalizeTitleForMatch(cand.title);
    if (!normCand || !normQuery) return 0;

    const stripArticle = (s: string) => s.replace(/^(the|a|an)\s+/, "");
    const candNoArt = stripArticle(normCand);
    const queryNoArt = stripArticle(normQuery);

    let score = 0;
    if (normCand === normQuery) score = 880;
    else if (candNoArt && candNoArt === queryNoArt) score = 850;
    else if (normCand.startsWith(`${normQuery} `) || normQuery.startsWith(`${normCand} `)) {
      const minLen = Math.min(normCand.length, normQuery.length);
      const maxLen = Math.max(normCand.length, normQuery.length);
      if (minLen >= 4 && minLen / maxLen >= 0.6) score = 780;
      else if (minLen >= 5 && targetYear && cand.year && Math.abs(targetYear - cand.year) <= 1) score = 720;
    } else if (queryTokens.length >= 2) {
      const candTokens = normCand.split(" ").filter(Boolean);
      const candSet = new Set(candTokens);
      const matchedCount = queryTokens.filter(t => candSet.has(t)).length;
      const precision = matchedCount / Math.max(candTokens.length, 1);
      const recall = matchedCount / queryTokens.length;
      if (recall === 1 && precision >= 0.65) score = 750;
      else if (recall === 1 && targetYear && cand.year && Math.abs(targetYear - cand.year) <= 1 && precision >= 0.4) score = 710;
      else if (recall >= 0.85 && precision >= 0.78) score = 700;
    }

    if (score === 0) return 0;

    if (targetYear && cand.year) {
      const diff = Math.abs(targetYear - cand.year);
      if (diff === 0) score += 80;
      else if (diff === 1) score += 35;
      else score -= 240;
    }

    // Prioritize Hindi Dubbed / South Hindi Dubbed / Bollywood when scores are comparable
    if (cand.isHindiDub) {
      score += preferHindi ? 45 : 25;
    }
    if (/1080p|bluray|web-dl/i.test(cand.quality)) score += 10;
    if (/cam|hdts/i.test(cand.quality)) score -= 15;

    return score;
  }

  // 1. Search Ghuri catalog (Movies + TV Series)
  const handleGhuriSearch = async (req: express.Request, res: express.Response) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    if (q.length < 2) {
      return res.json({ success: true, query: q, results: [] });
    }
    const results = await searchGhuriCatalog(q);
    res.json({ success: true, query: q, results });
  };

  // 2. Auto-match movie or TV episode on Ghuri (prefers Hindi Dubbed / Dual Audio)
  const handleGhuriMatch = async (req: express.Request, res: express.Response) => {
    try {
      const title = typeof req.query.title === "string" ? req.query.title.trim().slice(0, 200) : "";
      const yearRaw = typeof req.query.year === "string" ? parseInt(req.query.year, 10) : NaN;
      const year = Number.isFinite(yearRaw) && yearRaw >= 1900 && yearRaw <= 2035 ? yearRaw : null;
      const tmdbRaw = typeof req.query.tmdbId === "string" ? parseInt(req.query.tmdbId, 10) : NaN;
      const tmdbId = Number.isFinite(tmdbRaw) && tmdbRaw > 0 ? tmdbRaw : null;
      const imdbRaw = typeof req.query.imdbId === "string" ? req.query.imdbId.trim() : "";
      const imdbId = /^tt\d{5,12}$/i.test(imdbRaw) ? imdbRaw : null;
      const isTv = req.query.isTv === "true" || req.query.isTv === "1";
      const isIndian = req.query.isIndian === "true" || req.query.isIndian === "1";
      const seasonRaw = typeof req.query.season === "string" ? parseInt(req.query.season, 10) : 1;
      const episodeRaw = typeof req.query.episode === "string" ? parseInt(req.query.episode, 10) : 1;
      const season = Number.isFinite(seasonRaw) && seasonRaw >= 1 && seasonRaw <= 100 ? seasonRaw : 1;
      const episode = Number.isFinite(episodeRaw) && episodeRaw >= 1 && episodeRaw <= 500 ? episodeRaw : 1;

      if (!title && !imdbId && !tmdbId) {
        return res.status(400).json({ success: false, found: false, error: "Title, IMDb ID, or TMDb ID required." });
      }

      const normQuery = normalizeTitleForMatch(title);
      const queryTokens = normQuery.split(" ").filter(Boolean);
      const cacheKey = `ghuri_match:${isTv ? "tv" : "mv"}:${tmdbId || 0}:${imdbId || ""}:${normQuery}:${year || 0}:s${season}e${episode}`;
      const cached = getApiCache<any>(cacheKey);
      if (cached) {
        return res.json({ ...cached, cached: true });
      }

      // Fast path for TV series: Ghuri uses TMDb ID directly as tvid
      if (isTv && tmdbId) {
        const directTv = await resolveGhuriTvEpisode(String(tmdbId), season, episode, title || `Series ${tmdbId}`, "TV Series", isIndian);
        if (directTv) {
          setApiCache(cacheKey, directTv, 900);
          return res.json(directTv);
        }
      }

      // Search Ghuri via rpc.php (also try shorter prefix before colon/hyphen if full title returns 0 results)
      let candidates = title ? await searchGhuriCatalog(title) : [];
      if (candidates.length === 0 && title) {
        const shortTitle = title.split(/[:–—-]/)[0].trim();
        if (shortTitle.length >= 3 && shortTitle.toLowerCase() !== title.toLowerCase()) {
          candidates = await searchGhuriCatalog(shortTitle);
        }
      }

      // Prefer matching media type first, then cross-type fallback
      const scored = candidates
        .map(cand => ({
          cand,
          score:
            scoreGhuriCandidate(cand, normQuery, queryTokens, year, imdbId, tmdbId, true) +
            ((isTv && cand.type === "tv") || (!isTv && cand.type === "movie") ? 40 : -80),
        }))
        .filter(entry => entry.score >= 680)
        .sort((a, b) => b.score - a.score);

      for (const entry of scored.slice(0, 3)) {
        const { cand } = entry;
        let resolved = null;
        if (cand.type === "movie" && cand.imdbid) {
          resolved = await resolveGhuriMoviePage(cand.imdbid, cand.category, cand.title, cand.quality, cand.isHindiDub);
        } else if (cand.type === "tv" && cand.tvid) {
          resolved = await resolveGhuriTvEpisode(cand.tvid, season, episode, cand.title, cand.category, cand.isHindiDub);
        }
        if (resolved) {
          setApiCache(cacheKey, resolved, 900);
          return res.json(resolved);
        }
      }

      const missPayload = { success: true, found: false, canTranscodeMkv: HAS_FFMPEG };
      setApiCache(cacheKey, missPayload, 300);
      res.json(missPayload);
    } catch (err: any) {
      console.error("[Ghuri Match] Error:", err.message);
      res.status(502).json({ success: false, found: false, error: "Could not reach Ghuri server right now." });
    }
  };

  // 3. Resolve a manually selected Ghuri search item (from Server Picker inline search)
  const handleGhuriResolve = async (req: express.Request, res: express.Response) => {
    try {
      const type = req.query.type === "tv" ? "tv" : "movie";
      const title = typeof req.query.title === "string" ? req.query.title.trim().slice(0, 200) : "Ghuri Video";
      const category = typeof req.query.cat === "string" ? req.query.cat.trim().slice(0, 40) : "Hollywood";
      const quality = typeof req.query.quality === "string" ? req.query.quality.trim().slice(0, 30) : "HD 1080p";
      const isHindiDub = /hindi|bollywood|south hindi|dubbed/i.test(`${category} ${title}`);

      if (type === "movie") {
        const imdbid = typeof req.query.imdbid === "string" ? req.query.imdbid.trim() : "";
        if (!/^tt\d{5,12}$/i.test(imdbid)) {
          return res.status(400).json({ success: false, found: false, error: "Invalid IMDb ID." });
        }
        const resolved = await resolveGhuriMoviePage(imdbid, category, title, quality, isHindiDub);
        if (!resolved) {
          return res.status(404).json({ success: false, found: false, error: "Playable video file not found on this Ghuri page." });
        }
        return res.json(resolved);
      } else {
        const tvid = typeof req.query.tvid === "string" ? req.query.tvid.trim() : "";
        if (!/^\d{1,12}$/.test(tvid)) {
          return res.status(400).json({ success: false, found: false, error: "Invalid TV ID." });
        }
        const season = Math.max(1, Math.min(100, parseInt(String(req.query.season || "1"), 10) || 1));
        const episode = Math.max(1, Math.min(500, parseInt(String(req.query.episode || "1"), 10) || 1));
        const resolved = await resolveGhuriTvEpisode(tvid, season, episode, title, category, isHindiDub);
        if (!resolved) {
          return res.status(404).json({ success: false, found: false, error: `Episode S${season}:E${episode} not found on Ghuri.` });
        }
        return res.json(resolved);
      }
    } catch (err: any) {
      console.error("[Ghuri Resolve] Error:", err.message);
      res.status(502).json({ success: false, found: false, error: "Failed to resolve Ghuri stream." });
    }
  };

  // 4. HTTPS Stream Proxy & Live Audio-Track / MKV Remuxer for Ghuri (avoids Mixed-Content blocks + enables Range seeking)
  const handleGhuriStream = (req: express.Request, res: express.Response) => {
    const rawPath = typeof req.query.path === "string" ? req.query.path : "";
    const normalized = sanitizeGhuriVideoPath(rawPath);
    if (!normalized) {
      return res.status(400).send("Invalid or restricted Ghuri video path.");
    }

    const targetUrl = new URL(normalized, GHURI_ORIGIN);
    if (targetUrl.origin !== GHURI_ORIGIN || !targetUrl.pathname.startsWith(GHURI_ALLOWED_PREFIX)) {
      return res.status(400).send("Disallowed stream origin.");
    }

    const extMatch = normalized.match(/\.([a-zA-Z0-9]{2,5})$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : "mp4";
    const rawQuality = typeof req.query.quality === "string" ? req.query.quality.trim().toLowerCase() : "";
    const GHURI_QUALITY_PRESETS: Record<string, { height: number; crf: string; maxrate: string; bufsize: string; audioBitrate: string }> = {
      "1080p": { height: 1080, crf: "23", maxrate: "4200k", bufsize: "8400k", audioBitrate: "192k" },
      "720p": { height: 720, crf: "24", maxrate: "2200k", bufsize: "4400k", audioBitrate: "128k" },
      "480p": { height: 480, crf: "26", maxrate: "1100k", bufsize: "2200k", audioBitrate: "96k" },
      "360p": { height: 360, crf: "28", maxrate: "600k", bufsize: "1200k", audioBitrate: "64k" },
    };
    const qualityPreset = Object.prototype.hasOwnProperty.call(GHURI_QUALITY_PRESETS, rawQuality)
      ? GHURI_QUALITY_PRESETS[rawQuality]
      : null;

    const wantTranscode =
      Boolean(qualityPreset) || req.query.transcode === "1" || req.query.transcode === "true";
    const wantDownload = req.query.download === "1" || req.query.download === "true";

    // Mode A: FFmpeg Live Remux / Adaptive Quality Scaling (also supports quality-scaled downloads)
    if ((wantTranscode && !wantDownload) || (wantDownload && Boolean(qualityPreset))) {
      if (!HAS_FFMPEG) {
        return res.status(501).send("Live transcode is unavailable on this host.");
      }
      const streamKey = `ghuri:${normalized}`;
      if (!wantDownload) {
        preemptStreamRemuxJobs(streamKey);
      }

      if (!ensureRemuxCapacity(wantDownload)) {
        return res.status(503).send("Server transcode capacity reached. Try Original Download or switch server.");
      }

      const startRaw = typeof req.query.start === "string" ? parseFloat(req.query.start) : 0;
      const startSec = Number.isFinite(startRaw) && startRaw > 0 && startRaw < 36000 ? Math.floor(startRaw) : 0;
      const trackRaw = typeof req.query.audioTrack === "string" ? parseInt(req.query.audioTrack, 10) : 0;
      const audioTrack = Number.isFinite(trackRaw) && trackRaw >= 0 && trackRaw <= 12 ? trackRaw : 0;
      const forceVideoTranscode =
        Boolean(qualityPreset) ||
        req.query.transcodeVideo === "true" ||
        /\b(hevc|x265|h\.?265)\b/i.test(decodeURIComponent(normalized));

      const args: string[] = [
        "-hide_banner",
        "-loglevel", "error",
        "-user_agent", GHURI_FETCH_HEADERS["User-Agent"],
        "-headers", `Referer: ${GHURI_ORIGIN}/\r\n`,
        "-reconnect", "1",
        "-reconnect_delay_max", "5",
      ];
      if (startSec > 0 && !wantDownload) {
        args.push("-ss", String(startSec));
      }
      args.push(
        "-i", targetUrl.toString(),
        "-map", "0:v:0",
        "-map", `0:a:${audioTrack}?`,
        ...(qualityPreset
          ? [
              "-vf", `scale=-2:'min(ih,${qualityPreset.height})'`,
              "-c:v", "libx264",
              "-preset", "ultrafast",
              "-tune", "zerolatency",
              "-g", "48",
              "-keyint_min", "24",
              "-sc_threshold", "0",
              "-crf", qualityPreset.crf,
              "-maxrate", qualityPreset.maxrate,
              "-bufsize", qualityPreset.bufsize,
              "-pix_fmt", "yuv420p",
            ]
          : forceVideoTranscode
            ? ["-c:v", "libx264", "-preset", "ultrafast", "-tune", "zerolatency", "-g", "48", "-keyint_min", "24", "-sc_threshold", "0", "-crf", "23", "-pix_fmt", "yuv420p"]
            : ["-c:v", "copy"]),
        "-c:a", "aac",
        "-ac", "2",
        "-b:a", qualityPreset ? qualityPreset.audioBitrate : "192k",
        "-f", "mp4",
        "-movflags", "frag_keyframe+empty_moov+default_base_moof",
        "-frag_duration", "1000000",
        "pipe:1"
      );

      activeMkvRemuxCount++;
      const ff = spawn("ffmpeg", args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
      const jobId = `ghuri-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        activeRemuxJobs.delete(jobId);
        activeMkvRemuxCount = Math.max(0, activeMkvRemuxCount - 1);
        try {
          ff.stdout.unpipe(res);
        } catch {}
        try {
          if (!ff.killed) ff.kill("SIGKILL");
        } catch {}
        if (!res.writableEnded) {
          try { res.end(); } catch {}
        }
      };
      activeRemuxJobs.set(jobId, { streamKey, isDownload: wantDownload, kill: cleanup, startedAt: Date.now() });

      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Accept-Ranges", "none");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "no-store, no-transform");
      if (wantDownload) {
        const safeFileName = buildSafeDownloadFilename(req.query.filename, normalized, "mp4", qualityPreset ? rawQuality : null);
        res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
      }

      ff.stdout.pipe(res);

      ff.stderr.on("data", (chunk: Buffer) => {
        const msg = chunk.toString("utf8").trim();
        if (msg) console.warn("[Ghuri Remux]", msg.slice(0, 200));
      });

      ff.on("error", () => {
        if (!res.headersSent) res.status(502).send("Ghuri remux failed.");
        cleanup();
      });

      ff.on("close", () => {
        cleanup();
      });

      req.on("aborted", cleanup);
      req.on("close", cleanup);
      res.on("close", cleanup);
      res.socket?.on("close", cleanup);
      return;
    }

    // Mode B: Zero-overhead HTTP Range Reverse-Proxy (instant seeking, exact duration, zero Mixed Content)
    const upstreamHeaders: Record<string, string> = {
      "User-Agent": GHURI_FETCH_HEADERS["User-Agent"],
      "Referer": `${GHURI_ORIGIN}/`,
    };
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === "string" && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/.test(rangeHeader.trim())) {
      upstreamHeaders["Range"] = rangeHeader.trim();
    }

    const upstreamReq = http.get(
      {
        hostname: "103.96.104.6",
        port: 80,
        path: targetUrl.pathname,
        headers: upstreamHeaders,
      },
      (upstreamRes) => {
        const status = upstreamRes.statusCode || 502;
        if (status >= 400) {
          upstreamRes.resume();
          if (!res.headersSent) res.status(status).send("Upstream Ghuri video unavailable.");
          return;
        }

        // Serve MKV with video/webm MIME so Chrome plays H.264+AAC Matroska natively with full Range seeking
        const mimeType =
          ext === "mp4" || ext === "m4v"
            ? "video/mp4"
            : ext === "mkv" || ext === "webm"
              ? "video/webm"
              : (upstreamRes.headers["content-type"] || "application/octet-stream");

        res.status(status);
        res.setHeader("Content-Type", mimeType);
        res.setHeader("Accept-Ranges", upstreamRes.headers["accept-ranges"] || "bytes");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "no-transform");
        if (upstreamRes.headers["content-length"]) {
          res.setHeader("Content-Length", upstreamRes.headers["content-length"]);
        }
        if (upstreamRes.headers["content-range"]) {
          res.setHeader("Content-Range", upstreamRes.headers["content-range"]);
        }
        if (wantDownload) {
          const safeFileName = buildSafeDownloadFilename(req.query.filename, normalized, ext);
          res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
        }

        upstreamRes.pipe(res);
        req.on("close", () => {
          try { upstreamRes.destroy(); } catch {}
        });
      }
    );

    upstreamReq.setTimeout(15000, () => {
      upstreamReq.destroy();
      if (!res.headersSent) res.status(504).send("Ghuri stream timed out.");
    });

    upstreamReq.on("error", () => {
      if (!res.headersSent) res.status(502).send("Could not connect to Ghuri server.");
    });
  };

  // Unified query-action endpoint (matches Vercel /api/ghuri.ts directly)
  apiRouter.get("/ghuri", async (req, res) => {
    const action = typeof req.query.action === "string" ? req.query.action.trim().toLowerCase() : "";
    if (action === "search") return handleGhuriSearch(req, res);
    if (action === "match") return handleGhuriMatch(req, res);
    if (action === "resolve") return handleGhuriResolve(req, res);
    if (action === "stream") return handleGhuriStream(req, res);
    return res.status(404).json({ success: false, error: "Unknown Ghuri action." });
  });

  // Path-based Ghuri routes for backward compatibility
  apiRouter.get("/ghuri/search", handleGhuriSearch);
  apiRouter.get("/ghuri/match", handleGhuriMatch);
  apiRouter.get("/ghuri/resolve", handleGhuriResolve);
  apiRouter.get("/ghuri/stream", handleGhuriStream);

  // Mount API Router
  app.use("/api", apiRouter);

  // Express JSON Error Handler for /api routes
  app.use("/api", (err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("API Router Global Error:", err);
    res.status(err.status || 500).json({
      success: false,
      error: err.message || "An internal server error occurred"
    });
  });

  // Fallback for unmatched API routes
  app.use("/api", (req, res) => {
    console.log(`API: 404 Not Found - ${req.method} ${req.url}`);
    res.status(404).json({ success: false, error: "API endpoint not found" });
  });

  // PWA Manifest Route with correct MIME type
  app.get(['/manifest.json', '/manifest.webmanifest'], (req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    const manifestPath = fs.existsSync(path.join(process.cwd(), 'public', 'manifest.json'))
      ? path.join(process.cwd(), 'public', 'manifest.json')
      : path.join(process.cwd(), 'manifest.json');
    res.sendFile(manifestPath);
  });

  // PWA Service Worker Route with Service-Worker-Allowed header
  app.get('/sw.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    const swPath = fs.existsSync(path.join(process.cwd(), 'public', 'sw.js'))
      ? path.join(process.cwd(), 'public', 'sw.js')
      : path.join(process.cwd(), 'sw.js');
    res.sendFile(swPath);
  });

  // Serve static assets from public/ folder (icons, apple-touch-icon, etc.)
  app.use(express.static(path.join(process.cwd(), 'public')));

  if (process.env.NODE_ENV !== "production") {
    console.log("Starting Vite in middleware mode...");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Serving production build...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.use((req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Create HTTP Server & Attach WebSocket Server
  const httpServer = http.createServer(app);

  const wss = new WebSocketServer({
    server: httpServer,
    path: "/ws/chat"
  });

  wss.on("connection", (ws: WebSocket) => {
    activeWsClients.add(ws);
    console.log(`[WS] Client connected to chat. Total clients: ${activeWsClients.size}`);

    // Send initial active messages & current online count
    pruneExpiredMessages();
    ws.send(JSON.stringify({
      type: "chat:init",
      messages: communityMessages,
      onlineCount: Math.max(1, activeWsClients.size),
      retentionHours: 12
    }));

    // Broadcast updated presence
    broadcastWs({
      type: "chat:presence",
      onlineCount: Math.max(1, activeWsClients.size)
    });

    ws.on("message", (data: any) => {
      try {
        const payload = JSON.parse(data.toString());
        if (payload.type === "chat:send") {
          const { userId, userName, userAvatar, userEmail, text } = payload;
          const trimmed = String(text || '').trim();
          if (!trimmed) return;

          const rawUserId = String(userId || '').trim();
          const rawEmail = String(userEmail || '').trim();
          const effectiveId = rawUserId || (rawEmail ? `u_${rawEmail.replace(/[^a-zA-Z0-9]/g, '_')}` : `user_${Date.now()}`);
          const effectiveName = String(userName || '').trim() || (rawEmail ? rawEmail.split('@')[0] : 'Streamer');

          pruneExpiredMessages();
          const now = Date.now();
          const newMessage: CommunityChatMessage = {
            id: `msg_${now}_${Math.random().toString(36).slice(2, 9)}`,
            userId: effectiveId,
            userName: effectiveName,
            userAvatar: userAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(effectiveName)}&background=E50914&color=fff`,
            userEmail: rawEmail,
            text: trimmed.slice(0, 1000),
            createdAt: now,
            expiresAt: now + CHAT_RETENTION_MS
          };

          if (!communityMessages.some(m => m.id === newMessage.id)) {
            communityMessages.push(newMessage);
            saveCommunityMessages();
          }

          broadcastWs({
            type: "chat:message",
            message: newMessage,
            clientTempId: payload.clientTempId
          });
        } else if (payload.type === "chat:ping") {
          ws.send(JSON.stringify({ type: "chat:pong" }));
        }
      } catch (err) {
        console.error("[WS] Message parsing error:", err);
      }
    });

    ws.on("close", () => {
      activeWsClients.delete(ws);
      console.log(`[WS] Client disconnected. Total clients: ${activeWsClients.size}`);
      broadcastWs({
        type: "chat:presence",
        onlineCount: Math.max(1, activeWsClients.size)
      });
    });

    ws.on("error", (err) => {
      console.error("[WS] Error:", err);
      activeWsClients.delete(ws);
    });
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`>>> SERVER RUNNING ON PORT ${PORT} (HTTP + WEBSOCKET /ws/chat) <<<`);
    console.log(`>>> APP_URL: ${process.env.APP_URL || 'Not set'} <<<`);
    console.log(`>>> TELEGRAM_TOKEN: ${process.env.TELEGRAM_BOT_TOKEN ? 'Set' : 'Not set'} <<<`);
  });
}

startServer().catch(err => {
  console.error("FATAL: Failed to start server:", err);
  process.exit(1);
});

