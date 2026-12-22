/** 실제 서버 프로세스를 띄워 확인한다: 강제 종료 후 기록 유지, 동시 가입·저장, 보안 응답. 사용: npm run build 후 node scripts/check-server.mjs */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "eatmap-")), APP_DB = join(dir, "app.sqlite"), PORT = "4191", B = `http://127.0.0.1:${PORT}/Daegu-EATMAP`;
let p; const fail = [];
const ok = (n, c, x = "") => { console.log(`${c ? "통과" : "실패"}  ${n} ${x}`); if (!c) fail.push(n); };
const up = async () => { p = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], { env: { ...process.env, APP_DB, PORT, SIGNUP_MAX: "500" }, stdio: "ignore" }); for (let i = 0; i < 150; i++) { try { if ((await fetch(`${B}/api/health`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 200)); } throw new Error("서버가 켜지지 않음"); };
const kill = () => new Promise((r) => { p.once("exit", r); p.kill("SIGKILL"); });
const call = (m, path, body, cookie = "", h = {}) => fetch(`${B}/api${path}`, { method: m, headers: { "X-EatMap": "1", "Content-Type": "application/json", cookie, ...h }, body: body && JSON.stringify(body) });
const pw = "example-pass-1", ids = JSON.parse(readFileSync("public/data/restaurants.json", "utf8")); const rows = (Array.isArray(ids) ? ids : ids.restaurants).map((r) => r.id);
try {
  await up();
  const t = Date.now(), users = await Promise.all(Array.from({ length: 20 }, async (_, i) => { const r = await call("POST", "/auth/signup", { email: `u${i}@example.com`, password: pw, name: `U${i}`, country: "", consent: true, dietConsent: false }); return { s: r.status, c: r.headers.get("set-cookie")?.split(";")[0] ?? "" }; }));
  ok("20명 동시 가입", users.every((u) => u.s < 300 && u.c), `${Date.now() - t} ms`);
  const same = await Promise.all([1, 2, 3].map(() => call("POST", "/auth/signup", { email: "same@example.com", password: pw, name: "S", country: "", consent: true, dietConsent: false })));
  ok("같은 이메일 동시 가입은 한 번만 성공", same.filter((r) => r.status < 300).length === 1);
  const t2 = Date.now(), puts = await Promise.all(users.flatMap((u, i) => Array.from({ length: 25 }, (_, k) => call("PUT", `/me/marks/saved/${rows[i * 25 + k]}`, { at: new Date().toISOString() }, u.c))));
  ok("500건 동시 저장", puts.every((r) => r.ok), `${Date.now() - t2} ms`);
  await kill(); await up();
  const me = await Promise.all(users.map(async (u) => (await call("GET", "/me", undefined, u.c)).json()));
  ok("강제 종료 후에도 로그인과 기록 유지", me.every((m, i) => m.saved?.length === 25 && m.saved.every((s) => rows.slice(i * 25, i * 25 + 25).includes(s.id))));
  const raw = Buffer.concat([readFileSync(APP_DB), ...["-wal"].map((x) => { try { return readFileSync(APP_DB + x); } catch { return Buffer.alloc(0); } })]);
  ok("DB에 비밀번호와 로그인 토큰 원문이 없음", !raw.includes(pw) && users.every((u) => !raw.includes(u.c.split("=")[1])));
  ok("로그인하지 않으면 거부", (await call("GET", "/me")).status === 401);
  ok("다른 사이트에서 온 요청 거부", (await call("PUT", `/me/marks/saved/${rows[0]}`, {}, users[0].c, { Origin: "https://evil.example" })).status === 403);
  for (const x of ["/../server/data/app.sqlite", "/..%2f..%2fpackage.json", "/%2e%2e/%2e%2e/data/eatmap.sqlite", "/..%5cpackage.json"]) { const r = await fetch(`${B}${x}`), b = await r.text(); ok(`폴더 밖 파일 차단 ${x}`, r.status >= 400 || (!b.includes("better-sqlite3") && !b.startsWith("SQLite"))); }
  const h = await fetch(`${B}/`); ok("보안 헤더", !!h.headers.get("content-security-policy") && h.headers.get("x-content-type-options") === "nosniff");
  let last = 0; for (let i = 0; i < 12; i++) last = (await call("POST", "/auth/login", { email: "u1@example.com", password: "wrong-pass-1" })).status; ok("비밀번호 반복 시도 제한", last === 429);
} finally { if (p && p.exitCode === null) await kill(); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
console.log(fail.length ? `실패 ${fail.length}건` : "이상 없음"); process.exit(fail.length ? 1 : 0);
