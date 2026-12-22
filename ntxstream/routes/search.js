import config from "../config.js";
// import { getimport } from "./db.info.js";

async function parseRandomResponse(res) {
  if (!res || !res.ok) return [];

  const json = await res.json();
  if (Array.isArray(json?.data)) return json.data;
  if (Array.isArray(json)) return json;

  return [];
}

export default async function searchRoutes(app) {

  app.get("/s", async (req, reply) => {

    const {
      q = "",
      type = "all",
      page = 1,
      limit = 12
    } = req.query;

    const search = q.toString().trim();

    if (!["all", "movies", "series"].includes(type)) {
      reply.code(404);
      return reply.view("error.ejs", {
        title: "404",
        statusCode: 404,
        message: "Invalid search type",
        code: "",
        adscode: {}
      });
    }

    if (!search) {
      return reply.view("search.ejs", {
        title: "Search",
        search: "",
        type,
        items: [],
        page: 1,
        totalPages: 0,
        randomSeries: [],
        randomMovies: []
      });
    }

    const safePage = Math.max(Number(page) || 1, 1);
    const safeLimit = Math.min(Number(limit) || 12, 48);

    try {
      const [
        searchRes,
        randomSeriesRes,
        randomMoviesRes
      ] = await Promise.all([
        fetch(
          `${config.API_URL}/search/${type}?q=${encodeURIComponent(search)}&page=${safePage}&limit=${safeLimit}`
        ),
        fetch(`${config.API_URL}/series/random?limit=6`),
        fetch(`${config.API_URL}/movies/random?limit=6`)
      ]);

      if (!searchRes.ok) {
        throw new Error("Search API failed");
      }

      const searchJson = await searchRes.json();
      const totalItems = searchJson.total ?? searchJson.count ?? 0;
      const totalPages = Math.ceil(totalItems / safeLimit);

      // ✅ ALAG SE NORMALIZED
      const [randomSeries, randomMovies] = await Promise.all([
        parseRandomResponse(randomSeriesRes),
        parseRandomResponse(randomMoviesRes)
      ]);
      const adscode = await app.mongo.db
        .collection("adscode")
        .findOne({});
      // const code = await getimport();

      return reply.view("search.ejs", {
        title: search,
        search,
        type,
        adscode,
        // code,
        items: searchJson.data ?? [],
        page: safePage,
        totalPages,
        randomSeries,
        randomMovies
      });

    } catch (err) {
      app.log.error(err);
      reply.code(500);
      return reply.view("error.ejs", {
        title: "Error",
        statusCode: 500,
        message: "Search could not be loaded",
        code: "",
        adscode: {}
      });
    }
  });

}
