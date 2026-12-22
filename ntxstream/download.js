// download.js

import { MongoClient } from "mongodb";

const uri = "mongodb://127.0.0.1:27017";
const dbName = "toonstream";

async function seed() {

  const client =
    new MongoClient(uri);

  try {

    await client.connect();

    console.log("Mongo Connected");

    const db =
      client.db(dbName);

    const collection =
      db.collection("downloadproviders");

    // CLEAR OLD DATA
    await collection.deleteMany({});

    // INSERT
    await collection.insertMany([

      {
        name: "Abyss",
        match: "abyssplayer.com",

        embed:
          "https://abyssplayer.com/{id}",

        download:
          "https://download.openx.xyz/?v={id}"
      },

      {
        name: "Streamruby",
        match: "streamruby.com",

        embed:
          "https://streamruby.com/e/{id}.html",

        download:
          "https://streamruby.com/d/{id}.html"
      },

      {
        name: "UPNShare",
        match: "upns.one",

        embed:
          "https://cloudy.upns.one/#{id}",

        download:
          "https://cloudy.upns.one/#{id}&dl=1"
      },

      {
        name: "GDMirrorbot",
        match: "gdmirrorbot.nl",

        embed:
          "https://gdmirrorbot.nl/embed/{id}",

        download:
          "https://gdmirrorbot.nl/file/{id}"
      },

      {
        name: "Vidmoly",
        match: "vidmoly",

        embed:
          "https://vidmoly.biz/embed-{id}.html",

        download:
          "https://vidmoly.me/dl/{id}"
      }

    ]);

    console.log(
      "Providers Inserted Successfully"
    );

  } catch (err) {

    console.log(err);

  } finally {

    await client.close();

  }

}

seed();