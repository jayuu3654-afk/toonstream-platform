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

function buildTagFilter(tag) {
  return {
    "meta.tags": {
      $regex: escapeRegex(tag),
      $options: "i"
    }
  };
}

/* ------------------ MOVIES ------------------ */

export async function moviesByTag(req) {
  const { tag } = req.params;
  const { page, limit, skip } = buildPagination(req.query);

  const cacheKey =
    `tag:movies:${tag.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildTagFilter(tag);

    const total = await database
      .collection("movies")
      .countDocuments(filter);

    const cursor = database
      .collection("movies")
      .find(filter, {
        projection: { sources: 0 }
      });

    if (limit > 0) {
      cursor.skip(skip).limit(limit);
    }

    const data = await cursor.toArray();

    return {
      type: "movie",
      tag,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ SERIES ------------------ */

export async function seriesByTag(req) {
  const { tag } = req.params;
  const { page, limit, skip } = buildPagination(req.query);

  const cacheKey =
    `tag:series:${tag.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildTagFilter(tag);

    const total = await database
      .collection("series")
      .countDocuments(filter);

    const cursor = database
      .collection("series")
      .find(filter, {
        projection: { seasons: 0 }
      });

    if (limit > 0) {
      cursor.skip(skip).limit(limit);
    }

    const data = await cursor.toArray();

    return {
      type: "series",
      tag,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ ALL (MERGED) ------------------ */

export async function allByTag(req) {
  const { tag } = req.params;
  const { page, limit, skip } = buildPagination(req.query);

  const cacheKey =
    `tag:all:${tag.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();
    const filter = buildTagFilter(tag);

    const [movies, series] = await Promise.all([
      database
        .collection("movies")
        .find(filter, {
          projection: { sources: 0 }
        })
        .toArray(),

      database
        .collection("series")
        .find(filter, {
          projection: { seasons: 0 }
        })
        .toArray()
    ]);

    /* ---------------- SORT BY RATING ---------------- */

    movies.sort(
      (a, b) =>
        (b?.meta?.rating || 0) -
        (a?.meta?.rating || 0)
    );

    series.sort(
      (a, b) =>
        (b?.meta?.rating || 0) -
        (a?.meta?.rating || 0)
    );

    /* ---------------- INTERLEAVE ---------------- */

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
      tag,
      page,
      limit,
      total,
      count: paginated.length,
      data: paginated
    };
  });
}