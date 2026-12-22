import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, CircleCheck, Clock, ExternalLink, MapPin, MessageSquareText, Phone, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Chip, Done, Empty, photoOf, RestaurantRow, Sheet, Thumb } from "../components/ui";
import { useAccount } from "../lib/account";
import { api } from "../lib/api";
import { asset, loadDishes, useData, type Dish } from "../lib/data";
import { closedText } from "../lib/hours";
import { chainOf } from "../lib/chains";
import type { Check } from "../lib/diet";
import { formatDistance, haversine } from "../lib/geo";
import { attCat, foreignLangs, menuName, rName, useT, zName } from "../lib/i18n";
import { staffText } from "../lib/staff";
import { useRec } from "../lib/rec";
import { back, go } from "../lib/router";
import { setState, toggleMark, useStore } from "../lib/store";
import { BIT, type Attraction } from "../lib/types";

const NotFound = () => { const { t } = useT(); return <div className="screen center"><Empty title={t("notFound")}><a className="btn" href="#/home">{t("goHome")}</a></Empty></div>; };
const kakao = (name: string, p: { lat: number; lng: number }) => `https://map.kakao.com/link/map/${encodeURIComponent(name.replace(/,/g, " "))},${p.lat},${p.lng}`;
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

function CheckRow({ c }: { c: Check }) {
  const { t, L, N } = useT(), tone = c.status === "met" ? "green" : c.status === "not_met" ? "red" : c.status === "ask" ? "amber" : "gray";
  const badge = c.status === "met" ? (c.basis === "verified" ? t("met") : c.basis === "reported" ? t("reported") : t("estimated")) : t(c.status);
  const seen = new Set<string>(), ev = c.ev.filter((e) => { const k = e.s + e.w; return !seen.has(k) && seen.add(k); });
  return <li className="check"><div><b>{L(c.key)}</b><Chip tone={tone}>{badge}</Chip></div><p>{N(c.note)}</p>
    {ev.map((e) => <p key={e.s + e.w} className="ev"><b>{L(e.c)}</b> “{e.w}” <br /><a href={e.u} {...ext}>{e.s} <ExternalLink size={11} aria-hidden /></a>{e.t === "past" ? ` · ${t("pastScheme")}` : e.d && ` · ${e.d} ${t("asOf")}`} · {t("checked")} {e.k}</p>)}</li>;
}

interface Shared { count: number; average: number | null; items: { name: string; stars: number; safe: boolean | null; diet: string[]; ate: string; comment: string; at: string }[] }
function TravelerReviews({ id }: { id: string }) {
  const { t, L } = useT(), { server, sync } = useAccount(), [d, setD] = useState<Shared | null>(null);
  useEffect(() => { let live = true; if (server === "on" && sync !== "busy") api<Shared>("GET", `/places/${encodeURIComponent(id)}/reviews`).then((x) => live && setD(x)).catch(() => {}); return () => { live = false; }; }, [id, server, sync]);
  if (server !== "on" || !d) return null;
  return <section className="panel traveler"><h2>{t("travelerReviews")}{d.count > 0 && <small> ★ {d.average!.toFixed(1)} ({d.count})</small>}</h2>
    {d.items.map((r, i) => <div className="trv" key={i}><p><b>{r.name}</b> <span aria-label={`${r.stars}${t("stars")}`}>{"★".repeat(r.stars)}</span> <small>{r.at}</small></p><span className="chips">{r.safe !== null && <Chip tone={r.safe ? "green" : "red"}>{t(r.safe ? "suited" : "unsuited")}</Chip>}{r.diet.map((x) => <Chip key={x} tone="gray">{L(x)}</Chip>)}</span>{r.ate && <p>{r.ate}</p>}{r.comment && <p>{r.comment}</p>}</div>)}
    <p className="note">{t(d.count ? "travelerNote" : "noTraveler")}</p></section>;
}

export function RestaurantDetail({ id }: { id: string }) {
  const { t, lang, ko, L } = useT(), data = useData(), rec = useRec(), s = rec.byId.get(id), prefs = useStore((x) => x.prefs);
  const saved = useStore((x) => x.saved.some((m) => m.id === id)), visited = useStore((x) => x.visited.some((m) => m.id === id)), review = useStore((x) => x.reviews.find((r) => r.rid === id));
  const [flash, setFlash] = useState(false), [card, setCard] = useState(false), [only, setOnly] = useState(false), [n, setN] = useState(12), [dishes, setDishes] = useState<Record<string, Dish>>({});
  useEffect(() => { if (s) setState((x) => ({ recent: [id, ...x.recent.filter((r) => r !== id)].slice(0, 12) })); }, [id, !!s]);
  useEffect(() => { if (s?.r.m.length) loadDishes().then(setDishes); }, [s]);
  useEffect(() => { if (!flash) return; const h = setTimeout(() => go(`nearby/${encodeURIComponent(id)}`), 1200); return () => clearTimeout(h); }, [flash, id]);
  if (!s) return <NotFound />;
  if (flash) return <Done title={t("savedTitle")} sub={t("savedSub")} />;

  const { r, e } = s, osm = data.osm[r.id], src = (i: number) => data.meta.sources[i], restricted = e.checks.length > 0, okSet = new Set(e.okMenus), showOk = e.checks.some((c) => ["no_pork", "no_beef", "no_seafood", "low_spice"].includes(c.key));
  // 가격이 하나도 없으면 줄마다 되풀이하지 않고 아래에 한 번만 알린다.
  const priced = r.m.some((m) => m[1]);
  const menus = r.m.map((m, i) => [m, i] as const).filter(([, i]) => !only || okSet.has(i));
  const hours = r.hrs || r.kto?.hours || osm?.hrs, langs = [...new Set((r.fo ?? []).flatMap((f) => f.l ?? []))], survey = r.fo?.find((f) => f.k === "survey");
  const off = r.off && closedText(r.off, lang), chain = chainOf(r.n), menuSrc = [...new Set(r.m.map((m) => m[4]))].map(src);
  const useSaved = () => { setState((x) => ({ saved: toggleMark(x.saved, id) })); if (!saved) setFlash(true); };
  return <div className="screen detail"><div className="hero">{r.ph ? <img src={asset(photoOf(r)!)} alt={rName(r, lang)} /> : <Thumb cat={r.c} className="hero-cat" />}<button className="hero-back" onClick={() => back("map")} aria-label={t("back")}><ArrowLeft size={22} /></button></div>
    <div className="detail-body"><h1>{rName(r, lang)}</h1>{!ko && <p className="sub ko-name" lang="ko">{r.n}</p>}
      <p className="rating">{r.rt ? <><Star size={16} fill="#f6b73c" stroke="#f6b73c" aria-hidden /> <b>{r.rt.avg.toFixed(1)}</b> <small>({r.rt.n}) {t("ratingSrc")}, ~{r.rt.to.slice(0, 7)}</small></> : <small>{t("noRatingShort")}</small>} <small>· {formatDistance(s.dist)} ({t("straight")})</small></p>
      {ko && r.intro && <p className="intro">{r.intro}</p>}
      <div className="chips"><Chip>{L(r.c)}</Chip>{(r.tags ?? []).map(([k]) => <Chip key={k} tone="gray">{L(k)}</Chip>)}{survey && <Chip tone={survey.v ? "green" : "gray"}>{L(survey.v ? "survey" : "survey0")}</Chip>}{langs.length > 0 && <Chip>{L("lang")}: {foreignLangs(langs, lang)}</Chip>}{r.fo?.some((f) => f.k === "kto_guide") && <Chip tone="gray">{L("kto_guide")}</Chip>}</div>
      <ul className="facts"><li><MapPin size={18} aria-hidden /><span>{ko ? r.addr : r.addrEn}{!ko && <small lang="ko">{r.addr}</small>}<a className="directions" href={kakao(r.n, r)} {...ext}>{t("openMap")} <ExternalLink size={12} aria-hidden /></a></span></li>
        {r.tel && <li><Phone size={18} aria-hidden /><a href={`tel:${r.tel}`}>{r.tel}</a></li>}
        {(hours || r.off) && <li><Clock size={18} aria-hidden /><span>{hours}{hours && hours === r.kto?.hours && " (2021)"}{r.off && <small>{t("closed")}: {off ?? <span lang="ko">{r.off}</span>}</small>}</span></li>}</ul>
      <div className="actions"><button aria-pressed={saved} onClick={useSaved}>{saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {t(saved ? "savedBtn" : "save")}</button><button aria-pressed={visited} onClick={() => setState((x) => ({ visited: toggleMark(x.visited, id) }))}><CircleCheck size={16} /> {t(visited ? "visitedBtn" : "visit")}</button></div>
      {visited && <a className="review-link" href={`#/review/${encodeURIComponent(id)}`}>{t(review ? "editReview" : "writeReview")} <ArrowRight size={14} aria-hidden /></a>}

      <section className="panel"><h2>{t("dietInfo")}</h2>{restricted ? <ul className="checks">{e.checks.map((c) => <CheckRow key={c.key} c={c} />)}</ul> : r.ev?.length ? <ul className="checks">{r.ev.filter((x, i, a) => a.findIndex((y) => y.s === x.s && y.w === x.w) === i).map((x) => <li className="check" key={x.s + x.w}><p className="ev"><b>{L(x.c)}</b> “{x.w}”<br /><a href={x.u} {...ext}>{x.s}</a>{x.t === "past" ? ` · ${t("pastScheme")}` : x.d && ` · ${x.d}`}</p></li>)}</ul> : <p className="note">{t("noPrefs")} · <a href="#/restrictions">{t("editRes")}</a></p>}
        {restricted && <button className="btn wide" onClick={() => setCard(true)}><MessageSquareText size={16} aria-hidden /> {t("staffCard")}</button>}{chain && <p className="note"><a className="chain" href={chain.url} {...ext}>{t("allergenTable").replace("{x}", chain.brand)} <ExternalLink size={12} aria-hidden /></a><br />{t("allergenNote")}</p>}<p className="note">{t("safety")}</p></section>

      <section className="panel menu"><div className="sheet-head"><h2>{t("menu")}</h2>{showOk && okSet.size > 0 && okSet.size < r.m.length && <label className="switch"><input type="checkbox" checked={only} onChange={(x) => setOnly(x.target.checked)} /> {t("onlyOk")} {okSet.size}</label>}</div>
        {r.m.length ? <>{menus.slice(0, n).map(([m, i]) => { const tn = menuName(m, lang, data.menuI18n), d = dishes[m[3]]?.[lang === "ko" || lang === "ja" || lang === "zh" ? lang : "en"]; return <div className={`menu-row ${showOk && okSet.has(i) ? "ok" : ""}`} key={i}><span><b>{tn || m[0]}</b>{tn && <small lang="ko">{m[0]}</small>}{d && <small className="dish">{d}</small>}<span className="mtags">{(["pork", "beef", "spicy"] as const).filter((x) => m[2] & BIT[x]).map((x) => <i key={x}>{L(x)}</i>)}</span></span>{m[1] ? <em>{m[1].toLocaleString()}{t("won")}</em> : priced && <small className="no-price">{t("priceUnknown")}</small>}</div>; })}
          {menus.length > n && <button className="btn ghost wide" onClick={() => setN(99)}>{t("more")} ({menus.length - n})</button>}{showOk && okSet.size > 0 && <p className="note"><i className="key" /> {t("okMenu")}</p>}<p className="note">{!priced && `${t("priceUnknown")} · `}{t("menuNote")}</p></> : r.kto?.menu ? <p>{r.kto.menu}{r.kto.price && <small className="sub"> · {r.kto.price}</small>}<small className="note"> ({t("source")}: KTO, 2021-12)</small></p> : <p className="note">{t("noMenu")}</p>}</section>

      <TravelerReviews id={id} />
      <section className="sources"><b>{t("source")}</b><p>{t("operating")}: {src(r.op[0]).title} ({r.op[1]})</p>{menuSrc.map((x) => <p key={x.id}>{t("menu")}: <a href={x.url} {...ext}>{x.title}</a></p>)}{osm && <p>© <a href="https://www.openstreetmap.org/copyright" {...ext}>OpenStreetMap contributors</a> (ODbL){osm.hrs && hours === osm.hrs && ` · ${t("hours")}`}</p>}{!ko && r.ens === "roman" && <p>{t("roman")}</p>}</section></div>
    {card && <Sheet title={t("staffCard")} onClose={() => setCard(false)}><div className="staff" lang="ko">{staffText(prefs).map((x) => <p key={x}>{x}</p>)}</div><p className="note">{t("staffHint")}</p></Sheet>}</div>;
}

const AttCard = ({ a, d }: { a: Attraction; d: number }) => { const { lang } = useT(); return <a className="photo-card" href={`#/a/${a.id}`}>{a.img ? <img src={asset(`places/${a.img}.webp`)} alt="" /> : <Thumb cat={a.c} className="card-cat" />}<span>{zName(a, lang)}<small>{attCat(a.c, lang)} · {formatDistance(d)}</small></span></a>; };
const nearest = (list: Attraction[], p: { lat: number; lng: number }, k: number, skip?: string) => list.filter((a) => a.id !== skip && a.c !== "prayer").map((a) => ({ a, d: haversine(a, p) })).sort((x, y) => x.d - y.d).slice(0, k);

export function Nearby({ id }: { id: string }) {
  const { t } = useT(), data = useData(), rec = useRec(), s = rec.byId.get(id), list = useMemo(() => { if (!s) return []; const [a, ...rest] = nearest(data.attractions, s.r, 200); return [a, rest.find((x) => x.a.img && x.d < 3000) ?? rest[0]]; /* 가장 가까운 곳 + 사진이 있는 가까운 곳 */ }, [s, data]);
  if (!s) return <NotFound />;
  return <div className="screen nearby"><h1>{t("nearby")}</h1>{list.map(({ a, d }) => <AttCard key={a.id} a={a} d={d} />)}<div className="two-links"><button onClick={() => go(`r/${encodeURIComponent(id)}`, true)}>← {t("noThanks")}</button><button className="red" onClick={() => go(`spots?tab=att&near=${encodeURIComponent(id)}`)}>{t("viewMore")} →</button></div></div>;
}

export function AttractionDetail({ id }: { id: string }) {
  const { t, lang, ko, L } = useT(), data = useData(), rec = useRec(), a = data.attractions.find((x) => x.id === id), saved = useStore((x) => x.saved.some((m) => m.id === id)), start = useStore((x) => x.start);
  const food = useMemo(() => (a ? [...rec.byId.values()].filter((s) => s.e.status === "met").map((s) => ({ ...s, dist: haversine(a, s.r) })).sort((x, y) => x.dist - y.dist).slice(0, 5) : []), [a, rec]);
  if (!a) return <NotFound />;
  const src = data.meta.sources[a.s];
  return <div className="screen detail"><div className="hero">{a.img ? <img src={asset(`places/${a.img}.webp`)} alt={zName(a, lang)} /> : <Thumb cat={a.c} className="hero-cat" />}<button className="hero-back" onClick={() => back("spots")} aria-label={t("back")}><ArrowLeft size={22} /></button></div>
    <div className="detail-body"><h1>{zName(a, lang)}</h1>{!ko && <p className="sub ko-name" lang="ko">{a.ko}</p>}<div className="chips"><Chip tone="tan">{L(a.c)}</Chip></div><p className="meta">{formatDistance(haversine(start, a))} ({t("straight")})</p>
      <ul className="facts"><li><MapPin size={18} aria-hidden /><span><span lang="ko">{a.addr}</span><a href={kakao(a.ko, a)} {...ext}>{t("openMap")} <ExternalLink size={12} aria-hidden /></a></span></li>{a.hp && <li><ExternalLink size={18} aria-hidden /><a href={a.hp} {...ext}>{t("website")}</a></li>}</ul>
      <div className="actions"><button aria-pressed={saved} onClick={() => setState((x) => ({ saved: toggleMark(x.saved, id) }))}>{saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {t(saved ? "savedBtn" : "savePlace")}</button></div>
      {a.c === "prayer" && <p className="note warn">{t("prayerNote")}</p>}{a.desc && <section className="panel">{!ko && <p className="note">{t("descKo")}</p>}<p lang="ko">{a.desc}</p></section>}
      <section className="panel"><h2>{t("nearFood")}</h2>{food.length ? food.map((s) => <RestaurantRow key={s.r.id} s={s} />) : <p className="note">{t("emptyZone")}</p>}</section>
      <section className="sources"><b>{t("source")}</b><p><a href={src.url} {...ext}>{src.title}</a> · {src.provider}</p></section></div></div>;
}
