import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

/* ------------------ UTILS ------------------ */

function buildPagination(query) {
  const page =
    Math.max(
      parseInt(query.page) || 1,
      1
    );

  const limit =
    Math.min(
      parseInt(query.limit) || 12,
      48
    );

  const skip =
    (page - 1) * limit;

  return {
    page,
    limit,
    skip
  };
}

function normalizeSearch(str = "") {
  return str
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]s\b/g, "")
    .replace(/['’`"]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(str = "") {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchRegex(q) {
  const tokens = normalizeSearch(q)
    .split(" ")
    .filter(Boolean);

  if (!tokens.length) {
    return /.*/i;
  }

  const pattern = tokens
    .map(token => {
      token = escapeRegex(token);

      return `${token}(?:['’\`]?[sS])?`;
    })
    .join("[^a-z0-9]*");

  return new RegExp(pattern, "i");
}

function buildSearchFilter(q) {
  const regex = buildSearchRegex(q);

  return {
    $or: [
      {
        "meta.title": regex
      },
      {
        "meta.genres": regex
      },
      {
        "meta.tags": regex
      },
      {
        "meta.cast": regex
      },
      {
        "meta.director": regex
      }
    ]
  };
}

function sortByRecent(a, b) {
  return (
    new Date(
      b.updated_at ||
      b.created_at ||
      0
    ) -
    new Date(
      a.updated_at ||
      a.created_at ||
      0
    )
  );
}

/* ------------------ SOURCE FILTERS ------------------ */

const MOVIE_SOURCE_FILTER = {
  sources: {
    $exists: true,
    $ne: []
  }
};

const SERIES_SOURCE_FILTER = {
  seasons: {
    $elemMatch: {
      episodes: {
        $elemMatch: {
          sources: {
            $exists: true,
            $ne: []
          }
        }
      }
    }
  }
};

/* ------------------ MOVIES ------------------ */

export async function searchMovies(req) {
  const {
    q = ""
  } = req.query;

  const {
    page,
    limit,
    skip
  } = buildPagination(req.query);

  if (q.trim().length < 2) {
    return {
      type: "movie",
      query: q,
      page,
      limit,
      total: 0,
      count: 0,
      data: []
    };
  }

  const normalizedQuery = normalizeSearch(q.trim());

  const cacheKey =
    `search:movies:${normalizedQuery}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();

    const filter = {
      ...buildSearchFilter(q.trim()),
      ...MOVIE_SOURCE_FILTER
    };

    const [
      total,
      data
    ] = await Promise.all([
      database
        .collection("movies")
        .countDocuments(filter),

      database
        .collection("movies")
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
        .toArray()
    ]);

    return {
      type: "movie",
      query: q,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ SERIES ------------------ */

export async function searchSeries(req) {
  const {
    q = ""
  } = req.query;

  const {
    page,
    limit,
    skip
  } = buildPagination(req.query);

  if (q.trim().length < 2) {
    return {
      type: "series",
      query: q,
      page,
      limit,
      total: 0,
      count: 0,
      data: []
    };
  }

  const normalizedQuery = normalizeSearch(q.trim());

  const cacheKey =
    `search:series:${normalizedQuery}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();

    const filter = {
      ...buildSearchFilter(q.trim()),
      ...SERIES_SOURCE_FILTER
    };

    const [
      total,
      data
    ] = await Promise.all([
      database
        .collection("series")
        .countDocuments(filter),

      database
        .collection("series")
        .find(
          filter,
          {
            projection: {
              seasons: 0
            }
          }
        )
        .sort({
          updated_at: -1,
          created_at: -1
        })
        .skip(skip)
        .limit(limit)
        .toArray()
    ]);

    return {
      type: "series",
      query: q,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}

/* ------------------ ALL (MERGED) ------------------ */

export async function searchAll(req) {
  const {
    q = ""
  } = req.query;

  const {
    page,
    limit,
    skip
  } = buildPagination(req.query);

  if (q.trim().length < 2) {
    return {
      type: "all",
      query: q,
      page,
      limit,
      total: 0,
      count: 0,
      data: []
    };
  }

  const normalizedQuery = normalizeSearch(q.trim());

  const cacheKey =
    `search:all:${normalizedQuery}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database = await db();

    const movieFilter = {
      ...buildSearchFilter(q.trim()),
      ...MOVIE_SOURCE_FILTER
    };

    const seriesFilter = {
      ...buildSearchFilter(q.trim()),
      ...SERIES_SOURCE_FILTER
    };

    const [
      movies,
      series
    ] = await Promise.all([
      database
        .collection("movies")
        .find(
          movieFilter,
          {
            projection: {
              sources: 0
            }
          }
        )
        .toArray(),

      database
        .collection("series")
        .find(
          seriesFilter,
          {
            projection: {
              seasons: 0
            }
          }
        )
        .toArray()
    ]);

    /* ---------------- SORT RECENT ---------------- */

    movies.sort(sortByRecent);
    series.sort(sortByRecent);

    /* ---------------- MERGE ---------------- */

    const merged = [];

    const max =
      Math.max(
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

    const total =
      merged.length;

    const data =
      merged.slice(
        skip,
        skip + limit
      );

    return {
      type: "all",
      query: q,
      page,
      limit,
      total,
      count: data.length,
      data
    };
  });
}