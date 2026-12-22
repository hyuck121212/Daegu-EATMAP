import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// GitHub Pages(/Daegu-EATMAP/)와 로컬에서 같은 주소를 쓴다. 다른 경로에 올릴 때는 BASE_PATH로 바꾼다.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/Daegu-EATMAP/",
  plugins: [react()],
  server: { proxy: { "^/.*/api/": "http://localhost:4180" } }, // 개발할 때는 npm start로 켠 서버를 함께 쓴다
  preview: { proxy: {} }, // 서버 없이 배포한 상태를 그대로 확인한다
  build: { target: "es2022", chunkSizeWarningLimit: 1100, rollupOptions: { output: { manualChunks: { maplibre: ["maplibre-gl"] } } } },
  test: { include: ["tests/{unit,server}/**/*.test.ts"] },
});
