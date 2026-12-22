import config from "../config.js";
// import { getimport } from "./db.info.js";

// 🔥 RANDOM RESPONSE NORMALIZER
async function parseRandom(res) {
  if (!res || !res.ok) return [];

  const json = await res.json();
  if (Array.isArray(json?.data)) return json.data;
  if (Array.isArray(json)) return json;

  return [];
}

export default async function moviesRoutes(app) {

  // 🔹 BASE PAGE → /movies
  app.get("/movies", async (req, reply) => {
    return renderMoviesPage(req, reply, 1);
  });

  // 🔹 PAGINATION → /movies/page/:page
  app.get("/movies/page/:page", async (req, reply) => {
    const page = Math.max(parseInt(req.params.page) || 1, 1);
    return renderMoviesPage(req, reply, page);
  });

}
async function renderMoviesPage(req, reply, page) {

  const limit = 12;
  const safePage = page;

  try {

    // 🔥 ADS
    const adscode = await req.server.mongo.db
      .collection("adscode")
      .findOne({});
    // const code = await getimport();
    const [
      moviesRes,
      randomSeriesRes,
      randomMoviesRes
    ] = await Promise.all([
      fetch(`${config.API_URL}/movies?page=${safePage}&limit=${limit}`),
      fetch(`${config.API_URL}/series/random?limit=6`),
      fetch(`${config.API_URL}/movies/random?limit=6`)
    ]);

    if (!moviesRes.ok) {
      throw new Error("Movies API failed");
    }

    const moviesJson = await moviesRes.json();

    // 🔥 CORE FIX — handle both array & object
    const items = Array.isArray(moviesJson)
      ? moviesJson
      : moviesJson.data ?? [];

    const totalItems =
      moviesJson.total ??
      (Array.isArray(moviesJson)
        ? moviesJson.length
        : 0);

    const totalPages =
      Math.ceil(totalItems / limit);

    const [randomSeries, randomMovies] =
      await Promise.all([
        parseRandom(randomSeriesRes),
        parseRandom(randomMoviesRes)
      ]);

    return reply.view("movies.ejs", {
      title: "Movies",

      adscode,
      // code,

      items,
      trailer:
            item.trailer || null,

      total: totalItems,
      totalPages,

      randomSeries,
      randomMovies,

      page: safePage,
      limit
    });

  } catch (err) {

    reply.log.error(err);

    reply.code(500);

    return reply.view("error.ejs", {
      title: "Something went wrong",
      statusCode: 500,
      message:
        "This movies page could not be loaded right now.",
      code: "",
      adscode: {}
    });
  }
}