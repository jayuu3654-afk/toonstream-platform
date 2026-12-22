const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { getDB } = require("../db");
const { requireRole } = require("../helpers/role");
const { logAudit } = require("../helpers/audit");

const UPLOAD_DIR = path.resolve(__dirname, "../../ntxstream/public/uploads");
const ALLOWED_MIME = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif"
};
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

let checkerState = {
  running: false,
  scanned: 0,
  total: 0,
  broken: 0,
  lastRun: null,
  results: []
};

async function checkUrl(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    let res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal
    });
    if (res.status === 405 || res.status === 403) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal
      });
    }
    clearTimeout(timeout);
    return { ok: res.status < 400, status: res.status };
  } catch (err) {
    clearTimeout(timeout);
    return { ok: false, status: err.name === "AbortError" ? "TIMEOUT" : "ERROR", error: err.message };
  }
}

async function runDeadLinkScan(maxUrls = 50) {
  if (checkerState.running) return checkerState;
  checkerState = { running: true, scanned: 0, total: 0, broken: 0, lastRun: new Date(), results: [] };

  try {
    const db = getDB();
    const candidates = [];

    const [movies, series] = await Promise.all([
      db.collection("movies").find({}, { projection: { "meta.title": 1, url: 1, sources: 1 } }).limit(30).toArray(),
      db.collection("series").find({}, { projection: { "meta.title": 1, url: 1, "seasons.episodes": 1 } }).limit(20).toArray()
    ]);

    for (const m of movies) {
      for (const s of (m.sources || [])) {
        const u = typeof s === "string" ? s : s?.url;
        if (u && u.startsWith("http")) {
          candidates.push({ title: m?.meta?.title || m.url, pageUrl: m.url, url: u, type: "movie" });
        }
      }
    }
    for (const sr of series) {
      for (const se of (sr.seasons || [])) {
        for (const ep of (se.episodes || [])) {
          for (const s of (ep.sources || [])) {
            const u = typeof s === "string" ? s : s?.url;
            if (u && u.startsWith("http")) {
              candidates.push({
                title: `${sr?.meta?.title || sr.url} S${se.season}E${ep.episode}`,
                pageUrl: ep.link || sr.url,
                url: u,
                type: "episode"
              });
            }
          }
        }
      }
    }

    const batch = candidates.slice(0, maxUrls);
    checkerState.total = batch.length;

    for (const item of batch) {
      const status = await checkUrl(item.url);
      checkerState.scanned++;
      if (!status.ok) {
        checkerState.broken++;
        const entry = { ...item, ...status, checked_at: new Date() };
        checkerState.results.push(entry);
        await db.collection("dead_reports").updateOne(
          { url: item.pageUrl, brokenLink: item.url },
          {
            $setOnInsert: {
              title: item.title,
              url: item.pageUrl,
              brokenLink: item.url,
              server: "",
              reason: `Auto-check failed (${status.status})`,
              status: "open",
              source: "auto-checker",
              created_at: new Date(),
              updated_at: new Date()
            }
          },
          { upsert: true }
        );
      }
    }
  } finally {
    checkerState.running = false;
  }
  return checkerState;
}

module.exports = async function (fastify) {
  const db = getDB();

  // ---- BACKGROUND SCHEDULED PUBLISHER (runs every 60s) ----
  const publishTimer = setInterval(async () => {
    try {
      const now = new Date();
      const res = await db.collection("pages").updateMany(
        { status: "scheduled", publish_at: { $lte: now } },
        { $set: { status: "publish", updated_at: now } }
      );
      if (res.modifiedCount > 0) {
        await logAudit(null, "auto_publish_pages", "pages", { count: res.modifiedCount });
      }
    } catch {}
  }, 60 * 1000);
  if (publishTimer.unref) publishTimer.unref();

  // ---- DEAD LINK CHECKER UI & API ----
  fastify.get("/link-checker", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    return reply.view("link-checker.ejs", {
      user: req.session.user,
      currentPath: req.raw.url
    });
  });

  fastify.get("/api/link-checker/status", {
    preHandler: requireRole("admin")
  }, async () => ({ success: true, ...checkerState }));

  fastify.post("/api/link-checker/run", {
    preHandler: requireRole("admin")
  }, async (req) => {
    const maxUrls = Math.min(Math.max(parseInt(req.body?.limit, 10) || 40, 1), 200);
    await logAudit(req, "run_dead_link_check", "series/movies", { maxUrls });
    if (!checkerState.running) {
      runDeadLinkScan(maxUrls).catch((err) => console.error("[LinkChecker]", err));
    }
    return { success: true, started: true, running: true };
  });

  // ---- AUDIT LOGS UI & API ----
  fastify.get("/audit-logs", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {
    return reply.view("audit-logs.ejs", {
      user: req.session.user,
      currentPath: req.raw.url
    });
  });

  fastify.get("/api/audit-logs", {
    preHandler: requireRole("admin")
  }, async (req) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
    const data = await db
      .collection("audit_logs")
      .find({})
      .sort({ created_at: -1 })
      .limit(limit)
      .toArray();
    return { success: true, data };
  });

  // ---- REAL LOCAL IMAGE UPLOAD (base64 data URL) ----
  fastify.post("/api/upload-image", {
    preHandler: requireRole("admin", "author"),
    bodyLimit: 8 * 1024 * 1024
  }, async (req, reply) => {
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
      return reply.code(400).send({ success: false, message: "Invalid image data URL" });
    }
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
      return reply.code(400).send({ success: false, message: "Malformed base64 image" });
    }
    const [, mime, b64] = match;
    const ext = ALLOWED_MIME[mime];
    if (!ext) {
      return reply.code(400).send({ success: false, message: "Unsupported image format (use png/jpg/webp/gif)" });
    }
    const buf = Buffer.from(b64, "base64");
    if (buf.length > MAX_UPLOAD_BYTES) {
      return reply.code(400).send({ success: false, message: "Image exceeds 5 MB limit" });
    }

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), buf);

    const publicUrl = `/public/uploads/${filename}`;
    await logAudit(req, "upload_image", publicUrl, { bytes: buf.length, mime });
    return { success: true, url: publicUrl, bytes: buf.length };
  });

  // ---- SCHEDULED PUBLISH ENDPOINT FOR PAGES ----
  fastify.patch("/api/pages/:id/schedule", {
    preHandler: requireRole("admin", "author")
  }, async (req, reply) => {
    const { ObjectId } = require("mongodb");
    const { id } = req.params;
    const { publish_at } = req.body || {};
    if (!ObjectId.isValid(id)) {
      return reply.code(400).send({ success: false, message: "Invalid page id" });
    }
    const dt = new Date(publish_at);
    if (Number.isNaN(dt.getTime())) {
      return reply.code(400).send({ success: false, message: "Invalid publish_at date" });
    }
    await db.collection("pages").updateOne(
      { _id: new ObjectId(id) },
      { $set: { status: "scheduled", publish_at: dt, updated_at: new Date() } }
    );
    await logAudit(req, "schedule_page", id, { publish_at: dt.toISOString() });
    return { success: true, status: "scheduled", publish_at: dt };
  });
};
