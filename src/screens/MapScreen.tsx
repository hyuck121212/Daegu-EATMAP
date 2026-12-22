import { ChevronDown, ChevronUp, LocateFixed, Navigation, SlidersHorizontal } from "lucide-react";
import { Component, lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { Chip, Empty, Header, Mascot, RestaurantRow } from "../components/ui";
import { activeKeys } from "../lib/diet";
import { formatDistance, inDaegu, START_POINTS } from "../lib/geo";
import { useT, zName } from "../lib/i18n";
import { useRec } from "../lib/rec";
import { go, useRoute } from "../lib/router";
import { DEFAULT_CONFIG, type ZoneResult } from "../lib/score";
import { DEFAULT_START, setState, useStore } from "../lib/store";

const ZoneMap = lazy(() => import("../components/ZoneMap"));
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }> { state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; } render() { return this.state.bad ? this.props.fallback : this.props.children; } }

export function MapScreen() {
  const { t, lang, L, ko } = useT(), rec = useRec(), { query } = useRoute();
  const { prefs, start, radius, offlineMap } = useStore((s) => s);
  const ask = query.get("list") === "ask", zid = query.get("zone");
  const [all, setAll] = useState(false), [msg, setMsg] = useState(""), [local, setLocal] = useState(false), [fail, setFail] = useState(false), [why, setWhy] = useState(false), [tall, setTall] = useState(false), [limit, setLimit] = useState(20), [open, setOpen] = useState(false);
  const askZones = useMemo(() => [...rec.ranked, ...rec.askOnly].filter((z) => z.ask.length).sort((a, b) => b.ask.length - a.ask.length || a.dist - b.dist || a.zone.id - b.zone.id), [rec]);
  const list = ask ? askZones : rec.ranked, best = ask ? null : list[0] ?? null;
  const selected = zid !== null ? [...rec.ranked, ...rec.askOnly].find((z) => String(z.zone.id) === zid) ?? null : null;
  const zones = useMemo(() => { const v = all ? list : list.slice(0, 3); return selected && !v.includes(selected) && list.includes(selected) ? [...v, selected] : v; }, [all, list, selected]);
  const nav = (o: { zone?: number | null; ask?: boolean }) => { const q = new URLSearchParams(); if (o.ask ?? ask) q.set("list", "ask"); if (o.zone != null) q.set("zone", String(o.zone)); setLimit(20); go(`map${q.size ? `?${q}` : ""}`, zid !== null || o.ask !== undefined); };
  const keys = activeKeys(prefs), nMet = rec.ranked.reduce((s, z) => s + z.eligible.length, 0), nAsk = askZones.reduce((s, z) => s + z.ask.length, 0); // 탐색 범위 안에서 센 수

  const locate = () => {
    setMsg(""); if (!navigator.geolocation) { setMsg(t("geoDenied")); return; }
    navigator.geolocation.getCurrentPosition((p) => { const at = { lat: p.coords.latitude, lng: p.coords.longitude }; if (inDaegu(at)) setState({ start: { id: "me", ...at } }); else { setState({ start: DEFAULT_START }); setMsg(t("geoOutside")); } }, () => setMsg(t("geoDenied")), { timeout: 8000, maximumAge: 60000 });
  };
  const loading = <div className="map-loading" role="status"><Mascot /><h2>{t("loadingMap")}</h2></div>;
  const zoneRows = (zs: ZoneResult[]) => <ul className="zone-list">{zs.map((z, i) => <li key={z.zone.id}><button onClick={() => nav({ zone: z.zone.id })}><span className={`rank ${!ask && i === 0 ? "best" : ""}`}>{ask ? z.ask.length : z.info.eligible}</span><span><b>{zName(z.zone, lang)}</b><small>{!ask && i === 0 ? `${t("best")} · ` : ""}{formatDistance(z.dist)}</small></span></button></li>)}</ul>;
  const shown = selected ? (ask ? selected.ask : selected.eligible) : [];

  return <div className="screen with-nav map-screen"><Header title="EatMap" />
    <div className="map-bar">
      <label className="sel"><Navigation size={14} aria-hidden /><span className="sr">{t("start")}</span><select value={start.id} onChange={(e) => { const s = START_POINTS.find((x) => x.id === e.target.value); if (s) setState({ start: { id: s.id, lat: s.lat, lng: s.lng } }); }}>{start.id === "me" && <option value="me">{t("myLocation")}</option>}{START_POINTS.map((s) => <option key={s.id} value={s.id}>{zName(s, lang)}</option>)}</select></label>
      <button className="icon-btn small" onClick={locate} aria-label={t("myLocation")}><LocateFixed size={18} /></button>
      <label className="sel"><span className="sr">{t("radius")}</span><select value={radius ?? ""} onChange={(e) => setState({ radius: e.target.value ? Number(e.target.value) : null })}><option value="">{t("all")}</option>{[1000, 2000, 3000, 5000, 10000].map((r) => <option key={r} value={r}>{r / 1000} km</option>)}</select></label>
      <a className="icon-btn small" href="#/restrictions" aria-label={t("editRes")}><SlidersHorizontal size={18} /></a></div>
    {msg && <p className="toast" role="alert">{msg}<button onClick={() => setMsg("")}>{t("close")}</button></p>}
    <div className="map-wrap">
      {fail ? <div className="map-list"><p className="note">{t("mapFail")}</p>{zoneRows(list.slice(0, 30))}</div>
        : <Guard fallback={<div className="map-list"><p className="note">{t("mapFail")}</p>{zoneRows(list.slice(0, 30))}</div>}><Suspense fallback={loading}><ZoneMap key={offlineMap ? "local" : "net"} zones={zones} ask={ask} bestId={best?.zone.id ?? null} selected={selected} start={start} forceLocal={offlineMap} bottom={selected ? 330 : 140} onSelect={(z) => { setTall(false); nav({ zone: z }); }} onLocal={setLocal} onFail={() => setFail(true)} /></Suspense></Guard>}
      {local && !fail && <span className="local-tag">{t("offlineMap")}</span>}
      {list.length > 3 && !selected && !fail && <button className="map-toggle" onClick={() => setAll(!all)} aria-pressed={all}>{all ? t("showTop") : `${t("showAll")} ${list.length}`}</button>}

      {!list.length && !selected && <div className="map-empty"><Empty title={t("emptyZone")} sub={rec.outside ? `${t("outOfRange")} (${rec.outside})` : t("emptyZoneD")}>
        {rec.outside > 0 && <button className="btn" onClick={() => setState({ radius: null })}>{t("widen")}</button>}<a className="btn" href="#/restrictions">{t("editRes")}</a>
        {!ask && askZones.length > 0 && <button className="btn ghost" onClick={() => nav({ ask: true })}>{t("seeAsk")} ({nAsk})</button>}</Empty></div>}

      {!selected && list.length > 0 && !fail && <section className="peek" aria-label={t("zoneList")}>
        <button className="grip" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t("zoneList")}>{open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>
        {open && keys.length > 0 && <div className="chips">{keys.map((k) => <Chip key={k} tone="tan">{L(k)}</Chip>)}</div>}
        {nAsk > 0 && <div className="tabs" role="tablist"><button role="tab" aria-selected={!ask} onClick={() => nav({ ask: false })}>{t("matched")} {nMet}</button><button role="tab" aria-selected={ask} onClick={() => nav({ ask: true })}>{t("askTab")} {nAsk}</button></div>}
        {zoneRows(list.slice(0, open ? 3 : 1))}
        {open && !ask && rec.outside > 0 && <button className="link-btn out" onClick={() => setState({ radius: null })}>{t("outOfRange")} ({rec.outside}) · {t("widen")}</button>}</section>}

      {selected && <section className={`zone-sheet ${tall ? "tall" : ""}`} aria-label={zName(selected.zone, lang)}>
        <button className="grip" onClick={() => setTall(!tall)} aria-label={tall ? t("close") : t("more")}>{tall ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>
        <div className="sheet-head"><h2>{zName(selected.zone, lang)}</h2><button className="link-btn" onClick={() => nav({ zone: null })}>{t("close")}</button></div>
        <p className="meta">{selected.zone.id === rec.ranked[0]?.zone.id && <Chip tone="tan">{t("best")}</Chip>} {formatDistance(selected.dist)} ({t("straight")})</p>
        {!ask && selected.eligible.length > 0 && <><button className="why-btn" aria-expanded={why} onClick={() => { setWhy(!why); setTall(true); }}>{t("why")} <b>{(selected.score * 100).toFixed(0)}</b>/100</button>{why && <Why z={selected} />}</>}
        <div className="tabs" role="tablist"><button role="tab" aria-selected={!ask} onClick={() => nav({ zone: selected.zone.id, ask: false })}>{t("matched")} {selected.eligible.length}</button>{(selected.ask.length > 0 || ask) && <button role="tab" aria-selected={ask} onClick={() => nav({ zone: selected.zone.id, ask: true })}>{t("askTab")} {selected.ask.length}</button>}</div>
        {shown.length ? shown.slice(0, limit).map((s) => <RestaurantRow key={s.r.id} s={s} compact />) : <p className="note">{t("emptyZone")}</p>}
        {shown.length > limit && <button className="btn ghost wide" onClick={() => setLimit(limit + 20)}>{t("more")} ({shown.length - limit})</button>}
        {!ko && shown.length > 0 && <p className="note">{t("roman")}</p>}</section>}
    </div></div>;
}

/** 점수 다섯 항목과 각 항목에 쓰인 정보량을 함께 보여준다. */
function Why({ z }: { z: ZoneResult }) {
  const { t } = useT(), w = DEFAULT_CONFIG.weights, i = z.info;
  const rows = [
    ["p_count", z.parts.count, w.count, `${i.eligible} / ${i.total}${i.weighted !== i.eligible ? ` · ${t("counted")} ${i.weighted}` : ""}`], ["p_distance", z.parts.distance, w.distance, `${formatDistance(z.dist)}`],
    ["p_rating", z.parts.rating, w.rating, i.ratings ? `${i.bayes.toFixed(2)} · ${t("ratingInfo")} ${i.ratings}` : t("noRating")], ["p_diversity", z.parts.diversity, w.diversity, `${i.categories} ${t("kinds")}`], ["p_foreign", z.parts.foreign, w.foreign, `${i.foreignYes}/${i.eligible} ${t("foreignInfo")}`],
  ] as const;
  return <div className="why">{rows.map(([k, v, wt, info]) => <div key={k}><span>{t(k)} <small>{t("weight")} {Math.round(wt * 100)}%</small></span><span className="bar" role="img" aria-label={`${Math.round(v * 100)}%`}><i style={{ width: `${v * 100}%` }} /></span><small>{info}</small></div>)}
    <p className="note">{i.weighted !== i.eligible && `${t("halfWeight")}. `}{t("scoreNote")}</p></div>;
}
