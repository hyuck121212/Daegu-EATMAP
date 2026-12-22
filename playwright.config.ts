import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
// 설치된 Edge를 쓴다. 없으면 E2E_CHANNEL=chrome, 또는 E2E_CHANNEL= (npx playwright install chromium) 으로 바꾼다.
const channel = process.env.E2E_CHANNEL ?? (process.platform === "win32" ? "msedge" : "");
const STATIC = "http://localhost:4173/Daegu-EATMAP/", SERVER = "http://localhost:4181/Daegu-EATMAP/";
export default defineConfig({
  testDir: "tests/e2e", timeout: 45000, fullyParallel: true, workers: 2, reporter: [["list"]], retries: 0,
  use: { ...devices["Pixel 7"], locale: "en-US", ...(channel ? { channel } : {}), serviceWorkers: "block", screenshot: "only-on-failure" },
  projects: [
    { name: "device", testMatch: "app.spec.ts", use: { baseURL: STATIC } }, // 서버 없이 배포한 상태
    { name: "server", testMatch: "server.spec.ts", use: { baseURL: SERVER } }, // 서버와 DB를 켠 상태
  ],
  webServer: [
    { command: "npm run preview", url: STATIC, reuseExistingServer: true },
    // 실제 회원 DB를 건드리지 않도록 실행할 때마다 임시 DB를 새로 만든다.
    { command: "npm start", url: SERVER, reuseExistingServer: false, env: { PORT: "4181", APP_DB: join(tmpdir(), `eatmap-e2e-${Date.now()}.sqlite`), SIGNUP_MAX: "1000", LOGIN_MAX: "50" } },
  ],
});
