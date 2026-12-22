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

export default async function seriesRoutes(app) {

  // 🔹 BASE PAGE → /series
  app.get("/series", async (req, reply) => {
    return renderSeriesPage(req, reply, 1);
  });

  // 🔹 PAGINATION → /series/page/:page
  app.get("/series/page/:page", async (req, reply) => {
    const page = Math.max(parseInt(req.params.page) || 1, 1);
    return renderSeriesPage(req, reply, page);
  });

}
// 🔥 SHARED RENDER FUNCTION
async function renderSeriesPage(req, reply, page) {

  const limit = 12;
  const safePage = page;

  try {

    // 🔥 ADS
    const adscode = await req.server.mongo.db
      .collection("adscode")
      .findOne({});
    // const code = await getimport();
    const [
      seriesRes,
      randomSeriesRes,
      randomMoviesRes
    ] = await Promise.all([
      fetch(`${config.API_URL}/series?page=${safePage}&limit=${limit}`),
      fetch(`${config.API_URL}/series/random?limit=6`),
      fetch(`${config.API_URL}/movies/random?limit=6`)
    ]);

    if (!seriesRes.ok) {
      throw new Error("Series API failed");
    }

    const seriesJson = await seriesRes.json();

    const totalItems = seriesJson.total ?? 0;
    const totalPages = Math.ceil(totalItems / limit);

    const [randomSeries, randomMovies] = await Promise.all([
      parseRandom(randomSeriesRes),
      parseRandom(randomMoviesRes)
    ]);

    return reply.view("series.ejs", {
      title: "Series",

      adscode,
      // code,

      series: "Series",

      items: seriesJson.data ?? [],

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
      message: "This series page could not be loaded right now.",
      code: "",
      adscode: {}
    });
  }
}
