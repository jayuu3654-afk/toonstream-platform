import config from "../config.js";
// import { getimport } from "./db.info.js";

export default async function letterRoutes(app) {

  app.get("/letter/:letter", async (req, reply) => {

    const letter = req.params.letter;

    const {
      page = 1,
      limit = 12
    } = req.query;

    const safePage = Math.max(Number(page) || 1, 1);

    const safeLimit = Math.min(Number(limit) || 12, 48);

    try {

      const [
        letterRes,
        randomSeriesRes,
        randomMoviesRes
      ] = await Promise.all([

        fetch(
          `${config.API_URL}/letters/${letter}?page=${safePage}&limit=${safeLimit}`
        ),

        fetch(
          `${config.API_URL}/series/random?limit=6`
        ),

        fetch(
          `${config.API_URL}/movies/random?limit=6`
        )

      ]);

      if (!letterRes.ok) {

        throw new Error("Letter API failed");

      }

      const letterJson = await letterRes.json();

      const totalItems =
        letterJson.total ??
        letterJson.count ??
        0;

      const totalPages =
        safeLimit > 0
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

      return reply.view("lists.ejs", {

        title: `${letter}`,

        letter,

        // code,

        adscode,

        items: letterJson.data ?? [],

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
        message: "This letter page could not be loaded right now.",
        code: "",
        adscode: {}

      });

    }

  });

}