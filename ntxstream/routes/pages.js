import { createPage, getPageBySlug } from "./db.pages.js";
// import { getimport } from "./db.info.js";
export default async function pageRoutes(fastify) {

  /* =========================
     CREATE PAGE (ADMIN)
  ========================= */
  fastify.post("/api/pages", async (req, reply) => {
    const secret = process.env.API_SECRET;
    const provided = req.headers["x-api-secret"];
    if (!secret || provided !== secret) {
      return reply.code(403).send({
        success: false,
        error: "Forbidden"
      });
    }

    const {
      slug,
      title,
      content,
      seo,
      status
    } = req.body;

    if (!slug || !title || !content) {

      reply.code(400);

      return {
        error: "Missing required fields"
      };
    }

    await createPage({
      slug,
      title,
      content,
      seo,
      status
    });

    return {
      success: true
    };
  });

  /* =========================
     RENDER PAGE BY SLUG
  ========================= */
  fastify.get("/page/:slug", async (req, reply) => {

    const { slug } = req.params;

    // protect system routes
    const blocked = [
      "home",
      "api",
      "movies",
      "series",
      "contact"
    ];

    if (blocked.includes(slug)) {
      return;
    }

    const page =
      await getPageBySlug(slug);

    const adscode = await fastify.mongo.db
      .collection("adscode")
      .findOne({});
    // const code = await getimport();

    if (!page) {

      reply.code(404);

      return reply.view("error.ejs", {
        title: "404 Not Found",
        statusCode: 404,
        message: "Page not found",
        code: "",
        adscode: {}
      });
    }

    return reply.view("pages.ejs", {
      title: page.title,
      page,
      adscode,
      // code
    });
  });
}