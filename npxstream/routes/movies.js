const { requireRole } = require("../helpers/role");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");

async function movieRoutes(fastify, options) {
  const db = getDB();
  const collection = db.collection("movies");

  const isValidId = (id) => ObjectId.isValid(id);

  const cleanArray = (arr = []) =>
    [...new Set(arr.map((x) => String(x).trim()).filter(Boolean))];

  const slugify = (text = "") =>
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

  /* ================= GET ALL ================= */

  fastify.get("/", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const data = await collection.find({}).sort({ _id: -1 }).toArray();

      return data;
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= GET SINGLE ================= */

  fastify.get("/:id", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id",
        });
      }

      const item = await collection.findOne({
        _id: new ObjectId(id),
      });

      if (!item) {
        return reply.code(404).send({
          success: false,
          error: "Movie not found",
        });
      }

      return item;
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= CREATE ================= */

  fastify.post("/save", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const data = req.body || {};

      data.type = "movie";
      data.created_at = new Date();
      data.updated_at = new Date();

      data.meta = data.meta || {};
      data.images = data.images || {};
      data.sources = Array.isArray(data.sources) ? data.sources : [];

      if (!data.url) {
        data.url = "/movies/" + slugify(data.meta.title || "untitled");
      }

      data.meta.genres = cleanArray(data.meta.genres);
      data.meta.tags = cleanArray(data.meta.tags);
      data.meta.cast = cleanArray(data.meta.cast);
      data.meta.director = cleanArray(data.meta.director);

      data.images.poster = data.images.poster || "";
      data.images.backdrop = data.images.backdrop || "";

      data.sources = Array.isArray(data.sources)
      ? data.sources
      : [];

      const result = await collection.insertOne(data);

      return {
        success: true,
        id: result.insertedId,
      };
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= UPDATE ================= */

  fastify.patch("/:id", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;
      const update = req.body || {};

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id",
        });
      }

      const old = await collection.findOne({
        _id: new ObjectId(id),
      });

      if (!old) {
        return reply.code(404).send({
          success: false,
          error: "Movie not found",
        });
      }

      delete update._id;
      if (update.created_at) {
        update.created_at = new Date(update.created_at);
      }

      if (update.updated_at) {
        update.updated_at = new Date(update.updated_at);
      }
      update.type = "movie";
      update.url = update.url || old.url;

      update.meta = {
        ...(old.meta || {}),
        ...(update.meta || {}),
      };

      update.images = {
        poster: update?.images?.poster || old?.images?.poster || "",
        backdrop: update?.images?.backdrop || old?.images?.backdrop || "",
      };

      update.meta.genres = cleanArray(update.meta.genres);
      update.meta.tags = cleanArray(update.meta.tags);
      update.meta.cast = cleanArray(update.meta.cast);
      update.meta.director = cleanArray(update.meta.director);

      /* ===== QUICK sourcesFULL SUPPORT ===== */
      if (Array.isArray(update.sources)) {

        update.sources = update.sources
          .map((row) => ({
            url: String(row?.url || "").trim(),
            language: String(row?.language || "Multi").trim(),
            quality: String(row?.quality || "1080p").trim(),
            type: String(row?.type || "stream").trim(),
          }))
          .filter((x) => x.url);

        if (update.sources.length > 0) {
          update.meta.languages = [
            ...new Set(
              update.sources.map((x) => x.language)
            ),
          ].join(", ");
        }
      }

      const result = await collection.updateOne(
        { _id: new ObjectId(id) },
        { $set: update }
      );

      return {
        success: true,
        modified: result.modifiedCount,
      };
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= DELETE ================= */

  fastify.delete("/:id", {
  preHandler: requireRole("admin")
}, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id",
        });
      }

      const result = await collection.deleteOne({
        _id: new ObjectId(id),
      });

      return {
        success: true,
        deleted: result.deletedCount,
      };
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= PERMALINK ================= */

  fastify.patch("/:id/permalink", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;
      const { slug } = req.body;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id",
        });
      }

      const url = "/movies/" + slugify(slug);

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            url,
            updated_at: new Date(),
          },
        }
      );

      return {
        success: true,
        url,
      };
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= POSTER ================= */

  fastify.patch("/:id/poster", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;
      const { poster } = req.body;

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            "images.poster": poster || "",
            updated_at: new Date(),
          },
        }
      );

      return { success: true };
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= BACKDROP ================= */

  fastify.patch("/:id/backdrop", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;
      const { backdrop } = req.body;

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            "images.backdrop": backdrop || "",
            updated_at: new Date(),
          },
        }
      );

      return { success: true };
    } catch (e) {
      return reply.code(500).send({
        success: false,
        error: e.message,
      });
    }
  });

  /* ================= QUICK sourcesAPI ================= */

 fastify.patch("/:id/quick-links", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {

    const { id } = req.params;
    const { urls, language, quality, type, overwrite } = req.body;

    if (!isValidId(id)) {
      return reply.code(400).send({
        success: false,
        error: "Invalid id",
      });
    }

    const movie = await collection.findOne({
      _id: new ObjectId(id),
    });

    if (!movie) {
      return reply.code(404).send({
        success: false,
        error: "Movie not found",
      });
    }

    // Convert old string sources to object sources
    const oldSources = Array.isArray(movie.sources)
      ? movie.sources
          .map(item => {

            if (typeof item === "string") {
              return {
                url: item.trim(),
                language: language || "Multi",
                quality: quality || "1080p",
                type: type || "stream"
              };
            }

            return {
              url: String(item?.url || "").trim(),
              language: String(
                item?.language || language || "Multi"
              ).trim(),
              quality: String(
                item?.quality || quality || "1080p"
              ).trim(),
              type: String(
                item?.type || type || "stream"
              ).trim()
            };

          })
          .filter(item => item.url)
      : [];

    const newSources = (urls || [])
      .map(url => String(url).trim())
      .filter(Boolean)
      .map(url => ({
        url,
        language: language || "Multi",
        quality: quality || "1080p",
        type: type || "stream",
      }));

    let finalSources;

    if (overwrite) {

      finalSources = newSources;

    } else {

      finalSources = [...oldSources, ...newSources]
        .filter(
          (item, index, self) =>
            index === self.findIndex(
              x =>
                String(x.url).trim().toLowerCase() ===
                String(item.url).trim().toLowerCase()
            )
        );

    }

    await collection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          sources: finalSources,
          updated_at: new Date(),

          "meta.languages": [
            ...new Set(
              finalSources.map(
                x => x.language
              )
            )
          ].join(", ")
        },

        // legacy field remove
        $unset: {
          links: ""
        }
      }
    );

    return {
      success: true,
      added: newSources.length,
      total: finalSources.length
    };

  } catch (e) {

    return reply.code(500).send({
      success: false,
      error: e.message,
    });

  }
});
  
  /* ================= FULL SOURCES ================= */

  fastify.patch("/:id/sources", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
  try {
    const { id } = req.params;
    let { sources } = req.body;

    if (!isValidId(id)) {
      return reply.code(400).send({
        success: false,
        error: "Invalid id",
      });
    }

    sources = Array.isArray(sources)
      ? sources
      : [];

    const cleanSources = sources
      .map((row) => ({
        url: String(row?.url || "").trim(),
        language: String(
          row?.language || "Multi"
        ).trim(),
        quality: String(
          row?.quality || "1080p"
        ).trim(),
        type: String(
          row?.type || "stream"
        ).trim(),
      }))
      .filter((x) => x.url);

    await collection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          sources: cleanSources,
          updated_at: new Date(),

          "meta.languages": [
            ...new Set(
              cleanSources.map(
                (x) => x.language
              )
            ),
          ].join(", "),
        },
      }
    );

    return {
      success: true,
      message: "Sources updated",
      count: cleanSources.length
    };

  } catch (e) {

    return reply.code(500).send({
      success: false,
      error: e.message,
    });

  }
});
fastify.post("/import-tmdb", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {

  try {

    const { movieData } = req.body;

    /* ---------- UNIQUE SLUG ---------- */

    const baseSlug = movieData.url
      .replace("/movies/", "")
      .trim();

    let finalSlug = baseSlug;

    let counter = 1;

    while (
      await collection.findOne({
        url: `/movies/${finalSlug}`
      })
    ) {
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    /* ---------- FINAL DATA ---------- */

    const data = {
      ...movieData
    };

    delete data._id;

    data.url = `/movies/${finalSlug}`;

    /* ---------- INSERT ---------- */

    const result = await collection.insertOne({
      ...data,

      created_at: new Date(),

      updated_at: new Date(),

      sort_order: Date.now()
    });

    return reply.send({
      success: true,
      id: result.insertedId
    });

  } catch (error) {

    return reply.code(500).send({
      success: false,
      error: error.message
    });

  }

});

}

module.exports = movieRoutes;