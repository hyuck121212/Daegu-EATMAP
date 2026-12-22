import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app";
import { openAppDb, openPlaceDb } from "./db";

const root = join(import.meta.dirname, ".."), env = process.env;
const dist = join(root, "dist"), port = Number(env.PORT ?? 4180), hostname = env.HOST ?? "127.0.0.1", base = (env.BASE_PATH ?? "/Daegu-EATMAP/").replace(/\/$/, "");
if (!existsSync(join(dist, "index.html"))) { console.error("먼저 npm run build를 실행하세요."); process.exit(1); }
const db = openAppDb(env.APP_DB ?? join(root, "server/data/app.sqlite")), places = openPlaceDb(join(root, "data/eatmap.sqlite"));
const max = (v: string | undefined) => (v ? Number(v) : undefined);
const app = createApp({ app: db, places, base, dist, secureCookie: env.COOKIE_SECURE === "1", trustProxy: env.TRUST_PROXY === "1", loginMax: max(env.LOGIN_MAX), signupMax: max(env.SIGNUP_MAX) });
const server = serve({ fetch: app.fetch, port, hostname }, () => console.log(`대구잇맵: http://localhost:${port}${base}/`));
const stop = () => server.close(() => { db.close(); places.close(); process.exit(0); });
process.on("SIGINT", stop); process.on("SIGTERM", stop);
