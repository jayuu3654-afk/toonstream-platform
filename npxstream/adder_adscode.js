const { MongoClient } = require("mongodb");

const uri = "mongodb://127.0.0.1:27017";
const dbName = "toonstream";

async function seedAds() {
  const client = new MongoClient(uri);

  try {
    await client.connect();

    console.log("MongoDB Connected");

    const db = client.db(dbName);
    const ads = db.collection("adscode");

    const exists = await ads.findOne({});

    if (exists) {
      console.log("adscode already exists");
      return;
    }

    await ads.insertOne({
      header: "",
      footer: "",
      banner1: "",
      banner2: "",
      banner3: "",
      square1: "",
      square2: "",
      square3: "",
      createdAt: new Date(),
      updatedAt: new Date()
    });

    console.log("adscode added");

  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

seedAds();