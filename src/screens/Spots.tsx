import { Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Chip, Empty, Header, RestaurantRow, Thumb } from "../components/ui";
import { useAccount } from "../lib/account";
import { api } from "../lib/api";
import { chainOf } from "../lib/chains";
import { loadBase, useData, type BaseHit } from "../lib/data";
import { formatDistance, haversine } from "../lib/geo";
import { menuName, useT, zName } from "../lib/i18n";
import { useRec } from "../lib/rec";
import { go, useRoute } from "../lib/router";
import { useStore } from "../lib/store";

const norm = (s: string) => s.toLowerCase().replace(/[\s·.\-]/g, "");
export function Spots() {
  const { t, lang, L, ko } = useT(), data = useData(), rec = useRec(), { query } = useRoute(), start = useStore((s) => s.start);
  const att = query.get("tab") === "att", near = rec.byId.get(query.get("near") ?? "")?.r, from = near ?? start;
  const [q, setQ] = useState(""), [ask, setAsk] = useState(false), [cat, setCat] = useState(""), [n, setN] = useState(30), [base, setBase] = useState<BaseHit[] | null>(null), [bstate, setB] = useState("");
  const dq = norm(useDeferredValue(q));
  const tab = (a: boolean) => { setCat(""); setN(30); go(a ? "spots?tab=att" : "spots", true); };

  const rest = useMemo(() => {
    if (att) return [];
    const hit = [...rec.byId.values()].filter((s) => (s.e.status === "met" || (ask && s.e.status === "ask")) && (!cat || s.r.c === cat) && (!dq || norm(s.r.n + s.r.en + s.r.dong + s.r.addrEn + (s.r.street ?? "")).includes(dq) || s.r.m.some((m) => norm(m[0] + menuName(m, lang, data.menuI18n)).includes(dq))));
    return hit.sort((a, b) => Number(b.e.status === "met") - Number(a.e.status === "met") || a.dist - b.dist || (a.r.id < b.r.id ? -1 : 1));
  }, [att, rec, ask, cat, dq, lang, data]);
  const atts = useMemo(() => (att ? data.attractions.filter((a) => (!cat || a.c === cat) && (!dq || norm(a.ko + a.en).includes(dq))).map((a) => ({ a, d: haversine(from, a) })).sort((x, y) => x.d - y.d) : []), [att, data, cat, dq, from]);
  const cats = att ? ["nature", "heritage", "market", "street", "culture", "theme", "prayer"] : ["korean", "bbq", "noodle", "soup", "seafood", "chicken", "chinese", "japanese", "western", "asian", "cafe", "bakery", "snack", "pub"];
  const found = useMemo(() => { if (!base || dq.length < 2) return []; const known = new Set(data.restaurants.map((r) => r.n)); return base.filter((b) => norm(b.name).includes(dq) && !known.has(b.name)).slice(0, 30); }, [base, dq, data]);
  // 서버가 있으면 DB에서 찾고, 없거나 연결이 끊기면 앱에 든 전체 목록에서 찾는다.
  const { server } = useAccount(), [remote, setRemote] = useState<{ q: string; items: BaseHit[] } | null>(null), online = server === "on" && bstate !== "local";
  useEffect(() => { if (!online || att || dq.length < 2) return; let live = true; const id = setTimeout(() => api<{ items: { name: string; category: string; gu: string; address: string; lat: number; lng: number }[] }>("GET", `/restaurants?q=${encodeURIComponent(dq)}`).then((x) => live && setRemote({ q: dq, items: x.items.map((b) => ({ name: b.name, cat: b.category, gu: b.gu, addr: b.address, lat: b.lat, lng: b.lng })) })).catch(() => live && setB("local")), 300); return () => { live = false; clearTimeout(id); }; }, [online, att, dq]);
  const hits = online ? (remote?.q === dq ? remote.items : null) : base ? found : null;
  const loadAll = () => { setB("load"); loadBase(data.meta).then((b) => { setBase(b); setB(""); }).catch(() => setB("fail")); };
  const total = att ? atts.length : rest.length;

  return <div className="screen with-nav spots"><Header title={t("spots")} />
    <div className="tabs big" role="tablist"><button role="tab" aria-selected={!att} onClick={() => tab(false)}>{t("restaurants")}</button><button role="tab" aria-selected={att} onClick={() => tab(true)}>{t("attractions")}</button></div>
    <label className="search"><Search size={18} aria-hidden /><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(30); }} placeholder={t("search")} aria-label={t("search")} /></label>
    <div className="cat-scroll">{cats.map((c) => <button key={c} aria-pressed={cat === c} onClick={() => { setCat(cat === c ? "" : c); setN(30); }}>{L(c)}</button>)}</div>
    <div className="list-head"><span role="status">{total.toLocaleString()}{t("results")}</span>{!att && rec.counts.ask > 0 && <label className="switch"><input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} /> {t("includeAsk")}</label>}{near && <Chip tone="tan">{ko ? near.n : near.en}</Chip>}</div>
    {att ? atts.slice(0, n).map(({ a, d }) => <a className="row" key={a.id} href={`#/a/${a.id}`}><Thumb photo={a.img && `places/${a.img}.webp`} cat={a.c} /><span className="row-main"><strong>{zName(a, lang)}</strong>{!ko && <small className="sub">{a.ko}</small>}<span className="chips"><Chip tone="tan">{L(a.c)}</Chip></span><span className="meta">{formatDistance(d)}</span></span></a>) : rest.slice(0, n).map((s) => <RestaurantRow key={s.r.id} s={s} />)}
    {total > n && <button className="btn ghost wide" onClick={() => setN(n + 30)}>{t("more")}</button>}
    {!total && <Empty title={t(dq || att ? "noResult" : "emptyZone")} sub={dq || att ? undefined : t("emptyZoneD")}>{!att && <a className="btn" href="#/restrictions">{t("editRes")}</a>}</Empty>}
    {!att && dq.length >= 2 && <section className="base">{hits ? <><p className="note">{t("baseNote")}</p>{hits.map((b, i) => <div className="row plain" key={i}><Thumb cat={b.cat} /><span className="row-main"><strong>{b.name}</strong><small className="sub">{b.gu} · {b.addr}</small><span className="chips"><Chip tone="gray">{t("unknown")}</Chip></span>{chainOf(b.name) && <a className="chain" href={chainOf(b.name)!.url} target="_blank" rel="noopener noreferrer">{t("allergenTable").replace("{x}", chainOf(b.name)!.brand)}</a>}</span></div>)}{!hits.length && <p className="note">{t("noResult")}</p>}</> : online ? <p className="note" role="status">{t("loading")}</p> : <button className="btn ghost wide" disabled={bstate === "load"} onClick={loadAll}>{bstate === "load" ? t("loading") : bstate === "fail" ? `${t("baseFail")} · ${t("retry")}` : t("searchAll")}</button>}</section>}</div>;
}
