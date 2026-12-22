// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../server/app";
import { openAppDb, openPlaceDb, type Db } from "../../server/db";
import { NO_PREFS } from "../../src/lib/types";

const places = openPlaceDb("data/eatmap.sqlite"), B = "http://localhost/Daegu-EATMAP/api";
const [P1, P2] = (places.prepare("SELECT id FROM restaurant WHERE has_detail = 1 ORDER BY id LIMIT 2").all() as { id: string }[]).map((r) => r.id);
let db: Db, app: ReturnType<typeof createApp>;
beforeEach(() => { db = openAppDb(":memory:"); app = createApp({ app: db, places, loginMax: 5 }); });

/** 쿠키를 기억하는 가상 브라우저 */
function client() {
  let cookie = "";
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await app.request(B + path, { method, headers: { ...(method === "GET" ? {} : { "x-eatmap": "1" }), ...(body === undefined ? {} : { "content-type": "application/json" }), ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    const set = r.headers.get("set-cookie"); if (set) cookie = /Max-Age=0/.test(set) ? "" : set.split(";")[0];
    return { status: r.status, set, json: (await r.json().catch(() => null)) as any, cookie: () => cookie };
  };
}
const A = { email: "a@example.com", password: "correct-horse", name: "Ana", consent: true };
const join = async (x: object = {}) => { const c = client(); expect((await c("POST", "/auth/signup", { ...A, ...x })).status).toBe(201); return c; };

describe("회원", () => {
  it("가입하면 로그인되고, 비밀번호와 세션 토큰은 원문으로 남지 않는다", async () => {
    const c = client(), r = await c("POST", "/auth/signup", A);
    expect(r.json.user).toEqual({ email: A.email, name: "Ana", country: "", dietConsent: false }); expect(r.set).toMatch(/HttpOnly/); expect(r.set).toMatch(/SameSite=Lax/);
    const dump = JSON.stringify([db.prepare("SELECT * FROM user").all(), db.prepare("SELECT * FROM session").all()]);
    expect(dump).not.toContain(A.password); expect(dump).not.toContain(r.cookie().split("=")[1]); expect(dump).toContain("scrypt$");
    expect((await c("GET", "/me")).status).toBe(200);
  });
  it("같은 이메일은 대소문자가 달라도 다시 가입할 수 없다", async () => { await join(); expect((await client()("POST", "/auth/signup", { ...A, email: "A@Example.com" })).json.error).toBe("email_taken"); });
  it.each([[{ email: "nope" }, "bad_email"], [{ password: "short" }, "weak_password"], [{ name: "  " }, "bad_name"], [{ consent: false }, "consent_required"], [{ name: 5 }, "bad_name"]])("잘못된 가입 %j", async (x, code) => { const r = await client()("POST", "/auth/signup", { ...A, ...x }); expect([r.status, r.json.error]).toEqual([400, code]); });
  it("로그인 실패는 이유를 구분하지 않고, 반복하면 막힌다", async () => {
    await join(); const c = client();
    const a = await c("POST", "/auth/login", { email: A.email, password: "wrong-password" }), b = await c("POST", "/auth/login", { email: "none@example.com", password: "wrong-password" });
    expect(a).toMatchObject({ status: 401, json: b.json });
    for (let i = 0; i < 3; i++) await c("POST", "/auth/login", { email: A.email, password: "x" });
    expect((await c("POST", "/auth/login", A)).status).toBe(429);
  });
  it("로그아웃하면 예전 쿠키를 다시 써도 들어갈 수 없다", async () => { const c = await join(), old = (await c("GET", "/me")).cookie(); await c("POST", "/auth/logout"); expect((await client()("GET", "/me", undefined, { cookie: old })).status).toBe(401); });
  it("만료된 세션은 거부한다", async () => { const c = await join(); db.prepare("UPDATE session SET expires_at = 1").run(); expect((await c("GET", "/me")).status).toBe(401); });
  it("비밀번호를 바꾸면 다른 기기는 로그아웃된다", async () => {
    const c = await join(), d = client(); await d("POST", "/auth/login", A);
    expect((await c("POST", "/me/password", { current: "wrong", next: "new-password-1" })).json.error).toBe("bad_password");
    expect((await c("POST", "/me/password", { current: A.password, next: "new-password-1" })).status).toBe(200);
    expect([(await c("GET", "/me")).status, (await d("GET", "/me")).status]).toEqual([200, 401]);
    expect([(await d("POST", "/auth/login", A)).status, (await d("POST", "/auth/login", { ...A, password: "new-password-1" })).status]).toEqual([401, 200]);
  });
  it("탈퇴하면 모든 기록이 지워진다", async () => {
    const c = await join({ dietConsent: true }); await c("PUT", `/me/marks/saved/${P1}`, {}); await c("PUT", `/me/reviews/${P1}`, { stars: 5, share: true }); await c("PUT", "/me/prefs", NO_PREFS);
    expect((await c("POST", "/me/delete", { password: "wrong" })).status).toBe(403); expect((await c("POST", "/me/delete", { password: A.password })).status).toBe(200);
    for (const t of ["user", "session", "mark", "review", "food_pref"]) expect(db.prepare(`SELECT count(*) n FROM ${t}`).get()).toEqual({ n: 0 });
  });
});

describe("기록", () => {
  it("저장·방문·후기를 넣고 다시 읽는다", async () => {
    const c = await join(), at = "2026-01-02T03:04:05.000Z", rv = { stars: 4, safe: true, diet: ["halal"], ate: "Curry", comment: "좋아요 <b>", share: false, at };
    await c("PUT", `/me/marks/saved/${P1}`, { at }); await c("PUT", `/me/marks/saved/${P1}`, { at }); await c("PUT", `/me/marks/visited/${P2}`, { at }); await c("PUT", `/me/reviews/${P1}`, rv);
    expect((await c("GET", "/me")).json).toMatchObject({ saved: [{ id: P1, at }], visited: [{ id: P2, at }], reviews: [{ rid: P1, ...rv }], prefs: null });
    await c("DELETE", `/me/marks/saved/${P1}`); await c("DELETE", `/me/reviews/${P1}`); expect((await c("GET", "/me")).json).toMatchObject({ saved: [], reviews: [] });
  });
  it("다른 사람의 기록은 보거나 바꿀 수 없다", async () => {
    const a = await join(), b = await join({ email: "b@example.com" }); await a("PUT", `/me/marks/saved/${P1}`, {}); await a("PUT", `/me/reviews/${P1}`, { stars: 5 });
    await b("DELETE", `/me/marks/saved/${P1}`); await b("DELETE", `/me/reviews/${P1}`); expect((await b("GET", "/me")).json.saved).toEqual([]);
    expect((await a("GET", "/me")).json).toMatchObject({ saved: [{ id: P1 }], reviews: [{ rid: P1 }] });
  });
  it("식단 정보는 동의했을 때만 저장하고, 동의를 거두면 지운다", async () => {
    const c = await join(), p = { ...NO_PREFS, halal: true };
    expect((await c("PUT", "/me/prefs", p)).json.error).toBe("consent_required");
    await c("PATCH", "/me", { dietConsent: true }); await c("PUT", "/me/prefs", { ...p, junk: "x" }); expect((await c("GET", "/me")).json.prefs).toEqual(p);
    await c("PATCH", "/me", { dietConsent: false }); expect(db.prepare("SELECT count(*) n FROM food_pref").get()).toEqual({ n: 0 });
  });
  it("공개로 고른 후기만 보이고, 이메일은 드러나지 않는다", async () => {
    const a = await join(), b = await join({ email: "b@example.com", name: "Budi" }); await a("PUT", `/me/reviews/${P1}`, { stars: 1, comment: "secret" }); await b("PUT", `/me/reviews/${P1}`, { stars: 5, share: true, comment: "open" });
    const r = await client()("GET", `/places/${P1}/reviews`); expect(r.json).toMatchObject({ count: 1, average: 5, items: [{ name: "Budi", comment: "open" }] }); expect(JSON.stringify(r.json)).not.toMatch(/secret|example\.com/);
  });
  it.each([["PUT", `/me/reviews/${P1}`, { stars: 6 }, 400], ["PUT", `/me/reviews/${P1}`, { stars: 4.5 }, 400], ["PUT", `/me/reviews/${P1}`, { stars: 5, comment: "x".repeat(1001) }, 400], ["PUT", "/me/reviews/none", { stars: 5 }, 404], ["PUT", "/me/marks/saved/none", {}, 404], ["PUT", `/me/marks/other/${P1}`, {}, 400], ["PUT", "/me/prefs", "{", 400], ["PATCH", "/me", { name: "" }, 400]])("잘못된 요청 %s %s", async (m, p, b, s) => { const c = await join({ dietConsent: true }); expect((await c(m, p, b)).status).toBe(s); });
});

describe("보안과 조회", () => {
  it("로그인하지 않으면 내 기록에 접근할 수 없다", async () => { for (const [m, p] of [["GET", "/me"], ["PATCH", "/me"], ["PUT", `/me/marks/saved/${P1}`], ["DELETE", `/me/reviews/${P1}`], ["POST", "/me/delete"]]) expect((await client()(m, p, m === "GET" ? undefined : {})).status).toBe(401); });
  it("다른 사이트에서 보낸 변경 요청을 막는다", async () => {
    const c = await join(); expect((await c("PUT", `/me/marks/saved/${P1}`, {}, { origin: "https://evil.example", host: "localhost" })).status).toBe(403); expect((await c("PUT", `/me/marks/saved/${P1}`, {}, { "x-eatmap": "" })).status).toBe(403);
    expect((await c("PUT", `/me/marks/saved/${P1}`, {}, { origin: "http://localhost", host: "localhost" })).status).toBe(200); expect((await c("PUT", `/me/marks/saved/${P1}`, {}, { origin: "null", host: "localhost" })).status).toBe(403);
  });
  it("너무 큰 요청을 거부한다", async () => { expect((await client()("POST", "/auth/login", { email: "a", password: "x".repeat(70000) })).status).toBe(413); });
  it("SQL 문자가 들어간 검색도 안전하다", async () => {
    const c = client(), q = (s: string) => c("GET", `/restaurants?q=${encodeURIComponent(s)}`);
    expect((await q("스타벅스")).json.items.length).toBeGreaterThan(0); expect((await q("%_")).json.items).toEqual([]); expect((await q("' OR 1=1 --")).json.items).toEqual([]); expect((await q("a")).status).toBe(400);
  });
  it("상태 확인과 보안 헤더", async () => { const r = await app.request(`${B}/health`); expect(await r.json()).toEqual({ ok: true, restaurants: 34975 }); expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'"); expect((await app.request(`${B}/none`)).status).toBe(404); });
});
