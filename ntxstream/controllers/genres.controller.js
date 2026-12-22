import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

/* ------------------ UTILS ------------------ */

function buildPagination(query) {
  const page = Math.max(parseInt(query.page) || 1, 1);
  const limit = parseInt(query.limit) || 0;
  const skip = limit > 0 ? (page - 1) * limit : 0;

  return {
    page,
    limit,
    skip
  };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildGenreFilter(genre) {
  return {
    "meta.genres": {
      $regex: escapeRegex(genre),
      $options: "i"
    }
  };
}

function sortByRecent(a, b) {
  return (
    new Date(b.updated_at || b.created_at || 0) -
    new Date(a.updated_at || a.created_at || 0)
  );
}

/* ------------------ MOVIES ------------------ */

export async function moviesByGenre(req) {
  const { genre } = req.params;

  const {
    page,
    limit,
    skip
  } = buildPagination(req.query);

  const cacheKey = `genre:movies:${genre.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildGenreFilter(genre);

    const total = await database
      .collection("movies")
      .countDocuments(filter);

    const cursor = database
      .collection("movies")
      .find(filter, {
        projection: {
          sources: 0
        }
      })
      .sort({
        updated_at: -1,
        created_at: -1
      });

    if (limit > 0) {
      cursor
        .skip(skip)
        .limit(limit);
    }

    const data = await cursor.toArray();

    return {
      type: "movie",
      genre,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ SERIES ------------------ */

export async function seriesByGenre(req) {
  const { genre } = req.params;

  const {
    page,
    limit,
    skip
  } = buildPagination(req.query);

  const cacheKey = `genre:series:${genre.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildGenreFilter(genre);

    const total = await database
      .collection("series")
      .countDocuments(filter);

    const cursor = database
      .collection("series")
      .find(filter, {
        projection: {
          seasons: 0
        }
      })
      .sort({
        updated_at: -1,
        created_at: -1
      });

    if (limit > 0) {
      cursor
        .skip(skip)
        .limit(limit);
    }

    const data = await cursor.toArray();

    return {
      type: "series",
      genre,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ ALL (MERGED) ------------------ */

export async function allByGenre(req) {
  const { genre } = req.params;

  const {
    page,
    limit,
    skip
  } = buildPagination(req.query);

  const cacheKey = `genre:all:${genre.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildGenreFilter(genre);

    const [
      movies,
      series
    ] = await Promise.all([
      database
        .collection("movies")
        .find(filter, {
          projection: {
            sources: 0
          }
        })
        .toArray(),

      database
        .collection("series")
        .find(filter, {
          projection: {
            seasons: 0
          }
        })
        .toArray()
    ]);

    /* ---------------- SORT RECENT ---------------- */

    movies.sort(sortByRecent);
    series.sort(sortByRecent);

    /* ---------------- MERGE ---------------- */

    const merged = [];
    const max = Math.max(
      movies.length,
      series.length
    );

    for (let i = 0; i < max; i++) {
      if (movies[i]) {
        merged.push(movies[i]);
      }

      if (series[i]) {
        merged.push(series[i]);
      }
    }

    /* ---------------- FINAL SORT ---------------- */

    merged.sort(sortByRecent);

    const total = merged.length;

    /* ---------------- PAGINATION ---------------- */

    const paginated =
      limit > 0
        ? merged.slice(
            skip,
            skip + limit
          )
        : merged;

    return {
      type: "all",
      genre,
      page,
      limit,
      total,
      count: paginated.length,
      data: paginated
    };
  });
}