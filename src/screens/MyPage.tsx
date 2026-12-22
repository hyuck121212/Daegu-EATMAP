import { ChevronRight, Star, Trash2, UserRound } from "lucide-react";
import { useState } from "react";
import { Chip, Empty, Header, photoOf, Sheet, Thumb } from "../components/ui";
import { useData } from "../lib/data";
import { activeKeys } from "../lib/diet";
import { rName, useT, zName } from "../lib/i18n";
import { useRec } from "../lib/rec";
import { back, go } from "../lib/router";
import { setState, storageOk, toggleMark, upsertReview, useStore, wipe, type Mark } from "../lib/store";
import { LanguagePicker } from "./Onboarding";

function Item({ id, kind, date }: { id: string; kind?: "saved" | "visited"; date?: string }) {
  const { t, lang } = useT(), data = useData(), r = useRec().byId.get(id)?.r, a = r ? undefined : data.attractions.find((x) => x.id === id), reviewed = useStore((s) => s.reviews.some((x) => x.rid === id)), [ask, setAsk] = useState(false);
  const name = r ? rName(r, lang) : a ? zName(a, lang) : t("notFound");
  return <div className="item"><a className="row compact" href={r ? `#/r/${encodeURIComponent(id)}` : a ? `#/a/${id}` : undefined}><Thumb photo={r ? photoOf(r) : a?.img && `places/${a.img}.webp`} cat={r?.c ?? a?.c ?? ""} /><span className="row-main"><strong>{name}</strong>{date && <small className="sub">{date.slice(0, 10)}</small>}</span></a>
    {kind && <div className="item-actions">{kind === "visited" && r && <a href={`#/review/${encodeURIComponent(id)}`}>{t(reviewed ? "editReview" : "writeReview")}</a>}<button className="icon-btn small" aria-label={`${name} ${t("remove")}`} onClick={() => setAsk(true)}><Trash2 size={16} /></button></div>}
    {ask && kind && <Sheet title={t("removeQ")} onClose={() => setAsk(false)}><p>{name}</p><div className="sheet-actions"><button className="btn ghost" onClick={() => setAsk(false)}>{t("cancel")}</button><button className="btn" onClick={() => setState((s) => ({ [kind]: toggleMark(s[kind], id) }))}>{t("remove")}</button></div></Sheet>}</div>;
}
function List({ kind, list, empty }: { kind: "saved" | "visited"; list: Mark[]; empty: string }) {
  const { t } = useT();
  return <div className="screen with-nav"><Header title={t(kind)} />{list.length ? <div className="pad">{list.map((m) => <Item key={m.id} id={m.id} kind={kind} date={m.at} />)}</div> : <div className="fill"><Empty title={empty}><a className="btn" href="#/map">{t("explore")}</a></Empty></div>}</div>;
}
export const Saved = () => { const { t } = useT(); return <List kind="saved" list={useStore((s) => s.saved)} empty={t("emptySaved")} />; };
export const Visited = () => { const { t } = useT(); return <List kind="visited" list={useStore((s) => s.visited)} empty={t("emptyVisited")} />; };

export function MyPage() {
  const { t, L, lang } = useT(), s = useStore((x) => x), keys = activeKeys(s.prefs), rec = useRec(), [ask, setAsk] = useState(false);
  return <div className="screen with-nav mypage"><Header title={t("mypage")} />{!storageOk && <p className="toast" role="alert">{t("storageFail")}</p>}
    <section className="card profile"><span className="avatar"><UserRound size={26} aria-hidden /></span><div><b>{s.profile?.nick || t("guest")}</b>{s.profile?.from && <small>{s.profile.from}</small>}</div><a href="#/signup">{t("editProfile")}</a></section>
    <section className="card"><h2>{t("resTitle")}</h2><div className="chips col">{keys.length ? keys.map((k) => <Chip key={k} tone="tan">{L(k)}</Chip>) : <span className="note">{t("none")}</span>}</div><a className="right-link" href="#/restrictions">{t("editRes")}</a></section>
    <section className="card"><h2>{t("recent")}</h2>{s.recent.length ? s.recent.slice(0, 4).map((id) => <Item key={id} id={id} />) : <p className="note">{t("none")}</p>}</section>
    <section className="card"><h2>{t("myReviews")}</h2>{s.reviews.length ? s.reviews.map((r) => { const x = rec.byId.get(r.rid)?.r; return <a className="review-row" key={r.rid} href={`#/review/${encodeURIComponent(r.rid)}`}><b>{x ? rName(x, lang) : t("notFound")}</b><span aria-label={`${r.stars}${t("stars")}`}>{"★".repeat(r.stars)}<i>{"★".repeat(5 - r.stars)}</i></span>{(r.ate || r.comment) && <small>{[r.ate, r.comment].filter(Boolean).join(" · ")}</small>}</a>; }) : <p className="note">{t("none")}</p>}</section>
    <section className="card settings"><h2>{t("settings")}</h2><div className="set"><span>{t("lang")}</span><LanguagePicker /></div><label className="set"><span>{t("offlineToggle")}<small>{t("offlineToggleD")}</small></span><input type="checkbox" checked={s.offlineMap} onChange={(e) => setState({ offlineMap: e.target.checked })} /></label>
      <a className="set" href="#/about"><span>{t("about")}</span><ChevronRight size={18} /></a><button className="set danger" onClick={() => setAsk(true)}><span>{t("wipe")}</span><Trash2 size={16} /></button></section>
    {ask && <Sheet title={t("wipe")} onClose={() => setAsk(false)}><p>{t("wipeQ")}</p><div className="sheet-actions"><button className="btn ghost" onClick={() => setAsk(false)}>{t("cancel")}</button><button className="btn red" onClick={() => { wipe(); go("welcome", true); }}>{t("remove")}</button></div></Sheet>}</div>;
}

const DIET = ["halal", "hindu", "vegan", "allergy", "low_spice"];
export function ReviewForm({ id }: { id: string }) {
  const { t, L, lang } = useT(), r = useRec().byId.get(id)?.r, old = useStore((s) => s.reviews.find((x) => x.rid === id));
  const [safe, setSafe] = useState<boolean | null>(old?.safe ?? null), [diet, setDiet] = useState<string[]>(old?.diet ?? []), [ate, setAte] = useState(old?.ate ?? ""), [comment, setC] = useState(old?.comment ?? ""), [stars, setStars] = useState(old?.stars ?? 0), [err, setErr] = useState(false);
  if (!r) return <div className="screen center"><Empty title={t("notFound")} /></div>;
  const submit = () => { if (!stars) { setErr(true); return; } setState((s) => ({ reviews: upsertReview(s.reviews, { rid: id, safe, diet, ate: ate.trim(), comment: comment.trim(), stars, at: new Date().toISOString() }), visited: s.visited.some((m) => m.id === id) ? s.visited : toggleMark(s.visited, id) })); go("mypage"); };
  return <form className="screen review" onSubmit={(e) => { e.preventDefault(); submit(); }}><Header title={t("review")} onBack /><div className="row compact head"><Thumb photo={photoOf(r)} cat={r.c} /><strong>{rName(r, lang)}</strong></div>
    <fieldset className="box"><legend>{t("safeQ")}</legend><div className="yn">{[true, false].map((v) => <button type="button" key={String(v)} aria-pressed={safe === v} onClick={() => setSafe(safe === v ? null : v)}>{t(v ? "yes" : "no")}</button>)}</div></fieldset>
    <fieldset className="box"><legend>{t("dietQ")}</legend><div className="dq">{DIET.map((d) => <button type="button" key={d} aria-pressed={diet.includes(d)} onClick={() => setDiet(diet.includes(d) ? diet.filter((x) => x !== d) : [...diet, d])}>{L(d)}</button>)}</div></fieldset>
    <label className="box"><span>{t("ateQ")}</span><input value={ate} maxLength={100} onChange={(e) => setAte(e.target.value)} /></label>
    <label className="box"><span className="sr">{t("comments")}</span><textarea rows={5} value={comment} maxLength={1000} placeholder={t("comments")} onChange={(e) => setC(e.target.value)} /></label>
    <div className="stars" role="radiogroup" aria-label={t("stars").trim()}>{[1, 2, 3, 4, 5].map((n) => <button type="button" role="radio" aria-checked={stars === n} aria-label={`${n}${t("stars")}`} key={n} onClick={() => { setStars(n); setErr(false); }}><Star size={28} fill={n <= stars ? "#f0a040" : "none"} stroke={n <= stars ? "#f0a040" : "#999"} /></button>)}</div>
    {err && <p className="error" role="alert">{t("needStars")}</p>}<button className="pill" type="submit">{t("submit")}</button>{old && <button type="button" className="link-btn" onClick={() => { setState((s) => ({ reviews: s.reviews.filter((x) => x.rid !== id) })); back("mypage"); }}>{t("remove")}</button>}<p className="note">{t("reviewNote")}</p></form>;
}
