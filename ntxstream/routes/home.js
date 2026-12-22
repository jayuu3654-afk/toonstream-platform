import config from "../config.js";
// import { getimport } from "./db.info.js";

export default async function homeRoutes(app) {

  app.get("/home", async (req, reply) => {

    try {

      // =========================
      // GENRE SLUGS
      // =========================

      const animeSeriesGenre =
        encodeURIComponent("anime series");

      const animeMoviesGenre =
        encodeURIComponent("anime movies");

      const animationSeriesGenre =
        encodeURIComponent(
          "animation & cartoon series"
        );

      const animationMoviesGenre =
        encodeURIComponent(
          "animation & cartoon movie"
        );

      // =========================
      // API CALLS
      // =========================

      const [
        seriesRes,
        moviesRes,

        randomSeriesRes,
        randomMoviesRes,

        animeSeriesRes,
        animeMoviesRes,

        animationSeriesRes,
        animationMoviesRes

      ] = await Promise.all([

        // Latest
        fetch(
          `${config.API_URL}/series?limit=18`
        ),

        fetch(
          `${config.API_URL}/movies?limit=18`
        ),

        // Random
        fetch(
          `${config.API_URL}/series/random?limit=18`
        ),

        fetch(
          `${config.API_URL}/movies/random?limit=18`
        ),

        // Anime
        fetch(
          `${config.API_URL}/genres/series/${animeSeriesGenre}?limit=18`
        ),

        fetch(
          `${config.API_URL}/genres/movies/${animeMoviesGenre}?limit=18`
        ),

        // Animation & Cartoon
        fetch(
          `${config.API_URL}/genres/series/${animationSeriesGenre}?limit=18`
        ),

        fetch(
          `${config.API_URL}/genres/movies/${animationMoviesGenre}?limit=18`
        )
      ]);

      // =========================
      // CHECK API STATUS
      // =========================

      if (
        !seriesRes.ok ||
        !moviesRes.ok ||

        !randomSeriesRes.ok ||
        !randomMoviesRes.ok ||

        !animeSeriesRes.ok ||
        !animeMoviesRes.ok ||

        !animationSeriesRes.ok ||
        !animationMoviesRes.ok
      ) {
        throw new Error(
          "One or more API calls failed"
        );
      }

      // =========================
      // JSON
      // =========================

      const seriesJson =
        await seriesRes.json();

      const moviesJson =
        await moviesRes.json();

      const randomSeriesJson =
        await randomSeriesRes.json();

      const randomMoviesJson =
        await randomMoviesRes.json();

      const animeSeriesJson =
        await animeSeriesRes.json();

      const animeMoviesJson =
        await animeMoviesRes.json();

      const animationSeriesJson =
        await animationSeriesRes.json();

      const animationMoviesJson =
        await animationMoviesRes.json();

      // const code = await getimport();

      // =========================
      // MAIN SERIES
      // =========================

      const series = Array.isArray(seriesJson)
        ? seriesJson
        : seriesJson?.data ?? [];

      // =========================
      // SERIES DETAILS
      // =========================

      const fseries = await Promise.all(
        series.map(async (item) => {

          let latestSeason = 1;
          let latestEpisode = 0;
          let latestEpisodeLink = "#";

          try {

            const slug =
              item.url.replace("/series/", "");

            const detailRes = await fetch(
              `${config.API_URL}/series/${slug}`
            );

            if (detailRes.ok) {

              const detailJson =
                await detailRes.json();

              const fullItem =
                detailJson?.data || detailJson;

              if (
                Array.isArray(fullItem.seasons) &&
                fullItem.seasons.length
              ) {

                const validSeasons =
                  fullItem.seasons.filter(
                    s =>
                      Array.isArray(s.episodes) &&
                      s.episodes.length
                  );

                if (validSeasons.length) {

                  const lastSeason =
                    validSeasons[
                      validSeasons.length - 1
                    ];

                  const lastEpisodeObj =
                    lastSeason.episodes[
                      lastSeason.episodes.length - 1
                    ];

                  latestSeason =
                    lastSeason.season || 1;

                  latestEpisode =
                    lastEpisodeObj.episode || 0;

                  latestEpisodeLink =
                    lastEpisodeObj.link || "#";
                }
              }
            }

          } catch (err) {}

          return {

            ...item,

            latestSeason,

            latestEpisode,

            latestEpisodeText:
              `Season ${latestSeason} Episode ${latestEpisode}`,

            latestEpisodeLink
          };
        })
      );

      /* ---------- ADS ---------- */

      const adscode = await app.mongo.db
        .collection("adscode")
        .findOne({});

      return reply.view("home.ejs", {

        title: "Home",

        // code,

        adscode,

        // =========================
        // DEFAULT DATA
        // =========================

        series,

        movies: Array.isArray(moviesJson)
          ? moviesJson
          : moviesJson?.data ?? [],

        randomSeries:
          Array.isArray(randomSeriesJson)
            ? randomSeriesJson
            : randomSeriesJson?.data ?? [],

        randomMovies:
          Array.isArray(randomMoviesJson)
            ? randomMoviesJson
            : randomMoviesJson?.data ?? [],

        fseries,

        // =========================
        // ANIME
        // =========================

        animeSeries:
          Array.isArray(animeSeriesJson)
            ? animeSeriesJson
            : animeSeriesJson?.data ?? [],

        animeMovies:
          Array.isArray(animeMoviesJson)
            ? animeMoviesJson
            : animeMoviesJson?.data ?? [],

        // =========================
        // ANIMATION & CARTOON
        // =========================

        animationSeries:
          Array.isArray(animationSeriesJson)
            ? animationSeriesJson
            : animationSeriesJson?.data ?? [],

        animationMovies:
          Array.isArray(animationMoviesJson)
            ? animationMoviesJson
            : animationMoviesJson?.data ?? []
      });

    } catch (err) {

      app.log.error(err);

      return reply.view("home.ejs", {

        title: "Home",

        code: "",

        adscode: {},

        // =========================
        // DEFAULT DATA
        // =========================

        series: [],
        movies: [],

        randomSeries: [],
        randomMovies: [],

        fseries: [],

        // =========================
        // ANIME
        // =========================

        animeSeries: [],
        animeMovies: [],

        // =========================
        // ANIMATION & CARTOON
        // =========================

        animationSeries: [],
        animationMovies: []
      });
    }
  });

}