import { db } from "../db.js";

export async function insertContactMessage({
  name,
  email,
  subject,
  message,
  ip
}) {
  const database = await db();

  return database.collection("contact_messages").insertOne({
    name,
    email,
    subject,
    message,
    ip,
    createdAt: new Date()
  });
}
