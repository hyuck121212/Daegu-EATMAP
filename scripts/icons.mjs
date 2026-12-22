// public/icons/icon.svg → PNG 아이콘. 아이콘을 바꿨을 때만 실행한다: node scripts/icons.mjs
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const svg = readFileSync("public/icons/icon.svg", "utf8");
const b = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });
for (const s of [192, 512]) { const p = await b.newPage({ viewport: { width: s, height: s } }); await p.setContent(`<style>*{margin:0}svg{width:${s}px;height:${s}px;display:block}body{background:#f3d5a0}</style>${svg}`); await p.screenshot({ path: `public/icons/icon-${s}.png` }); }
await b.close();
