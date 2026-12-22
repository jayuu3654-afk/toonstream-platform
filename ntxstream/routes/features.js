import { db } from "../db.js";
import { clearCache, getOrSetCache } from "../utils/redisCache.js";

const viewCooldown = new Map();
const VIEW_COOLDOWN_MS = 10 * 60 * 1000;

function todayKey() {
  return new Date().toISOString().split("T")[0];
}

function getDateKeys(days) {
  const keys = [];
  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    keys.push(d.toISOString().split("T")[0]);
  }
  return keys;
}

export default async function featuresRoutes(app) {
  // Atomic view counter (rate-limited per IP + URL)
  app.post("/api/view", async (req, reply) => {
    const { url, type, title } = req.body || {};
    const cleanUrl = String(url || "").trim();
    const cleanType = type === "movie" ? "movie" : "series";

    if (!cleanUrl || (!cleanUrl.startsWith("/series/") && !cleanUrl.startsWith("/movies/") && !cleanUrl.startsWith("/episode/"))) {
      return reply.code(400).send({ success: false, message: "Invalid url" });
    }

    const dedupeKey = `${req.ip}:${cleanUrl}`;
    const lastSeen = viewCooldown.get(dedupeKey);
    if (lastSeen && Date.now() - lastSeen < VIEW_COOLDOWN_MS) {
      return { success: true, counted: false };
    }
    viewCooldown.set(dedupeKey, Date.now());

    // Keep cooldown map bounded
    if (viewCooldown.size > 10000) {
      const now = Date.now();
      for (const [k, v] of viewCooldown.entries()) {
        if (now - v >= VIEW_COOLDOWN_MS) viewCooldown.delete(k);
      }
    }

    const database = await db();
    const date = todayKey();

    if (cleanUrl.startsWith("/series/") || cleanUrl.startsWith("/movies/")) {
      const col = cleanType === "movie" ? "movies" : "series";
      await database.collection(col).updateOne(
        { url: cleanUrl },
        { $inc: { views: 1 } }
      );
    }

    await database.collection("view_stats").updateOne(
      { url: cleanUrl, date },
      {
        $inc: { views: 1 },
        $set: {
          type: cleanType,
          title: String(title || "").slice(0, 200),
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );

    return { success: true, counted: true };
  });

  // Trending shows/movies
  app.get("/api/trending", async (req) => {
    const period = ["day", "week", "all"].includes(req.query.period) ? req.query.period : "week";
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 30);

    const data = await getOrSetCache(
      `trending:${period}:${limit}`,
      async () => {
        const database = await db();
        const projection = {
          url: 1,
          type: 1,
          views: 1,
          "images.poster": 1,
          "meta.title": 1,
          "meta.year": 1,
          "meta.rating": 1
        };

        if (period === "all") {
          const [series, movies] = await Promise.all([
            database.collection("series").find({ views: { $gt: 0 } }, { projection }).sort({ views: -1 }).limit(limit).toArray(),
            database.collection("movies").find({ views: { $gt: 0 } }, { projection }).sort({ views: -1 }).limit(limit).toArray()
          ]);
          return [...series, ...movies]
            .sort((a, b) => Number(b.views || 0) - Number(a.views || 0))
            .slice(0, limit)
            .map((item) => ({
              title: item?.meta?.title || "",
              url: item.url,
              type: item.type || "series",
              poster: item?.images?.poster || "/public/img/toonstream-no-image-found.png",
              year: item?.meta?.year || "",
              rating: Number(item?.meta?.rating || 0),
              views: Number(item?.views || 0)
            }));
        }

        const dates = getDateKeys(period === "day" ? 1 : 7);
        const agg = await database
          .collection("view_stats")
          .aggregate([
            { $match: { date: { $in: dates }, url: { $regex: "^/(series|movies)/" } } },
            { $group: { _id: "$url", views: { $sum: "$views" }, type: { $first: "$type" }, title: { $first: "$title" } } },
            { $sort: { views: -1 } },
            { $limit: limit }
          ])
          .toArray();

        const urls = agg.map((x) => x._id);
        const [seriesDocs, movieDocs] = await Promise.all([
          database.collection("series").find({ url: { $in: urls } }, { projection }).toArray(),
          database.collection("movies").find({ url: { $in: urls } }, { projection }).toArray()
        ]);
        const docMap = new Map([...seriesDocs, ...movieDocs].map((d) => [d.url, d]));

        return agg.map((entry) => {
          const doc = docMap.get(entry._id);
          return {
            title: doc?.meta?.title || entry.title || entry._id,
            url: entry._id,
            type: doc?.type || entry.type || "series",
            poster: doc?.images?.poster || "/public/img/toonstream-no-image-found.png",
            year: doc?.meta?.year || "",
            rating: Number(doc?.meta?.rating || 0),
            views: Number(entry.views || 0)
          };
        });
      },
      120
    );

    return { success: true, period, data };
  });

  // Submit Dead / Broken Link Report
  app.post("/api/report", async (req, reply) => {
    const { title, url, server, reason, episode } = req.body || {};
    const cleanReason = String(reason || "Video not playing").trim().slice(0, 300);
    const cleanUrl = String(url || "").trim().slice(0, 500);

    if (!cleanUrl) {
      return reply.code(400).send({ success: false, message: "Page URL required" });
    }

    const database = await db();
    const res = await database.collection("dead_reports").insertOne({
      title: String(title || "Unknown").trim().slice(0, 200),
      url: cleanUrl,
      server: String(server || "").trim().slice(0, 100),
      episode: String(episode || "").trim().slice(0, 100),
      reason: cleanReason,
      status: "open",
      ip: req.ip,
      created_at: new Date(),
      updated_at: new Date()
    });

    return { success: true, id: res.insertedId };
  });

  // Submit Anime / Movie Request
  app.post("/api/request", async (req, reply) => {
    const { title, type, year, language, note } = req.body || {};
    const cleanTitle = String(title || "").trim().slice(0, 200);

    if (cleanTitle.length < 2) {
      return reply.code(400).send({ success: false, message: "Title is required" });
    }

    const database = await db();
    const res = await database.collection("content_requests").insertOne({
      title: cleanTitle,
      type: type === "movie" ? "movie" : "series",
      year: String(year || "").trim().slice(0, 10),
      language: String(language || "").trim().slice(0, 50),
      note: String(note || "").trim().slice(0, 500),
      status: "pending",
      ip: req.ip,
      created_at: new Date(),
      updated_at: new Date()
    });

    return { success: true, id: res.insertedId };
  });

  // Admin cache flush endpoint (protected by API_SECRET)
  app.post("/api/cache/clear", async (req, reply) => {
    const secret = process.env.API_SECRET;
    const provided = req.headers["x-api-secret"];
    if (!secret || provided !== secret) {
      return reply.code(403).send({ success: false, message: "Forbidden" });
    }

    const keys = [
      "smartsearch:index",
      "seo:sitemap",
      "schedule:weekly",
      "adscode:embed",
      "trending:day:12",
      "trending:week:12",
      "trending:all:12"
    ];
    await Promise.all(keys.map((k) => clearCache(k)));

    return { success: true, cleared: keys.length };
  });
}
