import { ArrowLeft, Check, House, Map as MapIcon, MapPin, Star, UserRound, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { asset } from "../lib/data";
import { formatDistance } from "../lib/geo";
import { rName, useT } from "../lib/i18n";
import { back, go } from "../lib/router";
import type { Scored } from "../lib/score";
import type { Restaurant } from "../lib/types";

const mascot = `${import.meta.env.BASE_URL}icons/mascot.webp`;
export const Mascot = ({ size = 150 }: { size?: number }) => <img src={mascot} width={size} height={size * 0.866} alt="" />;
export const Logo = () => <span className="logo" aria-label="Daegu EATMAP"><b>Daegu<br />EATMAP</b><img src={mascot} width={56} height={48} alt="" /></span>;

export function Header({ title, onBack }: { title: string; onBack?: boolean }) {
  const { t } = useT();
  return <header className="header">{onBack && <button type="button" className="icon-btn" onClick={() => back()} aria-label={t("back")}><ArrowLeft size={22} /></button>}<h1>{title}</h1><button type="button" className="logo-btn" onClick={() => go("home")} aria-label={t("goHome")}><Logo /></button></header>;
}

const TABS = [["home", House], ["map", MapIcon], ["spots", MapPin], ["mypage", UserRound]] as const;
export function BottomNav({ active }: { active: string }) {
  const { t } = useT();
  return <nav className="bottom-nav" aria-label="Main">{TABS.map(([k, I]) => <a key={k} href={`#/${k}`} aria-current={active === k ? "page" : undefined}><I size={26} strokeWidth={1.7} aria-hidden /><span>{t(k)}</span></a>)}</nav>;
}

export function Done({ title, sub }: { title: string; sub: string }) {
  return <div className="screen center done" role="status"><span className="done-mark"><Check size={44} strokeWidth={3} /></span><h2>{title}</h2><p>{sub}</p></div>;
}

const CATS = ["halal", "hindu", "vegan", "spice", "korean", "bbq", "chicken", "noodle", "soup", "seafood", "snack", "cafe", "bakery", "western", "chinese", "japanese", "asian", "pub", "market", "culture", "street", "theme", "heritage", "nature"];
/** 음식 제한과 분류 그림 (Fluent Emoji, MIT). 기기마다 이모지 모양이 달라지지 않도록 파일로 넣었다. */
export const FoodIcon = ({ k }: { k: string }) => <img className="fe" src={`${import.meta.env.BASE_URL}icons/food/${k === "prayer" ? "halal" : CATS.includes(k) ? k : "other"}.svg`} alt="" />;
/** 실제 사진이 없으면 분류 그림을 보여준다. 다른 곳의 음식 사진으로 대신하지 않는다. */
export function Thumb({ photo, cat, className = "thumb", alt = "" }: { photo?: string; cat: string; className?: string; alt?: string }) {
  return photo ? <img className={className} src={asset(photo)} alt={alt} loading="lazy" /> : <span className={`${className} thumb-cat c-${cat}`} aria-hidden><FoodIcon k={cat} /></span>;
}
export const photoOf = (r: Restaurant) => (r.ph ? `photos/${r.ph}.webp` : undefined);

export const Chip = ({ tone = "green", children }: { tone?: "green" | "amber" | "gray" | "tan" | "red"; children: ReactNode }) => <span className={`chip ${tone}`}>{children}</span>;

export function Tags({ s, max = 3 }: { s: Scored; max?: number }) {
  const { L, t } = useT();
  const items = s.e.checks.filter((c) => c.status === "met").map((c) => <Chip key={c.key}>{L(c.key)}{c.basis === "estimated" ? "*" : ""}</Chip>);
  const ask = s.e.checks.filter((c) => c.status === "ask" || c.status === "unknown").map((c) => <Chip key={c.key} tone="amber">{L(c.key)}?</Chip>);
  return <span className="chips" title={s.e.checks.some((c) => c.basis === "estimated") ? `* ${t("estimated")}` : undefined}>{[...items, ...ask, <Chip key="cat" tone="gray">{L(s.r.c)}</Chip>].slice(0, max)}</span>;
}

export function RestaurantRow({ s, compact }: { s: Scored; compact?: boolean }) {
  const { lang, ko, t } = useT();
  return <a className={`row ${compact ? "compact" : ""}`} href={`#/r/${encodeURIComponent(s.r.id)}`}>
    <Thumb photo={photoOf(s.r)} cat={s.r.c} /><span className="row-main"><strong>{rName(s.r, lang)}</strong>{!ko && <small className="sub">{s.r.n}</small>}{!compact && <Tags s={s} />}
      <span className="meta">{formatDistance(s.dist)} · {s.r.rt ? <><Star size={13} fill="#f6b73c" stroke="#f6b73c" aria-hidden /> {s.r.rt.avg.toFixed(1)} <span className="sub">({s.r.rt.n})</span></> : t("noRatingShort")}</span></span>
    {compact && <Tags s={s} max={2} />}</a>;
}

export function Sheet({ title, onClose, children, label }: { title: string; onClose: () => void; children: ReactNode; label?: string }) {
  const { t } = useT(), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} className="sheet-dialog" aria-label={label ?? title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
    <div className="sheet-body"><div className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={t("close")}><X size={20} /></button></div>{children}</div></dialog>;
}

export const Empty = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => <div className="empty"><Mascot size={96} /><h2>{title}</h2>{sub && <p>{sub}</p>}{children}</div>;
