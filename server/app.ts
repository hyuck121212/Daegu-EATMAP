import { serveStatic } from "@hono/node-server/serve-static";
import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { secureHeaders } from "hono/secure-headers";
import { createSession, DUMMY_HASH, endOtherSessions, endSession, hashPassword, RateLimit, SESSION_DAYS, sessionUser, verifyPassword, type User } from "./auth";
import type { Db } from "./db";
import * as V from "./validate";

export interface Options { app: Db; places: Db; base?: string; dist?: string; secureCookie?: boolean; trustProxy?: boolean; loginMax?: number; signupMax?: number }
type Env = { Variables: { user: User; token: string } };
const COOKIE = "eatmap_session";

export function createApp({ app: db, places, base = "/Daegu-EATMAP", dist, secureCookie = false, trustProxy = false, loginMax = 10, signupMax = 20 }: Options) {
  const web = new Hono<Env>(), api = new Hono<Env>(), me = new Hono<Env>();
  const loginLimit = new RateLimit(loginMax, 15 * 60e3), signupLimit = new RateLimit(signupMax, 60 * 60e3);
  const isPlace = (id: string) => !!(places.prepare("SELECT 1 FROM restaurant WHERE id = ? AND has_detail = 1").get(id));
  const isMarkable = (id: string) => isPlace(id) || !!places.prepare("SELECT 1 FROM attraction WHERE id = ?").get(id);
  const ip = (c: Context) => { if (trustProxy) { const f = c.req.header("x-forwarded-for")?.split(",").pop()?.trim(); if (f) return f; } try { return getConnInfo(c).remote.address ?? "?"; } catch { return "?"; } };
  const publicUser = (u: User) => ({ email: u.email, name: u.name, country: u.country, dietConsent: !!u.diet_consent_at });
  const login = (c: Context, id: number) => setCookie(c, COOKIE, createSession(db, id), { path: `${base}/`, httpOnly: true, sameSite: "Lax", secure: secureCookie, maxAge: SESSION_DAYS * 86400 });
  const userRow = (id: number) => db.prepare("SELECT * FROM user WHERE id = ?").get(id) as User;
  const body = async (c: Context) => V.obj(await c.req.json().catch(() => { throw new V.BadRequest("bad_request"); }));

  web.use(secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:", "blob:", "https://tiles.openfreemap.org"], fontSrc: ["'self'", "data:"], connectSrc: ["'self'", "https://tiles.openfreemap.org"], workerSrc: ["'self'", "blob:"], objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"] },
    referrerPolicy: "strict-origin-when-cross-origin", permissionsPolicy: { camera: [], microphone: [], geolocation: ["self"] }, ...(secureCookie ? {} : { strictTransportSecurity: false }),
  }));
  api.use(async (c, next) => {
    c.header("Cache-Control", "no-store");
    // 다른 사이트가 로그인된 브라우저로 요청을 보내는 것을 막는다(CSRF).
    if (!["GET", "HEAD"].includes(c.req.method)) {
      const o = c.req.header("origin");
      if (c.req.header("x-eatmap") !== "1" || (o && !(URL.canParse(o) && new URL(o).host === c.req.header("host")))) return c.json({ error: "forbidden" }, 403);
    }
    await next();
  });
  api.use(bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: "too_large" }, 413) }));

  api.get("/health", (c) => c.json({ ok: true, restaurants: (places.prepare("SELECT count(*) n FROM restaurant").get() as { n: number }).n }));

  // ── 회원 ──
  api.post("/auth/signup", async (c) => {
    const k = ip(c); if (signupLimit.blocked(k)) return c.json({ error: "too_many" }, 429);
    const b = await body(c), email = V.email(b.email), pw = V.password(b.password), name = V.name(b.name), country = V.text(b.country, 30);
    if (b.consent !== true) throw new V.BadRequest("consent_required");
    signupLimit.add(k);
    const hash = await hashPassword(pw), now = new Date().toISOString();
    const r = db.prepare("INSERT INTO user(email,name,country,password_hash,diet_consent_at,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING").run(email, name, country, hash, b.dietConsent === true ? now : null, now);
    if (!r.changes) return c.json({ error: "email_taken" }, 409);
    login(c, Number(r.lastInsertRowid));
    return c.json({ user: publicUser(userRow(Number(r.lastInsertRowid))) }, 201);
  });
  api.post("/auth/login", async (c) => {
    const b = await body(c), email = V.text(b.email, 254).toLowerCase(), pw = typeof b.password === "string" ? b.password.slice(0, 128) : "", keys = [`ip:${ip(c)}`, `id:${email}`];
    if (keys.some((k) => loginLimit.blocked(k))) return c.json({ error: "too_many" }, 429);
    const u = db.prepare("SELECT * FROM user WHERE email = ?").get(email) as User | undefined;
    if (!(await verifyPassword(pw, u?.password_hash ?? DUMMY_HASH)) || !u) { keys.forEach((k) => loginLimit.add(k)); return c.json({ error: "bad_login" }, 401); }
    keys.forEach((k) => loginLimit.clear(k)); login(c, u.id);
    return c.json({ user: publicUser(u) });
  });
  api.post("/auth/logout", (c) => { const t = getCookie(c, COOKIE); if (t) endSession(db, t); deleteCookie(c, COOKIE, { path: `${base}/` }); return c.json({ ok: true }); });

  // ── 공개 조회 ──
  const byName = places.prepare(`SELECT name, category, gu, address, lat, lng FROM restaurant WHERE has_detail = 0
    AND replace(replace(replace(replace(lower(name),' ',''),'·',''),'.',''),'-','') LIKE ? ESCAPE '\\' ORDER BY length(name), name, address LIMIT 30`);
  api.get("/restaurants", (c) => {
    const q = (c.req.query("q") ?? "").slice(0, 60).toLowerCase().replace(/[\s·.\-]/g, "");
    if (q.length < 2) throw new V.BadRequest("query_too_short");
    return c.json({ items: byName.all(`%${q.replace(/[\\%_]/g, "\\$&")}%`) });
  });
  api.get("/places/:id/reviews", (c) => {
    const rows = db.prepare("SELECT u.name, r.stars, r.safe, r.diet, r.ate, r.comment, r.at FROM review r JOIN user u ON u.id = r.user_id WHERE r.place_id = ? AND r.share = 1 ORDER BY r.at DESC LIMIT 50").all(c.req.param("id")) as any[];
    const s = db.prepare("SELECT count(*) n, avg(stars) avg FROM review WHERE place_id = ? AND share = 1").get(c.req.param("id")) as { n: number; avg: number | null };
    return c.json({ count: s.n, average: s.avg, items: rows.map((r) => ({ ...r, safe: r.safe === null ? null : !!r.safe, diet: JSON.parse(r.diet), at: r.at.slice(0, 10) })) });
  });

  /** 로그인 여부 확인. 비회원이면 오류가 아니라 user: null을 준다. */
  api.get("/me/session", (c) => { const u = sessionUser(db, getCookie(c, COOKIE)); return c.json({ user: u ? publicUser(u) : null }); });

  // ── 내 기록 ──
  me.use(async (c, next) => { const t = getCookie(c, COOKIE), u = sessionUser(db, t); if (!u) return c.json({ error: "login_required" }, 401); c.set("user", u); c.set("token", t!); await next(); });
  me.get("/", (c) => {
    const u = c.get("user"), marks = db.prepare("SELECT kind, place_id id, at FROM mark WHERE user_id = ? ORDER BY at DESC, place_id").all(u.id) as { kind: string; id: string; at: string }[];
    const pref = db.prepare("SELECT json FROM food_pref WHERE user_id = ?").get(u.id) as { json: string } | undefined;
    const reviews = (db.prepare("SELECT place_id rid, stars, safe, diet, ate, comment, share, at FROM review WHERE user_id = ? ORDER BY at DESC").all(u.id) as any[]).map((r) => ({ ...r, safe: r.safe === null ? null : !!r.safe, share: !!r.share, diet: JSON.parse(r.diet) }));
    const of = (k: string) => marks.filter((m) => m.kind === k).map(({ id, at }) => ({ id, at }));
    return c.json({ user: publicUser(u), prefs: pref ? JSON.parse(pref.json) : null, saved: of("saved"), visited: of("visited"), reviews });
  });
  me.patch("/", async (c) => {
    const u = c.get("user"), b = await body(c);
    const consent = b.dietConsent === undefined ? u.diet_consent_at : b.dietConsent === true ? u.diet_consent_at ?? new Date().toISOString() : null;
    db.transaction(() => {
      db.prepare("UPDATE user SET name = ?, country = ?, diet_consent_at = ? WHERE id = ?").run(b.name === undefined ? u.name : V.name(b.name), b.country === undefined ? u.country : V.text(b.country, 30), consent, u.id);
      if (!consent) db.prepare("DELETE FROM food_pref WHERE user_id = ?").run(u.id); // 동의를 거두면 서버의 식단 정보도 지운다
    })();
    return c.json({ user: publicUser(userRow(u.id)) });
  });
  const confirm = async (c: Context<Env>, pw: unknown) => {
    const u = c.get("user"), k = `id:${u.email.toLowerCase()}`;
    if (loginLimit.blocked(k)) return c.json({ error: "too_many" }, 429);
    if (await verifyPassword(typeof pw === "string" ? pw.slice(0, 128) : "", u.password_hash)) return null;
    loginLimit.add(k); return c.json({ error: "bad_password" }, 403);
  };
  me.post("/password", async (c) => {
    const b = await body(c), no = await confirm(c, b.current); if (no) return no;
    db.prepare("UPDATE user SET password_hash = ? WHERE id = ?").run(await hashPassword(V.password(b.next)), c.get("user").id);
    endOtherSessions(db, c.get("user").id, c.get("token")); return c.json({ ok: true });
  });
  me.post("/delete", async (c) => {
    const no = await confirm(c, (await body(c)).password); if (no) return no;
    db.prepare("DELETE FROM user WHERE id = ?").run(c.get("user").id); deleteCookie(c, COOKIE, { path: `${base}/` }); return c.json({ ok: true });
  });
  me.put("/prefs", async (c) => {
    if (!c.get("user").diet_consent_at) return c.json({ error: "consent_required" }, 403);
    db.prepare("INSERT INTO food_pref VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at").run(c.get("user").id, JSON.stringify(V.prefs(await body(c))), new Date().toISOString());
    return c.json({ ok: true });
  });
  const kindOf = (c: Context) => { const k = c.req.param("kind"); if (k !== "saved" && k !== "visited") throw new V.BadRequest("bad_kind"); return k; };
  me.put("/marks/:kind/:id", async (c) => {
    const id = c.req.param("id"), kind = kindOf(c); if (!isMarkable(id)) return c.json({ error: "no_place" }, 404);
    db.prepare("INSERT INTO mark VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET at = excluded.at").run(c.get("user").id, kind, id, V.isoDate((await body(c)).at)); return c.json({ ok: true });
  });
  me.delete("/marks/:kind/:id", (c) => { db.prepare("DELETE FROM mark WHERE user_id = ? AND kind = ? AND place_id = ?").run(c.get("user").id, kindOf(c), c.req.param("id")); return c.json({ ok: true }); });
  me.put("/reviews/:id", async (c) => {
    const id = c.req.param("id"); if (!isPlace(id)) return c.json({ error: "no_place" }, 404);
    const r = V.review(await body(c));
    db.prepare("INSERT INTO review(user_id,place_id,stars,safe,diet,ate,comment,share,at) VALUES (@u,@id,@stars,@safe,@diet,@ate,@comment,@share,@at) ON CONFLICT DO UPDATE SET stars=excluded.stars, safe=excluded.safe, diet=excluded.diet, ate=excluded.ate, comment=excluded.comment, share=excluded.share, at=excluded.at").run({ u: c.get("user").id, id, ...r });
    return c.json({ ok: true });
  });
  me.delete("/reviews/:id", (c) => { db.prepare("DELETE FROM review WHERE user_id = ? AND place_id = ?").run(c.get("user").id, c.req.param("id")); return c.json({ ok: true }); });

  api.route("/me", me);
  api.notFound((c) => c.json({ error: "not_found" }, 404));
  api.onError((e, c) => { if (e instanceof V.BadRequest) return c.json({ error: e.code }, 400); console.error(e); return c.json({ error: "server_error" }, 500); });
  web.route(`${base}/api`, api);
  web.all(`${base}/api/*`, (c) => c.json({ error: "not_found" }, 404));
  if (dist) {
    web.get("/", (c) => c.redirect(`${base}/`)); if (base) web.get(base, (c) => c.redirect(`${base}/`));
    web.use(`${base}/*`, serveStatic({ root: dist, rewriteRequestPath: (p) => p.slice(base.length), onFound: (p, c) => { c.header("Cache-Control", /[\\/]assets[\\/]/.test(p) ? "public, max-age=31536000, immutable" : "no-cache"); } }));
  }
  return web;
}
