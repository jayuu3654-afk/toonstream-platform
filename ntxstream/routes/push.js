import { db } from "../db.js";

export default async function (fastify) {

  async function savePushToken({
    token,
    userAgent,
    ip
  }) {
    const database = await db();

    return database.collection("push_tokens").updateOne(
      { token },
      {
        $set: {
          token,
          userAgent,
          ip,
          updatedAt: new Date()
        },
        $setOnInsert: {
          createdAt: new Date()
        }
      },
      {
        upsert: true
      }
    );
  }

  fastify.post("/", async (request, reply) => {

    const { token } = request.body;

    if (!token) {
      return reply.code(400).send({
        success: false,
        message: "Token is required"
      });
    }

    await savePushToken({
      token,
      userAgent: request.headers["user-agent"] || "",
      ip: request.ip
    });

    return {
      success: true
    };

  });

}