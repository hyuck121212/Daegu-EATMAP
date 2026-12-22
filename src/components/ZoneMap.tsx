import maplibregl, { type Map as GLMap, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { asset } from "../lib/data";
import type { LatLng } from "../lib/geo";
import { useT, zName } from "../lib/i18n";
import { go } from "../lib/router";
import type { ZoneResult } from "../lib/score";

const ONLINE_STYLE = "https://tiles.openfreemap.org/styles/positron";
const OSM = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';

/** 시연 영상의 지도에서 가져온 색: 연분홍 바탕, 회청색 도로, 초록 공원 */
const C = { land: "#efebe9", block: "#eae5e3", road: "#d3d9de", minor: "#dde1e4", main: "#c3ccd4", park: "#b9ecc6", water: "#9bd8ea", text: "#5b6168" };
/** 배경지도(OpenFreeMap Positron)의 색만 바꾸고 주요 장소 이름을 더한다. */
function tint(style: StyleSpecification): StyleSpecification {
  const color = (id: string): string | null => /^park|wood/.test(id) ? C.park : /^water($|way$)/.test(id) ? C.water : /residential|pier/.test(id) ? C.land : id === "building" ? C.block : /motorway.*inner|major_inner/.test(id) ? C.road : /casing|subtle/.test(id) ? C.main : /highway_(minor|path)/.test(id) ? C.minor : null;
  for (const l of style.layers) {
    const p = ((l as any).paint ??= {}), c = color(l.id);
    if (l.type === "background") p["background-color"] = C.land; else if (c && l.type === "fill") p["fill-color"] = c; else if (c && l.type === "line") p["line-color"] = c; else if (l.type === "symbol" && /highway-name/.test(l.id)) p["text-color"] = C.text;
    if (l.id === "building") p["fill-outline-color"] = "#e0dad8";
  }
  if ("openmaptiles" in style.sources) style.layers.push({ id: "eatmap-poi", type: "symbol", source: "openmaptiles", "source-layer": "poi", minzoom: 13.5, filter: ["all", ["<", ["get", "rank"], 12], ["match", ["get", "class"], ["college", "park", "railway", "stadium", "museum", "attraction", "town_hall"], true, false]],
    layout: { "text-field": ["case", ["has", "name:nonlatin"], ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]], ["coalesce", ["get", "name_en"], ["get", "name"], ""]], "text-font": ["Noto Sans Regular"], "text-size": 11.5, "text-max-width": 9 }, paint: { "text-color": "#5f7d8c", "text-halo-color": "#fff", "text-halo-width": 1.2 } } as any);
  return style;
}

/** 지도 서버에 연결할 수 없을 때 쓰는 자체 배경지도. OpenStreetMap에서 추출해 단순화했다. */
const localStyle = (): StyleSpecification => {
  const line = (k: string, color: string, w: [number, number]) => ({ id: k, type: "line" as const, source: "base", filter: ["==", ["get", "k"], k] as any, layout: { "line-join": "round" as const, "line-cap": "round" as const }, paint: { "line-color": color, "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 10, w[0], 16, w[1]] as any } });
  const fill = (k: string, color: string) => ({ id: k, type: "fill" as const, source: "base", filter: ["==", ["get", "k"], k] as any, paint: { "fill-color": color } });
  return { version: 8, sources: { base: { type: "geojson", data: new URL(asset("basemap.json"), location.href).href, attribution: OSM } }, layers: [
    { id: "bg", type: "background", paint: { "background-color": C.land } }, fill("park", C.park), fill("water", C.water),
    line("r3", C.minor, [0.6, 7]), line("r2", C.road, [1.2, 11]), line("r1", C.main, [1.6, 13]), line("rail", "#c9c9c9", [0.8, 2]), line("metro", "#cbb9dc", [1, 3]),
    { id: "station", type: "circle", source: "base", minzoom: 12, filter: ["==", ["get", "k"], "station"], paint: { "circle-radius": 3, "circle-color": "#fff", "circle-stroke-color": "#9b86b3", "circle-stroke-width": 1.5 } }] };
};
async function pickStyle(forceLocal: boolean): Promise<[StyleSpecification, boolean]> {
  if (!forceLocal) try { const r = await fetch(ONLINE_STYLE, { signal: AbortSignal.timeout(6000) }); if (r.ok) return [tint(await r.json()), false]; } catch { /* 아래에서 자체 지도로 전환 */ }
  return [localStyle(), true];
}

export interface MapProps { zones: ZoneResult[]; ask: boolean; bestId: number | null; selected: ZoneResult | null; start: LatLng; forceLocal: boolean; bottom: number; onSelect: (id: number) => void; onLocal: (v: boolean) => void; onFail: () => void }

export default function ZoneMap({ zones, ask, bestId, selected, start, forceLocal, bottom, onSelect, onLocal, onFail }: MapProps) {
  const el = useRef<HTMLDivElement>(null), map = useRef<GLMap | null>(null), [ready, setReady] = useState(0), { lang, t } = useT();
  const cb = useRef({ onSelect, onLocal, onFail }); cb.current = { onSelect, onLocal, onFail };

  useEffect(() => {
    let dead = false, m: GLMap | null = null;
    pickStyle(forceLocal).then(([style, local]) => {
      if (dead || !el.current) return;
      try {
        m = new maplibregl.Map({ container: el.current, style, center: [start.lng, start.lat], zoom: 13, minZoom: 8.5, maxZoom: 18, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false });
      } catch { cb.current.onFail(); return; }
      m.addControl(new maplibregl.AttributionControl({ compact: true }), "top-left"); // 하단 패널에 가려지지 않게 위쪽에 둔다
      m.touchZoomRotate.disableRotation(); map.current = m; cb.current.onLocal(local);
      let ok = 0, timer = 0, isLocal = local;
      m.on("sourcedata", (e: any) => { if (e.tile && e.sourceId !== "shops") ok++; });
      // 스타일은 받았지만 지도 조각을 하나도 받지 못하면(연결 끊김) 자체 지도로 바꾼다.
      m.on("error", () => {
        if (isLocal || timer) return;
        timer = window.setTimeout(() => { timer = 0; if (dead || ok) return; isLocal = true; m!.setStyle(localStyle(), { diff: false }); cb.current.onLocal(true); m!.once("idle", () => setReady((n) => n + 1)); }, 2500);
      });
      m.once("load", () => { if (!dead) setReady((n) => n + 1); });
    });
    return () => { dead = true; m?.remove(); map.current = null; setReady(0); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceLocal]);

  // 구역 원: 실제 반경이 아니라 식당 수에 비례한 표시 크기
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const max = Math.max(8, ...zones.map((z) => (ask ? z.ask.length : z.info.eligible)));
    const marks = [...zones].reverse().map((z) => {
      const n = ask ? z.ask.length : z.info.eligible, best = z.zone.id === bestId, rank = zones.indexOf(z), small = !best && rank > 2 && z.zone.id !== selected?.zone.id;
      const b = document.createElement("button"), px = small ? 24 + 14 * Math.sqrt(n / max) : 44 + 62 * Math.sqrt(n / max);
      b.className = `zone-dot ${ask ? "ask" : best ? "best" : ""} ${small ? "small" : ""} ${z.zone.id === selected?.zone.id ? "sel" : ""}`; b.style.width = b.style.height = `${px}px`;
      b.textContent = String(n); b.dataset.zone = String(z.zone.id);
      b.setAttribute("aria-label", `${best ? t("best") : t("alt")}: ${zName(z.zone, lang)}, ${n}`);
      if (best) { const pin = document.createElement("i"); pin.className = "pin"; b.append(pin); }
      b.onclick = (e) => { e.stopPropagation(); cb.current.onSelect(z.zone.id); };
      return new maplibregl.Marker({ element: b }).setLngLat([z.zone.lng, z.zone.lat]).addTo(m);
    });
    const s = document.createElement("span"); s.className = "start-dot"; s.title = t("start");
    marks.push(new maplibregl.Marker({ element: s }).setLngLat([start.lng, start.lat]).addTo(m));
    return () => marks.forEach((x) => x.remove());
  }, [zones, ask, bestId, selected?.zone.id, start, ready, lang, t]);

  // 화면 이동
  const key = `${zones.slice(0, 3).map((z) => z.zone.id)}|${start.lat},${start.lng}|${ask}`;
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const pad = { top: 110, bottom: bottom + 40, left: 78, right: 78 }, anim = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500;
    if (selected) {
      const b = new maplibregl.LngLatBounds([selected.zone.lng, selected.zone.lat], [selected.zone.lng, selected.zone.lat]);
      for (const s of ask ? selected.ask : selected.eligible) b.extend([s.r.lng, s.r.lat]);
      m.fitBounds(b, { padding: pad, maxZoom: 15.5, duration: anim }); return;
    }
    const b = new maplibregl.LngLatBounds([start.lng, start.lat], [start.lng, start.lat]);
    for (const z of zones.slice(0, 3)) b.extend([z.zone.lng, z.zone.lat]);
    m.fitBounds(b, { padding: pad, maxZoom: 14.5, duration: anim });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, selected?.zone.id, ready, bottom]);

  // 선택한 구역의 식당 위치
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const list = selected ? (ask ? selected.ask : selected.eligible) : [];
    const data = { type: "FeatureCollection" as const, features: list.map((s) => ({ type: "Feature" as const, properties: { id: s.r.id }, geometry: { type: "Point" as const, coordinates: [s.r.lng, s.r.lat] } })) };
    const put = () => {
      const src = m.getSource("shops") as maplibregl.GeoJSONSource | undefined;
      if (src) { src.setData(data); return; }
      m.addSource("shops", { type: "geojson", data });
      m.addLayer({ id: "shops", type: "circle", source: "shops", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3, 16, 7], "circle-color": ask ? "#e0a23c" : "#2f9e5b", "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } });
    };
    put(); if (m.getLayer("shops")) m.setPaintProperty("shops", "circle-color", ask ? "#e0a23c" : "#2f9e5b");
    const click = (e: maplibregl.MapMouseEvent) => { const f = m.getLayer("shops") && m.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ["shops"] })[0]; if (f) go(`r/${encodeURIComponent(f.properties.id)}`); };
    m.on("click", click); return () => void m.off("click", click);
  }, [selected, ask, ready]);

  return <div ref={el} className="map-canvas" data-ready={ready > 0} role="region" aria-label={t("map")} />;
}
