const bcrypt = require("bcrypt");
const { getDB } = require("../db");
const { ObjectId } = require("mongodb");
const { requireRole } = require("../helpers/role");
const { logAudit } = require("../helpers/audit");  

module.exports = async function (fastify) {

  // login page
  fastify.get("/", (req, reply) => {
    if (req.session.user) {
      return reply.redirect("/dashboard");
    }
    reply.header("Cache-Control", "no-store");
    return reply.view("login.ejs");
  });

  // handle direct /login GET
  fastify.get("/login", (req, reply) => {
    if (req.session.user) {
      return reply.redirect("/dashboard");
    }
    reply.header("Cache-Control", "no-store");
    return reply.redirect("/");
  });

  // login submit
  fastify.post("/login", async (req, reply) => {
    const { username, password, remember } = req.body;

    const db = getDB();

    const user = await db.collection("users").findOne({ username });

    if (!user) {
      return reply.redirect("/?error=invalid");
    }

    const match = await bcrypt.compare(password, user.password);

    if (!match) {
      return reply.redirect("/?error=invalid");
    }

    req.session.user = {
      id: user._id,
      name: user.name,
      initials: user.initials,
      role: user.role
    };

    if (remember) {
      req.session.options.maxAge =
        30 * 24 * 60 * 60 * 1000;
    } else {
      req.session.options.maxAge =
        6 * 60 * 60 * 1000;
    }

    await req.session.save();
    await logAudit(req, "admin_login", user.username);

    return reply.redirect("/dashboard");
  });

  // dashboard – open to ALL logged-in users
  fastify.get("/dashboard", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) {
      return reply.redirect("/");
    }
    reply.header("Cache-Control", "no-store");

    const db = getDB();
    const [seriesCount, commentsCount, moviesCount] = await Promise.all([
      db.collection("series").countDocuments(),
      db.collection("comments").countDocuments(),
      db.collection("movies").countDocuments()
    ]);

    return reply.view("dashboard.ejs", {
      user: req.session.user,
      seriesCount,
      commentsCount,
      moviesCount,
      currentPath: req.raw.url
    });
  });

// ================= COMMENTS (author+) =================
fastify.get("/comments", {
  preHandler: requireRole('admin', 'author')
}, async (req, reply) => {

  if (!req.session.user) {
    return reply.redirect("/");
  }

  const db = getDB();

  const comments = await db.collection("comments")
    .find({})
    .sort({ created_at: -1 })
    .toArray();

  return reply.view("comments.ejs", {
    user: req.session.user,
    siteUrl: process.env.SITE_URL,
    comments,
    currentPath: req.raw.url
  });
});

// approve comment
fastify.get("/comments/approve/:id", {
  preHandler: requireRole('admin', 'author')
}, async (req, reply) => {

  const db = getDB();

  await db.collection("comments").updateOne(
    { _id: new ObjectId(req.params.id) },
    {
      $set: {
        approved: true,
        spam: false,
        trash: false
      }
    }
  );

  reply.send({ success: true });
});

// spam comment
fastify.get("/comments/spam/:id", {
  preHandler: requireRole('admin', 'author')
}, async (req, reply) => {

  const db = getDB();

  await db.collection("comments").updateOne(
    { _id: new ObjectId(req.params.id) },
    {
      $set: {
        spam: true,
        approved: false,
        trash: false
      }
    }
  );

  reply.send({ success: true });
});

// move to trash
fastify.get("/comments/trash/:id", {
  preHandler: requireRole('admin', 'author')
}, async (req, reply) => {

  const db = getDB();

  await db.collection("comments").updateOne(
    { _id: new ObjectId(req.params.id) },
    {
      $set: {
        trash: true,
        approved: false
      }
    }
  );

  reply.send({ success: true });
});

// permanent delete
fastify.get("/comments/delete/:id", {
  preHandler: requireRole('admin')
}, async (req, reply) => {

  const db = getDB();

  await db.collection("comments").deleteOne({
    _id: new ObjectId(req.params.id)
  });

  reply.send({ success: true });
});

// reply comment
fastify.post("/comments/reply/:id", {
  preHandler: requireRole('admin', 'author')
}, async (req, reply) => {

  const db = getDB();

  const { content } = req.body;

  if (!content || !content.trim()) {
    return reply.send({
      success: false,
      message: "Reply content required"
    });
  }

  const parent = await db.collection("comments").findOne({
    _id: new ObjectId(req.params.id)
  });

  if (!parent) {
    return reply.send({
      success: false,
      message: "Parent comment not found"
    });
  }

  const user = await db.collection("users").findOne({
    _id: new ObjectId(req.session.user.id)
  });

  await db.collection("comments").insertOne({
    post_id: parent.post_id,
    post_title: parent.post_title || "",
    post_slug: parent.post_slug || "",

    parent_id: new ObjectId(req.params.id),

    author: user.name,
    email: user.email,

    content: content.trim(),

    approved: true,
    spam: false,
    trash: false,

    created_at: new Date()
  });

  reply.send({ success: true });
});

// edit comment
fastify.post("/comments/edit/:id", {
  preHandler: requireRole('admin', 'author')
}, async (req, reply) => {

  const db = getDB();

  const {
    author,
    email,
    content,
    approved,
    parent_id,
    post_title,
    post_name,
    post_slug,
    post_id
  } = req.body;

  const updateData = {
    author,
    email,
    content,

    post_title: post_title || post_name || "",
    post_slug,

    approved: approved === "true" || approved === true,

    edited_at: new Date()
  };

  if (parent_id) {
    updateData.parent_id = new ObjectId(parent_id);
  } else {
    updateData.parent_id = null;
  }

  if (post_id) {
    updateData.post_id = new ObjectId(post_id);
  }

  await db.collection("comments").updateOne(
    { _id: new ObjectId(req.params.id) },
    { $set: updateData }
  );

  reply.send({ success: true });
});

// recent comments
fastify.get("/recent-comments", {
  preHandler: requireRole('admin', 'author')
}, async (req, reply) => {

  if (!req.session.user) {
    return reply.status(401).send({
      error: "Unauthorized"
    });
  }

  const db = getDB();

  const comments = await db.collection("comments")
    .find({
      author: {
        $ne: req.session.user.name
      }
    })
    .sort({ created_at: -1 })
    .limit(5)
    .toArray();

  return reply.send(comments);
});
  // ================= MAIL (author+) =================
  fastify.get("/mail", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");

    const db = getDB();
    let mail = await db.collection("contact_messages")
      .find({})
      .sort({ name: 1 })
      .toArray();

    mail = mail.map(m => ({ ...m, status: m.status || "pending" }));

    return reply.view("mail.ejs", {
      user: req.session.user,
      mail,
      currentPath: req.raw.url
    });
  });

  // status update (POST)
  fastify.post("/mail/action", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.code(401).send();
    const { id, status } = req.body;
    const allowed = ["approved", "spam", "trash", "pending"];
    if (!allowed.includes(status)) return reply.code(400).send();

    const db = getDB();
    await db.collection("contact_messages").updateOne(
      { _id: new ObjectId(id) },
      { $set: { status } }
    );
    reply.send({ success: true });
  });

  // JSON data
  fastify.get("/mail-data", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    try {
      if (!req.session.user) return reply.code(401).send({ error: "unauthorized" });
      const db = getDB();
      let mail = await db.collection("contact_messages")
        .find({})
        .sort({ name: 1 })
        .toArray();

      mail = mail.map(m => ({
        _id: m._id.toString(),
        name: m.name || "",
        email: m.email || "",
        message: m.message || "",
        createdAt: m.createdAt || new Date(),
        status: m.status || "pending"
      }));

      reply.send(mail);
    } catch (err) {
      console.error(err);
      reply.code(500).send({ error: "server error" });
    }
  });

  // DELETE mail – ADMIN ONLY
  fastify.delete("/mail/delete/:id", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    try {
      if (!req.session.user) return reply.code(401).send();
      const { id } = req.params;
      const db = getDB();
      const result = await db.collection("contact_messages").deleteOne({
        _id: new ObjectId(id)
      });
      reply.send({ success: true });
    } catch (err) {
      console.error("DELETE ERROR:", err);
      reply.code(500).send({ error: "delete failed" });
    }
  });

  // ================= EDIT / POSTS (author+) =================
  fastify.get("/edit", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const db = getDB();
    const series = await db.collection("series")
      .find({})
      .sort({ created_at: -1 })
      .toArray();

    return reply.view("editor.ejs", {
      user: req.session.user,
      series,
      currentPath: req.raw.url
    });
  });

  fastify.get("/edit/:id", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const db = getDB();
    const { id } = req.params;

    if (!ObjectId.isValid(id)) return reply.code(400).send("Invalid ID");
    const item = await db.collection("series").findOne({ _id: new ObjectId(id) });
    const genres = await db.collection("genres").find({}).sort({ name: 1 }).toArray();

    return reply.view("editor.ejs", {
      user: req.session.user,
      item,
      genres,
      currentPath: req.raw.url
    });
  });

  fastify.get("/edit/:id/episodes", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const db = getDB();
    const { id } = req.params;
    if (!ObjectId.isValid(id)) return reply.code(400).send("Invalid ID");
    const item = await db.collection("series").findOne({ _id: new ObjectId(id) });

    return reply.view("episodes.ejs", {
      user: req.session.user,
      item,
      currentPath: req.raw.url
    });
  });

  // Movie editor
  fastify.get("/movie/:id", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const db = getDB();
    const { id } = req.params;
    if (!ObjectId.isValid(id)) return reply.code(400).send("Invalid ID");
    const item = await db.collection("movies").findOne({ _id: new ObjectId(id) });
    const genres = await db.collection("genres").find({}).sort({ name: 1 }).toArray();

    return reply.view("movie-editor.ejs", {
      user: req.session.user,
      item,
      genres,
      currentPath: req.raw.url
    });
  });

  // Movie links
  fastify.get("/movie/:id/links", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    try {
      const db = getDB();
      const { id } = req.params;
      if (!ObjectId.isValid(id)) return reply.code(400).send("Invalid ID");
      const item = await db.collection("movies").findOne({ _id: new ObjectId(id) });
      if (!item) return reply.code(404).send("Movie not found");

      return reply.view("movie-links.ejs", {
        user: req.session.user,
        item,
        type: "movie",
        currentPath: req.raw.url
      });
    } catch (error) {
      return reply.code(500).send(error.message);
    }
  });

  // Import pages
  fastify.get("/tmdb/movie", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const db = getDB();
    const genres = await db.collection("genres").find({}).sort({ name: 1 }).toArray();

    return reply.view("new-movie.ejs", {
      user: req.session.user,
      item: null,
      genres,
      currentPath: req.raw.url
    });
  });

  fastify.get("/tmdb/series", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const db = getDB();
    const genres = await db.collection("genres").find({}).sort({ name: 1 }).toArray();

    return reply.view("new-series.ejs", {
      user: req.session.user,
      item: null,
      genres,
      currentPath: req.raw.url
    });
  });

  // Import divider
  fastify.get("/import", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const folders = [
      {
        title: "Series",
        link: "/tmdb/series",
        count: "TMDB Series Importer",
        iconSvg: "M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z",
        color: "purple",
        tag1: "📺 binge worthy",
        tag2: "original series"
      },
      {
        title: "Movies",
        link: "/tmdb/movie",
        count: "TMDB Movie Importer",
        iconSvg: "M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z",
        color: "indigo",
        tag1: "🎬 cinematic",
        tag2: "4K collection"
      },
    ];

    return reply.view("divider.ejs", {
      user: req.session.user,
      title: "TMDB IMPORTER",
      folders,
      currentPath: req.raw.url
    });
  });

  // Posts division
  fastify.get("/posts", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    const folders = [
      {
        title: "Series",
        link: "/list/series",
        count: "All Series Library",
        iconSvg: "M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z",
        color: "purple",
        tag1: "📺 binge worthy",
        tag2: "original series"
      },
      {
        title: "Movies",
        link: "/list/movie",
        count: "All Movies Library",
        iconSvg: "M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z",
        color: "indigo",
        tag1: "🎬 cinematic",
        tag2: "4K collection"
      },
    ];

    return reply.view("divider.ejs", {
      user: req.session.user,
      title: "All Posts",
      folders,
      currentPath: req.raw.url
    });
  });

  // List series / movies
  fastify.get("/list/series", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("library.ejs", { user: req.session.user, currentPath: req.raw.url });
  });

  fastify.get("/list/movie", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("movie-library.ejs", { user: req.session.user, currentPath: req.raw.url });
  });

  // ================= ADMIN ONLY PAGES =================
  fastify.get("/server", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("servers.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/notice", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("ep.notice.libo.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/categories", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("categories.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/replace", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("replace.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/push", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("push.ejs", { user: req.session.user, currentPath: req.raw.url });
  });  
  fastify.get("/schedule", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("schedule.ejs", { user: req.session.user, currentPath: req.raw.url });
  });

  fastify.get("/user", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("users.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/adscode", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("ads.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/downloads", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("download.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/languages", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("languages.ejs", { user: req.session.user, currentPath: req.raw.url });
  });
  fastify.get("/list/pages", {
    preHandler: requireRole('admin')
  }, async (req, reply) => {
    if (!req.session.user) return reply.redirect("/");
    return reply.view("pages-library.ejs", { user: req.session.user, currentPath: req.raw.url });
  }); 
  fastify.get("/edit/pages/:id", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {

    if (!req.session.user) {
      return reply.redirect("/");
    }

    return reply.view("pages-edit.ejs", {
      user: req.session.user,
      currentPath: req.raw.url
    });

  });
  fastify.get("/edit/player-notices/:id", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {

    if (!req.session.user) {
      return reply.redirect("/");
    }

    return reply.view("ep.notice.edit.ejs", {
      user: req.session.user,
      currentPath: req.raw.url
    });

  });
  fastify.get("/edit/notice/new", {
    preHandler: requireRole('admin', 'author')
  }, async (req, reply) => {

    if (!req.session.user) {
      return reply.redirect("/");
    }

    return reply.view("ep.notice.new.ejs", {
      user: req.session.user,
      currentPath: req.raw.url
    });

  });
  fastify.get("/edit/pages/new", {
  preHandler: requireRole("admin")
}, async (req, reply) => {

  if (!req.session.user) {
    return reply.redirect("/");
  }

  return reply.view("pages-edit.ejs", {
    user: req.session.user,
    currentPath: req.raw.url
  });

});
  // logout
  fastify.get("/logout", (req, reply) => {
    req.session.destroy();
    reply.redirect("/");
  });
};