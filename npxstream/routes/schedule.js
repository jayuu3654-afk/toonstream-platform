const { requireRole } = require("../helpers/role");
const { getDB } = require("../db");
const { ObjectId } = require("mongodb");

async function scheduleRoutes(fastify, options) {

  const db = getDB();
  const collection = db.collection("schedule");

  const isValidId = (id) => ObjectId.isValid(id);

  const dayOrder = {
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
    sunday: 7
  };

  /* ================= GET ALL ================= */

  fastify.get("/schedule", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {

      const items = await collection.find({}).toArray();

      items.sort((a, b) => {
        const d1 = dayOrder[a.day] || 99;
        const d2 = dayOrder[b.day] || 99;

        if (d1 !== d2) return d1 - d2;
        return (a.order || 0) - (b.order || 0);
      });

      return reply.send({
        success: true,
        count: items.length,
        data: items
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= GET SINGLE ================= */

  fastify.get("/schedule/:id", {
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

      const item = await collection.findOne({
        _id: new ObjectId(id)
      });

      return reply.send({
        success: true,
        data: item
      });

    } catch (error) {
      return reply.code(500).send({
        success: false,
        error: error.message
      });
    }
  });

  /* ================= ADD ================= */

  fastify.post("/schedule", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {

      const body = req.body || {};

      const day = String(body.day || "").toLowerCase();

      const last = await collection
        .find({ day })
        .sort({ order: -1 })
        .limit(1)
        .toArray();

      const doc = {
        day,
        time: body.time || "",
        title: body.title || "",
        note: body.note || "",
        active: body.active ?? true,
        order: last[0]?.order ? last[0].order + 1 : 1,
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

  fastify.put("/schedule/:id", {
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

      await collection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            day: body.day,
            time: body.time,
            title: body.title,
            note: body.note,
            active: body.active,
            updated_at: new Date()
          }
        }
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

  /* ================= DELETE SINGLE ================= */

  fastify.delete("/schedule/:id", {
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

      await collection.deleteOne({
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

  /* ================= BULK DELETE ================= */

  fastify.delete("/schedule/bulk", {
  preHandler: requireRole("admin")
}, async (req, reply) => {
    try {

      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids
        : [];

      const objectIds = ids
        .filter(id => isValidId(id))
        .map(id => new ObjectId(id));

      await collection.deleteMany({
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

  /* ================= TOGGLE ACTIVE ================= */

  fastify.patch("/schedule/:id/toggle", {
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
            active: !item.active,
            updated_at: new Date()
          }
        }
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

  /* ================= REORDER ================= */
  // body = { ids: ["id1","id2","id3"] }

  fastify.patch("/schedule/reorder", {
  preHandler: requireRole("admin", "author")
}, async (req, reply) => {
    try {

      const ids = req.body?.ids || [];

      for (let i = 0; i < ids.length; i++) {
        if (isValidId(ids[i])) {
          await collection.updateOne(
            { _id: new ObjectId(ids[i]) },
            {
              $set: {
                order: i + 1
              }
            }
          );
        }
      }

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

module.exports = scheduleRoutes;