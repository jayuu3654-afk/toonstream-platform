import config from "../config.js";
// import { getimport } from "./db.info.js";

export default async function seriesRoutes(app) {

  /* ============================
     SERIES SINGLE PAGE (SSR)
     + COMMENT POST AUTO CREATE
     + DEBUG SAFE
  ============================ */
  app.get("/series/:slug", async (req, reply) => {
    try {

      const { slug } = req.params;
      const pageSlug = `series/${slug}`;

      /* ----------------------------
         PARALLEL API CALLS
      ---------------------------- */
      const [seriesRes, relatedRes] = await Promise.all([
        fetch(`${config.API_URL}/series/${slug}`),
        fetch(`${config.API_URL}/related/series/${slug}`)
      ]);

      if (!seriesRes.ok) {
        reply.code(404);
        throw new Error("Series API not found");
      }

      const item = await seriesRes.json();

      if (!item || !Array.isArray(item.seasons) || !item.seasons.length) {
        reply.code(404);
        throw new Error("Series has no seasons");
      }

      const relatedJson = relatedRes.ok
        ? await relatedRes.json()
        : null;

      /* ----------------------------
         COMMENT POST AUTO-CREATE
      ---------------------------- */
      if (!app.mongo?.db) {
        throw new Error("MongoDB not connected");
      }

      const posts = app.mongo.db.collection("posts");

      let post = await posts.findOne({ slug: pageSlug });

      if (!post) {
        const r = await posts.insertOne({
          title: `Auto Created: ${pageSlug}`,
          slug: pageSlug,
          created_at: new Date()
        });

        post = {
          _id: r.insertedId,
          slug: pageSlug
        };
      }

      if (!post?._id) {
        throw new Error("Post creation failed");
      }

      const firstSeason = item.seasons[0];

      const adscode = await app.mongo.db
        .collection("adscode")
        .findOne({});

      // const code = await getimport();

      /* ----------------------------
         RENDER PAGE
      ---------------------------- */
      return reply.view("series-single.ejs", {
        title: item.meta?.title || "Series",

        slug,
        item,
        seasons: item.seasons.map(s => ({ season: s.season })),
        currentSeason: firstSeason.season,
        episodes: firstSeason.episodes,

        recommended: relatedJson?.data ?? [],
        recommendedTitle:
          relatedJson?.type === "series"
            ? "Related Series"
            : "You May Also Like",

        trailer: item.trailer || null,
        adscode,
        // code,
        post
      });

    } catch (err) {

      req.log.error(err);

      return reply.code(500).view("error.ejs", {
        title: "Something went wrong",
        statusCode: 500,
        message: "This series page could not be loaded right now.",
        code: "",
        adscode: {}
      });

    }
  });


  /* ============================
     AJAX SEASON LOAD (HTML ONLY)
  ============================ */
  app.get("/series/:slug/season/:season", async (req, reply) => {
    try {

      const { slug, season } = req.params;

      const res = await fetch(`${config.API_URL}/series/${slug}`);

      if (!res.ok) {
        reply.code(404);
        throw new Error("Season load failed");
      }

      const item = await res.json();

      const s = item.seasons?.find(
        x => Number(x.season) === Number(season)
      );

      if (!s) {
        reply.code(404);
        throw new Error("Season not found");
      }

      return reply.view("components/episodes-only.ejs", {
        episodes: s.episodes
      });

    } catch (err) {

      req.log.error(err);

      return reply.code(500).view("error.ejs", {
        title: "Something went wrong",
        statusCode: 500,
        message: "This season could not be loaded right now.",
        code: "",
        adscode: {}
      });

    }
  });

}