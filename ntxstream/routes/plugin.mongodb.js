import fp from "fastify-plugin";
import { MongoClient } from "mongodb";

async function mongodbPlugin(app) {
  const mongoUri = process.env.TOONSTREAM_DB || process.env.LOCAL_DB;
  if (!mongoUri) {
    throw new Error("Missing TOONSTREAM_DB or LOCAL_DB in environment");
  }

  const client = new MongoClient(mongoUri);

  await client.connect();

  const db = client.db("toonstream");

  app.decorate("mongo", { client, db });

  app.log.info("MongoDB connected");
}

export default fp(mongodbPlugin);
