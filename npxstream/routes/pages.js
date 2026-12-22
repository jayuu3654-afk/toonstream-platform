const { ObjectId } = require("mongodb");
const { getDB } = require("../db");
const { requireRole } = require("../helpers/role");

async function pagesRoutes(fastify, options) {

  const db = getDB();
  const collection = db.collection("pages");

  function escapeRegex(str = "") {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function isValidId(id) {
    return ObjectId.isValid(id);
  }

  function slugify(text = "") {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");
  }

  /* =========================
      GET ALL
  ========================= */

  fastify.get("/", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {

    try {

      let {
        page = 1,
        limit = 20,
        search = "",
        status
      } = req.query;

      page = Number(page);
      limit = Number(limit);

      const query = {};

      if (search) {
        const safeSearch = escapeRegex(String(search).trim());
        query.$or = [
          {
            title: {
              $regex: safeSearch,
              $options: "i"
            }
          },
          {
            slug: {
              $regex: safeSearch,
              $options: "i"
            }
          }
        ];

      }

      if (status) {
        query.status = status;
      }

      const total =
        await collection.countDocuments(query);

      const data =
        await collection
          .find(query)
          .sort({ created_at: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .toArray();

      return {
        success: true,
        total,
        page,
        limit,
        data
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

  /* =========================
      GET SINGLE
  ========================= */

  fastify.get("/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {

    try {

      const { id } = req.params;

      if (!isValidId(id)) {

        return reply.send({
          success: false,
          error: "Invalid id"
        });

      }

      const page =
        await collection.findOne({
          _id: new ObjectId(id)
        });

      if (!page) {

        return reply.send({
          success: false,
          error: "Page not found"
        });

      }

      return {
        success: true,
        data: page
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

  /* =========================
      GET BY SLUG
  ========================= */

  fastify.get("/slug/:slug", async (req, reply) => {

    try {

      const { slug } = req.params;

      const page =
        await collection.findOne({
          slug,
          status: "publish"
        });

      if (!page) {

        return reply.send({
          success: false,
          error: "Page not found"
        });

      }

      return {
        success: true,
        data: page
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

  /* =========================
      CREATE
  ========================= */

  fastify.post("/save", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {

    try {

      const data = req.body || {};

      if (!data.title) {

        return reply.send({
          success: false,
          error: "Title required"
        });

      }

      const slug =
        data.slug
          ? slugify(data.slug)
          : slugify(data.title);

      const exists =
        await collection.findOne({
          slug
        });

      if (exists) {

        return reply.send({
          success: false,
          error: "Slug already exists"
        });

      }

      const now = new Date();

      const doc = {

        title: data.title || "",
        slug,
        content: data.content || "",
        status: data.status || "draft",
        type: data.type || "page",

        categories:
          Array.isArray(data.categories)
            ? data.categories
            : [],

        tags:
          Array.isArray(data.tags)
            ? data.tags
            : [],

        template:
          data.template || "default",

        seo: {
          title:
            data.seo?.title || "",

          description:
            data.seo?.description || "",

          keywords:
            data.seo?.keywords || ""
        },

        created_at: now,
        updated_at: now

      };

      const result =
        await collection.insertOne(doc);

      return {
        success: true,
        id: result.insertedId
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

  /* =========================
      BULK DELETE
  ========================= */

  fastify.post("/bulk-delete", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {

    try {

      console.log("BULK DELETE BODY:", req.body);

      const { ids } = req.body || {};

      if (
        !Array.isArray(ids) ||
        !ids.length
      ) {

        return reply.send({
          success: false,
          error: "Invalid ids"
        });

      }

      const objectIds =
        ids
          .filter(id => isValidId(id))
          .map(id => new ObjectId(id));

      const result =
        await collection.deleteMany({
          _id: {
            $in: objectIds
          }
        });

      return {
        success: true,
        deletedCount: result.deletedCount
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

  /* =========================
      STATUS UPDATE
  ========================= */

  fastify.patch("/:id/status", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {

    try {

      const { id } = req.params;
      const { status } = req.body;

      if (!isValidId(id)) {

        return reply.send({
          success: false,
          error: "Invalid id"
        });

      }

      if (
        !["publish", "draft"]
          .includes(status)
      ) {

        return reply.send({
          success: false,
          error: "Invalid status"
        });

      }

      await collection.updateOne(
        {
          _id: new ObjectId(id)
        },
        {
          $set: {
            status,
            updated_at: new Date()
          }
        }
      );

      return {
        success: true
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

  /* =========================
      UPDATE
  ========================= */

  fastify.patch("/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {

    try {

      const { id } = req.params;

      if (!isValidId(id)) {

        return reply.send({
          success: false,
          error: "Invalid id"
        });

      }

      const update =
        req.body || {};

      delete update._id;
      delete update.created_at;

      if (update.slug) {

        update.slug =
          slugify(update.slug);

      }

      update.updated_at =
        new Date();

      await collection.updateOne(
        {
          _id: new ObjectId(id)
        },
        {
          $set: update
        }
      );

      return {
        success: true
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

  /* =========================
      DELETE
  ========================= */

  fastify.delete("/:id", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {

    try {

      const { id } = req.params;

      console.log("DELETE ID:", id);

      if (!isValidId(id)) {

        return reply.send({
          success: false,
          error: "Invalid id"
        });

      }

      const result =
        await collection.deleteOne({
          _id: new ObjectId(id)
        });

      return {
        success: true,
        deletedCount: result.deletedCount
      };

    } catch (err) {

      console.log(err);

      return reply.code(500).send({
        success: false,
        error: err.message
      });

    }

  });

}

module.exports = pagesRoutes;