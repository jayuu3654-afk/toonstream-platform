import { db } from "../db.js";

async function publicServerRoutes(fastify, options) {

  fastify.get("/", async (req, reply) => {

    try {

      const database = await db();

      const items = await database
        .collection("servers")
        .find({})
        .sort({
          order: 1
        })
        .toArray();

      return reply.send({

        success: true,

        data: items.map(item => ({

          name:
            item.name || "",

          nickname:
            item.nickname ||
            item.name ||
            "",

          oldUrl:
            item.oldUrl || "",

          url:
            item.url || "",

          order:
            Number(item.order || 999),

          enabled:
            item.enabled !== false
        }))
      });

    } catch (err) {

      console.log(err);

      return reply.code(500).send({

        success: false,
        error: err.message
      });
    }
  });
}

export default publicServerRoutes;