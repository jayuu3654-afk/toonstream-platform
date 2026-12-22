import { db } from "../db.js";

export default async function episodeApi(app) {

  app.get("/:episodeSlug", async (req, reply) => {

    const { episodeSlug } = req.params;
    const database = await db();
    const escapedSlug = String(episodeSlug || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const slugRegex = new RegExp(`/${escapedSlug}/?$`, "i");

    const cursor = database.collection("series").find(
      {
        $or: [
          { "seasons.episodes.link": slugRegex },
          { "seasons.episodes.links": slugRegex }
        ]
      },
      {
        projection: {
          url: 1,
          meta: 1,
          total_seasons: 1,
          total_episodes: 1,
          seasons: 1
        }
      }
    );

    let foundEpisode = null;
    let foundSeries = null;
    let prevEpisode = null;
    let nextEpisode = null;

    /* ===============================
       FIND EPISODE
    =============================== */
    for await (const series of cursor) {

      if (!Array.isArray(series.seasons)) {
        continue;
      }

      for (const season of series.seasons) {

        if (!Array.isArray(season.episodes)) {
          continue;
        }

        for (let i = 0; i < season.episodes.length; i++) {

          const ep = season.episodes[i];

          const episodeLink =
            ep?.link ||
            ep?.links ||
            "";

          if (!episodeLink) {
            continue;
          }

          const parts = episodeLink
            .split("/")
            .filter(Boolean);

          const slugFromLink =
            parts[parts.length - 1];

          if (slugFromLink === episodeSlug) {

            foundEpisode = ep;
            foundSeries = series;

          const flatEpisodes =
            series.seasons.flatMap(
              s => Array.isArray(s.episodes)
                ? s.episodes
                : []
            );

          /* ===============================
            ONLY EPISODES WITH SOURCES
          ================================ */
          const availableEpisodes =
            flatEpisodes.filter(e => {

              if (!Array.isArray(e.sources)) {
                return false;
              }

              const validSources =
                e.sources.filter(source => {

                  if (typeof source === "string") {
                    return source.startsWith("http");
                  }

                  if (
                    typeof source === "object" &&
                    source !== null
                  ) {
                    return (
                      source.url &&
                      source.url.startsWith("http")
                    );
                  }

                  return false;

                });

              return validSources.length > 0;

            });

          const currentIndex =
            availableEpisodes.findIndex(
              e => e === ep
            );

          prevEpisode =
            currentIndex > 0
              ? availableEpisodes[currentIndex - 1]
              : null;

          nextEpisode =
            currentIndex <
              availableEpisodes.length - 1
                ? availableEpisodes[currentIndex + 1]
                : null;

            break;
          }
        }

        if (foundEpisode) break;
      }

      if (foundEpisode) break;
    }

    /* ===============================
       NOT FOUND
    =============================== */
    if (!foundEpisode) {

      reply.code(404);

      return {
        error: "Episode not found"
      };
    }

    /* ===============================
       NORMALIZE LINK FIELD
    =============================== */
    if (!foundEpisode.link && foundEpisode.links) {
      foundEpisode.link = foundEpisode.links;
    }

    if (prevEpisode && !prevEpisode.link && prevEpisode.links) {
      prevEpisode.link = prevEpisode.links;
    }

    if (nextEpisode && !nextEpisode.link && nextEpisode.links) {
      nextEpisode.link = nextEpisode.links;
    }

    /* ===============================
       RESPONSE
    =============================== */
    return {
      episode: foundEpisode,

      navigation: {
        prev: prevEpisode,
        next: nextEpisode
      },

      series: {
        title: foundSeries?.meta?.title || "",
        url: foundSeries?.url || "",
        totalSeasons: foundSeries?.total_seasons || 0,
        totalEpisodes: foundSeries?.total_episodes || 0
      }
    };

  });

}