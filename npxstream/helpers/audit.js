const { getDB } = require("../db");

async function logAudit(req, action, target = "", details = {}) {
  try {
    const db = getDB();
    const user = req?.session?.user || {};
    await db.collection("audit_logs").insertOne({
      userId: user.id ? String(user.id) : null,
      userName: user.name || "system",
      userRole: user.role || "system",
      action: String(action || "unknown"),
      target: String(target || "").slice(0, 300),
      details,
      ip: req?.ip || "",
      created_at: new Date()
    });
  } catch (err) {
    console.error("[AuditLog] error:", err.message);
  }
}

module.exports = { logAudit };
