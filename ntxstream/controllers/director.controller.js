import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

/* ------------------ UTILS ------------------ */

function buildPagination(query) {
  const page = Math.max(parseInt(query.page) || 1, 1);
  const limit = parseInt(query.limit) || 0;
  const skip = limit > 0 ? (page - 1) * limit : 0;

  return { page, limit, skip };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildDirectorFilter(name) {
  return {
    "meta.director": {
      $regex: escapeRegex(name),
      $options: "i"
    }
  };
}

/* ------------------ MOVIES ------------------ */

export async function moviesByDirector(req) {
  const { name } = req.params;
  const { page, limit, skip } = buildPagination(req.query);

  const cacheKey = `director:movies:${name.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildDirectorFilter(name);

    const total = await database
      .collection("movies")
      .countDocuments(filter);

    const cursor = database.collection("movies").find(filter, {
      projection: { sources: 0 }
    });

    if (limit > 0) {
      cursor.skip(skip).limit(limit);
    }

    const data = await cursor.toArray();

    return {
      type: "movie",
      director: name,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ SERIES ------------------ */

export async function seriesByDirector(req) {
  const { name } = req.params;
  const { page, limit, skip } = buildPagination(req.query);

  const cacheKey = `director:series:${name.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildDirectorFilter(name);

    const total = await database
      .collection("series")
      .countDocuments(filter);

    const cursor = database.collection("series").find(filter, {
      projection: { seasons: 0 }
    });

    if (limit > 0) {
      cursor.skip(skip).limit(limit);
    }

    const data = await cursor.toArray();

    return {
      type: "series",
      director: name,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ ALL (MERGED) ------------------ */

export async function allByDirector(req) {
  const { name } = req.params;
  const { page, limit, skip } = buildPagination(req.query);

  const cacheKey = `director:all:${name.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildDirectorFilter(name);

    const [movies, series] = await Promise.all([
      database.collection("movies").find(filter, {
        projection: { sources: 0 }
      }).toArray(),

      database.collection("series").find(filter, {
        projection: { seasons: 0 }
      }).toArray()
    ]);

    movies.sort(
      (a, b) => (b?.meta?.rating || 0) - (a?.meta?.rating || 0)
    );

    series.sort(
      (a, b) => (b?.meta?.rating || 0) - (a?.meta?.rating || 0)
    );

    const merged = [];
    const max = Math.max(movies.length, series.length);

    for (let i = 0; i < max; i++) {
      if (movies[i]) {
        merged.push(movies[i]);
      }

      if (series[i]) {
        merged.push(series[i]);
      }
    }

    const total = merged.length;

    const paginated =
      limit > 0
        ? merged.slice(skip, skip + limit)
        : merged;

    return {
      type: "all",
      director: name,
      page,
      limit,
      total,
      count: paginated.length,
      data: paginated
    };
  });
}