const { MongoClient } = require("mongodb");

const mongoUri = process.env.TOONSTREAM_DB || process.env.LOCAL_DB;
if (!mongoUri) {
  throw new Error("Missing TOONSTREAM_DB or LOCAL_DB in environment");
}

const client = new MongoClient(mongoUri);

let db;

async function connectDB() {
  await client.connect();
  db = client.db("toonstream");
  return client; // IMPORTANT
}

function getDB() {
  return db;
}

module.exports = { connectDB, getDB };