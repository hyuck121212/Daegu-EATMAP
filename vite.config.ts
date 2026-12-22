import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// GitHub Pages(/Daegu-EATMAP/)와 로컬에서 같은 주소를 쓴다. 다른 경로에 올릴 때는 BASE_PATH로 바꾼다.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/Daegu-EATMAP/",
  plugins: [react()],
  build: { target: "es2022", chunkSizeWarningLimit: 1100, rollupOptions: { output: { manualChunks: { maplibre: ["maplibre-gl"] } } } },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
