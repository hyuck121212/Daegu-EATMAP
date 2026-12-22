import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertDataset } from "../../src/lib/data";
import { evaluate } from "../../src/lib/diet";
import { haversine, inDaegu, START_POINTS } from "../../src/lib/geo";
import { DEFAULT_CONFIG, recommend } from "../../src/lib/score";
import { INGREDIENT_MASK, TAGS, type Dataset } from "../../src/lib/types";
import { data, prefs, shop, zone } from "../fixtures/synthetic";

const L = (n: string) => JSON.parse(readFileSync(`public/data/${n}`, "utf8"));
const d: Dataset = { meta: L("meta.json"), restaurants: L("restaurants.json"), zones: L("zones.json"), attractions: L("attractions.json"), osm: L("osm_tags.json"), menuI18n: L("menu_i18n.json") };

describe("실데이터", () => {
  it("스키마가 맞고 실데이터로 표시되어 있다", () => { expect(assertDataset(d)).toBe(d); expect(d.meta.kind).toBe("real"); expect(d.restaurants.some((r) => r.n.startsWith("가상"))).toBe(false); });
  it("깨진 데이터는 거부한다", () => { expect(() => assertDataset(data([shop({ lat: NaN })], [zone(0)]))).toThrow(); expect(() => assertDataset(data([shop({ z: 9 })], [zone(0)]))).toThrow(); expect(() => assertDataset(data([], [zone(0)]))).toThrow(); });
  it("모든 좌표가 대구 안이고 가장 가까운 구역에 한 번만 속한다", () => {
    expect(d.restaurants.every(inDaegu) && d.attractions.every(inDaegu)).toBe(true);
    for (const r of d.restaurants) { const [m, id] = d.zones.reduce<[number, number]>((b, z) => { const x = haversine(r, z); return x < b[0] ? [x, z.id] : b; }, [Infinity, -1]); expect(r.z === null ? m > 695 : r.z === id || Math.abs(haversine(r, d.zones[r.z]) - m) < 1).toBe(true); }
  });
  it("식단 근거에는 모두 출처·주소·확인일이 있고, 인증 식당을 만들어 내지 않았다", () => { const ev = d.restaurants.flatMap((r) => r.ev ?? []); expect(ev.length).toBeGreaterThan(20); expect(ev.every((e) => e.s && e.u.startsWith("http") && e.k && e.w)).toBe(true); expect(ev.some((e) => e.c === "halal_certified")).toBe(false); });
  it("할랄 충족 식당은 모두 공식 근거가 있고 알레르기 충족은 0곳이다", () => {
    const met = d.restaurants.filter((r) => evaluate(r, prefs({ halal: true }), d.osm[r.id]).status === "met"); expect(met.length).toBeGreaterThan(0); expect(met.every((r) => r.ev?.some((e) => e.t === "official"))).toBe(true);
    expect(recommend(d, prefs({ allergens: ["peanut"] }), START_POINTS[0]).counts.met).toBe(0);
  });
  it("메뉴 태그 비트가 파이프라인과 같은 순서다", () => { const py = readFileSync("pipeline/dishes.py", "utf8").match(/TAGS = \[([\s\S]*?)\]/)![1].match(/\w+/g); expect(py).toEqual([...TAGS]); expect(INGREDIENT_MASK).toBe((1 << 15) - 1); });
  it("추천에 쓰는 사전 평균이 데이터의 평균과 같다", () => expect(d.meta.ratingPrior).toBe(DEFAULT_CONFIG.priorMean));
  it("전체 음식점 수가 맞는다", () => expect(d.restaurants.length + readdirSync("public/data/base").reduce((s, f) => s + L(`base/${f}`).length, 0)).toBe(d.meta.total));
});
