import Fastify from "fastify";
import view from "@fastify/view";
import formbody from "@fastify/formbody";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import fastifyCookie from "@fastify/cookie";
import ejs from "ejs";
import path from "path";
import config from "./config.js";
import { fileURLToPath } from "url";
import apiseriesRoutes from "./api/series.js";
import apimovieRoutes from "./api/movies.js";
import apigenresRoutes from "./api/genres.js";
import apitagRoutes from "./api/tag.js";
import apidirectorRoutes from "./api/director.js";
import apicastRoutes from "./api/cast.js";
import apisearchRoutes from "./api/search.js";
import apiletterRoutes from "./api/letter.js";
import apirelatedRoutes from "./api/related.js";
import apiepisodeRoutes from "./api/episode.js";
import homesearchRoutes from "./routes/home.search.js";
import pageRoutes from "./routes/pages.js";
import contactRoutes from "./routes/contact.js";
import genreRoutes from "./routes/genre.js";
import homeRoutes from "./routes/home.js";
import castRoutes from "./routes/cast.js";
import directortRoutes from "./routes/director.js";
import tagRoutes from "./routes/tag.js";
import searchRoutes from "./routes/search.js";
import seriesRoutes from "./routes/series.js";
import movieRoutes from "./routes/movies.js";
import { getWeeklySchedule } from "./routes/db.schedule.js";
import seriessingleRoutes from "./routes/series.single.js";
import pluginMongodb from "./routes/plugin.mongodb.js";
import commentRoutes from "./routes/comments.js"
import movieSingleRoutes from "./routes/movie.single.js";
import epsidodeWatchRoutes from "./routes/episode.watch.js";
import embedRoutes from "./routes/embed.js";
import publicServerRoutes from "./routes/servers.js";
import listRoute from "./routes/letters.js";
import pushRoutes from "./routes/push.js";
import smartSearchRoutes from "./routes/smart.search.js";
import seoRoutes from "./routes/seo.js";
import featuresRoutes from "./routes/features.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = Fastify({ logger: true, ignoreTrailingSlash: true });


app.register(apiseriesRoutes, { prefix: "/aaip/series" });
app.register(apimovieRoutes, { prefix: "/aaip/movies" });
app.register(apigenresRoutes, { prefix: "/aaip/genres" });
app.register(apitagRoutes, { prefix: "/aaip/tags" });
app.register(apidirectorRoutes, { prefix: "/aaip/director" });
app.register(apicastRoutes, { prefix: "/aaip/cast" });
app.register(apisearchRoutes, { prefix: "/aaip/search" });
app.register(apiletterRoutes, { prefix: "/aaip/letters" });
app.register(apirelatedRoutes, { prefix: "/aaip/related" });
app.register(apiepisodeRoutes, { prefix: "/aaip/episode" });
app.register(pushRoutes, { prefix: "/api/push/register" });
// FIRST
// ---------- CORE PLUGINS FIRST ----------
app.register(formbody);
app.register(multipart, {
  attachFieldsToBody: true
});

app.register(fastifyCookie);
app.register(pluginMongodb);
app.register(commentRoutes);
// ---------- NORMAL ROUTES ----------
app.register(contactRoutes);
app.register(homesearchRoutes);
app.register(pageRoutes);
app.register(genreRoutes);
app.register(homeRoutes);
app.register(castRoutes);
app.register(directortRoutes);
app.register(tagRoutes);
app.register(searchRoutes);
app.register(seriesRoutes);
app.register(movieRoutes);
app.register(embedRoutes);
app.register(seriessingleRoutes);
app.register(movieSingleRoutes);
app.register(epsidodeWatchRoutes);
app.register(listRoute);
app.register(smartSearchRoutes);
app.register(seoRoutes);
app.register(featuresRoutes);
app.register(publicServerRoutes, { prefix: "/public/servers" });
// ---------- END OF ROUTES ----------
/* ✅ STATIC FILES (public folder) */
app.register(fastifyStatic, {
  root: path.join(__dirname, "public"),
  prefix: "/public/",        // URL me /public/ aayega
  decorateReply: false       // important (views ke saath clash avoid)
});
app.addHook("preHandler", async (req, reply) => {
  reply.locals.schedule = await getWeeklySchedule();
  reply.locals.days = [
    "monday","tuesday","wednesday",
    "thursday","friday","saturday","sunday"
  ];
});
/* ✅ VIEWS (EJS) */
app.register(view, {
  engine: { ejs },
  root: path.join(__dirname, "pages"),
  layout: false,
  defaultContext: {
    ...config
  }
});



/* ✅ ROUTE */
app.get("/", async (req, reply) => {
  return reply.view("index.ejs", {
    title: "Index"
  });
});

/* 404 handler LAST */
app.setNotFoundHandler(async (req, reply) => {
  reply.code(404);

  if (req.headers.accept?.includes("text/html")) {
    return reply.view("error.ejs", {
      title: "404 Not Found",
      statusCode: 404,
      message: "Page not found",
      code: "",
      adscode: {}
    });
  }

  return reply.send({
    statusCode: 404,
    error: "Not Found",
    message: "Route does not exist"
  });
});

/* ✅ START SERVER */
const port = Number(process.env.PORT) || 3000;
app.listen({ port, host: "0.0.0.0" }, err => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
});
