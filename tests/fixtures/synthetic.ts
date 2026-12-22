/** 시험용 가상 데이터. 실존 업소가 아니며 앱에는 포함되지 않는다. */
import { BIT, NO_PREFS, type Dataset, type Evidence, type Menu, type OsmTag, type Prefs, type Restaurant, type Tag, type Zone } from "../../src/lib/types";

export const ORIGIN = { lat: 35.87, lng: 128.6 };
/** 원점에서 북쪽으로 m 미터 */
export const north = (m: number) => ({ lat: ORIGIN.lat + m / 111195, lng: ORIGIN.lng });
export const menu = (name: string, ...t: Tag[]): Menu => [name, 9000, t.reduce((s, x) => s | BIT[x], 0), -1, 0];
export const ev = (c: string, t: Evidence["t"] = "official", s = "가상 기관"): Evidence => ({ c, t, s, u: "https://example.test", d: "2026-01", k: "2026-01-01", w: "가상 근거" });
let seq = 0;
export const shop = (o: Partial<Restaurant> = {}): Restaurant => ({ id: `T${++seq}`, n: `가상식당${seq}`, en: `Test Diner ${seq}`, ens: "roman", c: "korean", gu: "가상구", dong: "가상동", addr: "가상로 1", addrEn: "1, Test-ro", ...ORIGIN, op: [0, "2026-01"], z: 0, m: [], ...o });
export const zone = (id: number, m = 0): Zone => ({ id, ko: `가상구역${id}`, en: `Zone ${id}`, ...north(m), kind: "test", total: 0, gu: "가상구", r: 100 });
export const prefs = (o: Partial<Prefs> = {}): Prefs => ({ ...NO_PREFS, ...o });
export const data = (restaurants: Restaurant[], zones: Zone[], osm: Record<string, OsmTag> = {}): Dataset => ({ meta: { built: "2026-01-01", kind: "synthetic", sources: [{ id: "t", title: "synthetic", provider: "test", url: "https://example.test", license: "-", version: null, retrieved: "2026-01-01" }], cats: [], ratingPrior: 4, baseCounts: {}, total: restaurants.length }, restaurants, zones, attractions: [], osm, menuI18n: [] });

/** 고정된 난수로 만드는 가상 도시. 실험을 몇 번 돌려도 같은 결과가 나온다. */
export function city(seed: number, zones = 24, perZone = 30) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const zs = Array.from({ length: zones }, (_, i) => ({ ...zone(i), lat: ORIGIN.lat + (rnd() - 0.5) * 0.06, lng: ORIGIN.lng + (rnd() - 0.5) * 0.07 }));
  const cats = ["korean", "bbq", "noodle", "seafood", "cafe", "western", "asian", "chinese"], rs: Restaurant[] = [];
  for (const z of zs) {
    const density = rnd() ** 2, halal = rnd() ** 3; // 식당 밀도와 조건 충족 비율이 구역마다 다르다
    for (let k = 0; k < Math.round(4 + density * perZone); k++) {
      const x = rnd(), e = x < halal * 0.5 ? [ev("muslim_friendly")] : x < halal * 0.6 ? [ev("pork_free")] : [];
      rs.push(shop({ id: `C${seed}-${z.id}-${k}`, z: z.id, lat: z.lat + (rnd() - 0.5) * 0.006, lng: z.lng + (rnd() - 0.5) * 0.007, c: cats[Math.floor(rnd() * cats.length)], ev: e,
        m: Array.from({ length: 5 }, (_, i) => menu(`메뉴${i}`, (["pork", "beef", "fish", "wheat", "soy"] as Tag[])[Math.floor(rnd() * 5)], rnd() < 0.4 ? "spicy" : "mild")),
        rt: rnd() < 0.7 ? { n: 1 + Math.floor(rnd() * 60), avg: Math.round((3 + rnd() * 2) * 10) / 10, to: "2026-01-01" } : undefined, fo: rnd() < 0.5 ? [{ k: "survey", v: rnd() < 0.3 ? 1 : 0, s: 0 }] : undefined }));
    }
  }
  return data(rs, zs);
}
