/** 요청 값 검사. 모르는 항목은 버리고, 형식이 다르면 오류를 돌려준다. */
import { ALLERGENS, NO_PREFS, type Prefs } from "../src/lib/types";

export class BadRequest extends Error { constructor(public code: string) { super(code); } }
const need = (ok: unknown, code: string) => { if (!ok) throw new BadRequest(code); };
type Obj = Record<string, unknown>;
export const obj = (v: unknown): Obj => { need(v && typeof v === "object" && !Array.isArray(v), "bad_request"); return v as Obj; };
/** 제어 문자를 지우고 길이를 확인한다. */
export function text(v: unknown, max: number, code = "bad_request") {
  need(v === undefined || typeof v === "string", code);
  const s = ((v as string) ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  need(s.length <= max, code); return s;
}
export function email(v: unknown) { const s = text(v, 254, "bad_email"); need(/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(s), "bad_email"); return s; }
export function password(v: unknown) { need(typeof v === "string" && v.length >= 8 && v.length <= 128, "weak_password"); return v as string; }
export function name(v: unknown) { const s = text(v, 30, "bad_name"); need(s, "bad_name"); return s; }
export const isoDate = (v: unknown) => { const t = typeof v === "string" ? Date.parse(v) : NaN; return new Date(Number.isFinite(t) ? Math.min(t, Date.now()) : Date.now()).toISOString(); };

export function prefs(v: unknown): Prefs {
  const o = obj(v), out: Obj = { ...NO_PREFS };
  for (const [k, d] of Object.entries(NO_PREFS)) if (typeof d === "boolean") { need(o[k] === undefined || typeof o[k] === "boolean", "bad_prefs"); out[k] = o[k] ?? d; }
  need(["certified", "self", "friendly"].includes(o.halalLevel as string), "bad_prefs"); out.halalLevel = o.halalLevel;
  need(Array.isArray(o.allergens) && o.allergens.every((a) => ALLERGENS.includes(a)), "bad_prefs"); out.allergens = ALLERGENS.filter((a) => (o.allergens as string[]).includes(a));
  return out as unknown as Prefs;
}
export const REVIEW_DIET = ["halal", "hindu", "vegan", "allergy", "low_spice"];
export function review(v: unknown) {
  const o = obj(v), diet = o.diet ?? [];
  need(Number.isInteger(o.stars) && (o.stars as number) >= 1 && (o.stars as number) <= 5, "bad_review");
  need(o.safe === null || o.safe === undefined || typeof o.safe === "boolean", "bad_review");
  need(Array.isArray(diet) && diet.every((d) => REVIEW_DIET.includes(d)), "bad_review");
  return { stars: o.stars as number, safe: typeof o.safe === "boolean" ? Number(o.safe) : null, diet: JSON.stringify([...new Set(diet as string[])]), ate: text(o.ate, 100), comment: text(o.comment, 1000), share: Number(o.share === true), at: isoDate(o.at) };
}
