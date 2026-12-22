import config from "../config.js";

export default async function searchRoutes(fastify) {

  fastify.get("/search/all", async (req, reply) => {
    const q = (req.query.q || "").trim();

    // hard stop – no useless API calls
    if (q.length < 2) {
      return reply.send({
        count: 0,
        data: []
      });
    }

    // 👇 API-side limit (correct)
    const apiUrl =
      `${config.API_URL}/search/all?q=${encodeURIComponent(q)}&limit=6`;

    try {
      const res = await fetch(apiUrl);

      if (!res.ok) {
        throw new Error(`API failed: ${res.status}`);
      }

      const json = await res.json();

      if (!json || !Array.isArray(json.data)) {
        return reply.send({ count: 0, data: [] });
      }

      // 🔒 SANITIZE: title + type + url ONLY
      const data = json.data
        .map(item => ({
          title: item?.meta?.title || "",
          type: item?.type || "",
          url: item?.url || ""
        }))
        .filter(item => item.title && item.url);

      return reply.send({
        count: data.length,
        data
      });

    } catch (err) {
      req.log.error(err);
      reply.code(500).send({
        error: "Search API failed"
      });
    }
  });

}
