import config from "../config.js";
// import { getimport } from "./db.info.js";
// 🔧 slug → normal name
function castFromSlug(slug) {
  return slug
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function castRoutes(app) {

  app.get("/cast/:cast", async (req, reply) => {

    // 🔥 FIX: slug → normal name
    const slug = req.params.cast;
    const cast = castFromSlug(slug);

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
        message: "Invalid category type"
      });
    }

    const safePage = Math.max(Number(page) || 1, 1);
    const safeLimit = Math.min(Number(limit) || 12, 48);
    const safeCast = encodeURIComponent(cast);

    try {
      const [
        categoryRes,
        randomSeriesRes,
        randomMoviesRes
      ] = await Promise.all([
        fetch(`${config.API_URL}/cast/${type}/${safeCast}?page=${safePage}&limit=${safeLimit}`),
        fetch(`${config.API_URL}/series/random?limit=6`),   // unchanged
        fetch(`${config.API_URL}/movies/random?limit=6`)    // unchanged
      ]);

      if (!categoryRes.ok) {
        throw new Error("Cast API failed");
      }

      const categoryJson = await categoryRes.json();

      const totalItems =
        categoryJson.total ?? categoryJson.count ?? 0;

      // 🔥 MAIN ADDITION
      const totalPages = safeLimit > 0
        ? Math.ceil(totalItems / safeLimit)
        : 1;

      const randomSeriesJson = randomSeriesRes.ok
        ? await randomSeriesRes.json()
        : [];

      const randomMoviesJson = randomMoviesRes.ok
        ? await randomMoviesRes.json()
        : [];
      /* ---------- ADS ---------- */
      const adscode = await app.mongo.db
        .collection("adscode")
        .findOne({});
      // const code = await getimport();  

      return reply.view("cast.ejs", {
        title: cast,        // clean title
        cast,
        // code,
        type,
        adscode,
        items: categoryJson.data ?? [],
        total: totalItems,
        totalPages,         // ✅ added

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
        message: "This cast page could not be loaded right now.",
        code: "",
        adscode: {}
      });
    }
  });

}
