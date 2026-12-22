import {
  relatedMovies,
  relatedSeries
} from "../controllers/related.controller.js";

export default async function relatedRoutes(app) {

  // 🎬 Related movies
  app.get("/movies/:slug", relatedMovies);

  // 📺 Related series
  app.get("/series/:slug", relatedSeries);
}
