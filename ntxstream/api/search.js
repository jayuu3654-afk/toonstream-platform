import {
  searchMovies,
  searchSeries,
  searchAll
} from "../controllers/search.controller.js";

export default async function searchRoutes(app) {

  app.get("/movies", searchMovies);
  app.get("/series", searchSeries);
  app.get("/all", searchAll);
}
