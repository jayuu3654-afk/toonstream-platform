import { db } from "../db.js";

/* =========================
   CREATE / INSERT PAGE
========================= */
export async function createPage(data) {
  const database = await db();

  return database.collection("pages").insertOne({
    slug: data.slug,
    title: data.title,
    content: data.content,     // HTML allowed
    status: data.status || "publish",
    seo: data.seo || {},
    createdAt: new Date(),
    updatedAt: new Date()
  });
}

/* =========================
   GET PAGE BY SLUG
========================= */
export async function getPageBySlug(slug) {
  const database = await db();

  return database.collection("pages").findOne({
    slug,
    status: "publish"
  });
}
