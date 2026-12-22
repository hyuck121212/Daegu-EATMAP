import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["tests/experiment/**/*.exp.ts"], testTimeout: 60000 } });
