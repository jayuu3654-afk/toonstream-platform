const { requireRole } = require("../helpers/role");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");

async function genreRoutes(fastify, options) {
  const db = getDB();

  const genres = db.collection("genres");
  const series = db.collection("series");
  const movies = db.collection("movies");

  function escapeRegex(str = "") {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  const isValidId = (id) => ObjectId.isValid(id);

  function slugify(text = "") {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");
  }

  /* ==================================================
     GET ALL GENRES + COUNT FROM series/movies
     ?page=1&limit=10&search=action
  ================================================== */

  fastify.get("/", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const page = Math.max(parseInt(req.query.page) || 1, 1);
      const limit = Math.max(parseInt(req.query.limit) || 10, 1);
      const skip = (page - 1) * limit;
      const search = String(req.query.search || "").trim();

      const filter = {};

      if (search) {
        filter.name = { $regex: escapeRegex(search), $options: "i" };
      }

      const total = await genres.countDocuments(filter);

      const items = await genres
        .find(filter)
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .toArray();

      const data = await Promise.all(
        items.map(async (item) => {
          const name = item.name;

          const safeName = escapeRegex(name);
          const [seriesCount, movieCount] = await Promise.all([
            series.countDocuments({
              "meta.genres": { $regex: `^${safeName}$`, $options: "i" }
            }),

            movies.countDocuments({
              "meta.genres": { $regex: `^${safeName}$`, $options: "i" }
            })
          ]);

          return {
            _id: item._id,
            name: item.name,
            slug: item.slug || slugify(item.name),
            description: item.description || "",
            seriesCount,
            movieCount,
            count: seriesCount + movieCount,
            created_at: item.created_at || null,
            updated_at: item.updated_at || null
          };
        })
      );

      return reply.send({
        success: true,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasPrev: page > 1,
          hasNext: page < Math.ceil(total / limit)
        },
        data
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ==================================================
     GET SINGLE GENRE
  ================================================== */

  fastify.get("/:id", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      const item = await genres.findOne({
        _id: new ObjectId(id)
      });

      if (!item) {
        return reply.code(404).send({
          success: false,
          error: "Genre not found"
        });
      }

      const name = item.name;

      const safeName = escapeRegex(name);
      const [seriesCount, movieCount] = await Promise.all([
        series.countDocuments({
          "meta.genres": { $regex: `^${safeName}$`, $options: "i" }
        }),
        movies.countDocuments({
          "meta.genres": { $regex: `^${safeName}$`, $options: "i" }
        })
      ]);

      return reply.send({
        success: true,
        data: {
          _id: item._id,
          name: item.name,
          slug: item.slug || slugify(item.name),
          description: item.description || "",
          seriesCount,
          movieCount,
          count: seriesCount + movieCount
        }
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ==================================================
     CREATE
  ================================================== */

  fastify.post("/", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const body = req.body || {};

      const name = String(body.name || "").trim();

      if (!name) {
        return reply.code(400).send({
          success: false,
          error: "Name required"
        });
      }

      const exists = await genres.findOne({
        name: { $regex: `^${escapeRegex(name)}$`, $options: "i" }
      });

      if (exists) {
        return reply.code(400).send({
          success: false,
          error: "Genre already exists"
        });
      }

      const now = new Date();

      const doc = {
        name,
        slug: body.slug || slugify(name),
        description: body.description || "",
        created_at: now,
        updated_at: now
      };

      const result = await genres.insertOne(doc);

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

  /* ==================================================
     UPDATE
  ================================================== */

  fastify.put("/:id", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;
      const body = req.body || {};

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      const updateData = {
        updated_at: new Date()
      };

      if (body.name !== undefined) {
        updateData.name = body.name.trim();
      }

      if (body.slug !== undefined) {
        updateData.slug = body.slug.trim();
      }

      if (body.description !== undefined) {
        updateData.description = body.description;
      }

      if (body.name && !body.slug) {
        updateData.slug = slugify(body.name);
      }

      await genres.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateData }
      );

      return reply.send({
        success: true
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ==================================================
     DELETE SINGLE
  ================================================== */

  fastify.delete("/:id", {
  preHandler: requireRole("admin")
}, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid id"
        });
      }

      await genres.deleteOne({
        _id: new ObjectId(id)
      });

      return reply.send({
        success: true
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ==================================================
     BULK DELETE
  ================================================== */

  fastify.delete("/bulk/delete", {
  preHandler: requireRole("admin")
}, async (req, reply) => {
    try {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids
        : [];

      const objectIds = ids
        .filter((id) => isValidId(id))
        .map((id) => new ObjectId(id));

      await genres.deleteMany({
        _id: { $in: objectIds }
      });

      return reply.send({
        success: true
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

}

module.exports = genreRoutes;