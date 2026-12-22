// 실제 앱을 조작하는 모습을 녹화한다. 사용: 임시 DB(APP_DB)로 npm start를 켠 뒤 node scripts/record.mjs <프레임 폴더> [언어]
// 화면 프레임과 시각을 저장하고, 영상 파일은 scripts/encode.py로 만든다. 화면 속 회원 정보는 가상 인물이다.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const out = process.argv[2], lang = process.argv[3] ?? "en-US", base = process.env.SHOT_URL ?? "http://localhost:4180/Daegu-EATMAP/";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: lang, serviceWorkers: "block" });
// 누른 위치를 원본 시연 영상처럼 붉은 원으로 보여준다
await c.addInitScript(() => addEventListener("pointerdown", (e) => {
  const d = document.createElement("div"); d.style.cssText = `position:fixed;left:${e.clientX - 19}px;top:${e.clientY - 19}px;width:38px;height:38px;border-radius:50%;background:#f0603a66;z-index:99999;pointer-events:none;transition:opacity .5s .25s`;
  (document.querySelector("dialog[open]") ?? document.body).append(d); requestAnimationFrame(() => requestAnimationFrame(() => (d.style.opacity = "0"))); setTimeout(() => d.remove(), 900);
}, true));
const p = await c.newPage(), errors = [], frames = []; p.setDefaultTimeout(12000); p.on("pageerror", (e) => errors.push(e.message));
const cdp = await c.newCDPSession(p);
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => { const n = `${String(frames.length).padStart(5, "0")}.jpg`; writeFileSync(`${out}/${n}`, Buffer.from(data, "base64")); frames.push([n, metadata.timestamp]); cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {}); });
const wait = (ms) => p.waitForTimeout(ms), L = (s) => p.locator(s);
const tap = async (l, after = 900) => { await l.scrollIntoViewIfNeeded(); await l.click(); await wait(after); };
const type = async (l, s) => { await l.click(); await l.pressSequentially(s, { delay: 45 }); await wait(150); };
const scroll = async (sel, dy, ms = 900) => { await p.evaluate(([s, y, t]) => new Promise((ok) => { const e = document.querySelector(s), a = e.scrollTop, t0 = performance.now(); const f = (n) => { const k = Math.min(1, (n - t0) / t); e.scrollTop = a + y * (k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2); k < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }), [sel, dy, ms]); await wait(500); };

await p.goto(base, { waitUntil: "commit" }); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
await p.waitForSelector(".hello"); await wait(900);
await tap(L(".bottom-link a"), 500); const f = L(".field");
await type(f.nth(0), "Ana"); await type(f.nth(1), `ana${Date.now() % 1e4}@example.com`); await type(f.nth(2), "example-pass-1"); await type(f.nth(3), "Indonesia");
await tap(L(".agree input").nth(0), 250); await tap(L(".agree input").nth(1), 350); await tap(L("button.pill"), 0);
await p.waitForSelector(".restrictions"); await wait(900);
await tap(L(".rcard-main").nth(0), 1100); await tap(L(".sheet-actions .btn").nth(1), 500); await tap(L(".rcard-main").nth(4), 900); await tap(L(".pill.wide"), 0);
await p.waitForSelector(".home"); await wait(1300); await tap(L(".nav-r"), 900); await tap(L(".hcard").nth(0), 0);
await p.waitForSelector('[data-ready="true"]'); await wait(2600);
await tap(L(".zone-dot.best"), 1700); await tap(L(".why-btn"), 1900); await tap(L(".why-btn"), 500); await tap(L(".zone-sheet .row").first(), 1300);
await scroll(".detail", 420); await wait(900); await scroll(".detail", 460); await wait(700);
await tap(L(".panel .btn.wide").first(), 1900); await p.keyboard.press("Escape"); await wait(300);
await scroll(".detail", -2000, 700); await tap(L(".actions button").nth(1), 500); await tap(L(".actions button").nth(0), 0);
await p.waitForSelector(".nearby"); await wait(1600); await tap(L(".two-links .red"), 1300);
await tap(L(".bottom-nav a").nth(2), 1000); await scroll(".spots", 380); await wait(400);
await tap(L(".bottom-nav a").nth(0), 700); await tap(L(".hcard").nth(2), 900); await tap(L(".item-actions a").first(), 700);
await tap(L(".yn button").first(), 250); await tap(L(".dq button").first(), 250); await type(L(".box input"), "Lamb curry"); await tap(L(".stars button").nth(4), 700); await tap(L(".review .pill"), 1600);
await tap(L(".settings .lang-btn").last(), 700); await tap(L(".settings .lang li button").nth(2), 900); await tap(L(".bottom-nav a").nth(1), 0); await p.waitForSelector('[data-ready="true"]'); await wait(2600);
await cdp.send("Page.stopScreencast"); writeFileSync(`${out}/frames.json`, JSON.stringify(frames));
console.log(frames.length, "frames", (frames.at(-1)[1] - frames[0][1]).toFixed(1), "s", errors.length ? errors : "화면 오류 없음"); await b.close();
