import { expect, test, type Page } from "@playwright/test";
const KEY = "daegu-eatmap.v1";
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => { const e: string[] = []; errors.set(page, e); page.on("pageerror", (x) => e.push(x.message)); });
test.afterEach(({ page }) => expect(errors.get(page), "화면 오류 없음").toEqual([]));

/** 온보딩을 마친 상태에서 시작한다. 외부 지도 서버에 부담을 주지 않도록 자체 지도를 쓴다. */
async function open(page: Page, hash: string, state: object = {}) {
  await page.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify({ lang: "en", onboarded: true, offlineMap: true, ...state })] as const);
  await page.goto(`#/${hash}`); await expect(page.locator(".splash")).toHaveCount(0);
}
const state = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);
const mapReady = (page: Page) => expect(page.locator('.map-canvas[data-ready="true"]')).toBeVisible({ timeout: 20000 });
const HALAL = { prefs: { halal: true } };

test("처음 온 사용자: 언어 → 제약 → 홈 → 지도 → 구역 → 상세 → 저장 → 주변 → 방문 → 후기 → 마이페이지", async ({ page }) => {
  await page.route("**/tiles.openfreemap.org/**", (r) => r.abort());
  await page.goto("");
  await page.getByRole("button", { name: "Language" }).click(); await page.getByRole("option", { name: "한국어" }).click(); await expect(page.locator(".hello")).toContainText("환영합니다");
  await page.getByRole("button", { name: "언어" }).click(); await page.getByRole("option", { name: "English" }).click();
  await page.getByLabel("Nickname (optional)").fill("Test"); await page.getByRole("button", { name: "START" }).click();
  await page.getByRole("button", { name: "Islamic (halal)", exact: true }).click(); await page.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("button", { name: "Low Spice Tolerance", exact: true }).click(); await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Selection Completed")).toBeVisible(); await expect(page.locator(".home")).toBeVisible();
  await page.locator(".hcard", { hasText: "Map" }).click(); await mapReady(page); await expect(page.getByText("Simple map in use")).toBeVisible();
  await expect(page.locator(".zone-dot.best")).toHaveCount(1); await page.locator(".zone-dot.best").click();
  const n = Number(await page.locator(".zone-dot.best").textContent()); await expect(page.locator(".zone-sheet .row")).toHaveCount(n);
  await page.getByRole("button", { name: /Why this zone/ }).click(); await expect(page.locator(".why .bar")).toHaveCount(5);
  await page.locator(".zone-sheet .row").first().click(); const name = (await page.locator(".detail h1").textContent())!;
  const [pic, title] = [(await page.locator(".hero .fe").boundingBox())!, (await page.locator(".detail h1").boundingBox())!]; expect(pic.y + pic.height, "분류 그림이 식당 이름을 가리지 않는다").toBeLessThan(title.y);
  await expect(page.locator(".check", { hasText: "Halal" }).locator(".ev a").first()).toHaveAttribute("href", /^http/);
  await page.getByRole("button", { name: "Show to staff" }).click(); await expect(page.locator(".staff")).toContainText("할랄"); await page.keyboard.press("Escape"); await expect(page.locator(".staff")).toHaveCount(0);
  await page.getByRole("button", { name: "Mark as Visited" }).click(); await page.getByRole("button", { name: "Save Restaurant" }).click();
  await expect(page.getByText("Restaurant Saved")).toBeVisible(); await expect(page.getByRole("heading", { name: "Places Nearby" })).toBeVisible(); await expect(page.locator(".photo-card")).toHaveCount(2);
  await page.getByRole("button", { name: /No thanks/ }).click(); await expect(page.locator(".detail h1")).toHaveText(name);
  await page.getByRole("link", { name: "Write review" }).click(); await page.getByRole("button", { name: "Submit" }).click(); await expect(page.getByRole("alert")).toContainText("star");
  await page.getByRole("button", { name: "Yes" }).click(); await page.getByLabel("What did you eat?").fill("Curry"); await page.getByRole("radio", { name: "4 stars" }).click(); await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.locator(".review-row")).toContainText("Curry");
  await page.reload(); await expect(page.locator(".review-row")).toContainText("Curry"); await expect(page.locator(".profile")).toContainText("Test");
  const s = await state(page); expect([s.saved.length, s.visited.length, s.reviews.length]).toEqual([1, 1, 1]); expect(JSON.stringify(s)).not.toMatch(/password|email|phone/i);
  await page.goto("#/saved"); await page.getByRole("button", { name: /Remove/ }).click(); await page.locator("dialog").getByRole("button", { name: "Remove" }).click(); await expect(page.getByText("Nothing saved yet")).toBeVisible();
});

test("조건을 바꾸면 지도가 바로 바뀐다", async ({ page }) => {
  await open(page, "map", HALAL); await mapReady(page); const a = await page.locator(".zone-dot.best").getAttribute("aria-label");
  await page.getByRole("link", { name: "Edit Restrictions" }).click(); await page.locator(".rcard-main").first().click();
  await page.getByRole("button", { name: "Others", exact: true }).click(); await page.getByLabel("No pork").check(); await page.getByRole("button", { name: "Apply" }).click(); await page.getByRole("button", { name: "Done" }).click();
  await mapReady(page); await expect(page.locator(".zone-dot.best")).toBeVisible(); expect(await page.locator(".zone-dot.best").getAttribute("aria-label")).not.toBe(a);
});

test("조건 충족 0곳: 조건을 낮추지 않고 빈 결과와 확인 필요 목록을 준다", async ({ page }) => {
  await open(page, "map", { prefs: { allergens: ["peanut"] } }); await expect(page.getByText("No places match all your choices")).toBeVisible(); await expect(page.locator(".zone-dot")).toHaveCount(0);
  await page.getByRole("button", { name: /See ask-first/ }).click(); await mapReady(page); await expect(page.locator(".zone-dot.ask").first()).toBeVisible(); await expect(page.locator(".zone-dot.best")).toHaveCount(0);
  expect((await state(page)).prefs.allergens).toEqual(["peanut"]);
});

test("범위 밖 구역은 사용자가 직접 넓힌다", async ({ page }) => {
  await open(page, "map", { prefs: { halal: true, halalLevel: "self" }, radius: 1000 }); await expect(page.getByText("More zones beyond")).toBeVisible();
  await page.getByRole("button", { name: "See all Daegu" }).click(); await expect(page.locator(".zone-dot.best")).toBeVisible({ timeout: 20000 });
});

test("온라인 지도가 끊기면 자체 지도로 바뀐다", async ({ page }) => {
  await page.route("**/tiles.openfreemap.org/**", (r) => (r.request().url().includes("styles/") ? r.continue() : r.abort()));
  await open(page, "map", { offlineMap: false }); await expect(page.getByText("Simple map in use")).toBeVisible({ timeout: 25000 }); await expect(page.locator(".zone-dot.best")).toBeVisible(); await expect(page.locator(".maplibregl-ctrl-attrib")).toContainText("OpenStreetMap");
});
test("간이 지도를 고르면 외부 서버에 요청하지 않는다", async ({ page }) => {
  const ext: string[] = []; page.on("request", (r) => { if (!r.url().startsWith("http://localhost") && !/^(blob|data):/.test(r.url())) ext.push(r.url()); });
  await open(page, "map", HALAL); await mapReady(page); await page.locator(".zone-dot.best").click(); await page.locator(".zone-sheet .row").first().click(); await expect(page.locator(".detail")).toBeVisible(); expect(ext).toEqual([]);
});
test("WebGL을 쓸 수 없으면 목록으로 보여준다", async ({ page }) => {
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; (HTMLCanvasElement.prototype as any).getContext = function (t: string, ...a: any[]) { return /webgl/.test(t) ? null : (g as any).call(this, t, ...a); }; });
  await open(page, "map", HALAL); await expect(page.getByText("The map can't be shown")).toBeVisible({ timeout: 20000 }); await page.locator(".zone-list button").first().click(); await expect(page.locator(".zone-sheet .row").first()).toBeVisible();
});

test("위치 거부: 기본 출발점을 유지한다", async ({ page }) => { await open(page, "map", HALAL); await page.getByRole("button", { name: "My location" }).click(); await expect(page.getByRole("alert")).toContainText("Location is off", { timeout: 12000 }); expect((await state(page)).start?.id ?? "dongseongno").toBe("dongseongno"); });
test("위치 허용: 대구 안이면 출발점이 바뀌고, 밖이면 동성로로 둔다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]); await context.setGeolocation({ latitude: 35.8925, longitude: 128.6092 }); await open(page, "map", HALAL);
  await page.getByRole("button", { name: "My location" }).click(); await expect(page.locator(".sel select").first()).toHaveValue("me");
  await context.setGeolocation({ latitude: 37.56, longitude: 126.97 }); await page.waitForTimeout(100); await page.evaluate(() => { const g = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation); navigator.geolocation.getCurrentPosition = (a, b) => g(a, b, { maximumAge: 0 }); });
  await page.getByRole("button", { name: "My location" }).click(); await expect(page.getByRole("alert")).toContainText("outside Daegu"); await expect(page.locator(".sel select").first()).toHaveValue("dongseongno");
});

test("데이터 오류: 안내를 보여주고 다시 시도할 수 있다", async ({ page }) => {
  let fail = true; await page.route("**/data/restaurants.json", (r) => (fail ? r.fulfill({ status: 500 }) : r.continue()));
  await open(page, "home"); await expect(page.getByText("Could not load the data")).toBeVisible(); fail = false; await page.getByRole("button", { name: "Try again" }).click(); await expect(page.locator(".home")).toBeVisible();
});
test("장소: 음식점·관광지 구분, 검색, 전체 상호 검색", async ({ page }) => {
  await open(page, "spots"); await expect(page.locator(".row").first()).toBeVisible(); await page.getByLabel("Search name, menu or area").fill("bibimbap"); await expect(page.locator(".row").first()).toBeVisible();
  await page.getByLabel("Search name, menu or area").fill("스타벅스"); await page.getByRole("button", { name: /Search every restaurant/ }).click(); await expect(page.locator(".row.plain").first()).toContainText("스타벅스"); await expect(page.locator(".row.plain").first()).toContainText("No info");
  await page.getByRole("tab", { name: "Attractions" }).click(); await page.getByLabel("Search name, menu or area").fill("Suseongmot"); await page.locator(".row").first().click(); await expect(page.locator(".detail h1")).toContainText("Suseongmot"); await expect(page.getByText("Matching restaurants nearby")).toBeVisible();
});
test("뒤로 가기와 새로고침, 없는 주소", async ({ page }) => {
  await open(page, "spots"); await page.locator(".row").first().click(); const h = await page.locator(".detail h1").textContent(); await page.reload(); await expect(page.locator(".detail h1")).toHaveText(h!); await page.goBack(); await expect(page.locator(".spots")).toBeVisible();
  await page.goto("#/r/none"); await expect(page.getByText("couldn't find")).toBeVisible(); await page.goto("#/nowhere"); await expect(page.getByText("couldn't find")).toBeVisible();
});
test("메뉴명은 고른 언어로 나온다", async ({ page }) => {
  for (const [lang, re] of [["ja", /[ぁ-んァ-ヶ]/], ["zh", /[\u4e00-\u9fff]/]] as const) { await open(page, "spots"); await page.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)!), lang: l })), [KEY, lang] as const); await page.goto(`?${lang}#/spots`); await page.getByRole("searchbox").fill("비빔밥"); await page.locator(".row").first().click(); await expect(page.locator(".menu-row b").filter({ hasText: re }).first()).toBeVisible(); }
});
test("기록을 모두 삭제하면 처음 상태로 돌아간다", async ({ page }) => { await open(page, "mypage", { ...HALAL, recent: [] }); await page.getByRole("button", { name: "Delete all my data" }).click(); await page.locator("dialog").getByRole("button", { name: "Remove" }).click(); await expect(page.locator(".hello")).toBeVisible(); });

for (const [w, h] of [[320, 568], [390, 844], [1280, 900]] as const) test(`가로 넘침과 작은 버튼이 없다 (${w}×${h})`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await open(page, "home", { ...HALAL, prefs: { halal: true, lowSpice: true } });
  for (const lang of ["en", "ko"]) for (const s of ["home", "restrictions", "map", "spots", "mypage", "about", "saved"]) {
    await page.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)!), lang: l })), [KEY, lang] as const); await page.goto(`?${lang}${s}#/${s}`); await expect(page.locator(".screen:not(.splash)")).toBeVisible(); await page.waitForTimeout(150);
    const bad = await page.evaluate(() => { const f = document.querySelector(".phone")!.getBoundingClientRect(); return [...document.querySelectorAll<HTMLElement>(".phone button, .phone a, .phone h1, .phone h2, .phone p")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest(".cat-scroll, .maplibregl-map") && (r.right > f.right + 1 || r.left < f.left - 1 || (e.matches("button, .btn, .pill") && r.height < 32)); }).map((e) => `${e.tagName}.${e.className} ${e.textContent?.slice(0, 20)}`); });
    expect(bad, `${lang}/${s}`).toEqual([]);
  }
});
test("PC에서도 화면마다 앱 틀의 너비가 같다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 }); await open(page, "home", HALAL); const w: number[] = [];
  for (const s of ["home", "map", "spots", "saved", "mypage", "restrictions"]) { await page.goto(`#/${s}`); await expect(page.locator(".screen")).toBeVisible(); w.push((await page.locator(".phone").boundingBox())!.width); }
  expect(new Set(w)).toEqual(new Set([440]));
});
test("키보드만으로 제약을 고르고, 모든 버튼에 이름이 있다", async ({ page }) => {
  await open(page, "restrictions"); await page.locator(".rcard-main").first().focus(); await page.keyboard.press("Enter"); await expect(page.locator("dialog")).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.locator("dialog")).toHaveCount(0); await expect(page.locator(".rcard-main").first()).toHaveAttribute("aria-pressed", "true");
  for (const s of ["home", "map", "spots", "mypage"]) { await page.goto(`#/${s}`); await page.waitForTimeout(300); expect(await page.evaluate(() => [...document.querySelectorAll("button, a")].filter((b) => !(b.textContent?.trim() || b.getAttribute("aria-label") || b.querySelector("img[alt]:not([alt=''])"))).map((b) => b.outerHTML.slice(0, 80)))).toEqual([]); }
});
