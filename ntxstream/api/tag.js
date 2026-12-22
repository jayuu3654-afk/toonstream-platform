import {
  moviesByTag,
  seriesByTag,
  allByTag
} from "../controllers/tag.controller.js";

export default async function (app) {
  app.get("/movies/:tag", moviesByTag);
  app.get("/series/:tag", seriesByTag);
  app.get("/all/:tag", allByTag);
}
