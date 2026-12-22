import { getAllMovies, getMovieBySlug, getRandomMoviesList } from "../controllers/movies.controller.js";

export default async function (app) {
  app.get("/random", getRandomMoviesList);
  app.get("/", getAllMovies);
  app.get("/:slug", getMovieBySlug);
}
