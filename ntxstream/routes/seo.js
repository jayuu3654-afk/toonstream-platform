import { db } from "../db.js";
import config from "../config.js";
import { getOrSetCache } from "../utils/redisCache.js";

function xmlEscape(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toIsoDate(val) {
  try {
    const d = val ? new Date(val) : new Date();
    if (Number.isNaN(d.getTime())) return new Date().toISOString().split("T")[0];
    return d.toISOString().split("T")[0];
  } catch {
    return new Date().toISOString().split("T")[0];
  }
}

export default async function seoRoutes(app) {
  app.get("/robots.txt", async (req, reply) => {
    const siteUrl = String(config.SITE_URL || "").replace(/\/+$/, "");
    const body = [
      "User-agent: *",
      "Allow: /",
      "Disallow: /aaip/",
      "Disallow: /api/",
      "Disallow: /embed",
      siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml` : ""
    ]
      .filter(Boolean)
      .join("\n");

    return reply.type("text/plain").send(body);
  });

  app.get("/sitemap.xml", async (req, reply) => {
    const xml = await getOrSetCache(
      "seo:sitemap",
      async () => {
        const database = await db();
        const siteUrl = String(config.SITE_URL || "").replace(/\/+$/, "");

        const [series, movies, genres, pages] = await Promise.all([
          database
            .collection("series")
            .find({}, { projection: { url: 1, updated_at: 1, "seasons.episodes.link": 1 } })
            .toArray(),
          database
            .collection("movies")
            .find({}, { projection: { url: 1, updated_at: 1 } })
            .toArray(),
          database
            .collection("genres")
            .find({}, { projection: { slug: 1, name: 1 } })
            .toArray(),
          database
            .collection("pages")
            .find({ status: "publish" }, { projection: { slug: 1, updated_at: 1 } })
            .toArray()
        ]);

        const entries = [];
        const pushUrl = (path, lastmod, priority = "0.7", changefreq = "weekly") => {
          if (!path) return;
          const cleanPath = path.startsWith("/") ? path : `/${path}`;
          entries.push(
            `<url><loc>${xmlEscape(siteUrl + cleanPath)}</loc><lastmod>${toIsoDate(lastmod)}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`
          );
        };

        pushUrl("/home", new Date(), "1.0", "daily");
        pushUrl("/series", new Date(), "0.9", "daily");
        pushUrl("/movies", new Date(), "0.9", "daily");

        for (const s of series) {
          pushUrl(s.url, s.updated_at, "0.8", "weekly");
        }
        for (const m of movies) {
          pushUrl(m.url, m.updated_at, "0.8", "weekly");
        }
        for (const g of genres) {
          if (g.slug) pushUrl(`/category/${g.slug}/`, new Date(), "0.6", "weekly");
        }
        for (const p of pages) {
          if (p.slug) pushUrl(`/page/${p.slug}`, p.updated_at, "0.4", "monthly");
        }

        return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>`;
      },
      600
    );

    return reply.type("application/xml").send(xml);
  });
}
