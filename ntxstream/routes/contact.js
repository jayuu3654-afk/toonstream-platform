import { insertContactMessage } from "./db.contact.js";
// import { getimport } from "./db.info.js";
export default async function contactRoutes(fastify) {

  /* =========================
     CONTACT PAGE (GET)
  ========================= */
  fastify.get("/page/contact-us", async (req, reply) => {
    const adscode = await fastify.mongo.db
      .collection("adscode")
      .findOne({});
    // const code = await getimport();
    return reply.view("contact-us.ejs", {
      title: "Contact Us",
      adscode,
      // code
    });
  });

  /* =========================
     CONTACT FORM SUBMIT (POST)
  ========================= */
  fastify.post("/contact", async (req, reply) => {

    const name =
      (req.body?.name || "").trim();

    const email =
      (req.body?.email || "").trim();

    const subject =
      (req.body?.subject || "").trim();

    const message =
      (req.body?.message || "").trim();

    // ✅ CLIENT IP
    const ip =
      req.headers["x-forwarded-for"]
        ?.split(",")[0]
        ?.trim() ||

      req.socket?.remoteAddress ||

      req.ip ||

      null;

    /* =========================
       VALIDATION
    ========================= */
    if (!name || !email || !subject) {

      reply.code(400);

      return "❌ Please fill in all required fields.";
    }

    const emailRegex =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {

      reply.code(400);

      return "❌ Invalid email address.";
    }

    if (
      name.length > 400 ||
      email.length > 400 ||
      subject.length > 400 ||
      message.length > 2000
    ) {

      reply.code(400);

      return "❌ One or more fields exceed maximum length.";
    }

    /* =========================
       DB INSERT
    ========================= */
    try {

      await insertContactMessage({
        name,
        email,
        subject,
        message,
        ip
      });

      return "✅ Message sent successfully.";

    } catch (err) {

      fastify.log.error(err);

      reply.code(500);

      return "❌ Failed to send message.";
    }
  });
}