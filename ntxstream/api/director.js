import {
  moviesByDirector,
  seriesByDirector,
  allByDirector
} from "../controllers/director.controller.js";

export default async function directorRoutes(app) {

  // 🎬 Movies by director
  app.get("/movies/:name", moviesByDirector);

  // 📺 Series by director
  app.get("/series/:name", seriesByDirector);

  // 🎬📺 All (movies + series)
  app.get("/all/:name", allByDirector);
}
