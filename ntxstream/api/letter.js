import { allByLetter } from "../controllers/letter.controller.js";

export default async function letterRoutes(app) {

  // 🔤 Letter based listing (ALL only)
  app.get("/:char", allByLetter);
}
