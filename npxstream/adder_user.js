const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");

const uri = "mongodb://127.0.0.1:27017";
const dbName = "toonstream";

async function seedUsers() {
  const client = new MongoClient(uri);

  try {
    await client.connect();

    console.log("MongoDB Connected");

    const db = client.db(dbName);
    const users = db.collection("users");

    const data = [
      {
        name: "Admin",
        username: "admin",
        password: "admin123",
        role: "admin",
        email: "admin@test.com",
        initials: "AD"
      },
      {
        name: "Zero",
        username: "zero",
        password: "zero123",
        role: "user",
        email: "zero@test.com",
        initials: "ZR"
      },
      {
        name: "Hero",
        username: "hero",
        password: "hero123",
        role: "author",
        email: "hero@test.com",
        initials: "HR"
      }
    ];

    for (const user of data) {
      const exists = await users.findOne({
        username: user.username
      });

      if (exists) {
        console.log(`${user.username} already exists`);
        continue;
      }

      const hashedPassword = await bcrypt.hash(
        user.password,
        10
      );

      await users.insertOne({
        name: user.name,
        username: user.username,
        password: hashedPassword,
        role: user.role,
        email: user.email,
        initials: user.initials,
        created_at: new Date(),
        updated_at: new Date()
      });

      console.log(`${user.username} added`);
    }

    console.log("Done");
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

seedUsers();