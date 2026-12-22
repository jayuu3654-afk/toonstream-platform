require("dotenv").config();
const crypto = require("crypto");
const fastify = require("fastify")({ logger: true });
const path = require("path");
const { connectDB } = require("./db"); // <-- add
fastify.register(require("@fastify/cookie"));

const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
if (!process.env.SESSION_SECRET) {
  fastify.log.warn("SESSION_SECRET not set in .env; using ephemeral secret for this process.");
}

fastify.register(require("@fastify/session"), {
  secret: sessionSecret,
  cookie: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
  },
  rolling: true,
  saveUninitialized: false
});
fastify.register(require("@fastify/formbody"));
// static
fastify.register(require("@fastify/static"), {
  root: path.join(__dirname, "public"),
  prefix: "/",
});

// view engine
fastify.register(require("@fastify/view"), {
  engine: {
    ejs: require("ejs"),
  },
  root: path.join(__dirname, "pages"),
});

// routes
fastify.register(require("./routes/index"));
fastify.register(require("./routes/tmdb"), { prefix: "/tmdb" });
fastify.register(require("./routes/tmdb_movie"), { prefix: "/tmdb_movie" });
fastify.register(require("./routes/editor"), { prefix: "/editor" });
fastify.register(require("./routes/movies"), { prefix: "/movies" });
fastify.register(require("./routes/servers"), { prefix: "/servers" });
fastify.register(require("./routes/categories"), { prefix: "/categoriess" });
fastify.register(require("./routes/schedule"), { prefix: "/schedules" });
fastify.register(require("./routes/users"), { prefix: "/users" });
fastify.register(require("./routes/adscode"), { prefix: "/ads" });
fastify.register(require("./routes/download-provider"), { prefix: "/download-providers" });
fastify.register(require("./routes/languages"), { prefix: "/languagess" });
fastify.register(require("./routes/pages"), { prefix: "/pages" });
fastify.register(require("./routes/push"), { prefix: "/push" });
fastify.register(require("./routes/replace"));
fastify.register(require("./routes/ep.notice"));
fastify.register(require("./routes/features"));
fastify.register(require("./routes/tools"));
const start = async () => {
  try {
    await connectDB(); // <-- IMPORTANT: DB connect first
    const port = Number(process.env.PORT) || 4000;
    await fastify.listen({ port, host: "0.0.0.0" });
    console.log(`http://localhost:${port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();