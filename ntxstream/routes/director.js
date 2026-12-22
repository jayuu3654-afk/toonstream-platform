import config from "../config.js";
// import { getimport } from "./db.info.js";
// 🔧 slug → normal name
function directorFromSlug(slug) {
  return slug
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function directorRoutes(app) {

  app.get("/director/:director", async (req, reply) => {

    // 🔥 FIX: slug → normal name
    const slug = req.params.director;
    const director = directorFromSlug(slug);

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
    const safeDirector = encodeURIComponent(director);

    try {
      const [
        categoryRes,
        randomSeriesRes,
        randomMoviesRes
      ] = await Promise.all([
        fetch(`${config.API_URL}/director/${type}/${safeDirector}?page=${safePage}&limit=${safeLimit}`),
        fetch(`${config.API_URL}/series/random?limit=6`),   // unchanged
        fetch(`${config.API_URL}/movies/random?limit=6`)    // unchanged
      ]);

      if (!categoryRes.ok) {
        throw new Error("Director API failed");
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
      const adscode = await app.mongo.db
        .collection("adscode")
        .findOne({});
      // const code = await getimport();  
      return reply.view("director.ejs", {
        title: director,     // clean title
        director,
        type,
        adscode,
        // code,
        items: categoryJson.data ?? [],
        total: totalItems,
        totalPages,          // ✅ added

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
        code: "",
        adscode: {},
        message: "This director could not be loaded right now."
      });
    }
  });

}
