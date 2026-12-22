const axios = require("axios");
const { getDB } = require("../db");
const { ObjectId } = require("mongodb");
const { requireRole } = require("../helpers/role");

async function tmdbRoutes(fastify, options) {

  const API_KEY = process.env.TMDB_API_KEY;

  if (!API_KEY) {
    throw new Error("TMDB_API_KEY missing in .env");
  }

  function buildUrl(path, params = {}) {
    const url = new URL(`https://api.themoviedb.org/3${path}`);

    Object.entries({
      api_key: API_KEY,
      ...params
    }).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        url.searchParams.append(k, v);
      }
    });

    return url.toString();
  }

  fastify.get("/:id/full", {
    preHandler: requireRole("admin", "author")
  }, async (request, reply) => {
    try {
      const { id } = request.params;

      const [show, videos, keywords] = await Promise.all([
        axios.get(buildUrl(`/tv/${id}`, {
          append_to_response: "images,credits"
        })),
        axios.get(buildUrl(`/tv/${id}/videos`)),
        axios.get(buildUrl(`/tv/${id}/keywords`))
      ]);

      const data = show.data;

      const trailer = videos.data.results.find(
        v => v.type === "Trailer" && v.site === "YouTube"
      );

      const tags = keywords.data.results.map(k => k.name);

      const seasons = data.seasons.filter(s => s.season_number >= 0);

      const seasonData = [];

      for (const s of seasons) {
        const seasonRes = await axios.get(
          buildUrl(`/tv/${id}/season/${s.season_number}`)
        );

        const episodes = seasonRes.data.episodes.map(ep => ({
          season: ep.season_number,
          episode: ep.episode_number,
          title: `${data.name} ${ep.season_number}x${ep.episode_number}`,
          links: `/episode/${data.name
            .toLowerCase()
            .replace(/\s+/g, "-")}-${ep.season_number}x${ep.episode_number}/`,
          image: ep.still_path
            ? `https://image.tmdb.org/t/p/w780${ep.still_path}`
            : null,
          sources: []
        }));

        seasonData.push({
          season: s.season_number,
          total_episodes: s.episode_count,
          episodes
        });
      }

      const result = {
        type: "series",
        tmdb_id: id,

        url: `/series/${data.name.toLowerCase().replace(/\s+/g, "-")}`,

        trailer: trailer
          ? `https://www.youtube.com/embed/${trailer.key}`
          : null,

        images: {
          poster: data.poster_path
            ? `https://image.tmdb.org/t/p/w780${data.poster_path}`
            : null,
          backdrop: data.backdrop_path
            ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}`
            : null
        },

        meta: {
          title: data.name,
          genres: data.genres.map(g => g.name),
          tags: tags,
          year: data.first_air_date?.split("-")[0],
          total_seasons: data.number_of_seasons,
          total_episodes: data.number_of_episodes,
          story: data.overview,
          languages: data.spoken_languages
            .map(l => l.english_name)
            .join(" – "),
          running_time: data.episode_run_time?.[0]
            ? `${data.episode_run_time[0]}min`
            : null,
          cast: data.credits.cast
            .slice(0, 5)
            .map(c => c.name),
          rating: data.vote_average
        },

        total_seasons: data.number_of_seasons,
        seasons: seasonData,
        fetched_at: new Date()
      };

      /* ---------- SAVE TO TMDB COLLECTION ---------- */

      const db = getDB();

      await db.collection("tmdb").updateOne(
        { tmdb_id: id },
        { $set: result },
        { upsert: true }
      );

      /* ---------- RETURN RESPONSE ---------- */

      return result;

    } catch (error) {
      return reply.code(500).send({
        error: error.response?.data || error.message
      });
    }
  });

  const db = getDB();
  const collection = db.collection("series");

  const isValidId = (id) => ObjectId.isValid(id);

  const slugify = (text = "") =>
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

  /* ================= GET ALL SERIES ================= */
function escapeRegex(str = "") {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSearch(str = "") {
  return str
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/['’`]s\b/g, "")        // remove possessive ('s)
    .replace(/['’`"]/g, "")          // remove quotes
    .replace(/&/g, " and ")          // & -> and
    .replace(/[^a-z0-9]+/g, " ")     // punctuation -> space
    .replace(/\s+/g, " ")
    .trim();
}

fastify.get("/seriess", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.max(parseInt(req.query.limit) || 6, 1);
    const skip = (page - 1) * limit;

    const search = String(req.query.search || "").trim();
    const category = String(req.query.category || "").trim();
    const status = String(req.query.status || "").trim();

    const filter = {};

    if (search) {

      const words = normalizeSearch(search)
        .split(" ")
        .filter(Boolean);

      filter.$and = words.map(word => ({
        $or: [
          {
            "meta.title": {
              $regex: escapeRegex(word),
              $options: "i"
            }
          },
          {
            "meta.director": {
              $regex: escapeRegex(word),
              $options: "i"
            }
          }
        ]
      }));

    }

    if (category) {
      filter["meta.genres"] = category;
    }

    if (status) {
      filter["meta.status"] = status;
    }

    const total = await collection.countDocuments(filter);

    const items = await collection
      .find(filter)
      .sort({
        updated_at: -1,
        created_at: -1
      })
      .skip(skip)
      .limit(limit)
      .toArray();

    const data = items.map((item) => ({
      _id: item._id,
      title: item?.meta?.title || "",
      year: item?.meta?.year || "",
      duration: item?.meta?.running_time || "",
      thumbnail: item?.images?.poster || "",
      backdrop: item?.images?.backdrop || "",
      categories: item?.meta?.genres || [],
      director: Array.isArray(item?.meta?.director)
        ? item.meta.director.join(", ")
        : item?.meta?.director || "",
      imdbRating: item?.meta?.rating || 0,
      status: item?.meta?.status || "Released",
      language: item?.meta?.languages || "",
      totalSeasons: item?.total_seasons || 1,
      totalEpisodes: item?.meta?.total_episodes || 0,
      permalink: item?.url || ""
    }));

    return reply.send({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasPrev: page > 1,
        hasNext: page < Math.ceil(total / limit)
      },
      data
    });

  } catch (error) {
    return reply.code(500).send({
      success: false,
      error: error.message
    });
  }
});

  /* ================= GET SINGLE ================= */

  fastify.get("/seriess/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      const item = await collection.findOne({
        _id: new ObjectId(id)
      });

      if (!item) {
        return reply.code(404).send({
          success: false,
          error: "Series not found"
        });
      }

      return reply.send({
        success: true,
        data: {
          _id: item._id,
          title: item?.meta?.title || "",
          year: item?.meta?.year || "",
          duration: item?.meta?.running_time || "",
          thumbnail: item?.images?.poster || "",
          backdrop: item?.images?.backdrop || "",
          categories: item?.meta?.genres || [],
          director: Array.isArray(item?.meta?.director)
            ? item.meta.director.join(", ")
            : item?.meta?.director || "",
          imdbRating: item?.meta?.rating || 0,
          status: item?.meta?.status || "Released",
          language: item?.meta?.languages || "",
          totalSeasons: item?.total_seasons || 1,
          totalEpisodes: item?.meta?.total_episodes || 0,
          permalink: item?.url || ""
        }
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= CREATE ================= */

 fastify.post("/seriess", {
   preHandler: requireRole("admin", "author")
 }, async (req, reply) => {
  try {
    const body = req.body || {};
    const now = new Date();

    const doc = {
      type: "series",
      url: body.permalink || "/series/" + slugify(body.title || "untitled"),

      images: {
        poster: body.thumbnail || "",
        backdrop: body.backdrop || ""
      },

      meta: {
        title: body.title || "",
        year: body.year || "",
        running_time: body.duration || "",
        genres: Array.isArray(body.categories) ? body.categories : [],
        director: body.director ? [body.director] : [],
        rating: Number(body.imdbRating || 0),
        status: body.status || "Released",
        languages: body.language || "",
        total_episodes: Number(body.totalEpisodes || 0)
      },

      total_seasons: Number(body.totalSeasons || 1),
      seasons: [],

      created_at: now,
      updated_at: now,

      sort_order: Date.now()
    };

    const result = await collection.insertOne(doc);

    return reply.send({
      success: true,
      id: result.insertedId
    });

  } catch (error) {
    return reply.code(500).send({
      success: false,
      error: error.message
    });
  }
});

  /* ================= UPDATE ================= */

  fastify.put("/seriess/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    try {
      const { id } = req.params;
      const body = req.body || {};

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
            url: body.permalink || "/series/" + slugify(body.title || "untitled"),

            images: {
              poster: body.thumbnail || "",
              backdrop: body.backdrop || ""
            },

            meta: {
              title: body.title || "",
              year: body.year || "",
              running_time: body.duration || "",
              genres: Array.isArray(body.categories) ? body.categories : [],
              director: body.director ? [body.director] : [],
              rating: Number(body.imdbRating || 0),
              status: body.status || "Released",
              languages: body.language || "",
              total_episodes: Number(body.totalEpisodes || 0)
            },

            total_seasons: Number(body.totalSeasons || 1),
            updated_at: new Date()
          }
        }
      );

      return reply.send({
        success: true
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });


  /* ================= BULK DELETE ================= */

  fastify.delete("/seriess/bulk", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    try {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids
        : [];

      const objectIds = ids
        .filter((id) => isValidId(id))
        .map((id) => new ObjectId(id));

      await collection.deleteMany({
        _id: { $in: objectIds }
      });

      return reply.send({
        success: true
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= DELETE SINGLE ================= */

  fastify.delete("/seriess/:id", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      await collection.deleteOne({
        _id: new ObjectId(id)
      });

      return reply.send({
        success: true
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });
fastify.post("/import-tmdb", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    let { seriesData } = req.body;

    if (!seriesData) {
      return reply.code(400).send({
        success: false,
        error: "seriesData missing"
      });
    }

    // Single object ko array me convert kar do
    if (!Array.isArray(seriesData)) {
      seriesData = [seriesData];
    }

    const docs = [];

    for (const item of seriesData) {

      const baseSlug = (item.url || "")
        .replace("/series/", "")
        .trim();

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

      const data = { ...item };

      delete data._id;

      docs.push({
        ...data,
        url: `/series/${finalSlug}`,
        created_at: new Date(),
        updated_at: new Date(),
        sort_order: Date.now()
      });
    }

    const result = await collection.insertMany(docs);

    return reply.send({
      success: true,
      insertedCount: result.insertedCount,
      ids: Object.values(result.insertedIds)
    });

  } catch (error) {
    return reply.code(500).send({
      success: false,
      error: error.message
    });
  }
});
}

module.exports = tmdbRoutes;