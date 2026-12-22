const { getDB } = require("../db");
const { requireRole } = require("../helpers/role");

async function adscodeRoutes(fastify, options) {

  // GET /ads
  fastify.get("/", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {

    try {

      const db = getDB();

      let data = await db
        .collection("adscode")
        .findOne({});

      if (!data) {

        data = {

          header: "",
          footer: "",

          banner1: "",
          banner2: "",
          banner3: "",

          square1: "",
          square2: "",
          square3: "",

          player1: "",
          player2: "",

          playerDirectLink1: "",

          createdAt: new Date(),
          updatedAt: new Date()
        };

        await db
          .collection("adscode")
          .insertOne(data);
      }

      reply.send(data);

    } catch (err) {

      console.log(err);

      reply.code(500).send({
        error: "Failed to fetch ad codes"
      });
    }
  });

  // POST /ads
  fastify.post("/", {
    preHandler: requireRole("admin")
  }, async (req, reply) => {

    try {

      const db = getDB();

      const body = req.body || {};

      const updateData = {

        header:
          body.header || "",

        footer:
          body.footer || "",

        banner1:
          body.banner1 || "",

        banner2:
          body.banner2 || "",

        banner3:
          body.banner3 || "",

        square1:
          body.square1 || "",

        square2:
          body.square2 || "",

        square3:
          body.square3 || "",

        player1:
          body.player1 || "",

        player2:
          body.player2 || "",

        playerDirectLink1:
          body.playerDirectLink1 || "",

        updatedAt:
          new Date()
      };

      const old = await db
        .collection("adscode")
        .findOne({});

      if (!old) {

        await db
          .collection("adscode")
          .insertOne({

            ...updateData,

            createdAt:
              new Date()
          });

      } else {

        await db
          .collection("adscode")
          .updateOne(

            { _id: old._id },

            {
              $set: updateData
            }
          );
      }

      reply.send({

        success: true,

        message:
          "Ad codes saved successfully"
      });

    } catch (err) {

      console.log(err);

      reply.code(500).send({

        error:
          "Failed to save ad codes"
      });
    }
  });

}

module.exports = adscodeRoutes;