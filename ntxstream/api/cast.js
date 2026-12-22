import {
  moviesByCast,
  seriesByCast,
  allByCast
} from "../controllers/cast.controller.js";

export default async function castRoutes(app) {

  // 🎬 Movies by cast
  // GET /cast/movies/:name
  app.get("/movies/:name", moviesByCast);

  // 📺 Series by cast
  // GET /cast/series/:name
  app.get("/series/:name", seriesByCast);

  // 🎬📺 All (movies + series) by cast
  // GET /cast/all/:name
  app.get("/all/:name", allByCast);
}
