import { ChevronRight, Star, Trash2, UserRound } from "lucide-react";
import { useState } from "react";
import { Chip, Empty, FoodIcon, Header, Sheet, Thumb, photoOf } from "../components/ui";
import { useData } from "../lib/data";
import { activeKeys } from "../lib/diet";
import { rName, useT, zName } from "../lib/i18n";
import { useRec } from "../lib/rec";
import { back, go } from "../lib/router";
import { NO_PREFS } from "../lib/types";
import { setState, storageOk, toggleMark, upsertReview, useStore, wipe, type Mark } from "../lib/store";
import { changePassword, deleteAccount, logout, updateMe, useAccount } from "../lib/account";
import { LanguagePicker, useSubmit } from "./Onboarding";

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

function AccountCard() {
  const { t } = useT(), { server, user, sync } = useAccount(), [sheet, setSheet] = useState<"" | "pw" | "del">(""), [a, setA] = useState(""), [b, setB] = useState(""), [done, setDone] = useState(false);
  const close = () => { setSheet(""); setA(""); setB(""); };
  const pw = useSubmit(async () => { await changePassword(a, b); close(); setDone(true); }), del = useSubmit(async () => { await deleteAccount(a); go("welcome", true); }), out = useSubmit(async () => { await logout(); go("welcome", true); }), diet = useSubmit(() => updateMe({ dietConsent: !user?.dietConsent }));
  if (server !== "on") return null;
  if (!user) return <section className="card"><h2>{t("account")}</h2><p className="note">{t("loginPrompt")}</p><div className="sheet-actions"><a className="btn ghost" href="#/signup">{t("signUpLink")}</a><a className="btn" href="#/welcome">{t("signInLink")}</a></div></section>;
  const err = out.err || diet.err, f = sheet === "pw" ? pw : del;
  return <section className="card settings"><h2>{t("account")}</h2><p className="set"><span>{user.email}<small role="status" data-sync={sync}>{t(sync === "idle" ? "syncOk" : sync === "busy" ? "syncBusy" : "syncOff")}</small></span></p>
    <label className="set"><span>{t("dietSync")}<small>{t("dietSyncD")}</small></span><input type="checkbox" checked={user.dietConsent} disabled={diet.busy} onChange={diet.submit} /></label>
    <button className="set" onClick={() => { setDone(false); setSheet("pw"); }}><span>{t("changePw")}</span><ChevronRight size={18} /></button><button className="set" disabled={out.busy} onClick={out.submit}><span>{t("logout")}</span><ChevronRight size={18} /></button><button className="set danger" onClick={() => setSheet("del")}><span>{t("delAcc")}</span><Trash2 size={16} /></button>
    {err && <p className="error" role="alert">{t(err)}</p>}{done && <p className="note" role="status">{t("pwChanged")}</p>}
    {sheet && <Sheet title={t(sheet === "pw" ? "changePw" : "delAcc")} onClose={close}><form onSubmit={f.submit} noValidate>{sheet === "del" && <p>{t("delAccQ")}</p>}
      <input className="field in-sheet" type="password" value={a} onChange={(e) => setA(e.target.value)} maxLength={128} placeholder={t("curPw")} aria-label={t("curPw")} autoComplete="current-password" />
      {sheet === "pw" && <input className="field in-sheet" type="password" value={b} onChange={(e) => setB(e.target.value)} maxLength={128} placeholder={t("nextPw")} aria-label={t("nextPw")} autoComplete="new-password" />}
      {f.err && <p className="error" role="alert">{t(f.err)}</p>}<div className="sheet-actions"><button type="button" className="btn ghost" onClick={close}>{t("cancel")}</button><button className={`btn ${sheet === "del" ? "red" : ""}`} disabled={f.busy}>{t(sheet === "pw" ? "saveBtn" : "delAcc")}</button></div></form></Sheet>}</section>;
}

const DIET_ICON: Record<string, string> = { halal: "halal", hindu: "hindu", vegan: "vegan", vegetarian: "vegan", low_spice: "spice" };
export function MyPage() {
  const { t, L, lang } = useT(), s = useStore((x) => x), keys = activeKeys(s.prefs), rec = useRec(), { user } = useAccount(), [ask, setAsk] = useState(false);
  // 회원은 로그인한 채로 기록만 비운다. 비운 내용은 서버에도 반영된다.
  const erase = () => { if (user) { setState({ saved: [], visited: [], reviews: [], recent: [], prefs: NO_PREFS }); setAsk(false); } else { wipe(); go("welcome", true); } };
  return <div className="screen with-nav mypage"><Header title={t("mypage")} />{!storageOk && <p className="toast" role="alert">{t("storageFail")}</p>}
    <section className="card profile"><span className="avatar"><UserRound size={26} aria-hidden /></span><div><b>{s.profile?.nick || t("guest")}</b>{s.profile?.from && <small>{s.profile.from}</small>}</div><a href="#/profile">{t("editProfile")}</a></section><AccountCard />
    <section className="card"><h2>{t("resTitle")}</h2><div className="chips col">{keys.length ? keys.map((k) => <Chip key={k} tone="tan">{DIET_ICON[k] && <FoodIcon k={DIET_ICON[k]} />}{L(k)}</Chip>) : <span className="note">{t("none")}</span>}</div><a className="right-link" href="#/restrictions">{t("editRes")}</a></section>
    <section className="card"><h2>{t("recent")}</h2>{s.recent.length ? s.recent.slice(0, 4).map((id) => <Item key={id} id={id} />) : <p className="note">{t("none")}</p>}</section>
    <section className="card"><h2>{t("myReviews")}</h2>{s.reviews.length ? s.reviews.map((r) => { const x = rec.byId.get(r.rid)?.r; return <a className="review-row" key={r.rid} href={`#/review/${encodeURIComponent(r.rid)}`}><b>{x ? rName(x, lang) : t("notFound")}</b><span aria-label={`${r.stars}${t("stars")}`}>{"★".repeat(r.stars)}<i>{"★".repeat(5 - r.stars)}</i></span>{(r.ate || r.comment) && <small>{[r.ate, r.comment].filter(Boolean).join(" · ")}</small>}</a>; }) : <p className="note">{t("none")}</p>}</section>
    <section className="card settings"><h2>{t("settings")}</h2><div className="set"><span>{t("lang")}</span><LanguagePicker /></div>{t("aiTranslated") && <p className="note">{t("aiTranslated")}</p>}<label className="set"><span>{t("offlineToggle")}<small>{t("offlineToggleD")}</small></span><input type="checkbox" checked={s.offlineMap} onChange={(e) => setState({ offlineMap: e.target.checked })} /></label>
      <a className="set" href="#/about"><span>{t("about")}</span><ChevronRight size={18} /></a><button className="set danger" onClick={() => setAsk(true)}><span>{t("wipe")}</span><Trash2 size={16} /></button></section>
    {ask && <Sheet title={t("wipe")} onClose={() => setAsk(false)}><p>{t("wipeQ")}</p><div className="sheet-actions"><button className="btn ghost" onClick={() => setAsk(false)}>{t("cancel")}</button><button className="btn red" onClick={erase}>{t("remove")}</button></div></Sheet>}</div>;
}

const DIET = ["halal", "hindu", "vegan", "allergy", "low_spice"];
export function ReviewForm({ id }: { id: string }) {
  const { t, L, lang } = useT(), r = useRec().byId.get(id)?.r, old = useStore((s) => s.reviews.find((x) => x.rid === id)), { user } = useAccount(), [share, setShare] = useState(old?.share ?? false);
  const [safe, setSafe] = useState<boolean | null>(old?.safe ?? null), [diet, setDiet] = useState<string[]>(old?.diet ?? []), [ate, setAte] = useState(old?.ate ?? ""), [comment, setC] = useState(old?.comment ?? ""), [stars, setStars] = useState(old?.stars ?? 0), [err, setErr] = useState(false);
  if (!r) return <div className="screen center"><Empty title={t("notFound")} /></div>;
  const submit = () => { if (!stars) { setErr(true); return; } setState((s) => ({ reviews: upsertReview(s.reviews, { rid: id, safe, diet, ate: ate.trim(), comment: comment.trim(), stars, share: !!user && share, at: new Date().toISOString() }), visited: s.visited.some((m) => m.id === id) ? s.visited : toggleMark(s.visited, id) })); go("mypage"); };
  return <form className="screen review" onSubmit={(e) => { e.preventDefault(); submit(); }}><Header title={t("review")} onBack /><div className="row compact head"><Thumb photo={photoOf(r)} cat={r.c} /><strong>{rName(r, lang)}</strong></div>
    <fieldset className="box"><legend>{t("safeQ")}</legend><div className="yn">{[true, false].map((v) => <button type="button" key={String(v)} aria-pressed={safe === v} onClick={() => setSafe(safe === v ? null : v)}>{t(v ? "yes" : "no")}</button>)}</div></fieldset>
    <fieldset className="box"><legend>{t("dietQ")}</legend><div className="dq">{DIET.map((d) => <button type="button" key={d} aria-pressed={diet.includes(d)} onClick={() => setDiet(diet.includes(d) ? diet.filter((x) => x !== d) : [...diet, d])}>{L(d)}</button>)}</div></fieldset>
    <label className="box"><span>{t("ateQ")}</span><input value={ate} maxLength={100} onChange={(e) => setAte(e.target.value)} /></label>
    <label className="box"><span className="sr">{t("comments")}</span><textarea rows={5} value={comment} maxLength={1000} placeholder={t("comments")} onChange={(e) => setC(e.target.value)} /></label>
    <div className="stars" role="radiogroup" aria-label={t("stars").trim()}>{[1, 2, 3, 4, 5].map((n) => <button type="button" role="radio" aria-checked={stars === n} aria-label={`${n}${t("stars")}`} key={n} onClick={() => { setStars(n); setErr(false); }}><Star size={28} fill={n <= stars ? "#f0a040" : "none"} stroke={n <= stars ? "#f0a040" : "#999"} /></button>)}</div>
    {user && <label className="agree"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /><span>{t("shareReview")}</span></label>}{err && <p className="error" role="alert">{t("needStars")}</p>}<button className="pill" type="submit">{t("submit")}</button>{old && <button type="button" className="link-btn" onClick={() => { setState((s) => ({ reviews: s.reviews.filter((x) => x.rid !== id) })); back("mypage"); }}>{t("remove")}</button>}<p className="note">{t(user ? "reviewNoteSrv" : "reviewNote")}</p></form>;
}
