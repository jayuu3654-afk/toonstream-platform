const { ObjectId } = require("mongodb");
const { getDB } = require("../db");
const { requireRole } = require("../helpers/role");
const { logAudit } = require("../helpers/audit");

const ALLOWED_EXPORT = new Set([
  "series",
  "movies",
  "genres",
  "languages",
  "servers",
  "schedule",
  "pages",
  "dead_reports",
  "content_requests",
  "downloadproviders"
]);

module.exports = async function (fastify) {
  const db = getDB();

  // ---- REPORTS PAGE & API ----
  fastify.get("/reports", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    return reply.view("reports.ejs", {
      user: req.session.user,
      currentPath: req.raw.url
    });
  });

  fastify.get("/api/reports", {
    preHandler: requireRole("admin", "author")
  }, async (req) => {
    const status = String(req.query.status || "").trim();
    const filter = ["open", "fixed", "ignored"].includes(status) ? { status } : {};
    const data = await db
      .collection("dead_reports")
      .find(filter)
      .sort({ created_at: -1 })
      .limit(200)
      .toArray();
    return { success: true, data };
  });

  fastify.patch("/api/reports/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!ObjectId.isValid(id) || !["open", "fixed", "ignored"].includes(status)) {
      return reply.code(400).send({ success: false, message: "Invalid id or status" });
    }
    await db.collection("dead_reports").updateOne(
      { _id: new ObjectId(id) },
      { $set: { status, updated_at: new Date() } }
    );
    await logAudit(req, "update_report_status", id, { status });
    return { success: true };
  });

  fastify.delete("/api/reports/:id", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return reply.code(400).send({ success: false, message: "Invalid id" });
    }
    await db.collection("dead_reports").deleteOne({ _id: new ObjectId(id) });
    await logAudit(req, "delete_report", id);
    return { success: true };
  });

  // ---- REQUESTS PAGE & API ----
  fastify.get("/requests", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    return reply.view("requests.ejs", {
      user: req.session.user,
      currentPath: req.raw.url
    });
  });

  fastify.get("/api/requests", {
    preHandler: requireRole("admin", "author")
  }, async (req) => {
    const status = String(req.query.status || "").trim();
    const filter = ["pending", "approved", "added", "rejected"].includes(status) ? { status } : {};
    const data = await db
      .collection("content_requests")
      .find(filter)
      .sort({ created_at: -1 })
      .limit(200)
      .toArray();
    return { success: true, data };
  });

  fastify.patch("/api/requests/:id", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!ObjectId.isValid(id) || !["pending", "approved", "added", "rejected"].includes(status)) {
      return reply.code(400).send({ success: false, message: "Invalid id or status" });
    }
    await db.collection("content_requests").updateOne(
      { _id: new ObjectId(id) },
      { $set: { status, updated_at: new Date() } }
    );
    await logAudit(req, "update_request_status", id, { status });
    return { success: true };
  });

  fastify.delete("/api/requests/:id", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return reply.code(400).send({ success: false, message: "Invalid id" });
    }
    await db.collection("content_requests").deleteOne({ _id: new ObjectId(id) });
    await logAudit(req, "delete_request", id);
    return { success: true };
  });

  // ---- REAL DASHBOARD STATS ----
  fastify.get("/api/dashboard-stats", {
    preHandler: requireRole("admin", "author")
  }, async () => {
    const [
      seriesCount,
      moviesCount,
      commentsCount,
      openReports,
      pendingRequests,
      pushTokens,
      topSeries,
      topMovies
    ] = await Promise.all([
      db.collection("series").countDocuments(),
      db.collection("movies").countDocuments(),
      db.collection("comments").countDocuments(),
      db.collection("dead_reports").countDocuments({ status: "open" }),
      db.collection("content_requests").countDocuments({ status: "pending" }),
      db.collection("push_tokens").countDocuments(),
      db.collection("series").find({ views: { $gt: 0 } }, { projection: { "meta.title": 1, url: 1, views: 1, type: 1 } }).sort({ views: -1 }).limit(5).toArray(),
      db.collection("movies").find({ views: { $gt: 0 } }, { projection: { "meta.title": 1, url: 1, views: 1, type: 1 } }).sort({ views: -1 }).limit(5).toArray()
    ]);

    const topViewed = [...topSeries, ...topMovies]
      .sort((a, b) => Number(b.views || 0) - Number(a.views || 0))
      .slice(0, 6)
      .map((d) => ({
        title: d?.meta?.title || d.url,
        url: d.url,
        type: d.type || "series",
        views: Number(d.views || 0)
      }));

    return {
      success: true,
      seriesCount,
      moviesCount,
      commentsCount,
      openReports,
      pendingRequests,
      pushTokens,
      topViewed
    };
  });

  // ---- DB BACKUP EXPORT (JSON) ----
  fastify.get("/api/backup/:collection", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    const col = String(req.params.collection || "").trim();
    if (!ALLOWED_EXPORT.has(col)) {
      return reply.code(400).send({ success: false, message: "Collection not allowed for export" });
    }
    const docs = await db.collection(col).find({}).toArray();
    await logAudit(req, "export_backup", col, { count: docs.length });
    reply.header("Content-Disposition", `attachment; filename="${col}-backup.json"`);
    reply.header("Content-Type", "application/json");
    return reply.send(JSON.stringify(docs, null, 2));
  });

  // ---- FLUSH PUBLIC SITE CACHE ----
  fastify.post("/api/flush-site-cache", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    const siteUrl = String(process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
    const secret = process.env.API_SECRET || "";
    try {
      const res = await fetch(`${siteUrl}/api/cache/clear`, {
        method: "POST",
        headers: { "x-api-secret": secret }
      });
      const data = await res.json();
      await logAudit(req, "flush_site_cache", siteUrl, { ok: res.ok });
      return reply.code(res.status).send(data);
    } catch (err) {
      return reply.code(500).send({ success: false, message: err.message });
    }
  });
};
