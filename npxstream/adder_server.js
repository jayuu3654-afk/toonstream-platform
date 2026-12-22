const { MongoClient } = require("mongodb");

const uri = "mongodb://127.0.0.1:27017";
const dbName = "toonstream";

async function seedServers() {
  const client = new MongoClient(uri);

  try {
    await client.connect();

    console.log("MongoDB Connected");

    const db = client.db(dbName);
    const servers = db.collection("servers");

    const data = [
      {
        name: "Vidstream",
        nickname: "Main",
        oldUrl: "",
        url: "https://example.com",
        order: 1,
        enabled: true,
        status: "online"
      },
      {
        name: "MegaCloud",
        nickname: "Backup",
        oldUrl: "",
        url: "https://example2.com",
        order: 2,
        enabled: true,
        status: "online"
      },
      {
        name: "Filemoon",
        nickname: "Mirror",
        oldUrl: "",
        url: "https://example3.com",
        order: 3,
        enabled: true,
        status: "online"
      }
    ];

    for (const item of data) {
      const exists = await servers.findOne({
        name: item.name
      });

      if (exists) {
        console.log(`${item.name} already exists`);
        continue;
      }

      await servers.insertOne({
        ...item,
        created_at: new Date(),
        updated_at: new Date()
      });

      console.log(`${item.name} added`);
    }

    console.log("Done");
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

seedServers();