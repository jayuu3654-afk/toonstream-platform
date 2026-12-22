import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

/* =========================
   GET ALL MOVIES (PAGINATED)
   GET /movies?page=1&limit=12
========================= */
export async function getAllMovies(req) {
  const database = await db();

  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.max(parseInt(req.query.limit) || 12, 1);
  const skip = (page - 1) * limit;

  const collection = database.collection("movies");

  const filter = {};

  const total = await collection.countDocuments(filter);

  const data = await collection
    .find(
      filter,
      {
        projection: {
          sources: 0
        }
      }
    )
    .sort({
      updated_at: -1,
      created_at: -1
    })
    .skip(skip)
    .limit(limit)
    .toArray();

  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    data
  };
}

function escapeRegex(str = "") {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* =========================
   GET MOVIE BY SLUG
   GET /movies/:slug
========================= */
export async function getMovieBySlug(req, reply) {
  const { slug } = req.params;
  const database = await db();

  const movie = await database.collection("movies").findOne({
    url: {
      $regex: `/${escapeRegex(slug)}$`,
      $options: "i"
    }
  });

  if (!movie) {
    reply.code(404);
    return {
      error: "Movie not found",
      slug
    };
  }

  return movie;
}

/* =========================
   GET MOVIE SOURCES ONLY
   GET /movies/:slug/sources
========================= */
export async function getMovieSources(req, reply) {
  const { slug } = req.params;
  const database = await db();

  const movie = await database.collection("movies").findOne(
    {
      url: {
        $regex: `/${escapeRegex(slug)}$`,
        $options: "i"
      }
    },
    {
      projection: {
        sources: 1,
        url: 1
      }
    }
  );

  if (!movie) {
    reply.code(404);
    return {
      error: "Movie not found",
      slug
    };
  }

  return {
    slug,
    sources: Array.isArray(movie.sources)
      ? movie.sources
      : []
  };
}

/* =========================
   RANDOM MOVIES
   GET /movies/random?limit=6
========================= */
export async function getRandomMoviesList(req) {
  const limit = Math.max(
    parseInt(req.query.limit) || 10,
    1
  );

  const cacheKey = `movies:random:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();

    const data = await database
      .collection("movies")
      .aggregate([
        {
          $sample: {
            size: limit
          }
        },
        {
          $project: {
            sources: 0
          }
        }
      ])
      .toArray();

    return {
      count: data.length,
      data
    };
  });
}