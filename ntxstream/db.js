import "dotenv/config";
import { MongoClient } from "mongodb";

const mongoUri = process.env.TOONSTREAM_DB || process.env.LOCAL_DB;
if (!mongoUri) {
  throw new Error("Missing TOONSTREAM_DB or LOCAL_DB in environment");
}

const client = new MongoClient(mongoUri);

export const db = async () => {
  if (!client.topology?.isConnected()) {
    await client.connect();
  }
  return client.db("toonstream");
};
