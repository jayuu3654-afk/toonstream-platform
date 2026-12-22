import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

/* ==========================================
   CHECK VALID SOURCES
========================================== */
function hasSources(arr) {
  return Array.isArray(arr) && arr.length > 0;
}

/* ==========================================
   REBUILD SEASONS FROM EPISODES
   Supports Season 0 specials
========================================== */
function filterSeriesContent(series) {

  const seasonMap = {};

  if (Array.isArray(series.seasons)) {

    series.seasons.forEach((seasonObj) => {

      const episodes = Array.isArray(seasonObj.episodes)
        ? seasonObj.episodes
        : [];

      episodes.forEach((ep) => {

        if (!hasSources(ep.sources)) {
          return;
        }

        const seasonNumber =
          Number(
            ep.season ??
            seasonObj.season ??
            0
          );

        if (!seasonMap[seasonNumber]) {

          seasonMap[seasonNumber] = {
            season: seasonNumber,
            episodes: [],
            total_episodes: 0
          };
        }

        seasonMap[seasonNumber].episodes.push(ep);
      });
    });
  }

  const seasons = Object.values(seasonMap)
    .map((season) => {

      season.episodes.sort(
        (a, b) =>
          (a.episode || 0) -
          (b.episode || 0)
      );

      season.total_episodes =
        season.episodes.length;

      return season;
    })
    .sort(
      (a, b) =>
        a.season - b.season
    );

  return {
    ...series,
    seasons,
    total_seasons: seasons.length
  };
}

/* ==========================================
   GET ALL SERIES (PAGINATED)
========================================== */
export async function getAllSeries(req) {

  const database = await db();

  const page =
    Math.max(
      parseInt(req.query.page) || 1,
      1
    );

  const limit =
    Math.min(
      parseInt(req.query.limit) || 12,
      50
    );

  const skip =
    (page - 1) * limit;

  const collection =
    database.collection("series");

  const filter = {
    seasons: {
      $elemMatch: {
        episodes: {
          $elemMatch: {
            sources: {
              $exists: true,
              $type: "array",
              $ne: []
            }
          }
        }
      }
    }
  };

  const [data, total] =
    await Promise.all([

      collection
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
        .toArray(),

      collection.countDocuments(filter)

    ]);

  return {
    page,
    limit,
    total,
    totalPages:
      Math.ceil(total / limit),
    data
  };
}

/* ==========================================
   GET SERIES BY SLUG
========================================== */
export async function getSeriesBySlug(req, reply) {

  const { slug } = req.params;

  const database =
    await db();

  const series =
    await database
      .collection("series")
      .findOne({
        url: {
          $regex: new RegExp(
            slug + "$",
            "i"
          )
        }
      });

  if (!series) {

    reply.code(404);

    return {
      error:
        "Series not found"
    };
  }

  const cleanedSeries =
    filterSeriesContent(series);

  if (
    !cleanedSeries.seasons.length
  ) {

    reply.code(404);

    return {
      error:
        "No playable episodes found"
    };
  }

  return cleanedSeries;
}

/* ==========================================
   RANDOM SERIES LIST
========================================== */
export async function getRandomSeriesList(req) {

  const limit =
    Math.min(
      parseInt(req.query.limit) || 10,
      30
    );

  const cacheKey =
    `series:random:${limit}`;

  return getOrSetCache(cacheKey, async () => {

    const database =
      await db();

    return database
      .collection("series")
      .aggregate([
        {
          $match: {
            seasons: {
              $elemMatch: {
                episodes: {
                  $elemMatch: {
                    sources: {
                      $exists: true,
                      $type: "array",
                      $ne: []
                    }
                  }
                }
              }
            }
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
  });
}