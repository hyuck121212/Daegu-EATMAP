/** 시연 영상의 언어 목록과 같다. */
export const LANG_IDS = ["en", "id", "ko", "zh", "ja", "vi", "th", "es"] as const;
export type Lang = (typeof LANG_IDS)[number];
/** pipeline/dishes.py의 TAGS와 순서가 같아야 한다. */
export const TAGS = ["pork", "beef", "poultry", "fish", "shrimp", "crab", "shellfish", "squid", "egg", "milk", "wheat", "buckwheat", "peanut", "soy", "nuts", "spicy", "mild", "alcohol"] as const;
export type Tag = (typeof TAGS)[number];
export const BIT = Object.fromEntries(TAGS.map((t, i) => [t, 1 << i])) as Record<Tag, number>;
/** 주재료를 가리키는 태그. 이 중 하나도 없으면 메뉴의 재료를 '알 수 없음'으로 본다. */
export const INGREDIENT_MASK = TAGS.filter((t) => !["spicy", "mild", "alcohol"].includes(t)).reduce((m, t) => m | BIT[t], 0);

/** past: 끝난 공식 제도의 분류. 단서로만 쓰고 충족 근거로 보지 않는다. */
export type Trust = "official" | "past" | "dataset" | "press" | "crowd" | "directory" | "listing";
export interface Evidence { c: string; t: Trust; s: string; u: string; d: string; k: string; w: string }
/** [메뉴명, 가격(0=미확인), 태그 비트, 번역 번호(-1=없음), 출처 번호] */
export type Menu = [string, number, number, number, number];
export interface Foreign { k: string; v: number; s: number; l?: string[] }
export interface Restaurant {
  id: string; n: string; en: string; ens: string; c: string; gu: string; dong: string; addr: string; addrEn: string; lat: number; lng: number;
  op: [number, string]; z: number | null; m: Menu[]; tel?: string; hrs?: string; off?: string; seat?: string; street?: string; ph?: string;
  rt?: { n: number; avg: number; to: string }; kto?: { menu?: string; price?: string; hours?: string; cuisine?: string };
  intro?: string; cui?: string; fo?: Foreign[]; ev?: Evidence[]; tags?: [string, number][];
}
export interface OsmTag { osm: string; en?: string; cui?: string; hrs?: string; diet?: Record<string, string> }
export interface Zone { id: number; ko: string; en: string; lat: number; lng: number; kind: string; total: number; gu: string; r: number }
export interface Attraction { id: string; ko: string; en: string; c: string; lat: number; lng: number; addr: string; desc: string; hp: string; s: number; img?: string }
export interface Source { id: string; title: string; provider: string; url: string; license: string; version: string | null; retrieved: string }
export interface Meta { built: string; kind: "real" | "synthetic"; sources: Source[]; cats: string[]; ratingPrior: number; baseCounts: Record<string, number>; total: number }
export interface Dataset { meta: Meta; restaurants: Restaurant[]; zones: Zone[]; attractions: Attraction[]; osm: Record<string, OsmTag>; menuI18n: [string, string, string, number][] }

export type HalalLevel = "certified" | "self" | "friendly";
export const ALLERGENS = ["egg", "milk", "wheat", "buckwheat", "peanut", "soy", "nuts", "shrimp", "crab", "shellfish", "squid", "fish"] as const;
export type Allergen = (typeof ALLERGENS)[number];
export interface Prefs {
  halal: boolean; halalLevel: HalalLevel; hindu: boolean; vegan: boolean; vegetarian: boolean; glutenFree: boolean;
  allergens: Allergen[]; lowSpice: boolean; spiceRequired: boolean; noPork: boolean; noBeef: boolean; noSeafood: boolean;
}
export const NO_PREFS: Prefs = { halal: false, halalLevel: "friendly", hindu: false, vegan: false, vegetarian: false, glutenFree: false, allergens: [], lowSpice: false, spiceRequired: false, noPork: false, noBeef: false, noSeafood: false };
