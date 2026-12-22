const { requireRole } = require("../helpers/role");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");

async function serverRoutes(fastify, options) {
  const db = getDB();
  const collection = db.collection("servers");

  const isValidId = (id) => ObjectId.isValid(id);

  /* ================= GET ALL ================= */

  fastify.get("/", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const items = await collection
        .find({})
        .sort({ order: 1, created_at: 1 })
        .toArray();

      return reply.send({
        success: true,
        data: items.map((s) => ({
          _id: s._id,
          name: s.name || "",
          nickname: s.nickname || "",
          oldUrl: s.oldUrl || "",
          url: s.url || "",
          order: Number(s.order || 0),
          enabled: s.enabled !== false,
          status: s.status || "online",
          created_at: s.created_at,
          updated_at: s.updated_at
        }))
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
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
          error: "Invalid id"
        });
      }

      const s = await collection.findOne({
        _id: new ObjectId(id)
      });

      if (!s) {
        return reply.code(404).send({
          success: false,
          error: "Server not found"
        });
      }

      return reply.send({
        success: true,
        data: {
          _id: s._id,
          name: s.name || "",
          nickname: s.nickname || "",
          oldUrl: s.oldUrl || "",
          url: s.url || "",
          order: Number(s.order || 0),
          enabled: s.enabled !== false,
          status: s.status || "online",
          created_at: s.created_at,
          updated_at: s.updated_at
        }
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= CREATE ================= */

  fastify.post("/", {
  preHandler: requireRole("admin", "author")
},  async (req, reply) => {
    try {
      const body = req.body || {};

      const last = await collection.findOne(
        {},
        { sort: { order: -1 } }
      );

      const nextOrder = last ? Number(last.order || 0) + 1 : 1;

      const doc = {
        name: body.name || "",
        nickname: body.nickname || body.name || "",
        oldUrl: body.oldUrl || "",
        url: body.url || "",
        order: Number(body.order || nextOrder),
        enabled: body.enabled !== false,
        status: body.status || "online",
        created_at: new Date(),
        updated_at: new Date()
      };

      const result = await collection.insertOne(doc);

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

  /* ================= UPDATE ================= */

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

      if (body.name !== undefined) updateData.name = body.name;
      if (body.nickname !== undefined) updateData.nickname = body.nickname;
      if (body.oldUrl !== undefined) updateData.oldUrl = body.oldUrl;
      if (body.url !== undefined) updateData.url = body.url;
      if (body.order !== undefined) updateData.order = Number(body.order);
      if (body.enabled !== undefined) updateData.enabled = body.enabled;
      if (body.status !== undefined) updateData.status = body.status;

      await collection.updateOne(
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

  /* ================= TOGGLE ENABLED ================= */

  fastify.patch("/:id/status", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const { id } = req.params;

      const item = await collection.findOne({
        _id: new ObjectId(id)
      });

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            enabled: !item.enabled,
            updated_at: new Date()
          }
        }
      );

      return reply.send({ success: true });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= REORDER ================= */

  fastify.put("/reorder/all", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {
      const items = Array.isArray(req.body?.items)
        ? req.body.items
        : [];

      for (const item of items) {
        if (isValidId(item.id)) {
          await collection.updateOne(
            { _id: new ObjectId(item.id) },
            {
              $set: {
                order: Number(item.order),
                updated_at: new Date()
              }
            }
          );
        }
      }

      return reply.send({ success: true });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= BULK DELETE ================= */

  fastify.delete("/bulk", {
  preHandler: requireRole("admin")
}, async (req, reply) => {
    try {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids
        : [];

      const objectIds = ids
        .filter((id) => isValidId(id))
        .map((id) => new ObjectId(id));

      await collection.deleteMany({
        _id: { $in: objectIds }
      });

      return reply.send({ success: true });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= DELETE SINGLE ================= */

  fastify.delete("/:id", {
  preHandler: requireRole("admin")
}, async (req, reply) => {
    try {
      const { id } = req.params;

      await collection.deleteOne({
        _id: new ObjectId(id)
      });

      return reply.send({ success: true });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });
}

module.exports = serverRoutes;