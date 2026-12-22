// routes/users.js
const { ObjectId } = require("mongodb");
const bcrypt = require("bcryptjs");
const { getDB } = require("../db");
const { requireRole } = require("../helpers/role");

async function userRoutes(fastify, options) {
  const db = getDB();
  const collection = db.collection("users");

  const isValidId = (id) => ObjectId.isValid(id);

  function getSessionRole(req) {
    return String(req.session?.user?.role || "user").toLowerCase();
  }

  function isAdmin(req) {
    return getSessionRole(req) === "admin";
  }

  function deny(reply) {
    return reply.code(403).send({
      success: false,
      error: "Access denied"
    });
  }

  /* ================= GET USERS ================= */
  // admin + author only

  fastify.get("/users", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    try {
      const items = await collection.find({})
        .sort({ created_at: -1 })
        .toArray();

      return reply.send({
        success: true,
        data: items.map(u => ({
          _id: u._id,
          name: u.name || "",
          username: u.username || "",
          initials: u.initials || "",
          role: u.role || "user",
          email: u.email || ""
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

  fastify.get("/users/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) return deny(reply);

      const item = await collection.findOne(
        { _id: new ObjectId(id) },
        { projection: { password: 0 } }
      );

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

  /* ================= CREATE USER ================= */
  // admin only

  fastify.post("/users", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    try {
      const body = req.body || {};

      if (!body.username || !body.password || String(body.password).length < 8) {
        return reply.code(400).send({
          success: false,
          error: "Username and a password of at least 8 characters are required"
        });
      }

      const exists = await collection.findOne({
        username: body.username
      });

      if (exists) {
        return reply.code(400).send({
          success: false,
          error: "Username already exists"
        });
      }

      const hash = await bcrypt.hash(String(body.password), 10);

      const doc = {
        name: body.name || "",
        username: body.username || "",
        password: hash,
        initials: body.initials || "",
        role: body.role || "user",
        email: body.email || "",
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

  /* ================= UPDATE USER ================= */
  // admin + author
  // author cannot change role to admin or username

  fastify.put("/users/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    try {
      const { id } = req.params;
      const body = req.body || {};

      if (!isValidId(id)) return deny(reply);

      const updateData = {
        updated_at: new Date()
      };

      if (body.name !== undefined) updateData.name = body.name;
      if (body.email !== undefined) updateData.email = body.email;
      if (body.initials !== undefined) updateData.initials = body.initials;

      if (body.username !== undefined && isAdmin(req))
        updateData.username = body.username;

      if (body.role !== undefined && isAdmin(req))
        updateData.role = body.role;

      if (body.password) {
        updateData.password = await bcrypt.hash(String(body.password), 10);
      }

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

  /* ================= BULK DELETE ================= */
  // ONLY ADMIN (must be registered before /:id)

  fastify.delete("/users/bulk", {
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

  /* ================= DELETE USER ================= */
  // ONLY ADMIN

  fastify.delete("/users/:id", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    try {
      const { id } = req.params;

      if (!isValidId(id)) return deny(reply);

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

}

module.exports = userRoutes;