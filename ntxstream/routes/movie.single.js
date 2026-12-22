import config from "../config.js";
// import { getimport } from "./db.info.js";

/* ============================
   DOMAIN EXTRACT
============================ */
function getRootDomain(url) {
  try {
    const { hostname } = new URL(url);

    const parts = hostname.split(".");

    if (parts.length >= 2) {
      return parts[parts.length - 2];
    }

    return hostname;
  } catch {
    return "Unknown";
  }
}

/* ============================
   SERVER MATCH HELPER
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
    | MATCH OLD OR NEW URL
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
        fixedUrl: sourceUrl

      };

    }

  }

  const domain =
    getRootDomain(sourceUrl);

  return {

    name: domain,
    order: 999,
    fixedUrl: sourceUrl

  };

}


/* ============================
   DOWNLOAD LINK GENERATOR
============================ */
async function getDownloadLink(sourceUrl, app) {

  try {

    const providers = await app.mongo.db
      .collection("downloadproviders")
      .find({
        enabled: true
      })
      .sort({
        position: 1
      })
      .toArray();

    for (const p of providers) {

      if (!sourceUrl.includes(p.match)) {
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

        url:
          downloadUrl,

        name:
          p.name,

        position:
          Number(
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
function detectQuality(text = "") {

  text =
    String(text).toLowerCase();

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
function detectLanguage(text = "") {

  text =
    String(text).toLowerCase();

  if (
    text.includes("multi")
  ) {
    return "Multi Audio";
  }

  return "Multi";
}


export default async function movieRoutes(app) {

  /* ============================
     MOVIE SINGLE PAGE
  ============================ */

  app.get(
    "/movies/:slug",
    async (req, reply) => {

      try {

        const { slug } =
          req.params;

        const pageSlug =
          `movies/${slug}`;


        /* ----------------------------
           FETCH MOVIE DATA
        ---------------------------- */

        const [
          movieRes,
          relatedRes
        ] = await Promise.all([

          fetch(
            `${config.API_URL}/movies/${slug}`
          ),

          fetch(
            `${config.API_URL}/related/movies/${slug}`
          )

        ]);


        if (!movieRes.ok) {

          reply.code(404);

          throw new Error(
            "Movie not found"
          );

        }


        const item =
          await movieRes.json();


        const relatedJson =
          relatedRes.ok
            ? await relatedRes.json()
            : null;


        /* ----------------------------
           SAFETY
        ---------------------------- */

        item.meta =
          item.meta || {};

        item.images =
          item.images || {};


        /* ----------------------------
           COMMENT POST AUTO-CREATE
        ---------------------------- */

        const posts =
          app.mongo.db.collection(
            "posts"
          );


        let post =
          await posts.findOne({
            slug: pageSlug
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


        /* ----------------------------
           LOAD SERVERS FROM MONGODB
        ---------------------------- */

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


        /* ----------------------------
           PREPARE SOURCES
        ---------------------------- */

        const sources =
          Array.isArray(
            item.sources
          )

            ? await Promise.all(

                item.sources.map(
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
                      !src.startsWith("http")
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


                    /*
                    |--------------------------------------------------------------------------
                    | FORCE NEW URL
                    |--------------------------------------------------------------------------
                    */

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

                      detectQuality(`

                        ${src}

                        ${item?.title || ""}

                        ${item?.meta?.title || ""}

                      `);


                    /*
                    |--------------------------------------------------------------------------
                    | LANGUAGE
                    |--------------------------------------------------------------------------
                    */

                    const finalLanguage =

                      sourceLanguage ||

                      detectLanguage(`

                        ${item?.meta?.languages || ""}

                        ${item?.title || ""}

                      `);


                    /*
                    |--------------------------------------------------------------------------
                    | RETURN
                    |--------------------------------------------------------------------------
                    */

                    return {

                      // STREAM

                      url:
                        src,

                      embed:
                        src,

                      link:
                        src,

                      stream:
                        src,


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
                        finalLanguage

                    };

                  }
                )

              )

            : [];


        /* ----------------------------
           REMOVE NULL
        ---------------------------- */

        const finalSources =
          sources.filter(Boolean);


        /* ----------------------------
           SORT
        ---------------------------- */

        finalSources.sort(
          (a, b) =>
            a.downloadPosition -
            b.downloadPosition
        );


        const adscode =
          await app.mongo.db
            .collection(
              "adscode"
            )
            .findOne({});


        // const code = await getimport();


        const notices =
          app.mongo.db.collection(
            "player_notice"
          );


        let playerNotice;


        if (item?._id) {

          playerNotice =
            await notices.findOne({

              id:
                item._id.toString(),

              enabled:
                true

            });

        }


        /* ----------------------------
           RENDER PAGE
        ---------------------------- */

        return reply.view(
          "movie-single.ejs",
          {

            title:
              item.meta?.title ||
              "Movie",

            slug,

            playerNotice,

            item,

            adscode,

            // code,

            sources:
              finalSources,

            recommended:
              relatedJson?.data ??
              [],

            recommendedTitle:
              "Related Movies",

            post

          }
        );


      } catch (err) {

        req.log.error(err);


        return reply
          .code(500)
          .view(
            "error.ejs",
            {

              title:
                "Something went wrong",

              statusCode:
                500,

              message:
                "This movie page could not be loaded right now.",

              code:
                "",

              adscode:
                {}

            }
          );

      }

    }
  );

}