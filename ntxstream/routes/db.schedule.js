import { db } from "../db.js";
import { getOrSetCache } from "../utils/redisCache.js";

const DAYS = [
  "monday","tuesday","wednesday",
  "thursday","friday","saturday","sunday"
];

export async function getWeeklySchedule() {
  const cacheKey = "schedule:weekly";

  return getOrSetCache(cacheKey, async () => {
    const database = await db();

    const rows = await database
      .collection("schedule")
      .find({})
      .sort({ day: 1, order: 1 })
      .toArray();

    const grouped = {};

    for (const day of DAYS) {
      grouped[day] = [];
    }

    for (const row of rows) {
      const day = String(row.day || "").toLowerCase().trim();

      if (!grouped[day]) continue;

      grouped[day].push({
        time: row.time,
        title: row.title,
        note: row.note
      });
    }

    return grouped;
  });
}