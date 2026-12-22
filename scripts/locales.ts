/**
 * 언어 파일 검사. 사용: npx tsx scripts/locales.ts [--source 파일]
 * --source를 주면 번역할 원문(한국어, 영어)을 JSON으로 저장한다.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const src = readFileSync("src/lib/i18n.ts", "utf8");
// import.meta.glob은 Vite에서만 동작하므로 원문 부분만 떼어 읽는다.
const grab = (a: string, b: string) => { const i = src.indexOf(a) + a.length; return src.slice(i, src.indexOf(b, i)); };
const run = (s: string) => new Function(`return ({${s}})`)() as Record<string, [string, string]>;
const source = { t: run(grab("const D = {", "} satisfies")), label: run(grab("const LABEL: Record<string, [string, string]> = {", "\n};")), note: run(grab("const NOTES: Record<string, [string, string]> = {", "\n};")) };
const at = process.argv.indexOf("--source");
if (at > 0) { writeFileSync(process.argv[at + 1], JSON.stringify(source, null, 1)); console.log(Object.entries(source).map(([k, v]) => `${k} ${Object.keys(v).length}`).join(", ")); process.exit(0); }
/** 영어 원문이 비어 있어도 되는 문구 */
const EMPTY_OK = new Set(["places", "welcome2", "descKo"]);
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
let bad = 0;
for (const l of ["id", "ja", "zh", "vi", "th", "es"]) {
  const f = `src/lib/locales/${l}.json`, err: string[] = [];
  if (!existsSync(f)) { console.log(`${l}: 파일 없음`); bad++; continue; }
  const p = JSON.parse(readFileSync(f, "utf8"));
  for (const part of ["t", "label", "note"] as const) {
    for (const [k, [, en]] of Object.entries(source[part])) { const v = p[part]?.[k]; if (typeof v !== "string" || (!v.trim() && en.trim() && !EMPTY_OK.has(k))) err.push(`${part}.${k} 없음`); else { if (holes(v) !== holes(en)) err.push(`${part}.${k} 자리표시 다름`); if (/[가-힣]/.test(v)) err.push(`${part}.${k} 한글 포함`); } }
    for (const k of Object.keys(p[part] ?? {})) if (!source[part][k]) err.push(`${part}.${k} 쓰지 않는 항목`);
  }
  if (!p.t?.aiTranslated) err.push("t.aiTranslated 없음");
  console.log(`${l}: ${err.length ? err.slice(0, 15).join(" / ") : "이상 없음"}`); bad += err.length;
}
process.exit(bad ? 1 : 0);
