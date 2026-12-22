import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

/* ------------------ HELPERS ------------------ */

function escapeRegex(str = "") {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function findBySlug(collection, slug) {
  const database = await db();

  const cleanSlug = slug.replace(/\/$/, "");

  return database.collection(collection).findOne({
    url: {
      $regex: `${escapeRegex(cleanSlug)}$`,
      $options: "i"
    }
  });
}

/* ------------------ MOVIES ------------------ */

export async function relatedMovies(req, reply) {
  const { slug } = req.params;
  const limit = Math.max(Number(req.query.limit) || 10, 1);

  const cacheKey = `related:movies:${slug.toLowerCase()}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const movie = await findBySlug("movies", slug);

    if (!movie) {
      reply.code(404);

      return {
        error: "Movie not found",
        slug
      };
    }

    const genres = Array.isArray(movie?.meta?.genres)
      ? movie.meta.genres
      : [];

    if (!genres.length) {
      return {
        type: "movie",
        slug,
        genres: [],
        count: 0,
        data: []
      };
    }

    const related = await database
      .collection("movies")
      .aggregate([
        {
          $match: {
            _id: { $ne: movie._id },
            "meta.genres": { $in: genres }
          }
        },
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
      type: "movie",
      slug,
      genres,
      count: related.length,
      data: related
    };
  });
}

/* ------------------ SERIES ------------------ */

export async function relatedSeries(req, reply) {
  const { slug } = req.params;
  const limit = Math.max(Number(req.query.limit) || 10, 1);

  const cacheKey = `related:series:${slug.toLowerCase()}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const series = await findBySlug("series", slug);

    if (!series) {
      reply.code(404);

      return {
        error: "Series not found",
        slug
      };
    }

    const genres = Array.isArray(series?.meta?.genres)
      ? series.meta.genres
      : [];

    if (!genres.length) {
      return {
        type: "series",
        slug,
        genres: [],
        count: 0,
        data: []
      };
    }

    const related = await database
      .collection("series")
      .aggregate([
        {
          $match: {
            _id: { $ne: series._id },
            "meta.genres": { $in: genres }
          }
        },
        {
          $sample: {
            size: limit
          }
        },
        {
          $project: {
            seasons: 0
          }
        }
      ])
      .toArray();

    return {
      type: "series",
      slug,
      genres,
      count: related.length,
      data: related
    };
  });
}