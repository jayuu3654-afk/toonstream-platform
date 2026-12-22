import {
  getAllSeries,
  getSeriesBySlug,
  getRandomSeriesList
} from "../controllers/series.controller.js";

export default async function (app) {

  // 🔥 RANDOM (must be before :slug)
  app.get("/random", getRandomSeriesList);

  app.get("/", getAllSeries);
  app.get("/:slug", getSeriesBySlug);
}
