import { expect, test, type Browser, type Page } from "@playwright/test";
const KEY = "daegu-eatmap.v1", PW = "correct-horse-1";
let n = 0;
const mail = () => `t${Date.now()}-${process.pid}-${n++}@example.com`;
const errors = new WeakMap<Page, string[]>();
const watch = (page: Page) => { const e: string[] = []; errors.set(page, e); page.on("pageerror", (x) => e.push(x.message)); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) e.push(m.text()); }); };
test.beforeEach(({ page }) => watch(page));
test.afterEach(({ page }) => expect(errors.get(page), "화면·CSP 오류 없음").toEqual([]));

/** 새 기기처럼 기록이 없는 브라우저를 연다. 외부 지도 서버 대신 자체 지도를 쓴다. */
async function device(browser: Browser, state: object = {}) {
  const c = await browser.newContext(); await c.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify({ lang: "en", offlineMap: true, ...state })] as const);
  const p = await c.newPage(); watch(p); return p;
}
async function signUp(page: Page, email: string, o: { diet?: boolean; name?: string } = {}) {
  await page.goto("#/signup"); await page.getByLabel("Name", { exact: true }).fill(o.name ?? "Ana"); await page.getByLabel("Email Address").fill(email); await page.getByLabel(/^Password/).fill(PW);
  await page.locator(".agree input").first().check(); if (o.diet) await page.locator(".agree input").nth(1).check(); await page.getByRole("button", { name: "SIGN UP" }).click(); await expect(page.locator(".restrictions, .home")).toBeVisible();
}
async function signIn(page: Page, email: string, pw = PW) { await page.goto("#/welcome"); await page.getByLabel("Email Address").fill(email); await page.getByLabel("Password").fill(pw); await page.getByRole("button", { name: "SIGN IN" }).click(); }
const pickHalal = async (page: Page) => { await page.locator(".rcard-main").first().click(); await page.getByRole("button", { name: "Apply" }).click(); await page.getByRole("button", { name: "Done" }).click(); await expect(page.locator(".home, .mapscreen, .map-wrap").first()).toBeVisible(); };
const synced = (page: Page) => expect.poll(() => page.evaluate(async (k) => { const s = JSON.parse(localStorage.getItem(k)!), r = await fetch("api/me"); if (!r.ok) return "no"; const m = await r.json(), ids = (l: any[]) => l.map((x) => x.id ?? x.rid).sort().join(); return ["saved", "visited", "reviews"].every((x) => ids(s[x]) === ids(m[x])); }, KEY), { timeout: 10000 }).toBe(true);
const state = (page: Page) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)!); } catch { return { visited: [] }; } }, KEY);
/** 목록에서 i번째 식당을 열고 이름을 돌려준다. */
const openShop = async (page: Page, i = 0) => { await page.goto("#/spots"); await page.locator(".row").nth(i).click(); return (await page.locator(".detail h1").textContent())!; };

test("가입한 뒤 저장·방문·후기를 남기고, 다른 기기에서 로그인해도 그대로 보인다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await a.goto(""); await expect(a.locator(".hello")).toBeVisible(); await a.getByRole("link", { name: "Sign Up" }).click();
  await signUp(a, email, { diet: true }); await pickHalal(a);
  const name = await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click(); await a.getByRole("button", { name: "Save Restaurant" }).click(); await a.getByRole("button", { name: /No thanks/ }).click();
  await a.getByRole("link", { name: "Write review" }).click(); await a.getByLabel("What did you eat?").fill("Curry"); await a.getByRole("radio", { name: "4 stars" }).click(); await a.getByRole("button", { name: "Submit" }).click();
  await expect(a.locator("[data-sync=idle]")).toBeVisible(); await expect(a.getByText(email)).toBeVisible(); await synced(a);
  const b = await device(browser); await signIn(b, email); await expect(b.locator(".home")).toBeVisible(); expect((await state(b)).prefs.halal).toBe(true);
  await b.goto("#/saved"); await expect(b.locator(".item")).toContainText(name); await b.goto("#/mypage"); await expect(b.locator(".review-row")).toContainText("Curry"); await expect(b.locator(".profile")).toContainText("Ana");
  // 두 번째 기기에서 지우면 첫 번째 기기에서도 사라진다
  await b.goto("#/saved"); await b.getByRole("button", { name: /Remove/ }).click(); await b.locator("dialog").getByRole("button", { name: "Remove" }).click(); await expect(b.getByText("Nothing saved yet")).toBeVisible(); await synced(b);
  await a.reload(); await a.goto("#/saved"); await expect(a.getByText("Nothing saved yet")).toBeVisible();
});

test("비회원으로 남긴 기록은 가입할 때 계정으로 옮겨진다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await a.goto(""); await a.getByRole("button", { name: "Continue without an account" }).click(); await pickHalal(a); const name = await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click();
  await signUp(a, email); await synced(a); const b = await device(browser); await signIn(b, email); await expect(b.locator(".restrictions")).toBeVisible(); // 식단은 동의하지 않아 넘어가지 않는다
  await pickHalal(b); await b.goto("#/visited"); await expect(b.locator(".item")).toContainText(name);
  expect(await b.evaluate(async () => (await (await fetch("api/me")).json()).prefs)).toBeNull();
});

test("서버가 끊겨도 계속 쓰고, 다시 연결되면 저장된다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await signUp(a, email); await pickHalal(a); await a.route("**/api/**", (r) => r.abort());
  const name = await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click(); await a.goto("#/mypage"); await expect(a.locator("[data-sync=offline]")).toBeVisible();
  await a.getByRole("button", { name: "Sign out" }).click(); await expect(a.getByRole("alert")).toContainText("Can't reach the server"); await a.goto("#/visited"); await expect(a.locator(".item")).toContainText(name);
  await a.unroute("**/api/**"); await a.evaluate(() => window.dispatchEvent(new Event("online"))); await a.goto("#/mypage"); await expect(a.locator("[data-sync=idle]")).toBeVisible(); await synced(a);
});

test("끊긴 채로 앱을 새로 열어도 기록이 남고, 다음 접속 때 저장된다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await signUp(a, email); await pickHalal(a); await synced(a); await a.route("**/api/**", (r) => r.abort()); await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click(); await a.waitForTimeout(500);
  await a.reload(); await a.goto("#/visited"); await expect(a.locator(".item")).toHaveCount(1); await a.unroute("**/api/**"); await a.reload(); await expect(a.locator(".item")).toHaveCount(1); await synced(a);
});

test("서버가 꺼진 채 연 앱도 서버가 돌아오면 스스로 다시 연결된다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await signUp(a, email); await pickHalal(a); await synced(a); await a.route("**/api/**", (r) => r.abort()); await a.reload(); await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click();
  await a.goto("#/mypage"); await expect(a.locator(".mypage")).toBeVisible(); await expect(a.getByText(email)).toHaveCount(0); await a.unroute("**/api/**"); await a.evaluate(() => window.dispatchEvent(new Event("online"))); await expect(a.getByText(email)).toBeVisible(); await synced(a);
});

test("기기 기록이 손상되거나 로그인이 풀린 채 지워도 서버 기록은 남는다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await signUp(a, email); await pickHalal(a); const name = await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click(); await synced(a);
  await a.evaluate((k) => localStorage.setItem(k, "{broken"), KEY); await a.reload(); await expect.poll(async () => (await state(a)).visited.length).toBe(1); await expect.poll(() => synced(a).then(() => true, () => false)).toBe(true);
  await a.goto("#/restrictions"); await pickHalal(a); await synced(a); await a.context().clearCookies(); await a.goto("?x#/mypage"); await expect(a.getByText("Sign in to see your records")).toBeVisible(); await a.getByRole("button", { name: "Delete all my data" }).click(); await a.locator("dialog").getByRole("button", { name: "Remove" }).click();
  await signIn(a, email); await expect(a.locator(".restrictions")).toBeVisible(); await a.getByRole("button", { name: "Done" }).click(); await a.goto("#/visited"); await expect(a.locator(".item")).toContainText(name);
});

test("로그인한 채 모든 기록을 지우면 서버 기록도 지워지고 로그인은 유지된다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await signUp(a, email, { diet: true }); await pickHalal(a); await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click(); await synced(a);
  await a.goto("#/mypage"); await a.getByRole("button", { name: "Delete all my data" }).click(); await a.locator("dialog").getByRole("button", { name: "Remove" }).click();
  await expect.poll(() => a.evaluate(async () => { const m = await (await fetch("api/me")).json(); return m.visited.length + m.saved.length + (m.prefs?.halal ? 1 : 0); })).toBe(0); await expect(a.getByText(email)).toBeVisible();
});

test("같은 브라우저의 두 탭에서 써도 기록이 섞이거나 사라지지 않는다", async ({ browser, page: _ }) => {
  const a = await device(browser), email = mail(); await signUp(a, email); await pickHalal(a); const b = await a.context().newPage(); watch(b); await b.goto("#/spots");
  await openShop(a, 0); await openShop(b, 1); await a.getByRole("button", { name: "Mark as Visited" }).click(); await b.getByRole("button", { name: "Mark as Visited" }).click(); await expect.poll(async () => (await state(a)).visited.length).toBe(2); await synced(a);
  await a.goto("#/mypage"); await a.getByRole("button", { name: "Sign out" }).click(); await expect(a.locator(".hello")).toBeVisible(); await b.waitForTimeout(600); expect((await state(b)).visited).toEqual([]); await b.reload(); await b.goto("#/visited"); await expect(b.locator(".item")).toHaveCount(0);
});

test("로그아웃하면 이 기기의 기록이 지워지고 다음 사람에게 보이지 않는다", async ({ browser, page: _ }) => {
  const a = await device(browser), e1 = mail(), e2 = mail(); await signUp(a, e1, { diet: true }); await pickHalal(a); await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click(); await synced(a);
  await a.goto("#/mypage"); await a.getByRole("button", { name: "Sign out" }).click(); await expect(a.locator(".hello")).toBeVisible(); expect(await state(a)).toMatchObject({ visited: [], profile: null, prefs: { halal: false } });
  await signUp(a, e2); await expect(a.locator(".restrictions")).toBeVisible(); expect((await state(a)).visited).toEqual([]);
  await a.getByRole("button", { name: "Done" }).click(); await expect(a.locator(".home")).toBeVisible(); await a.goto("#/mypage"); await a.getByRole("button", { name: "Sign out" }).click(); await expect(a.locator(".hello")).toBeVisible();
  await signIn(a, e1); await expect(a.locator(".home")).toBeVisible(); await a.goto("#/visited"); await expect(a.locator(".item")).toHaveCount(1);
});

test("입력 오류를 알기 쉽게 알려준다", async ({ page }) => {
  const email = mail(); await page.goto("#/signup"); const go = page.getByRole("button", { name: "SIGN UP" }), alert = page.getByRole("alert");
  await go.click(); await expect(alert).toContainText("email"); await page.getByLabel("Email Address").fill(email); await go.click(); await expect(alert).toContainText("8 characters"); await page.getByLabel(/^Password/).fill(PW); await go.click(); await expect(alert).toContainText("name");
  await page.getByLabel("Name", { exact: true }).fill("Ana"); await go.click(); await expect(alert).toContainText("agree"); await page.locator(".agree input").first().check(); await go.click(); await expect(page.locator(".restrictions")).toBeVisible();
  await page.context().clearCookies(); await page.evaluate(() => localStorage.clear()); await page.goto("?2#/signup"); await expect(page.locator(".create")).toBeVisible(); await page.getByLabel("Name", { exact: true }).fill("B"); await page.getByLabel("Email Address").fill(email.toUpperCase()); await page.getByLabel(/^Password/).fill(PW); await page.locator(".agree input").first().check(); await go.click(); await expect(alert).toContainText("already has an account");
  await signIn(page, email, "wrong-password"); await expect(alert).toContainText("Wrong email or password");
});

test("공개한 후기만 다른 여행자에게 보인다", async ({ browser, page: _ }) => {
  const a = await device(browser); await signUp(a, mail(), { name: "Budi" }); await pickHalal(a); const names: string[] = [];
  for (const [i, text] of [[0, "Shared note"], [1, "Private note"]] as const) { names.push(await openShop(a, i)); await a.getByRole("button", { name: "Mark as Visited" }).click(); await a.getByRole("link", { name: "Write review" }).click(); await a.getByLabel("Additional comments").fill(text); await a.getByRole("radio", { name: "5 stars" }).click(); if (!i) await a.locator(".agree input").check(); await a.getByRole("button", { name: "Submit" }).click(); await expect(a.locator(".mypage")).toBeVisible(); }
  await synced(a); const b = await device(browser, { onboarded: true, prefs: { halal: true } }); await b.goto("#/spots");
  for (const [i, name] of names.entries()) { await b.goto("#/spots"); await b.locator(".row", { hasText: name }).first().click(); await expect(b.locator(".detail h1")).toHaveText(name); if (!i) { await expect(b.locator(".traveler")).toContainText("Shared note"); await expect(b.locator(".traveler")).toContainText("Budi"); } else await expect(b.locator(".traveler")).toBeVisible().then(() => expect(b.locator(".traveler")).not.toContainText("Private note")); }
});

test("비밀번호 변경, 식단 저장 끄기, 탈퇴", async ({ browser, page: _ }) => {
  const a = await device(browser), b = await device(browser), email = mail(); await signUp(a, email, { diet: true }); await pickHalal(a); await signIn(b, email); await expect(b.locator(".home")).toBeVisible(); await a.goto("#/mypage");
  await a.getByRole("button", { name: "Change password" }).click(); await a.getByLabel("Current password").fill("wrong-one"); await a.getByLabel(/^New password/).fill("new-password-9"); await a.locator("dialog").getByRole("button", { name: "Save" }).click(); await expect(a.locator("dialog").getByRole("alert")).toContainText("current password is wrong");
  await a.getByLabel("Current password").fill(PW); await a.locator("dialog").getByRole("button", { name: "Save" }).click(); await expect(a.getByText("Password changed")).toBeVisible();
  await b.reload(); await b.goto("#/mypage"); await expect(b.getByText("Sign in to see your records")).toBeVisible();
  const prefs = () => a.evaluate(async () => (await (await fetch("api/me")).json()).prefs?.halal ?? null); expect(await prefs()).toBe(true); await a.locator(".set", { hasText: "Store my food restrictions" }).locator("input").click(); await expect.poll(prefs).toBeNull(); expect((await state(a)).prefs.halal).toBe(true);
  await a.getByRole("button", { name: "Delete account" }).click(); await a.getByLabel("Current password").fill("new-password-9"); await a.locator("dialog").getByRole("button", { name: "Delete account" }).click(); await expect(a.locator(".hello")).toBeVisible(); await signIn(a, email, "new-password-9"); await expect(a.getByRole("alert")).toContainText("Wrong email");
});

test("전체 상호 검색은 서버 DB에서 찾고, 서버가 끊기면 앱 데이터로 찾는다", async ({ browser, page: _ }) => {
  const a = await device(browser, { onboarded: true }); await a.goto("#/spots"); await a.getByLabel("Search name, menu or area").fill("스타벅스"); await expect(a.locator(".row.plain").first()).toContainText("스타벅스"); await a.getByLabel("Search name, menu or area").fill("맥도날드"); await expect(a.locator(".row.plain .chain").first()).toHaveAttribute("href", /mcdonalds\.co\.kr/);
  await a.route("**/api/**", (r) => r.abort()); await a.getByLabel("Search name, menu or area").fill("이디야"); await a.getByRole("button", { name: /Search every restaurant/ }).click(); await expect(a.locator(".row.plain").first()).toContainText("이디야");
});

for (const [w, h] of [[320, 568], [390, 844]] as const) test(`8개 언어에서 화면이 넘치지 않는다 (${w}×${h})`, async ({ browser, page: _ }) => {
  test.setTimeout(120000);
  const a = await device(browser); await a.setViewportSize({ width: w, height: h }); const bad: string[] = [];
  const check = async (tag: string) => { await a.waitForTimeout(120); bad.push(...(await a.evaluate(() => { const f = document.querySelector(".phone")!.getBoundingClientRect(); return [...document.querySelectorAll<HTMLElement>(".phone button, .phone a, .phone h1, .phone h2, .phone p, .phone label, .phone .chip")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest(".cat-scroll, .maplibregl-map, .lang ul") && (r.right > f.right + 1 || r.left < f.left - 1 || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline" && getComputedStyle(e).overflow !== "hidden" || (e.matches("button, .btn, .pill") && r.height < 30)); }).map((e) => `${e.tagName}.${e.className} ${e.textContent?.slice(0, 30)}`); })).map((x) => `${tag}: ${x}`)); };
  const lang = async (l: string, s: string) => { await a.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)!), lang: l })), [KEY, l] as const); await a.goto(`?${l}${s}${w}#/${s}`); await expect(a.locator(".screen:not(.splash)")).toBeVisible(); };
  await a.goto(""); await expect(a.locator(".hello")).toBeVisible(); const L = ["en", "id", "ko", "zh", "ja", "vi", "th", "es"];
  for (const l of L) for (const s of ["welcome", "signup"]) { await lang(l, s); await check(`${l}/${s}`); }
  await lang("en", "signup"); await signUp(a, mail(), { diet: true }); await pickHalal(a); await openShop(a); await a.getByRole("button", { name: "Mark as Visited" }).click(); const shop = a.url().split("#/")[1];
  for (const l of L) { await lang(l, "home"); await check(`${l}/home`); for (const s of ["restrictions", "map", "spots", "mypage", "about", "visited", shop, shop.replace(/^r/, "review")]) { await a.evaluate((x) => { location.hash = `/${x}`; }, s); await check(`${l}/${s}`); } await expect(a.locator("html")).toHaveAttribute("lang", l); }
  expect(bad).toEqual([]);
});
