import config from "../config.js";
import { ObjectId } from "mongodb";
// import { getimport } from "./db.info.js";


/* ============================
   ROOT DOMAIN
============================ */

function getRootDomain(url) {

  try {

    const { hostname } =
      new URL(url);

    const parts =
      hostname.split(".");

    return parts.length >= 2
      ? parts[parts.length - 2]
      : hostname;

  } catch {

    return "Unknown";

  }

}


/* ============================
   SERVER MATCH
============================ */

function getServerInfoByUrl(
  sourceUrl,
  servers
) {

  for (const s of servers) {

    const oldUrl =
      s.oldUrl || "";

    const newUrl =
      s.url || "";

    /*
    |--------------------------------------------------------------------------
    | MATCH OLD URL OR NEW URL
    |--------------------------------------------------------------------------
    */

    if (

      (oldUrl &&
        sourceUrl.startsWith(oldUrl))

      ||

      (newUrl &&
        sourceUrl.startsWith(newUrl))

    ) {

      /*
      |--------------------------------------------------------------------------
      | FORCE OLD URL -> NEW URL
      |--------------------------------------------------------------------------
      */

      if (
        oldUrl &&
        newUrl &&
        sourceUrl.startsWith(oldUrl)
      ) {

        sourceUrl =
          sourceUrl.replace(
            oldUrl,
            newUrl
          );

      }

      return {

        name: s.name,
        order: s.order,

        /* RETURN FIXED URL */
        fixedUrl: sourceUrl

      };

    }

  }

  return {

    name: getRootDomain(sourceUrl),
    order: 999,
    fixedUrl: sourceUrl

  };

}


/* ============================
   DOWNLOAD LINK GENERATOR
============================ */

async function getDownloadLink(
  sourceUrl,
  app
) {

  try {

    const providers =
      await app.mongo.db
        .collection("downloadproviders")
        .find({
          enabled: true
        })
        .sort({
          position: 1
        })
        .toArray();

    for (const p of providers) {

      if (
        !sourceUrl.includes(
          p.match
        )
      ) {

        continue;

      }

      /*
      |--------------------------------------------------------------------------
      | EXTRACT ID
      |--------------------------------------------------------------------------
      */

      const parts =
        p.embed.split("{id}");

      const start =
        parts[0] || "";

      const end =
        parts[1] || "";

      let id =
        sourceUrl.replace(
          start,
          ""
        );

      if (end) {

        id =
          id.replace(
            end,
            ""
          );

      }

      if (!id) {

        continue;

      }

      /*
      |--------------------------------------------------------------------------
      | GENERATE DOWNLOAD URL
      |--------------------------------------------------------------------------
      */

      const downloadUrl =
        p.download.replace(
          "{id}",
          id
        );

      return {

        url: downloadUrl,
        name: p.name,
        position: Number(
          p.position || 999
        )

      };

    }

    return null;

  } catch (e) {

    console.log(
      "DOWNLOAD LINK ERROR:",
      e
    );

    return null;

  }

}


/* ============================
   QUALITY DETECT
============================ */

function detectQuality(
  text = ""
) {

  text =
    String(text)
      .toLowerCase();

  if (
    text.includes("2160")
  ) {

    return "4K";

  }

  if (
    text.includes("1080")
  ) {

    return "FHD";

  }

  if (
    text.includes("720")
  ) {

    return "HD";

  }

  if (
    text.includes("480")
  ) {

    return "SD";

  }

  if (
    text.includes("360")
  ) {

    return "HQ";

  }

  return "HD";

}


/* ============================
   LANGUAGE DETECT
============================ */

function detectLanguage(
  text = ""
) {

  text =
    String(text)
      .toLowerCase();

  if (
    text.includes("multi")
  ) {

    return "Multi Audio";

  }

  return "Multi";

}


/* ============================
   ROUTES
============================ */

export default async function episodeRoutes(app) {


  app.get(
    "/episode/:slug",
    async (
      req,
      reply
    ) => {

      try {

        const { slug } =
          req.params;

        const pageSlug =
          `movies/${slug}`;


        /* ---------- EPISODE API ---------- */

        const epRes =
          await fetch(
            `${config.API_URL}/episode/${slug}`
          );

        if (
          !epRes.ok
        ) {

          reply.code(404);

          throw new Error(
            "Episode not found"
          );

        }

        const {
          episode,
          navigation,
          series
        } =
          await epRes.json();


        /* ---------- SERIES DETAILS ---------- */

        const seriesRes =
          await fetch(
            `${config.API_URL}${series.url}`
          );

        if (
          !seriesRes.ok
        ) {

          reply.code(500);

          throw new Error(
            "Series details not found"
          );

        }

        const item =
          await seriesRes.json();


        /* ---------- SAFETY ---------- */

        item.meta =
          item.meta || {};

        item.images =
          item.images || {};

        item.seasons =
          Array.isArray(
            item.seasons
          )
            ? item.seasons
            : [];


        /* ---------- SERIES SLUG ---------- */

        const seriesSlug =
          item.url.replace(
            /^\/series\//,
            ""
          );


        /* ---------- SEASONS + EPISODES ---------- */

        const seasons =
          item.seasons.map(
            s => ({
              season:
                s.season
            })
          );

        const currentSeason =
          episode.season ||
          item.seasons[0]
            ?.season ||
          1;

        const currentSeasonObj =
          item.seasons.find(
            s =>
              Number(
                s.season
              ) ===
              Number(
                currentSeason
              )
          ) ||
          item.seasons[0];

        const episodes =
          currentSeasonObj
            ?.episodes || [];


        /* ---------- SERVERS ---------- */

        const servers =
          await app.mongo.db
            .collection(
              "servers"
            )
            .find({})
            .sort({
              order: 1
            })
            .toArray();


        /* ---------- SOURCES ---------- */

        const sources =
          Array.isArray(
            episode.sources
          )

            ? await Promise.all(

                episode.sources.map(
                  async (
                    sourceItem
                  ) => {

                    /*
                    |--------------------------------------------------------------------------
                    | SUPPORT:
                    | STRING ARRAY
                    | OBJECT ARRAY
                    |--------------------------------------------------------------------------
                    */

                    let src = "";

                    let sourceLanguage =
                      "";

                    let sourceQuality =
                      "";

                    let sourceType =
                      "stream";


                    /*
                    |--------------------------------------------------------------------------
                    | OBJECT SOURCE
                    |--------------------------------------------------------------------------
                    */

                    if (

                      typeof sourceItem ===
                        "object" &&

                      sourceItem !== null

                    ) {

                      src =
                        sourceItem.url ||
                        "";

                      sourceLanguage =
                        sourceItem.language ||
                        "";

                      sourceQuality =
                        sourceItem.quality ||
                        "";

                      sourceType =
                        sourceItem.type ||
                        "stream";

                    }


                    /*
                    |--------------------------------------------------------------------------
                    | STRING SOURCE
                    |--------------------------------------------------------------------------
                    */

                    else if (

                      typeof sourceItem ===
                      "string"

                    ) {

                      src =
                        sourceItem;

                    }


                    /*
                    |--------------------------------------------------------------------------
                    | INVALID
                    |--------------------------------------------------------------------------
                    */

                    if (

                      !src ||

                      !src.startsWith(
                        "http"
                      )

                    ) {

                      return null;

                    }


                    /*
                    |--------------------------------------------------------------------------
                    | SERVER
                    |--------------------------------------------------------------------------
                    */

                    const server =
                      getServerInfoByUrl(
                        src,
                        servers
                      );


                    /* FORCE NEW URL */

                    src =
                      server.fixedUrl ||
                      src;


                    /*
                    |--------------------------------------------------------------------------
                    | DOWNLOAD
                    |--------------------------------------------------------------------------
                    */

                    const downloadData =
                      await getDownloadLink(
                        src,
                        app
                      );


                    /*
                    |--------------------------------------------------------------------------
                    | QUALITY
                    |--------------------------------------------------------------------------
                    */

                    const finalQuality =

                      sourceQuality ||

                      detectQuality(
                        `
                        ${src}
                        ${item?.title || ""}
                        ${item?.meta?.title || ""}
                        ${episode?.title || ""}
                        `
                      );


                    /*
                    |--------------------------------------------------------------------------
                    | LANGUAGE
                    |--------------------------------------------------------------------------
                    */

                    const finalLanguage =

                      sourceLanguage ||

                      detectLanguage(
                        `
                        ${item?.meta?.languages || ""}
                        ${item?.title || ""}
                        ${episode?.title || ""}
                        `
                      );


                    /*
                    |--------------------------------------------------------------------------
                    | RETURN
                    |--------------------------------------------------------------------------
                    */

                    return {

                      // STREAM

                      url: src,

                      embed: src,

                      link: src,

                      stream: src,


                      // TYPE

                      type:
                        sourceType,


                      // DOWNLOAD

                      download:
                        downloadData?.url ||
                        null,

                      DownloadName:
                        downloadData?.name ||
                        null,

                      downloadPosition:
                        downloadData?.position ||
                        999,


                      // SERVER

                      serverName:
                        server.name,

                      order:
                        server.order,


                      // QUALITY

                      quality:
                        finalQuality,


                      // LANGUAGE

                      language:
                        finalLanguage,


                      // EXTRA

                      episodeTitle:
                        episode.title ||
                        "",

                      season:
                        episode.season ||
                        1,

                      episodeNumber:
                        episode.episode ||
                        episode.number ||
                        1

                    };

                  }

                )

              )

            : [];


        /* ---------- REMOVE NULL ---------- */

        const finalSources =
          sources.filter(
            Boolean
          );


        /* ---------- SORT ---------- */

        finalSources.sort(
          (a, b) =>
            a.downloadPosition -
            b.downloadPosition
        );


        /* ---------- COMMENTS ---------- */

        const posts =
          app.mongo.db.collection(
            "posts"
          );

        let post =
          await posts.findOne({
            slug:
              pageSlug
          });

        if (!post) {

          const r =
            await posts.insertOne({

              title:
                `Auto Created: ${pageSlug}`,

              slug:
                pageSlug,

              created_at:
                new Date()

            });

          post = {

            _id:
              r.insertedId,

            slug:
              pageSlug

          };

        }


        /* ---------- RELATED ---------- */

        let recommended =
          [];

        try {

          const relatedRes =
            await fetch(
              `${config.API_URL}/related/series/${seriesSlug}`
            );

          if (
            relatedRes.ok
          ) {

            const relatedJson =
              await relatedRes.json();

            recommended =
              relatedJson?.data ??
              [];

          }

        } catch {

          recommended =
            [];

        }


        const adscode =
          await app.mongo.db
            .collection(
              "adscode"
            )
            .findOne({});


        // const code =
        //   await getimport();


        const notices =
          app.mongo.db.collection(
            "player_notice"
          );
        const defaultPlayerNotice = await notices.findOne({
          id: "default",
          enabled: true
        });

        let playerNotice = null;


        if (item?._id) {

          const seriesId =
            item._id.toString();

          const noticeSeason =
            Number(
              episode?.season ||
              currentSeason ||
              1
            );

          const noticeEpisode =
            Number(
              episode?.episode ||
              episode?.number ||
              1
            );


          const matchingNotices =
            await notices
              .find({

                enabled: true,

                $or: [

                  {

                    id: seriesId,

                    season:
                      noticeSeason,

                    episode:
                      noticeEpisode

                  },

                  {

                    id: seriesId,

                    season:
                      noticeSeason,

                    episode:
                      "all"

                  },

                  {

                    id: seriesId,

                    season:
                      "all",

                    episode:
                      "all"

                  },

                  {

                    id: seriesId,

                    season:
                      null,

                    episode:
                      null

                  },

                  {

                    id: seriesId,

                    season:
                      null,

                    episode:
                      "all"

                  }

                ]

              })
              .toArray();


          const getNoticePriority =
            (notice) => {

              const noticeSeasonValue =

                notice.season === null ||
                notice.season === undefined

                  ? "all"

                  : notice.season;


              const noticeEpisodeValue =

                notice.episode === null ||
                notice.episode === undefined

                  ? "all"

                  : notice.episode;


              if (

                Number(
                  noticeSeasonValue
                ) ===
                noticeSeason &&

                Number(
                  noticeEpisodeValue
                ) ===
                noticeEpisode

              ) {

                return 5;

              }


              if (

                Number(
                  noticeSeasonValue
                ) ===
                noticeSeason &&

                noticeEpisodeValue ===
                "all"

              ) {

                return 4;

              }


              if (

                noticeSeasonValue ===
                "all" &&

                Number(
                  noticeEpisodeValue
                ) ===
                noticeEpisode

              ) {

                return 3;

              }


              if (

                noticeSeasonValue ===
                "all" &&

                noticeEpisodeValue ===
                "all"

              ) {

                return 2;

              }


              return 0;

            };


          matchingNotices.sort(
            (a, b) =>
              getNoticePriority(b) -
              getNoticePriority(a)
          );


          playerNotice =
            matchingNotices.find(
              notice =>
                getNoticePriority(
                  notice
                ) > 0
            ) ||
            null;

        }


        /* ---------- RENDER ---------- */

        return reply.view(
          "episode-watch.ejs",
          {

            title:
              episode.title,

            slug:
              seriesSlug,

            playerNotice,
            defaultPlayerNotice,
            item,

            trailer:
              item.trailer ||
              null,

            seasons,

            currentSeason,

            episodes,

            episode,

            series,

            adscode,


            seriesUrl:
              item.url,


            prevEpisodeUrl:
              navigation.prev
                ?.link ||
              null,


            nextEpisodeUrl:
              navigation.next
                ?.link ||
              null,


            prevEpisode:
              navigation.prev,


            nextEpisode:
              navigation.next,


            sources:
              finalSources,


            recommended,

            recommendedTitle:
              "Recommended Series",

            post

          }
        );


      } catch (err) {

        req.log.error(err);

        throw err;

      }

    }

  );

}