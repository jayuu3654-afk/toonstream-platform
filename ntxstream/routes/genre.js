import config from "../config.js";
// import { getimport } from "./db.info.js";
//  slug 
function genreFromSlug(slug) {
  return slug
    .replace(/-language$/, "")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function categoryRoutes(app) {


  app.get("/category/:maybeLanguage/:genre?", async (req, reply) => {

    let genreSlug;

    
    if (!req.params.genre) {
      genreSlug = req.params.maybeLanguage;
    }
    
    else {
      genreSlug = req.params.genre;
    }

    const genre = genreFromSlug(genreSlug);

    const {
      type = "all",
      page = 1,
      limit = 12
    } = req.query;

    // ❗ invalid type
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
    const safeGenre = encodeURIComponent(genre);

    try {
      const [
        categoryRes,
        randomSeriesRes,
        randomMoviesRes
      ] = await Promise.all([
        fetch(`${config.API_URL}/genres/${type}/${safeGenre}?page=${safePage}&limit=${safeLimit}`),
        fetch(`${config.API_URL}/series/random?limit=6`),
        fetch(`${config.API_URL}/movies/random?limit=6`)
      ]);

      if (!categoryRes.ok) {
        throw new Error("Category API failed");
      }

      const categoryJson = await categoryRes.json();

      const totalItems =
        categoryJson.total ?? categoryJson.count ?? 0;

      const totalPages = Math.ceil(totalItems / safeLimit);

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
      return reply.view("category.ejs", {
        title: genre,
        genre,
        type,
        adscode,
        // code,
        items: categoryJson.data ?? [],
        total: totalItems,
        totalPages,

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
        message: "This category could not be loaded right now.",
        code: "",
        adscode: {}
      });
    }
  });

}
