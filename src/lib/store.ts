import { useSyncExternalStore } from "react";
import type { Lang } from "./i18n";
import { ALLERGENS, NO_PREFS, type Allergen, type Prefs } from "./types";

/** 모든 기록은 이 기기의 localStorage에만 저장한다. 위치·식단 선택을 외부로 보내지 않는다. */
export interface Mark { id: string; at: string }
export interface Review { rid: string; safe: boolean | null; diet: string[]; ate: string; comment: string; stars: number; at: string }
export interface Start { id: string; lat: number; lng: number }
export interface State {
  lang: Lang; profile: { nick: string; from: string } | null; onboarded: boolean; prefs: Prefs; start: Start; radius: number | null; offlineMap: boolean;
  saved: Mark[]; visited: Mark[]; reviews: Review[]; recent: string[];
}
const KEY = "daegu-eatmap.v1";
/** 기본 탐색 범위(m). null이면 대구 전체 */
export const DEFAULT_RADIUS = 3000;
export const DEFAULT_START: Start = { id: "dongseongno", lat: 35.8692, lng: 128.5958 };
export const initial = (lang: Lang = "en"): State => ({ lang, profile: null, onboarded: false, prefs: NO_PREFS, start: DEFAULT_START, radius: DEFAULT_RADIUS, offlineMap: false, saved: [], visited: [], reviews: [], recent: [] });

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const marks = (v: unknown): Mark[] => {
  const seen = new Set<string>(), out: Mark[] = [];
  for (const m of arr(v)) if (typeof m?.id === "string" && !seen.has(m.id)) { seen.add(m.id); out.push({ id: m.id, at: str(m.at) }); }
  return out;
};

/** 손상되거나 예전 형식인 저장값이 앱을 멈추지 않도록 필드마다 검사한다. */
export function sanitize(raw: unknown, lang: Lang = "en"): State {
  const d = initial(lang), o = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>, p = (o.prefs ?? {}) as Record<string, unknown>;
  const prefs: Record<string, unknown> = { ...NO_PREFS };
  for (const [k, v] of Object.entries(NO_PREFS)) if (typeof v === "boolean" && typeof p[k] === "boolean") prefs[k] = p[k];
  if (["certified", "self", "friendly"].includes(p.halalLevel as string)) prefs.halalLevel = p.halalLevel;
  prefs.allergens = ALLERGENS.filter((a) => arr(p.allergens).includes(a)) as Allergen[];
  const s = o.start, okStart = s && typeof s.id === "string" && Number.isFinite(s.lat) && Number.isFinite(s.lng);
  return {
    lang: ["ko", "en", "ja", "zh"].includes(o.lang) ? o.lang : d.lang, profile: o.profile && typeof o.profile === "object" ? { nick: str(o.profile.nick, 30), from: str(o.profile.from, 30) } : null,
    onboarded: o.onboarded === true, prefs: prefs as unknown as Prefs, start: okStart ? { id: s.id, lat: s.lat, lng: s.lng } : d.start, radius: o.radius === null || (typeof o.radius === "number" && o.radius > 0) ? o.radius : d.radius, offlineMap: o.offlineMap === true,
    saved: marks(o.saved), visited: marks(o.visited), recent: [...new Set(arr(o.recent).filter((x) => typeof x === "string"))].slice(0, 12) as string[],
    reviews: arr(o.reviews).filter((r) => typeof r?.rid === "string" && r.stars >= 1 && r.stars <= 5).map((r) => ({ rid: r.rid, safe: typeof r.safe === "boolean" ? r.safe : null, diet: arr(r.diet).filter((x) => typeof x === "string"), ate: str(r.ate, 100), comment: str(r.comment, 1000), stars: r.stars, at: str(r.at) })),
  };
}

export const toggleMark = (list: Mark[], id: string, at = new Date().toISOString()) => (list.some((m) => m.id === id) ? list.filter((m) => m.id !== id) : [{ id, at }, ...list]);
export const upsertReview = (list: Review[], r: Review) => [r, ...list.filter((x) => x.rid !== r.rid)];

const browserLang = (): Lang => (typeof navigator !== "undefined" && navigator.language?.startsWith("ko") ? "ko" : "en");
function load(): State { try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? "null"), browserLang()); } catch { return initial(browserLang()); } }

const inBrowser = typeof window !== "undefined";
let state = inBrowser ? load() : initial();
export let storageOk = true;
const subs = new Set<() => void>();
export const getState = () => state;
export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch { storageOk = false; }
  subs.forEach((f) => f());
}
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* 저장이 막힌 브라우저 */ } state = initial(state.lang); subs.forEach((f) => f()); }
export function useStore<T>(sel: (s: State) => T): T { return useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => sel(state)); }
if (inBrowser) window.addEventListener("storage", (e) => { if (e.key === KEY) { state = load(); subs.forEach((f) => f()); } });
