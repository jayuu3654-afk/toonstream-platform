const axios = require("axios");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");
const { requireRole } = require("../helpers/role");

async function tmdbMovieRoutes(fastify, options) {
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


  function slugify(text = "") {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");
  }

  fastify.get("/:id/full", {
    preHandler: requireRole("admin", "author")
  }, async (request, reply) => {
    try {
      const { id } = request.params;

      const [movie, videos, keywords] = await Promise.all([
        axios.get(buildUrl(`/movie/${id}`, { append_to_response: "images,credits" })),
        axios.get(buildUrl(`/movie/${id}/videos`)),
        axios.get(buildUrl(`/movie/${id}/keywords`))
      ]);

      const data = movie.data;

      const trailer = videos.data?.results?.find(
        v => v.type === "Trailer" && v.site === "YouTube"
      );

      const tags = [
        ...(keywords.data?.keywords || keywords.data?.results || []).map(k => k.name),
        data.title,
        data.original_title,
        data.release_date?.split("-")[0]
      ].filter(Boolean);

      const cast = (data.credits?.cast || [])
        .slice(0, 5)
        .map(c => c.name);

      const director = (data.credits?.crew || [])
        .filter(c => c.job === "Director")
        .map(c => c.name);

      const result = {
        _id: data.id ? String(data.id) : undefined,
        url: `/movies/${slugify(data.title || data.original_title || "movie")}`,

        images: {
          poster: data.poster_path
            ? `https://image.tmdb.org/t/p/w780${data.poster_path}`
            : null,
          backdrop: data.backdrop_path
            ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}`
            : null
        },

        meta: {
          title: data.title || data.original_title || "",
          genres: (data.genres || []).map(g => g.name),
          tags,
          year: data.release_date?.split("-")[0] || null,
          running_time: data.runtime ? `${data.runtime} min` : "",
          story: data.overview || null,
          director,
          cast,
          rating: data.vote_average || 0,
          languages: (data.spoken_languages || [])
            .map(l => l.english_name || l.name)
            .filter(Boolean)
            .join(", ")
        },

        trailer: trailer ? `https://www.youtube.com/embed/${trailer.key}` : null,

        sources: [],

        tmdb_id: id,
        type: "movie",
        updated_at: new Date().toISOString()
      };

      const db = getDB();

      await db.collection("tmdb").updateOne(
        { tmdb_id: id, type: "movie" },
        { $set: result },
        { upsert: true }
      );

      return result;
    } catch (error) {
      return reply.code(500).send({
        error: error.response?.data || error.message
      });
    }
  });

/* ================= MOVIES CRUD ================= */

const db = getDB();
const collection = db.collection("movies");

const isValidId = (id) => ObjectId.isValid(id);

/* ================= GET ALL ================= */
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
fastify.get("/movies", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.max(parseInt(req.query.limit) || 10, 1);
    const skip = (page - 1) * limit;

    const search = String(req.query.search || "").trim();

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
      permalink: item?.url || "",
      sources: item?.sources || item?.links || [],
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

fastify.get("/movies/:id", {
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
        error: "Movie not found"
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
        permalink: item?.url || "",
        sources: item?.sources || item?.links || []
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

fastify.post("/movies", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    const body = req.body || {};
    const now = new Date();

    const doc = {
      type: "movie",

      url: body.permalink || "/movies/" + slugify(body.title || "movie"),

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
        languages: body.language || ""
      },

      sources: Array.isArray(body.sources)
      ? body.sources
      : [],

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

fastify.put("/movies/:id", {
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
          url:
            body.permalink ||
            body.url ||
            `/movies/${slugify(
              body?.meta?.title || "movie"
            )}`,

          meta: body.meta || {},

          images: {
            poster:
              body?.images?.poster || "",

            backdrop:
              body?.images?.backdrop || ""
          },

          trailer:
            body.trailer || "",

          sources: Array.isArray(body.sources)
            ? body.sources
            : [],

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

fastify.delete("/movies/bulk", {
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

fastify.delete("/movies/:id", {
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

}

module.exports = tmdbMovieRoutes;