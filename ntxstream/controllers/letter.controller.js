import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

/* ------------------ UTILS ------------------ */

function buildPagination(query) {
  const page =
    parseInt(query.page) || 1;

  const limit =
    parseInt(query.limit) || 0;

  const skip =
    limit > 0
      ? (page - 1) * limit
      : 0;

  return {
    page,
    limit,
    skip
  };
}

function buildLetterFilter(letter) {
  /* ---------------- A-Z ---------------- */

  if (/^[a-z]$/i.test(letter)) {
    return {
      "meta.title": {
        $regex: "^" + letter,
        $options: "i"
      }
    };
  }

  /* ---------------- 0-9 ---------------- */

  if (letter === "0-9") {
    return {
      "meta.title": {
        $regex: "^[0-9]",
        $options: "i"
      }
    };
  }

  /* ---------------- EMPTY ---------------- */

  return {};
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

/* ------------------ ALL (MOVIES + SERIES) ------------------ */

/**
 * 🔤 LETTER FILTER (ALL)
 * GET /letter/:char
 *
 * Examples:
 * /letter/A
 * /letter/B?page=1&limit=20
 * /letter/0-9
 */

export async function allByLetter(req) {
  const { char } =
    req.params;

  const {
    page,
    limit,
    skip
  } = buildPagination(req.query);

  const cacheKey =
    `letter:all:${char.toLowerCase()}:${page}:${limit}`;

  return getOrSetCache(cacheKey, async () => {
    const database =
      await db();

    const filter =
      buildLetterFilter(char);

    const [
      movies,
      series
    ] = await Promise.all([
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
        .toArray(),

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

    const paginated =
      limit > 0
        ? merged.slice(
            skip,
            skip + limit
          )
        : merged;

    return {
      type: "all",
      letter: char,
      page,
      limit,
      total,
      count:
        paginated.length,
      data:
        paginated
    };
  });
}