import { describe, expect, it } from "vitest";
import { formatDistance, haversine } from "../../src/lib/geo";
import { bayesian, countScore, DEFAULT_CONFIG, distanceScore, PROPOSAL_CONFIG, recommend, type ScoreConfig } from "../../src/lib/score";
import { data, ev, menu, north, ORIGIN, prefs, shop, zone } from "../fixtures/synthetic";

const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);
describe("요소 점수", () => {
  it("가중치 합은 1이고 기획안 값을 그대로 쓴다", () => { expect(DEFAULT_CONFIG.weights).toEqual({ count: 0.7, distance: 0.1, rating: 0.1, diversity: 0.05, foreign: 0.05 }); near(Object.values(DEFAULT_CONFIG.weights).reduce((a, b) => a + b), 1); });
  it("거리는 반감 거리마다 절반이 되고 멀수록 줄어든다", () => { near(distanceScore(0, 500), 1); near(distanceScore(500, 500), 0.5); near(distanceScore(1000, 500), 0.25); near(distanceScore(800, 800), 0.5); expect(distanceScore(300, 500)).toBeGreaterThan(distanceScore(301, 500)); });
  it("적격 수: 기획안은 5곳에서 멈추고, 로그 방식은 그 뒤에도 구분한다", () => {
    const l = { countMode: "linear", countRef: 5 } as const, g = { countMode: "log", countRef: 40 } as const;
    near(countScore(3, l), 0.6); near(countScore(5, l), 1); near(countScore(50, l), 1); near(countScore(40, g), 1); near(countScore(400, g), 1);
    for (let n = 1; n < 40; n++) expect(countScore(n + 1, g)).toBeGreaterThan(countScore(n, g));
  });
  it("베이지안: 리뷰 0개는 사전 평균, 적으면 평균 쪽으로, 많으면 실제 평균으로", () => { near(bayesian(0, 0, 4.7, 5), 4.7); near(bayesian(1, 1, 4.7, 5), (1 + 23.5) / 6); expect(bayesian(1e6, 3, 4.7, 5)).toBeCloseTo(3, 4); near(bayesian(0, 0, 4.7, 0), 4.7); });
  it("NaN·무한대·0으로 나누기를 막는다", () => { for (const v of [distanceScore(NaN, 500), distanceScore(Infinity, 500), distanceScore(1, 0), countScore(0, DEFAULT_CONFIG), countScore(3, { countMode: "log", countRef: 0 })]) expect(v).toBe(0); });
  it("직선거리", () => { near(haversine(ORIGIN, ORIGIN), 0); expect(Math.abs(haversine(ORIGIN, north(1000)) - 1000)).toBeLessThan(1); expect([formatDistance(4), formatDistance(843), formatDistance(1234), formatDistance(12345)]).toEqual(["10 m", "840 m", "1.2 km", "12 km"]); });
});

describe("구역 추천", () => {
  const halal = prefs({ halal: true });
  it("점수는 다섯 요소의 가중합과 같다", () => {
    const d = data([shop({ ev: [ev("muslim_friendly")], rt: { n: 5, avg: 5, to: "" }, fo: [{ k: "survey", v: 1, s: 0 }] }), shop({ ev: [ev("muslim_friendly")], c: "asian" })], [zone(0, 500)]);
    const z = recommend(d, halal, ORIGIN, { ...PROPOSAL_CONFIG, priorMean: 4, priorStrength: 5 }).ranked[0];
    near(z.parts.count, 0.4); expect(z.parts.distance).toBeCloseTo(0.5, 2); near(z.info.bayes, 4.5); near(z.parts.rating, 0.875); near(z.parts.diversity, 0.25); near(z.parts.foreign, 0.5);
    near(z.score, 0.7 * z.parts.count + 0.1 * z.parts.distance + 0.1 * z.parts.rating + 0.05 * z.parts.diversity + 0.05 * z.parts.foreign);
  });
  it("평점이 아무리 높아도 조건을 충족하지 않으면 세지 않는다", () => {
    const top = Array.from({ length: 20 }, () => shop({ z: 1, rt: { n: 999, avg: 5, to: "" } }));
    const r = recommend(data([...top, shop({ z: 0, ev: [ev("muslim_friendly")], rt: { n: 3, avg: 2, to: "" } })], [zone(0, 900), zone(1, 0)]), halal, ORIGIN);
    expect(r.ranked.map((z) => z.zone.id)).toEqual([0]); expect(r.counts).toEqual({ met: 1, ask: 0, unknown: 20, not_met: 0 });
  });
  it("적격 0곳이면 빈 결과이고, 확인 필요 구역은 따로 준다", () => { const r = recommend(data([shop({ ev: [ev("pork_free")] })], [zone(0)]), halal, ORIGIN); expect(r.ranked).toEqual([]); expect(r.askOnly).toHaveLength(1); expect(r.askOnly[0].score).toBe(0); });
  it("같은 id는 한 번만 센다. 구역이 없는 식당은 목록에만 남는다", () => { const s = shop(), far = shop({ z: null }); const r = recommend(data([s, s, far], [zone(0)]), prefs(), ORIGIN); expect(r.ranked[0].info.eligible).toBe(1); expect(r.byId.has(far.id)).toBe(true); });
  it("동점이면 입력 순서와 상관없이 같은 순서가 나온다", () => { const rs = [2, 0, 1].map((z) => shop({ z })), zs = [zone(2), zone(0), zone(1)]; const ids = (r: typeof rs, z: typeof zs) => recommend(data(r, z), prefs(), ORIGIN).ranked.map((x) => x.zone.id); expect(ids(rs, zs)).toEqual([0, 1, 2]); expect(ids([...rs].reverse(), [...zs].reverse())).toEqual([0, 1, 2]); });
  it("범위 밖 구역은 빼고 자동으로 넓히지 않는다", () => { const d = data([shop({ z: 0 })], [zone(0, 3000)]); expect(recommend(d, prefs(), ORIGIN, undefined, 1000)).toMatchObject({ ranked: [], outside: 1 }); expect(recommend(d, prefs(), ORIGIN, undefined, 5000).ranked).toHaveLength(1); });
  it("평점 자료가 없으면 모든 구역에 같은 중립값을 쓴다", () => { const r = recommend(data([shop({ z: 0 }), shop({ z: 1 })], [zone(0), zone(1, 200)]), prefs(), ORIGIN); expect(r.ranked[0].parts.rating).toBe(r.ranked[1].parts.rating); expect(r.ranked[0].info.ratings).toBe(0); });
  it("외국인 응대는 확인된 곳만 긍정으로 센다", () => { const r = recommend(data([shop(), shop({ fo: [{ k: "survey", v: 0, s: 0 }] }), shop({ fo: [{ k: "travel_shop", v: 0.5, s: 0 }] }), shop({ fo: [{ k: "survey", v: 1, s: 0 }] })], [zone(0)]), prefs(), ORIGIN); near(r.ranked[0].parts.foreign, 0.25); });
  it("모든 점수는 0~1이다(극단값, 재정규화 포함)", () => {
    const rs = Array.from({ length: 300 }, (_, i) => shop({ z: i % 3, rt: i % 2 ? { n: 1e9, avg: 5, to: "" } : undefined, m: [menu("x", "beef")] }));
    for (const missing of ["neutral", "renormalize"] as const) for (const z of recommend(data(rs, [zone(0), zone(1, 5e4), zone(2, 10)]), prefs(), ORIGIN, { ...DEFAULT_CONFIG, missing } as ScoreConfig).ranked) for (const v of [z.score, ...Object.values(z.parts)]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
  it("맵기를 모르는 곳은 절반으로 합산한다", () => { const r = recommend(data([shop({ m: [menu("국", "beef")] }), shop({ m: [menu("죽", "beef", "mild")] })], [zone(0)]), prefs({ lowSpice: true }), ORIGIN); expect(r.ranked[0].info).toMatchObject({ eligible: 2, weighted: 1.5 }); });
});
