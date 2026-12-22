import { getOrSetCache } from "../utils/redisCache.js";

function isSafeEmbedUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl));
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export default async function embedRoutes(app) {
  app.get("/embed", async (req, reply) => {
    const { url } = req.query;

    if (!url || !isSafeEmbedUrl(url)) {
      reply.code(400);
      return "Invalid or missing video URL";
    }

    const adscode = await getOrSetCache(
      "adscode:embed",
      async () => {
        return app.mongo.db
          .collection("adscode")
          .findOne({});
      }
    );

    return reply.view("embed.ejs", {
      videoUrl: url,
      adscode
    });
  });
}