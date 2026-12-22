import {
  moviesByGenre,
  seriesByGenre,
  allByGenre
} from "../controllers/genres.controller.js";

export default async function (app) {
  app.get("/movies/:genre", moviesByGenre);
  app.get("/series/:genre", seriesByGenre);
  app.get("/all/:genre", allByGenre);
};
