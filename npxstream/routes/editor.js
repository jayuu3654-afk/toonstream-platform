const { requireRole } = require("../helpers/role");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");

async function editorRoutes(fastify, options) {
  const db = getDB();
  const collection = db.collection("series");
  const genresCollection = db.collection("genres");


  /* ---------------- HELPERS ---------------- */

  function escapeRegex(str = "") {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function isValidId(id) {
    return ObjectId.isValid(id);
  }

  function cleanArray(arr = []) {
    return [...new Set(
      arr
        .map(v => String(v).trim())
        .filter(Boolean)
    )];
  }

  function slugify(text = "") {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");
  }

  /* ---------------- GENRES ---------------- */

  fastify.post("/genres", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const { name } = request.body;

      if (!name || !name.trim()) {
        return reply.code(400).send({
          success: false,
          error: "Genre name required"
        });
      }

      const cleanName = name.trim();

      const exists = await genresCollection.findOne({
        name: { $regex: `^${escapeRegex(cleanName)}$`, $options: "i" }
      });

      if (exists) {
        return {
          success: false,
          error: "Genre already exists"
        };
      }

      await genresCollection.insertOne({
        name: cleanName,
        created_at: new Date()
      });

      return {
        success: true,
        name: cleanName
      };

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  fastify.get("/:id", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const { id } = request.params;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      const data = await collection.findOne({
        _id: new ObjectId(id)
      });

      if (!data) {
        return reply.code(404).send({
          success: false,
          error: "Series not found"
        });
      }

      return data;

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ---------------- CREATE ---------------- */

  fastify.post("/save", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const data = request.body || {};

      data.created_at = new Date();
      data.updated_at = new Date();
      data.type = data.type || "series";

      if (!data.url) {
        const title = data?.meta?.title || "untitled";
        data.url = "/series/" + slugify(title);
      }

      const result = await collection.insertOne(data);

      return {
        success: true,
        id: result.insertedId
      };

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ---------------- UPDATE FULL ---------------- */

fastify.patch("/:id", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
  try {
    const { id } = request.params;
    const update = request.body || {};

    if (!isValidId(id)) {
      return reply.code(400).send({
        success: false,
        error: "Invalid id"
      });
    }

    const oldData = await collection.findOne({
      _id: new ObjectId(id)
    });

    if (!oldData) {
      return reply.code(404).send({
        success: false,
        error: "Series not found"
      });
    }

    delete update._id;

    if (update.created_at) {
      update.created_at = new Date(update.created_at);
    } else {
      delete update.created_at;
    }

    if (update.updated_at) {
      update.updated_at = new Date(update.updated_at);
    } else {
      update.updated_at = new Date();
}
    update.type = oldData.type || "series";

    /* ================= SMART SEASONS MERGE ================= */
    if (Array.isArray(update.seasons) && update.seasons.length) {
      const oldSeasons = oldData.seasons || [];

      update.seasons = update.seasons.map(ns => {
        const oldSeason =
          oldSeasons.find(
            s => Number(s.season) === Number(ns.season)
          ) || {};

        return {
          ...oldSeason,
          ...ns,

          episodes: (ns.episodes || []).map(ne => {
            const oldEpisode =
              (oldSeason.episodes || []).find(
                e => Number(e.episode) === Number(ne.episode)
              ) || {};

          return {
            ...oldEpisode,
            ...ne,

            /* permalink */
            link:
              ne.link ||
              oldEpisode.link ||
              "",

            /* streaming link list */
            sources:
              Array.isArray(ne.sources) &&
              ne.sources.length
                ? ne.sources
                : (oldEpisode.sources || [])
          };
          })
        };
      });

    } else {
      update.seasons = oldData.seasons || [];
    }

    /* series permalink */
    update.url =
      update.url ||
      oldData.url ||
      "/series/untitled";

    update.images = {
      poster:
        update?.images?.poster ||
        oldData?.images?.poster ||
        "",

      backdrop:
        update?.images?.backdrop ||
        oldData?.images?.backdrop ||
        ""
    };

    update.meta = {
      ...(oldData.meta || {}),
      ...(update.meta || {})
    };

    update.meta.tags =
      cleanArray(update?.meta?.tags || []);

    update.meta.cast =
      cleanArray(update?.meta?.cast || []);

    update.meta.genres =
      cleanArray(update?.meta?.genres || []);

    const result = await collection.updateOne(
      { _id: new ObjectId(id) },
      { $set: update }
    );

    return {
      success: true,
      modified: result.modifiedCount
    };

  } catch (error) {
    return reply.code(500).send({
      success: false,
      error: error.message
    });
  }
});
 
  /* ---------------- QUICK link ---------------- */

  fastify.patch("/:id/episode", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const { id } = request.params;
      const {
        season,
        episode,
        sources,
        type,
        language,
        quality
      } = request.body;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            "seasons.$[s].episodes.$[e].sources":
            Array.isArray(sources)
              ? sources.filter(x => x.url)
              : [],
            "seasons.$[s].episodes.$[e].link_type": type || "",
            "seasons.$[s].episodes.$[e].language": language || "",
            "seasons.$[s].episodes.$[e].quality": quality || "",
            updated_at: new Date()
          }
        },
        {
          arrayFilters: [
            { "s.season": season },
            { "e.episode": episode }
          ]
        }
      );

      return {
        success: true
      };

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });


  /* ---------------- POSTER ---------------- */

  fastify.patch("/:id/poster", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const { id } = request.params;
      const { poster } = request.body;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            "images.poster": poster || "",
            updated_at: new Date()
          }
        }
      );

      return {
        success: true
      };

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ---------------- BACKDROP ---------------- */

  fastify.patch("/:id/backdrop", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const { id } = request.params;
      const { backdrop } = request.body;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            "images.backdrop": backdrop || "",
            updated_at: new Date()
          }
        }
      );

      return {
        success: true
      };

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ---------------- TAGS ---------------- */

  fastify.patch("/:id/tags", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const { id } = request.params;
      const { tags } = request.body;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            "meta.tags": cleanArray(tags || []),
            updated_at: new Date()
          }
        }
      );

      return {
        success: true
      };

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

/* ---------------- EPISODES FULL UPDATE ---------------- */

fastify.patch("/:id/episodes", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
  try {
    const { id } = request.params;

  let {
    season,
    episode,
    title,
    image,
    link,
    sources,
    overwrite,
    overwrite_tmdb
  } = request.body;

    season = Number(season);
    episode = Number(episode);

    const doc = await collection.findOne({
      _id: new ObjectId(id)
    });

    if (!doc) {
      return reply.send({
        success: false,
        error: "Series not found"
      });
    }

    let seasons = doc.seasons || [];

    /* ---------- FIND / CREATE SEASON ---------- */
    let seasonObj = seasons.find(
      s => Number(s.season) === season
    );

    if (!seasonObj) {
      seasonObj = {
        season,
        total_episodes: 0,
        episodes: []
      };

      seasons.push(seasonObj);
    }

    /* ---------- FIND EPISODE ---------- */
    let epObj = seasonObj.episodes.find(
      e => Number(e.episode) === episode
    );

    /* ==================================================
       TMDB SAFE SYNC
       update title + image only
       keep custom link + sources
    ================================================== */
    if (overwrite_tmdb === true) {

      const tmdbSeason =
        doc.tmdb_data?.seasons?.find(
          s =>
            Number(
              s.season_number || s.season
            ) === season
        );

      const tmdbEpisode =
        tmdbSeason?.episodes?.find(
          e =>
            Number(
              e.episode_number || e.episode
            ) === episode
        );

      if (!tmdbEpisode) {
        return reply.send({
          success: false,
          error: "TMDB episode not found"
        });
      }

      const tmdbTitle =
        tmdbEpisode.name ||
        tmdbEpisode.title ||
        `Episode ${episode}`;

      const tmdbImage =
        tmdbEpisode.still_path
          ? `https://image.tmdb.org/t/p/w780${tmdbEpisode.still_path}`
          : (
              tmdbEpisode.image || ""
            );

      /* existing ep => only update title/image */
      if (epObj) {

        epObj.title =
          tmdbTitle ||
          epObj.title ||
          `Episode ${episode}`;

        if (tmdbImage) {
          epObj.image = tmdbImage;
        }

      } else {

        /* add missing ep */
        seasonObj.episodes.push({
          season,
          episode,
          title: tmdbTitle,
          image: tmdbImage,
          link: "",
          sources: []
        });
      }
    }

    /* ==================================================
       NORMAL CUSTOM UPDATE
    ================================================== */
    else {

      if (!epObj) {
        epObj = {
          season,
          episode,
          title:
            title ||
            `Episode ${episode}`,
          image: image || "",
          link: link || "",
          sources: []
        };

        seasonObj.episodes.push(epObj);
      }

      if (title !== undefined) {
        epObj.title = title;
      }

      if (image !== undefined) {
        epObj.image = image;
      }

      if (link !== undefined) {
        epObj.link = link;
      }

      if (Array.isArray(sources)) {

        const newSources = sources.filter(x => x && x.url);

        if (overwrite === true) {
          epObj.sources = newSources;
        } else {
          const existingSources = (epObj.sources || []).map(src => {
            if (typeof src === "string") {
              return {
                url: src,
                type: "stream",
                language: "Multi",
                quality: "1080p"
              };
            }
            return src;
          });

          const merged = [
            ...existingSources,
            ...newSources
          ];

          epObj.sources = merged.filter(
            (item, index, self) =>
              index === self.findIndex(
                x => String(x.url).trim() === String(item.url).trim()
              )
          );
        }
      }
    }

    /* ---------- SORT ---------- */
    seasonObj.episodes.sort(
      (a, b) =>
        Number(a.episode) -
        Number(b.episode)
    );

    seasonObj.total_episodes =
      seasonObj.episodes.length;

    seasons.sort(
      (a, b) =>
        Number(a.season) -
        Number(b.season)
    );

    /* ---------- SAVE ---------- */
    await collection.updateOne(
      {
        _id: new ObjectId(id)
      },
      {
        $set: {
          seasons,
          updated_at: new Date()
        }
      }
    );

    return {
      success: true
    };

  } catch (err) {

    return reply.send({
      success: false,
      error: err.message
    });

  }
});


/* ---------------- ADD SEASON ---------------- */
fastify.post("/:id/seasons", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
  try {
    const { id } = request.params;

    let {
      season,
      total_episodes
    } = request.body;

    season = Number(season);
    total_episodes = Number(total_episodes) || 0;

    if (!ObjectId.isValid(id)) {
      return reply.send({
        success: false,
        error: "Invalid id"
      });
    }

  if (isNaN(season) || season < 0) {
      return reply.send({
          success: false,
          error: "Invalid season number"
      });
  }

    const doc = await collection.findOne({
      _id: new ObjectId(id)
    });

    if (!doc) {
      return reply.send({
        success: false,
        error: "Series not found"
      });
    }

    let seasons = doc.seasons || [];

    const exists = seasons.find(
      s => Number(s.season) === season
    );

    if (exists) {
      return reply.send({
        success: false,
        error: `Season ${season} already exists`
      });
    }
    const episodes = [];

    for (let i = 1; i <= total_episodes; i++) {
      episodes.push({
        season,
        episode: i,
        title: `Episode ${i}`,
        image: "",
        link: "",
        sources: []
      });
    }

    seasons.push({
      season,
      total_episodes,
      episodes
    });

    seasons.sort(
      (a, b) =>
        Number(a.season) -
        Number(b.season)
    );

    const totalEpisodes =
      seasons.reduce(
        (sum, s) =>
          sum +
          (
            s?.episodes?.length ||
            Number(s?.total_episodes) ||
            0
          ),
        0
      );

    await collection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          seasons,
          total_seasons: seasons.length,
          "meta.total_episodes": totalEpisodes,
          updated_at: new Date()
        }
      }
    );

    return {
      success: true,
      message: `Season ${season} added`
    };

  } catch (err) {

    return reply.send({
      success: false,
      error: err.message
    });

  }
});


/* ---------------- DELETE SEASON ---------------- */
fastify.delete("/:id/seasons/:season", {
  preHandler: requireRole("admin")
}, async (request, reply) => {
  try {
    const { id, season } = request.params;

    if (!ObjectId.isValid(id)) {
      return reply.send({
        success: false,
        error: "Invalid series id"
      });
    }

    const seasonNum = Number(season);

    if (!seasonNum) {
      return reply.send({
        success: false,
        error: "Invalid season number"
      });
    }

    const doc = await collection.findOne({
      _id: new ObjectId(id)
    });

    if (!doc) {
      return reply.send({
        success: false,
        error: "Series not found"
      });
    }

    let seasons = doc.seasons || [];

    const exists = seasons.find(
      s => Number(s.season) === seasonNum
    );

    if (!exists) {
      return reply.send({
        success: false,
        error: "Season not found"
      });
    }

    seasons = seasons.filter(
      s => Number(s.season) !== seasonNum
    );

    seasons.sort(
      (a, b) =>
        Number(a.season) -
        Number(b.season)
    );

    const totalEpisodes =
      seasons.reduce(
        (sum, s) =>
          sum +
          (
            s?.episodes?.length ||
            Number(s?.total_episodes) ||
            0
          ),
        0
      );

    await collection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          seasons,
          total_seasons: seasons.length,
          "meta.total_episodes": totalEpisodes,
          updated_at: new Date()
        }
      }
    );

    return {
      success: true,
      message: `Season ${seasonNum} deleted`
    };

  } catch (err) {

    return reply.send({
      success: false,
      error: err.message
    });

  }
});
  /* ---------------- CAST ---------------- */

  fastify.patch("/:id/cast", {
  preHandler: requireRole("admin", "author")
}, async (request, reply) => {
    try {
      const { id } = request.params;
      const { cast } = request.body;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            "meta.cast": cleanArray(cast || []),
            updated_at: new Date()
          }
        }
      );

      return {
        success: true
      };

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });


    fastify.delete("/:id/episodes/:season/:episode", {
  preHandler: requireRole("admin")
}, async (request, reply) => {
    try {
      const { id, season, episode } = request.params;

      if (!ObjectId.isValid(id)) {
        return reply.send({
          success: false,
          error: "Invalid id"
        });
      }

      const doc = await collection.findOne({
        _id: new ObjectId(id)
      });

      if (!doc) {
        return reply.send({
          success: false,
          error: "Series not found"
        });
      }

      let seasons = doc.seasons || [];

      const seasonObj = seasons.find(
        s => Number(s.season) === Number(season)
      );

      if (!seasonObj) {
        return reply.send({
          success: false,
          error: "Season not found"
        });
      }

      const before = seasonObj.episodes.length;

      seasonObj.episodes = seasonObj.episodes.filter(
        ep => Number(ep.episode) !== Number(episode)
      );

      const after = seasonObj.episodes.length;

      if (before === after) {
        return reply.send({
          success: false,
          error: "Episode not found"
        });
      }

      seasonObj.total_episodes = after;

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            seasons,
            updated_at: new Date()
          }
        }
      );

      return {
        success: true,
        message: `Episode ${episode} deleted`
      };

    } catch (err) {
      return reply.send({
        success: false,
        error: err.message
      });
    }
  });
fastify.post("/import-tmdb", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    const { seriesData } = req.body || {};

    if (!seriesData || !seriesData.tmdb_id) {
      return reply.code(400).send({
        success: false,
        error: "seriesData or tmdb_id missing"
      });
    }

    const data = { ...seriesData };

    /* ---------- UNIQUE SLUG ---------- */

    const baseSlug = (
      seriesData.url
        ? seriesData.url.replace("/series/", "")
        : slugify(seriesData?.meta?.title || "untitled")
    ).trim();

    let finalSlug = baseSlug;
    let counter = 1;

    while (
      await collection.findOne({
        url: `/series/${finalSlug}`
      })
    ) {
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    delete data._id;

    data.url = `/series/${finalSlug}`;


    const doc = {
      tmdb_id: String(seriesData.tmdb_id),
      type: "series",

      url: data.url,
      
      trailer: seriesData.trailer || "",

      images: {
        poster: seriesData?.images?.poster || "",
        backdrop: seriesData?.images?.backdrop || ""
      },

      meta: {
        title: seriesData?.meta?.title || "",
        original_name:
          seriesData?.meta?.original_name ||
          seriesData?.meta?.title ||
          "",

        story: seriesData?.meta?.story || "",

        genres: cleanArray(seriesData?.meta?.genres || []),
        tags: cleanArray(seriesData?.meta?.tags || []),
        cast: cleanArray(seriesData?.meta?.cast || []),
        director: cleanArray(seriesData?.meta?.director || []),

        year: seriesData?.meta?.year || "",
        total_seasons:
          Number(seriesData?.meta?.total_seasons) ||
          Number(seriesData?.total_seasons) ||
          1,

        total_episodes:
          Number(seriesData?.meta?.total_episodes) || 0,

        languages: seriesData?.meta?.languages || "",
        running_time: seriesData?.meta?.running_time || "",
        rating: Number(seriesData?.meta?.rating || 0),
        status:
          seriesData?.meta?.status || "Returning Series"
      },

      total_seasons:
        Number(seriesData?.total_seasons) ||
        Number(seriesData?.meta?.total_seasons) ||
        1,

      seasons: Array.isArray(seriesData?.seasons)
        ? seriesData.seasons
        : [],

      created_at: new Date(),
      updated_at: new Date()
    };

    const result = await collection.insertOne(doc);

    return reply.send({
      success: true,
      id: result.insertedId,
      message: "Series imported successfully"
    });

  } catch (error) {
    return reply.code(500).send({
      success: false,
      error: error.message
    });
  }
});
fastify.delete("/:id", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    const { id } = req.params;

    await collection.deleteOne({
      _id: new ObjectId(id)
    });

    return reply.send({
      success: true
    });

  } catch (err) {
    return reply.send({
      success: false,
      error: err.message
    });
  }
});
fastify.patch("/:id/permalink", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    const { id } = req.params;
    const { slug } = req.body || {};

    if (!ObjectId.isValid(id)) {
      return reply.send({
        success: false,
        error: "Invalid id"
      });
    }

    if (!slug || !slug.trim()) {
      return reply.send({
        success: false,
        error: "Slug required"
      });
    }

    const cleanSlug = slugify(slug);

    const exists = await collection.findOne({
      _id: { $ne: new ObjectId(id) },
      url: `/series/${cleanSlug}`
    });

    if (exists) {
      return reply.send({
        success: false,
        error: "Slug already exists"
      });
    }

    const newUrl = `/series/${cleanSlug}`;

    await collection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          url: newUrl,
          updated_at: new Date()
        }
      }
    );

    return {
      success: true,
      url: newUrl
    };

  } catch (err) {
    return reply.send({
      success: false,
      error: err.message
    });
  }
});
}

module.exports = editorRoutes;