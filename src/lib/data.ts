import { createContext, useContext } from "react";
import type { Dataset } from "./types";

const url = (p: string) => `${import.meta.env.BASE_URL}data/${p}`;
async function json<T>(p: string): Promise<T> {
  const r = await fetch(url(p));
  if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
  return r.json();
}

/** 앱이 의존하는 최소 구조를 확인한다. 파일이 깨졌으면 화면에 오류를 보여주고 잘못된 추천을 만들지 않는다. */
export function assertDataset(d: Dataset) {
  const bad = (m: string): never => { throw new Error(`data schema: ${m}`); };
  if (!d.meta?.sources?.length || !["real", "synthetic"].includes(d.meta.kind)) bad("meta");
  if (!Array.isArray(d.restaurants) || !d.restaurants.length) bad("restaurants");
  if (!Array.isArray(d.zones) || !d.zones.length) bad("zones");
  const z = new Set(d.zones.map((x) => x.id));
  for (const r of d.restaurants) if (!r.id || !Number.isFinite(r.lat) || !Number.isFinite(r.lng) || !Array.isArray(r.m) || (r.z != null && !z.has(r.z))) bad(`restaurant ${r.id}`);
  return d;
}

export async function loadDataset(): Promise<Dataset> {
  const [meta, restaurants, zones, attractions, osm, menuI18n] = await Promise.all([
    json<Dataset["meta"]>("meta.json"), json<Dataset["restaurants"]>("restaurants.json"), json<Dataset["zones"]>("zones.json"), json<Dataset["attractions"]>("attractions.json"),
    json<Dataset["osm"]>("osm_tags.json").catch(() => ({})), json<Dataset["menuI18n"]>("menu_i18n.json").catch(() => []),
  ]);
  return assertDataset({ meta, restaurants, zones, attractions, osm, menuI18n });
}

export type Dish = { ko?: string; en?: string; ja?: string; zh?: string };
let dishes: Promise<Record<string, Dish>> | undefined;
export const loadDishes = () => (dishes ??= json<Record<string, Dish>>("dishes.json").catch(() => { dishes = undefined; return {}; }));

/** 상호·주소만 있는 전체 음식점. [상호, 분류번호, 주소, 위도, 경도] */
type BaseRow = [string, number, string, number, number];
export interface BaseHit { name: string; cat: string; gu: string; addr: string; lat: number; lng: number }
let base: Promise<BaseHit[]> | undefined;
export const loadBase = (meta: Dataset["meta"]) =>
  (base ??= Promise.all(Object.keys(meta.baseCounts).map(async (gu) => (await json<BaseRow[]>(`base/${gu}.json`)).map((b) => ({ name: b[0], cat: meta.cats[b[1]], gu, addr: b[2], lat: b[3], lng: b[4] }))))
    .then((x) => x.flat()).catch((e) => { base = undefined; throw e; }));

export const DataContext = createContext<Dataset | null>(null);
export const useData = () => useContext(DataContext)!;
export const asset = (p: string) => url(p);
