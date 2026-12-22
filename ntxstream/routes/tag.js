import config from "../config.js";
// import { getimport } from "./db.info.js";
// 🔧 slug → normal name
function tagFromSlug(slug) {
  return slug
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function tagRoutes(app) {

  app.get("/tag/:tag", async (req, reply) => {

    // 🔥 FIX: slug → normal name
    const slug = req.params.tag;
    const tag = tagFromSlug(slug);

    const {
      type = "all",
      page = 1,
      limit = 12
    } = req.query;

    // ❗ invalid type → error.ejs
    if (!["all", "movies", "series"].includes(type)) {
      reply.code(404);
      return reply.view("error.ejs", {
        title: "404 Not Found",
        statusCode: 404,
        code: "",
        adscode: {},
        message: "Invalid category type"
      });
    }

    const safePage = Math.max(Number(page) || 1, 1);
    const safeLimit = Math.min(Number(limit) || 12, 48);
    const safeTag = encodeURIComponent(tag);

    try {
      const [
        categoryRes,
        randomSeriesRes,
        randomMoviesRes
      ] = await Promise.all([
        fetch(`${config.API_URL}/tags/${type}/${safeTag}?page=${safePage}&limit=${safeLimit}`),
        fetch(`${config.API_URL}/series/random?limit=6`),   // unchanged
        fetch(`${config.API_URL}/movies/random?limit=6`)    // unchanged
      ]);

      if (!categoryRes.ok) {
        throw new Error("Tag API failed");
      }

      const categoryJson = await categoryRes.json();

      const totalItems =
        categoryJson.total ?? categoryJson.count ?? 0;

      // 🔥 MAIN ADDITION (pagination backbone)
      const totalPages = safeLimit > 0
        ? Math.ceil(totalItems / safeLimit)
        : 1;

      const randomSeriesJson = randomSeriesRes.ok
        ? await randomSeriesRes.json()
        : [];

      const randomMoviesJson = randomMoviesRes.ok
        ? await randomMoviesRes.json()
        : [];
      const adscode = await app.mongo.db
        .collection("adscode")
        .findOne({});
      // const code = await getimport();
      return reply.view("tag.ejs", {
        title: tag,        // clean title
        tag,
        type,
        adscode,
        // code, 
        items: categoryJson.data ?? [],
        total: totalItems,
        totalPages,        // ✅ added

        randomSeries: Array.isArray(randomSeriesJson)
          ? randomSeriesJson
          : randomSeriesJson?.data ?? [],

        randomMovies: Array.isArray(randomMoviesJson)
          ? randomMoviesJson
          : randomMoviesJson?.data ?? [],

        page: safePage,
        limit: safeLimit
      });

    } catch (err) {
      app.log.error(err);

      reply.code(500);
      return reply.view("error.ejs", {
        title: "Something went wrong",
        statusCode: 500,
        message: "This tag page could not be loaded right now."
      });
    }
  });

}
