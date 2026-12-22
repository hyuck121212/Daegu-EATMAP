/**
 * 구역 추천 점수 = 0.70·적격 수 + 0.10·거리 + 0.10·베이지안 평점 + 0.05·메뉴 다양성 + 0.05·외국인 친화
 * 가중치는 기획 당시의 설계값이며, 실제 방문 데이터로 튜닝한 값이 아니다.
 */
import { haversine, type LatLng } from "./geo";
import { evaluate, type Evaluation } from "./diet";
import type { OsmTag, Prefs, Restaurant, Zone } from "./types";

export interface ScoreConfig {
  weights: { count: number; distance: number; rating: number; diversity: number; foreign: number };
  /** linear: 기획안의 min(n/5, 1) · log: ln(1+n)/ln(1+ref) — 5곳을 넘어도 구역을 구분한다. ref=20과 기본 범위 3km는 docs/EXPERIMENT.md에서 거리와 식당 수의 균형을 보고 정했다 */
  countMode: "linear" | "log"; countRef: number;
  halfLife: number; priorMean: number; priorStrength: number; diversityRef: number;
  /** neutral: 결측은 중립값 · renormalize: 결측 요소를 빼고 나머지 가중치를 다시 1로 맞춤 */
  missing: "neutral" | "renormalize";
}
export const DEFAULT_CONFIG: ScoreConfig = {
  weights: { count: 0.7, distance: 0.1, rating: 0.1, diversity: 0.05, foreign: 0.05 },
  countMode: "log", countRef: 20, halfLife: 500, priorMean: 4.709, priorStrength: 5, diversityRef: 8, missing: "neutral",
};
export const PROPOSAL_CONFIG: ScoreConfig = { ...DEFAULT_CONFIG, countMode: "linear", countRef: 5 };

export interface Scored { r: Restaurant; e: Evaluation; dist: number }
export interface Parts { count: number; distance: number; rating: number; diversity: number; foreign: number }
export interface ZoneResult {
  zone: Zone; score: number; parts: Parts; dist: number; eligible: Scored[]; ask: Scored[];
  info: { eligible: number; weighted: number; total: number; ratings: number; rated: number; bayes: number; categories: number; foreignYes: number; foreignKnown: number };
}

const clamp = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
export const countScore = (n: number, c: Pick<ScoreConfig, "countMode" | "countRef">) =>
  c.countRef > 0 && n > 0 ? clamp(c.countMode === "linear" ? n / c.countRef : Math.log1p(n) / Math.log1p(c.countRef)) : 0;
export const distanceScore = (m: number, halfLife: number) => (Number.isFinite(m) && halfLife > 0 ? clamp(2 ** (-Math.max(0, m) / halfLife)) : 0);
/** (n·R + C·m) / (n + C). 리뷰가 0개면 사전 평균 m을 그대로 쓴다. */
export const bayesian = (n: number, mean: number, prior: number, strength: number) => (n + strength > 0 ? (n * mean + strength * prior) / (n + strength) : prior);

/** 외국인 응대 근거. 2021년에 끝난 관광공사 안내서 수록 여부는 화면에만 보여주고 점수에는 넣지 않는다. */
const foreignFacts = (r: Restaurant) => (r.fo ?? []).filter((f) => f.k !== "kto_guide");
export function isForeignFriendly(r: Restaurant) { return foreignFacts(r).some((f) => f.v >= 1); }

export function scoreZone(zone: Zone, eligible: Scored[], ask: Scored[], total: number, from: LatLng, cfg: ScoreConfig = DEFAULT_CONFIG): ZoneResult {
  const weighted = eligible.reduce((s, x) => s + x.e.weight, 0);
  const dist = haversine(from, zone);
  let n = 0, sum = 0, rated = 0;
  for (const { r } of eligible) if (r.rt && r.rt.n > 0) { n += r.rt.n; sum += r.rt.n * r.rt.avg; rated++; }
  const bayes = bayesian(n, n ? sum / n : 0, cfg.priorMean, cfg.priorStrength);
  const categories = new Set(eligible.map((x) => x.r.c)).size;
  const foreignKnown = eligible.filter((x) => foreignFacts(x.r).length).length, foreignYes = eligible.filter((x) => isForeignFriendly(x.r)).length;
  const parts: Parts = {
    count: countScore(weighted, cfg), distance: distanceScore(dist, cfg.halfLife), rating: clamp((bayes - 1) / 4),
    diversity: clamp(categories / cfg.diversityRef), foreign: eligible.length ? foreignYes / eligible.length : 0,
  };
  const w = { ...cfg.weights };
  if (cfg.missing === "renormalize") { if (!n) w.rating = 0; if (!foreignKnown) w.foreign = 0; }
  const W = w.count + w.distance + w.rating + w.diversity + w.foreign;
  const raw = (Object.keys(w) as (keyof Parts)[]).reduce((s, k) => s + w[k] * parts[k], 0);
  return { zone, score: eligible.length && W > 0 ? raw / W : 0, parts, dist, eligible, ask, info: { eligible: eligible.length, weighted, total, ratings: n, rated, bayes, categories, foreignYes, foreignKnown } };
}

export interface Recommendation { ranked: ZoneResult[]; askOnly: ZoneResult[]; /** 조건에 맞지만 탐색 범위 밖이라 뺀 구역 수 */ outside: number; byId: Map<string, Scored>; counts: Record<Evaluation["status"], number> }

/** 1) 조건 필터링 → 2) 구역 집계 → 3) 점수 → 4) 결정적 정렬. 적격 0곳인 구역은 순위에 넣지 않는다. */
export function recommend(data: { restaurants: Restaurant[]; zones: Zone[]; osm: Record<string, OsmTag> }, prefs: Prefs, from: LatLng, cfg: ScoreConfig = DEFAULT_CONFIG, radius = Infinity): Recommendation {
  const bucket = new Map<number, { ok: Scored[]; ask: Scored[]; total: number }>(), byId = new Map<string, Scored>();
  const counts = { met: 0, ask: 0, unknown: 0, not_met: 0 };
  for (const r of data.restaurants) {
    if (byId.has(r.id)) continue; // 같은 업소를 두 번 세지 않는다
    const s: Scored = { r, e: evaluate(r, prefs, data.osm[r.id]), dist: haversine(from, r) };
    byId.set(r.id, s); counts[s.e.status]++;
    if (r.z === null || r.z === undefined) continue;
    let b = bucket.get(r.z); if (!b) bucket.set(r.z, (b = { ok: [], ask: [], total: 0 }));
    b.total++;
    if (s.e.status === "met") b.ok.push(s); else if (s.e.status === "ask") b.ask.push(s);
  }
  const ranked: ZoneResult[] = [], askOnly: ZoneResult[] = []; let outside = 0;
  for (const z of data.zones) {
    const b = bucket.get(z.id);
    if (!b) continue;
    if (haversine(from, z) > radius) { if (b.ok.length) outside++; continue; }
    b.ok.sort(byRestaurant); b.ask.sort(byRestaurant);
    const res = scoreZone(z, b.ok, b.ask, b.total, from, cfg);
    if (b.ok.length) ranked.push(res); else if (b.ask.length) askOnly.push(res);
  }
  ranked.sort((a, b) => b.score - a.score || b.info.weighted - a.info.weighted || a.dist - b.dist || a.zone.id - b.zone.id);
  askOnly.sort((a, b) => b.ask.length - a.ask.length || a.dist - b.dist || a.zone.id - b.zone.id);
  return { ranked, askOnly, outside, byId, counts };
}

const BASIS = { verified: 0, reported: 1, estimated: 2, none: 3 };
/** 구역 안 식당 순서: 가중치 → 근거 수준 → 맞는 메뉴 수 → 외국인 응대 → 정보량 → 거리 → id */
export function byRestaurant(a: Scored, b: Scored) {
  const basis = (s: Scored) => Math.max(0, ...s.e.checks.map((c) => BASIS[c.basis]));
  const info = (s: Scored) => (s.r.m.length ? 2 : 0) + (s.r.ph ? 1 : 0) + (s.r.rt ? 1 : 0);
  return b.e.weight - a.e.weight || basis(a) - basis(b) || Math.min(b.e.okMenus.length, 10) - Math.min(a.e.okMenus.length, 10)
    || Number(isForeignFriendly(b.r)) - Number(isForeignFriendly(a.r)) || info(b) - info(a) || a.dist - b.dist || (a.r.id < b.r.id ? -1 : 1);
}
