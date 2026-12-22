// helpers/role.js

function requireRole(...allowedRoles) {
  return async function (req, reply) {
    const user = req.session?.user;

    if (!user) {
      return reply.code(401).send({
        success: false,
        message: "Please login first."
      });
    }

    const role = String(user.role || "user").toLowerCase();

    // normal role permission check
    if (!allowedRoles.includes(role)) {
      return reply.code(403).send({
        success: false,
        message: "You do not have permission to access this page."
      });
    }

    // DELETE request block for author
    if (req.method === "DELETE" && role === "author") {
      return reply.code(403).send({
        success: false,
        message: "Authors are not allowed to delete content."
      });
    }

    // GET delete route block
    if (
      role === "author" &&
      req.raw.url.toLowerCase().includes("/delete/")
    ) {
      return reply.code(403).send({
        success: false,
        message: "Authors are not allowed to delete content."
      });
    }
  };
}

module.exports = { requireRole };