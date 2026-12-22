import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

function normalize(str = "") {
  return String(str)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]s\b/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return 99;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

async function getSearchIndex() {
  return getOrSetCache(
    "smartsearch:index",
    async () => {
      const database = await db();
      const projection = {
        url: 1,
        type: 1,
        views: 1,
        updated_at: 1,
        created_at: 1,
        "images.poster": 1,
        "meta.title": 1,
        "meta.year": 1,
        "meta.genres": 1,
        "meta.tags": 1,
        "meta.languages": 1,
        "meta.rating": 1
      };

      const [series, movies] = await Promise.all([
        database.collection("series").find({}, { projection }).toArray(),
        database.collection("movies").find({}, { projection }).toArray()
      ]);

      const items = [...series, ...movies].map((doc) => {
        const title = String(doc?.meta?.title || "").trim();
        const genres = Array.isArray(doc?.meta?.genres) ? doc.meta.genres : [];
        const tags = Array.isArray(doc?.meta?.tags) ? doc.meta.tags : [];
        const languages = String(doc?.meta?.languages || "");
        const normTitle = normalize(title);
        return {
          title,
          normTitle,
          tokens: normTitle.split(" ").filter(Boolean),
          normMeta: normalize([...genres, ...tags, languages].join(" ")),
          url: doc.url || "#",
          type: doc.type || (String(doc.url || "").startsWith("/movies/") ? "movie" : "series"),
          poster: doc?.images?.poster || "/public/img/toonstream-no-image-found.png",
          year: doc?.meta?.year || "",
          rating: Number(doc?.meta?.rating || 0),
          views: Number(doc?.views || 0),
          updatedAt: new Date(doc.updated_at || doc.created_at || 0).getTime()
        };
      });

      return items.filter((i) => i.title);
    },
    300
  );
}

function scoreItem(item, normQuery, queryTokens) {
  let score = 0;
  let fuzzyMatched = false;

  if (item.normTitle === normQuery) {
    score += 120;
  } else if (item.normTitle.startsWith(normQuery)) {
    score += 90;
  } else if (item.normTitle.includes(normQuery)) {
    score += 65;
  }

  for (const qt of queryTokens) {
    if (!qt) continue;
    let bestTokenScore = 0;

    if (item.tokens.includes(qt)) {
      bestTokenScore = 30;
    } else if (item.tokens.some((t) => t.startsWith(qt))) {
      bestTokenScore = 22;
    } else if (item.normTitle.includes(qt)) {
      bestTokenScore = 16;
    } else if (item.normMeta.includes(qt)) {
      bestTokenScore = 8;
    } else if (qt.length >= 4) {
      const maxDist = qt.length >= 7 ? 2 : 1;
      for (const t of item.tokens) {
        if (t.length < 3) continue;
        const dist = levenshtein(qt, t);
        if (dist <= maxDist) {
          bestTokenScore = Math.max(bestTokenScore, dist === 1 ? 14 : 9);
          fuzzyMatched = true;
        }
      }
    }

    score += bestTokenScore;
  }

  if (score > 0) {
    score += Math.min(item.views / 100, 10);
  }

  return { score, fuzzyMatched };
}

export default async function smartSearchRoutes(app) {
  app.get("/api/smart-search", async (req, reply) => {
    const rawQ = String(req.query.q || "").trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 30);
    const normQuery = normalize(rawQ);
    const index = await getSearchIndex();

    if (!normQuery || normQuery.length < 2) {
      const popular = [...index]
        .sort((a, b) => b.views - a.views || b.updatedAt - a.updatedAt)
        .slice(0, limit)
        .map(({ title, url, type, poster, year, rating, views }) => ({
          title, url, type, poster, year, rating, views
        }));
      return {
        success: true,
        query: rawQ,
        didYouMean: null,
        total: popular.length,
        results: popular,
        fallback: true
      };
    }

    const queryTokens = normQuery.split(" ").filter(Boolean);
    const scored = [];

    for (const item of index) {
      const { score, fuzzyMatched } = scoreItem(item, normQuery, queryTokens);
      if (score > 0) {
        scored.push({ item, score, fuzzyMatched });
      }
    }

    scored.sort((a, b) => b.score - a.score || b.item.views - a.item.views);

    const results = scored.slice(0, limit).map(({ item }) => ({
      title: item.title,
      url: item.url,
      type: item.type,
      poster: item.poster,
      year: item.year,
      rating: item.rating,
      views: item.views
    }));

    const didYouMean =
      scored.length > 0 && scored[0].fuzzyMatched && !scored[0].item.normTitle.includes(normQuery)
        ? scored[0].item.title
        : null;

    if (results.length === 0) {
      const suggestions = [...index]
        .sort((a, b) => b.views - a.views || b.updatedAt - a.updatedAt)
        .slice(0, 6)
        .map(({ title, url, type, poster, year, rating, views }) => ({
          title, url, type, poster, year, rating, views
        }));
      return {
        success: true,
        query: rawQ,
        didYouMean: null,
        total: 0,
        results: [],
        suggestions,
        fallback: true
      };
    }

    return {
      success: true,
      query: rawQ,
      didYouMean,
      total: scored.length,
      results,
      fallback: false
    };
  });
}
