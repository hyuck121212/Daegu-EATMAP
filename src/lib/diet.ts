/**
 * 음식 제약 판정.
 *
 * - 필수 조건(할랄·힌두·비건·채식·글루텐프리·알레르기)은 출처가 있는 근거로만 '충족'이 된다. 메뉴명으로는 절대 충족시키지 않는다.
 * - 선호 조건(돼지고기·소고기·해산물 제외, 덜 매운맛)은 메뉴명·일반적인 재료로 추정하며 화면에 '추정'으로 표시한다.
 * - 선호 조건이 여러 개면 '같은 메뉴 하나'가 모든 선호를 만족해야 센다. (돼지 없는 메뉴 1개 + 안 매운 메뉴 1개로는 충족이 아님)
 */
import { BIT, INGREDIENT_MASK, type Allergen, type Evidence, type Menu, type OsmTag, type Prefs, type Restaurant, type Tag } from "./types";

export type Status = "met" | "ask" | "unknown" | "not_met";
/** verified: 공식 근거 / reported: 공공데이터 또는 서로 다른 2곳 이상 / estimated: 메뉴명 추정 */
export type Basis = "verified" | "reported" | "estimated" | "none";
export type ConstraintKey = "halal" | "hindu" | "vegan" | "vegetarian" | "gluten_free" | `allergy:${Allergen}` | "no_pork" | "no_beef" | "no_seafood" | "low_spice";
export interface Check { key: ConstraintKey; status: Status; basis: Basis; note: string; ev: Evidence[] }
export interface Evaluation { status: Status; checks: Check[]; /** 모든 선호 조건을 만족하는 메뉴 번호 */ okMenus: number[]; /** 구역 집계 가중치(0, 0.5, 1) */ weight: number }

export const MIN_OK_MENUS = 3;
const SEAFOOD: Tag[] = ["fish", "shrimp", "crab", "shellfish", "squid"];
const has = (mask: number, ...t: Tag[]) => t.some((x) => mask & BIT[x]);
const identified = (m: Menu) => (m[2] & INGREDIENT_MASK) !== 0;

function osmEvidence(o: OsmTag | undefined, key: string, claim: string): Evidence[] {
  return o?.diet?.[key] === "yes" || o?.diet?.[key] === "only"
    ? [{ c: claim, t: "crowd", s: "OpenStreetMap", u: `https://www.openstreetmap.org/${o.osm}`, d: "2026-12", k: "2026-12-22", w: `diet:${key}=${o.diet[key]}` }] : [];
}

/** 근거 목록에서 상태를 정한다. 공식 1건이면 확인, 공공데이터 1건이나 독립 출처 2곳이면 보고됨, 그 외 1건은 '확인 필요'. 끝난 제도의 분류(past)는 독립 출처로 세지 않는다. */
function judge(ev: Evidence[]): [Status, Basis] {
  if (ev.some((e) => e.t === "official")) return ["met", "verified"];
  if (ev.some((e) => e.t === "dataset") || new Set(ev.filter((e) => e.t !== "past").map((e) => e.s)).size >= 2) return ["met", "reported"];
  return ev.length ? ["ask", "none"] : ["unknown", "none"];
}

function strictChecks(r: Restaurant, p: Prefs, osm?: OsmTag): Check[] {
  const ev = r.ev ?? [], out: Check[] = [];
  const of = (...c: string[]) => ev.filter((e) => c.includes(e.c));
  const vegan = [...of("vegan_restaurant", "vegan_options"), ...osmEvidence(osm, "vegan", "vegan_options")];
  const veget = [...vegan, ...of("vegetarian_restaurant", "vegetarian_options"), ...osmEvidence(osm, "vegetarian", "vegetarian_options")];

  if (p.halal) {
    const rank: Record<string, number> = { halal_certified: 3, self_certified: 2, muslim_friendly: 1 };
    const need = { certified: 3, self: 2, friendly: 1 }[p.halalLevel];
    const tier = of("halal_certified", "self_certified", "muslim_friendly");
    const ok = tier.filter((e) => rank[e.c] >= need);
    const weak = [...tier, ...of("halal_menu_reported", "pork_free", "halal_meat", "muslim_welcome"), ...osmEvidence(osm, "halal", "halal_menu_reported")];
    // 공공데이터 표시 1건이나 '돼지고기 없음'은 할랄 충족으로 보지 않는다.
    if (ok.some((e) => e.t === "official")) out.push({ key: "halal", status: "met", basis: "verified", note: `halal.${ok.reduce((a, b) => (rank[a.c] >= rank[b.c] ? a : b)).c}`, ev: ok });
    else if (osm?.diet?.halal === "no") out.push({ key: "halal", status: "not_met", basis: "reported", note: "halal.no", ev: [] });
    else if (weak.length) out.push({ key: "halal", status: "ask", basis: "none", note: tier.some((e) => e.t === "past" && rank[e.c] >= need) ? "halal.past" : tier.length ? "halal.lower" : of("pork_free").length ? "halal.pork_free" : "halal.reported", ev: weak });
    else out.push({ key: "halal", status: "unknown", basis: "none", note: "no_info", ev: [] });
  }
  if (p.vegan) {
    const [s, b] = judge(vegan);
    out.push(s === "unknown" && veget.length ? { key: "vegan", status: "ask", basis: "none", note: "vegan.vegetarian_only", ev: veget }
      : { key: "vegan", status: s, basis: b, note: s === "met" ? "vegan.menu" : s === "ask" ? "single_lead" : "no_info", ev: vegan });
  }
  for (const key of ["vegetarian", "hindu"] as const) {
    if (!p[key]) continue;
    const [s, b] = judge(veget);
    const india = key === "hindu" && s !== "met" && (r.cui === "인도" || /Indian/.test(r.kto?.cuisine ?? "") || osm?.cui === "indian");
    if (s === "unknown" && osm?.diet?.vegetarian === "no") out.push({ key, status: "not_met", basis: "reported", note: "vegetarian.no", ev: [] });
    else out.push({ key, status: india ? "ask" : s, basis: b, note: s === "met" ? `${key}.menu` : india ? "hindu.indian" : s === "ask" ? "single_lead" : "no_info", ev: veget });
  }
  if (p.glutenFree) {
    const gf = [...of("gluten_free_options"), ...osmEvidence(osm, "gluten_free", "gluten_free_options")];
    const ok = gf.some((e) => e.t === "official");
    out.push({ key: "gluten_free", status: ok ? "met" : gf.length ? "ask" : "unknown", basis: ok ? "verified" : "none", note: gf.length ? "single_lead" : "no_info", ev: gf });
  }
  for (const a of p.allergens) {
    // 알레르기는 공식 성분 정보가 없으면 절대 '충족'이 되지 않는다. 메뉴명은 피해야 할 곳을 거르는 데만 쓴다.
    const known = r.m.filter(identified), free = known.filter((m) => !(m[2] & BIT[a]));
    const status: Status = known.length >= MIN_OK_MENUS && !free.length ? "not_met" : free.length >= MIN_OK_MENUS ? "ask" : "unknown";
    out.push({ key: `allergy:${a}`, status, basis: "none", note: status === "not_met" ? "allergy.all" : status === "ask" ? "allergy.ask" : "no_info", ev: [] });
  }
  return out;
}

export function evaluate(r: Restaurant, p: Prefs, osm?: OsmTag): Evaluation {
  const checks = strictChecks(r, p, osm);
  const evs = new Set((r.ev ?? []).filter((e) => e.t === "official").map((e) => e.c));
  const veg = [...evs].some((c) => c.startsWith("veg"));
  const noPorkProof = veg || ["pork_free", "halal_certified", "self_certified", "muslim_friendly"].some((c) => evs.has(c));

  type Test = { key: ConstraintKey; proof: boolean; ok: (m: Menu) => boolean | null };
  const by = (...t: Tag[]) => (m: Menu) => (has(m[2], ...t) ? false : identified(m) ? true : null);
  const spice = (m: Menu) => (has(m[2], "spicy") ? false : has(m[2], "mild") ? true : null);
  const hard: Test[] = [];
  if (p.noPork) hard.push({ key: "no_pork", proof: noPorkProof, ok: by("pork") });
  if (p.noBeef) hard.push({ key: "no_beef", proof: veg, ok: by("beef") });
  if (p.noSeafood) hard.push({ key: "no_seafood", proof: veg, ok: by(...SEAFOOD) });

  const food = r.m.map((m, i) => [m, i] as const).filter(([m]) => !has(m[2], "alcohol"));
  const need = Math.max(1, Math.min(MIN_OK_MENUS, food.length));
  const passHard = (m: Menu) => hard.every((t) => t.proof || t.ok(m) === true);
  let ok = food.filter(([m]) => passHard(m));

  for (const t of hard) {
    if (t.proof) { checks.push({ key: t.key, status: "met", basis: "verified", note: "pref.proof", ev: (r.ev ?? []).filter((e) => e.t === "official") }); continue; }
    const pass = food.filter(([m]) => t.ok(m) === true).length, fail = food.filter(([m]) => t.ok(m) === false).length;
    const status: Status = pass >= need && food.length ? "met" : fail && !pass ? "not_met" : "unknown";
    checks.push({ key: t.key, status, basis: status === "met" ? "estimated" : "none", note: status === "met" ? "pref.menu" : status === "not_met" ? "pref.none" : "no_info", ev: [] });
  }
  // 각각은 충족해도 '같은 메뉴'가 모두 만족하지 않으면 확인 필요로 내린다.
  const combined = hard.some((t) => !t.proof) && ok.length < need;
  if (combined) for (const c of checks) if (c.note === "pref.menu") { c.status = "unknown"; c.basis = "none"; c.note = "pref.not_same_menu"; }

  let soft = 1;
  if (p.lowSpice) {
    const mild = ok.filter(([m]) => spice(m) === true), hot = ok.filter(([m]) => spice(m) === false);
    const status: Status = mild.length && mild.length >= Math.min(need, ok.length) ? "met" : ok.length && hot.length === ok.length ? "not_met" : "unknown";
    checks.push({ key: "low_spice", status, basis: status === "met" ? "estimated" : "none", note: status === "met" ? "pref.menu" : status === "not_met" ? "pref.none" : "spice.unknown", ev: [] });
    if (status === "met") ok = mild;
    else if (status === "unknown") { ok = mild; if (!p.spiceRequired) soft = 0.5; }
  }

  const gate = checks.filter((c) => c.key !== "low_spice" || p.spiceRequired || c.status === "not_met");
  const status: Status = gate.some((c) => c.status === "not_met") ? "not_met" : gate.some((c) => c.status === "unknown") ? "unknown" : gate.some((c) => c.status === "ask") ? "ask" : "met";
  return { status, checks, okMenus: ok.map(([, i]) => i), weight: status === "met" ? soft : 0 };
}

export const activeKeys = (p: Prefs): ConstraintKey[] => [
  ...(p.halal ? ["halal" as const] : []), ...(p.hindu ? ["hindu" as const] : []), ...(p.vegan ? ["vegan" as const] : []), ...(p.vegetarian ? ["vegetarian" as const] : []),
  ...(p.glutenFree ? ["gluten_free" as const] : []), ...p.allergens.map((a) => `allergy:${a}` as const), ...(p.lowSpice ? ["low_spice" as const] : []),
  ...(p.noPork ? ["no_pork" as const] : []), ...(p.noBeef ? ["no_beef" as const] : []), ...(p.noSeafood ? ["no_seafood" as const] : []),
];
