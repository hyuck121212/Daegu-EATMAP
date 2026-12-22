import { Check, ChevronDown, Globe, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Done, Header, Logo, Mascot, Sheet } from "../components/ui";
import { useData } from "../lib/data";
import { evaluate } from "../lib/diet";
import { LANGS, useT } from "../lib/i18n";
import { go } from "../lib/router";
import { getState, setState, useStore } from "../lib/store";
import { ALLERGENS, NO_PREFS, type HalalLevel, type Prefs } from "../lib/types";

export const Splash = () => <div className="screen center splash"><Mascot size={170} /><h1>Daegu<br />EATMAP</h1></div>;

export function LanguagePicker() {
  const { lang, t } = useT(), [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false); document.addEventListener("click", f); return () => document.removeEventListener("click", f); }, []);
  return <div className="lang" ref={ref} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
    <button type="button" className="lang-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={t("lang")} onClick={() => setOpen(!open)}><Globe size={18} /> {LANGS.find((l) => l.id === lang)!.label} <ChevronDown size={14} /></button>
    {open && <ul role="listbox" aria-label={t("lang")}>{LANGS.map((l) => <li key={l.id}><button type="button" role="option" aria-selected={l.id === lang} onClick={() => { setState({ lang: l.id }); setOpen(false); }}>{l.label}{l.note && <small>{l.note}</small>}</button></li>)}</ul>}
  </div>;
}

export function Welcome() {
  const { t } = useT(), profile = useStore((s) => s.profile), [nick, setNick] = useState(profile?.nick ?? "");
  const enter = () => { setState({ profile: { nick: nick.trim().slice(0, 30), from: profile?.from ?? "" } }); go(getState().onboarded ? "home" : "restrictions"); };
  return <form className="screen onboarding" onSubmit={(e) => { e.preventDefault(); enter(); }}>
    <div className="top-right"><Logo /><LanguagePicker /></div>
    <h1 className="hello">{t("welcome1")}{t("welcome2") && <><br />{t("welcome2")}</>}</h1><p className="sub">{t("welcomeSub")}</p>
    <input className="field" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={30} placeholder={t("nick")} aria-label={t("nick")} autoComplete="off" />
    <button className="pill" type="submit">{t("signin")}</button><p className="local-note">{t("localNote")}</p>
    <p className="bottom-link">{t("noAccount")} <a href="#/signup">{t("signup")}</a></p></form>;
}

export function SignUp() {
  const { t } = useT(), p = useStore((s) => s.profile), [nick, setNick] = useState(p?.nick ?? ""), [from, setFrom] = useState(p?.from ?? "");
  const save = () => { setState({ profile: { nick: nick.trim(), from: from.trim() } }); go(getState().onboarded ? "mypage" : "restrictions"); };
  return <form className="screen onboarding" onSubmit={(e) => { e.preventDefault(); save(); }}><Header title={t("signup")} />
    <h2 className="create">{t("createAccount")}</h2>
    <input className="field" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={30} placeholder={t("nick")} aria-label={t("nick")} autoComplete="off" />
    <input className="field" value={from} onChange={(e) => setFrom(e.target.value)} maxLength={30} placeholder={t("from")} aria-label={t("from")} autoComplete="off" />
    <button className="pill" type="submit">{t("signupBtn")}</button><p className="local-note">{t("localNote")}</p>
    <p className="bottom-link">{t("haveAccount")} <a href="#/welcome">{t("signin")}</a></p></form>;
}

type Card = "halal" | "hindu" | "vegan" | "allergy" | "spice" | "other";
const isOn: Record<Card, (p: Prefs) => boolean> = {
  halal: (p) => p.halal, hindu: (p) => p.hindu, vegan: (p) => p.vegan || p.vegetarian, allergy: (p) => p.allergens.length > 0, spice: (p) => p.lowSpice, other: (p) => p.noPork || p.noBeef || p.noSeafood || p.glutenFree,
};
const turn: Record<Card, (on: boolean) => Partial<Prefs>> = {
  halal: (on) => ({ halal: on }), hindu: (on) => ({ hindu: on }), vegan: (on) => ({ vegan: on, vegetarian: false }), allergy: () => ({ allergens: [] }), spice: (on) => ({ lowSpice: on, ...(on ? {} : { spiceRequired: false }) }), other: () => ({ noPork: false, noBeef: false, noSeafood: false, glutenFree: false }),
};

export function Restrictions() {
  const { t, L, ko } = useT(), data = useData(), saved = useStore((s) => s.prefs), [first] = useState(() => !getState().onboarded);
  const [p, setP] = useState<Prefs>(saved), [sheet, setSheet] = useState<Card | null>(null), [ok, setOk] = useState(false);
  const set = (x: Partial<Prefs>) => setP((o) => ({ ...o, ...x }));
  const n = useMemo(() => { let met = 0, ask = 0; for (const r of data.restaurants) { const s = evaluate(r, p, data.osm[r.id]).status; if (s === "met") met++; else if (s === "ask") ask++; } return { met, ask }; }, [data, p]);
  const any = (Object.keys(isOn) as Card[]).some((k) => isOn[k](p));
  useEffect(() => { if (!ok) return; const id = setTimeout(() => go(first ? "home" : "map"), 1100); return () => clearTimeout(id); }, [ok, first]);
  if (ok) return <Done title={t("selDone")} sub={t("selDoneSub")} />;

  const tap = (k: Card) => { const on = isOn[k](p); if (k === "allergy" || k === "other") { setSheet(k); return; } set(turn[k](!on)); if (!on && k !== "spice") setSheet(k); };
  const cards: [Card, React.ReactNode][] = [["halal", "🕌"], ["hindu", "🙏"], ["vegan", "🥬"], ["allergy", <TriangleAlert size={38} strokeWidth={1.8} />], ["spice", "🌶️"], ["other", null]];
  const detail = (k: Card) => k === "vegan" ? (p.vegan ? L("vegan") : L("vegetarian")) : k === "allergy" ? p.allergens.map(L).join(", ") : k === "halal" ? t(`hl_${p.halalLevel}`) : k === "other" ? [p.noPork && L("no_pork"), p.noBeef && L("no_beef"), p.noSeafood && L("no_seafood"), p.glutenFree && L("gluten_free")].filter(Boolean).join(", ") : k === "spice" && p.spiceRequired ? t("spiceReq") : "";

  return <div className="screen restrictions"><h1>{t("selTitle1")}<br />{t("selTitle2")}</h1>
    <div className="grid2">{cards.map(([k, icon]) => { const on = isOn[k](p); return <div key={k} className={`rcard ${on ? "on" : ""}`}>
      <button className="rcard-main" aria-pressed={on} onClick={() => tap(k)}>{on && <span className="badge" aria-hidden><Check size={14} strokeWidth={4} /></span>}{icon && <span className="emoji" aria-hidden>{icon}</span>}<b>{t(`c_${k}`)}</b>{on && detail(k) && <small>{detail(k)}</small>}</button>
      {on && <button className="rcard-opt" onClick={() => setSheet(k)} aria-label={`${t(`c_${k}`)} ${t("options")}`}><SlidersHorizontal size={15} /></button>}</div>; })}</div>
    <p className="count-line" role="status">{t("matchNow")} <b>{n.met.toLocaleString()}</b>{ko && "곳"}{n.ask > 0 && <> · {t("askNow")} <b>{n.ask.toLocaleString()}</b>{ko && "곳"}</>}</p>
    <button className="pill wide" onClick={() => { setState({ prefs: p, onboarded: true }); setOk(true); }}>{t("done")}</button><p className="foot">{any ? t("selNote") : t("noneSelected")}</p>

    {sheet && <Sheet title={t(`c_${sheet}`)} onClose={() => setSheet(null)}>
      {sheet === "halal" && <fieldset className="opts"><legend>{t("halalLevel")}</legend>{(["friendly", "self", "certified"] as HalalLevel[]).map((l) => <label key={l}><input type="radio" name="hl" checked={p.halalLevel === l} onChange={() => set({ halalLevel: l })} /><span>{t(`hl_${l}`)}<small>{t(`hl_${l}_d`)}</small></span></label>)}</fieldset>}
      {sheet === "hindu" && <p className="note">{t("hinduNote")}</p>}
      {sheet === "vegan" && <fieldset className="opts"><legend className="sr">{t("options")}</legend><label><input type="radio" name="vg" checked={p.vegan} onChange={() => set({ vegan: true, vegetarian: false })} /><span>{t("o_vegan")}</span></label><label><input type="radio" name="vg" checked={p.vegetarian} onChange={() => set({ vegan: false, vegetarian: true })} /><span>{t("o_vegetarian")}</span></label></fieldset>}
      {sheet === "allergy" && <><fieldset className="pick"><legend>{t("allergyPick")}</legend>{ALLERGENS.map((a) => <label key={a}><input type="checkbox" checked={p.allergens.includes(a)} onChange={(e) => set({ allergens: ALLERGENS.filter((x) => (x === a ? e.target.checked : p.allergens.includes(x))) })} /><span>{L(a)}</span></label>)}</fieldset><p className="note warn">{t("allergyNote")}</p></>}
      {sheet === "spice" && <fieldset className="opts"><legend className="sr">{t("options")}</legend><label><input type="checkbox" checked={p.spiceRequired} onChange={(e) => set({ spiceRequired: e.target.checked })} /><span>{t("spiceReq")}<small>{t("spiceReqNote")}</small></span></label></fieldset>}
      {sheet === "other" && <><fieldset className="opts"><legend>{t("otherPick")}</legend>{([["noPork", "o_pork"], ["noBeef", "o_beef"], ["noSeafood", "o_seafood"], ["glutenFree", "o_gluten"]] as const).map(([k, l]) => <label key={k}><input type="checkbox" checked={p[k]} onChange={(e) => set({ [k]: e.target.checked })} /><span>{t(l)}</span></label>)}</fieldset><p className="note">{t("otherNote")}</p></>}
      <div className="sheet-actions"><button className="btn ghost" onClick={() => { set(turn[sheet](false)); setSheet(null); }}>{t("clear")}</button><button className="btn" onClick={() => setSheet(null)}>{t("apply")}</button></div></Sheet>}
    {any && <button className="link-btn" onClick={() => setP(NO_PREFS)}>{t("clear")}</button>}</div>;
}
