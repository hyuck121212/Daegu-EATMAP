/**
 * 비교 실험. `npm run experiment` → docs/EXPERIMENT.md 를 다시 만든다.
 * A는 가상 데이터, B·C는 실데이터이며 표에 구분해 적는다. 방문 만족도나 정확도를 재는 실험이 아니다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { evaluate } from "../../src/lib/diet";
import { haversine, START_POINTS, type LatLng } from "../../src/lib/geo";
import { DEFAULT_RADIUS as R } from "../../src/lib/store";
import { DEFAULT_CONFIG as LOG, PROPOSAL_CONFIG as LINEAR, recommend, type ScoreConfig } from "../../src/lib/score";
import { NO_PREFS, type Dataset, type Prefs, type Restaurant } from "../../src/lib/types";
import { city, ORIGIN, prefs } from "../fixtures/synthetic";

const L = (n: string) => JSON.parse(readFileSync(`public/data/${n}`, "utf8"));
const real = { meta: L("meta.json"), restaurants: L("restaurants.json"), zones: L("zones.json"), osm: L("osm_tags.json"), attractions: [], menuI18n: [] } as Dataset;
const K = 10, avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), f = (x: number, d = 1) => x.toFixed(d);
const out: string[] = [];
const table = (h: string[], rows: (string | number)[][]) => out.push(`| ${h.join(" | ")} |`, `|${h.map((_, i) => (i ? "---:" : "---")).join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`), "");

/** 같은 후보 집합에서 방법별 상위 10곳을 뽑는다. */
function methods(d: Dataset, p: Prefs, from: LatLng, cfg: ScoreConfig = LOG) {
  const met = (r: Restaurant) => evaluate(r, p, d.osm[r.id]).status === "met", dist = (r: Restaurant) => haversine(from, r);
  const byDist = [...d.restaurants].sort((a, b) => dist(a) - dist(b)), byRate = d.restaurants.filter((r) => r.rt).sort((a, b) => b.rt!.avg - a.rt!.avg || b.rt!.n - a.rt!.n || dist(a) - dist(b));
  const best = recommend(d, p, from, cfg, d.meta.kind === "real" ? R : undefined).ranked[0];
  const m = (rs: Restaurant[]) => ({ shown: rs.length, ok: rs.filter(met).length, dist: rs.length ? avg(rs.map(dist)) : NaN });
  return { "거리순": m(byDist.slice(0, K)), "평점순": m(byRate.slice(0, K)), "조건 필터 + 거리순": m(byDist.filter(met).slice(0, K)), "EATMAP 1순위 구역": m(best ? best.eligible.slice(0, K).map((s) => s.r) : []) };
}
function zones(d: Dataset, p: Prefs, from: LatLng, cfg: ScoreConfig = LOG) {
  const r = recommend(d, p, from, cfg), all = recommend(d, NO_PREFS, from, cfg).ranked, elig = new Map(r.ranked.map((z) => [z.zone.id, z.info.eligible]));
  const pick = (key: (z: (typeof all)[number]) => number) => [...all].sort((a, b) => key(b) - key(a) || a.zone.id - b.zone.id)[0];
  const m = (z?: (typeof all)[number]) => (z ? { ok: elig.get(z.zone.id) ?? 0, share: (elig.get(z.zone.id) ?? 0) / z.info.total, dist: z.dist } : { ok: 0, share: 0, dist: NaN });
  return { "가장 가까운 구역": m(pick((z) => -z.dist)), "평점이 가장 높은 구역": m(pick((z) => z.info.bayes)), "식당이 가장 많은 구역": m(pick((z) => z.info.total)), "EATMAP 1순위 구역": m(r.ranked[0] && all.find((z) => z.zone.id === r.ranked[0].zone.id)) };
}

it("비교 실험", () => {
  out.push("# 추천 방식 비교 실험", "", `\`npm run experiment\`로 다시 만들 수 있습니다. 데이터 기준일은 ${real.meta.built}입니다.`, "", "추천 결과가 **고른 조건을 얼마나 지키는지**를 재는 실험입니다. 실제 방문자의 만족도나 추천 정확도를 검증한 결과는 아닙니다.", "");
  const N = 200, runs = Array.from({ length: N }, (_, i) => city(i + 1)), p = prefs({ halal: true });
  out.push("## A. 가상 데이터: 조건을 먼저 거르는 효과", "", `난수를 고정해 만든 가상 도시 ${N}개(구역 24개씩)에서 할랄 조건으로 비교했습니다. 실존 식당이 아닙니다.`, "", "### 상위 10곳을 추천할 때", "");
  const A = runs.map((d) => methods(d, p, ORIGIN)), ks = Object.keys(A[0]) as (keyof (typeof A)[0])[];
  table(["방법", "조건을 확인할 수 없는 식당 비율", "조건 충족 식당 수", "평균 직선거리"], ks.map((k) => [k, `${f(100 * (1 - avg(A.map((a) => a[k].ok)) / avg(A.map((a) => a[k].shown))))}%`, f(avg(A.map((a) => a[k].ok))), `${f(avg(A.map((a) => a[k].dist).filter(Number.isFinite)), 0)} m`]));
  expect(A.every((a) => a["EATMAP 1순위 구역"].ok === a["EATMAP 1순위 구역"].shown)).toBe(true);
  out.push("### 구역 하나를 추천할 때", "");
  const Z = runs.map((d) => zones(d, p, ORIGIN)), zk = Object.keys(Z[0]) as (keyof (typeof Z)[0])[];
  table(["방법", "구역 안 조건 충족 식당 수", "구역 식당 중 비율", "충족 식당이 0곳인 경우", "평균 직선거리"], zk.map((k) => [k, f(avg(Z.map((z) => z[k].ok))), `${f(100 * avg(Z.map((z) => z[k].share)))}%`, `${Z.filter((z) => !z[k].ok).length}/${N}`, `${f(avg(Z.map((z) => z[k].dist).filter(Number.isFinite)), 0)} m`]));

  const S: [string, Partial<Prefs>][] = [["할랄(무슬림 친화 이상)", { halal: true }], ["채식", { vegetarian: true }], ["돼지고기 제외*", { noPork: true }], ["돼지고기 제외* + 덜 매운맛 필수*", { noPork: true, lowSpice: true, spiceRequired: true }], ["해산물 제외*", { noSeafood: true }]];
  out.push("## B. 실데이터: 출발점 5곳 평균", "", `대구 음식점 상세 ${real.restaurants.length.toLocaleString()}곳, 구역 ${real.zones.length}개를 썼습니다. EATMAP은 앱 기본값인 3 km 안에서 고릅니다. '*'는 메뉴명으로 추정하는 조건입니다. 자료가 없는 식당은 실제로는 조건에 맞을 수도 있으므로, 아래 비율은 '조건을 확인할 수 있는 식당의 비율'입니다.`, "");
  const B: (string | number)[][] = [];
  for (const [name, q] of S) { const x = START_POINTS.map((s) => methods(real, prefs(q), s)); B.push([name, ...ks.map((k) => `${f(avg(x.map((a) => a[k].ok)))} / ${f(avg(x.map((a) => a[k].shown)))} (${f(avg(x.map((a) => a[k].dist).filter(Number.isFinite)) / 1000)} km)`)]); }
  table(["조건 · 충족/추천 수 (평균 거리)", ...ks], B);

  out.push("## C. 실데이터: 점수식을 바꾼 이유", "", "기획안의 식당 수 점수 `min(n/5, 1)`은 5곳이면 만점이 되어 큰 상권과 작은 상권을 구분하지 못합니다. `ln(1+n) / ln(1+기준)`으로 바꾸면 구분은 되지만, 기준이 크면 먼 상권이 1순위가 됩니다. 그래서 탐색 범위와 함께 비교했습니다. 조건 4가지(없음, 돼지고기 제외, 돼지고기 제외 + 덜 매운맛 필수, 해산물 제외) × 출발점 5곳의 평균입니다.", "");
  const q4: Partial<Prefs>[] = [{}, { noPork: true }, { noPork: true, lowSpice: true, spiceRequired: true }, { noSeafood: true }], rows: (string | number)[][] = [];
  for (const [rl, r] of [["대구 전체", Infinity], ["3 km", 3000]] as const) for (const [cl, c] of [["기획안 min(n/5, 1)", LINEAR], ["로그, 기준 20", LOG], ["로그, 기준 40", { ...LOG, countRef: 40 }]] as const) {
    const x = START_POINTS.flatMap((s) => q4.map((q) => recommend(real, prefs(q), s, c, r).ranked));
    rows.push([`${rl} · ${cl}${r === R && c === LOG ? " (앱 기본값)" : ""}`, `${f(100 * x.flat().filter((z) => z.parts.count >= 1).length / x.flat().length, 0)}%`, f(avg(x.map((z) => z[0]?.info.eligible ?? 0))), `${f(avg(x.map((z) => z[0]?.dist ?? 0)), 0)} m`]);
  }
  table(["탐색 범위 · 식당 수 점수", "만점이라 구분되지 않는 구역", "1순위 구역의 충족 식당 수", "1순위 구역까지 직선거리"], rows);
  const sc: [string, Partial<Prefs>][] = [["조건 없음", {}], ...S];
  out.push("### 거리 반감 거리와 결측 처리", "", "앱 기본값에서 설정 하나만 바꿨을 때 1순위 구역이 달라진 횟수입니다. 조건 6가지 × 출발점 5곳, 모두 30가지 경우입니다.", "");
  const V: [string, Partial<ScoreConfig>][] = [["반감 거리 800 m", { halfLife: 800 }], ["반감 거리 1,000 m", { halfLife: 1000 }], ["결측 요소를 빼고 가중치 재조정", { missing: "renormalize" }], ["식당 수 기준 10곳", { countRef: 10 }], ["식당 수 기준 40곳", { countRef: 40 }]];
  table(["변형", "1순위가 달라진 경우"], V.map(([name, c]) => { let n = 0; for (const [, q] of sc) for (const s of START_POINTS) n += Number(recommend(real, prefs(q), s, LOG, R).ranked[0]?.zone.id !== recommend(real, prefs(q), s, { ...LOG, ...c }, R).ranked[0]?.zone.id); return [name, `${n}/30`]; }));
  writeFileSync("docs/EXPERIMENT.md", out.join("\n"));
  console.log(out.join("\n"));
});
