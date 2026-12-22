import { defineConfig, devices } from "@playwright/test";
// 설치된 Edge를 쓴다. 없으면 E2E_CHANNEL=chrome, 또는 E2E_CHANNEL= (npx playwright install chromium) 으로 바꾼다.
const channel = process.env.E2E_CHANNEL ?? (process.platform === "win32" ? "msedge" : "");
export default defineConfig({
  testDir: "tests/e2e", timeout: 45000, fullyParallel: true, workers: 2, reporter: [["list"]], retries: 0,
  use: { baseURL: "http://localhost:4173/Daegu-EATMAP/", ...devices["Pixel 7"], locale: "en-US", ...(channel ? { channel } : {}), serviceWorkers: "block", screenshot: "only-on-failure" },
  webServer: { command: "npm run preview", url: "http://localhost:4173/Daegu-EATMAP/", reuseExistingServer: true },
});
