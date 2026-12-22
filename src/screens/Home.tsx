import { Bookmark, ChevronLeft, ChevronRight, CircleCheck, Map as MapIcon, MapPin } from "lucide-react";
import { useState } from "react";
import { Logo } from "../components/ui";
import { asset, useData } from "../lib/data";
import { formatDistance, haversine } from "../lib/geo";
import { useT, zName } from "../lib/i18n";
import { useRec } from "../lib/rec";
import { useStore } from "../lib/store";

const SLIDES: { img: string; ko: string; en: string }[] = [
  { img: "seomun", ko: "서문시장", en: "Seomun Market" }, { img: "chilseong", ko: "칠성야시장", en: "Chilseong Night Market" }, { img: "gopchang", ko: "중리동 곱창골목", en: "Jungni-dong Gopchang Alley" },
  { img: "dongseongno", ko: "동성로", en: "Dongseongno Street" }, { img: "suseongmot", ko: "수성못", en: "Suseongmot Lake" },
];
export function Home() {
  const { t, lang } = useT(), data = useData(), rec = useRec(), [i, setI] = useState(0), start = useStore((s) => s.start), best = rec.ranked[0];
  const s = SLIDES[i], target = data.attractions.find((a) => a.img === s.img), zone = data.zones.find((z) => z.ko.includes(s.ko)), move = (d: number) => setI((i + d + SLIDES.length) % SLIDES.length);
  const href = zone ? `#/map?zone=${zone.id}` : `#/a/${target?.id}`;
  return <div className="screen with-nav home"><header className="header left"><Logo /></header>
    <section className="hero-card" aria-roledescription="carousel"><a href={href}><img src={asset(`places/${s.img}.webp`)} alt={zName(s, lang)} /><span>{zName(s, lang)}</span></a>
      <button className="nav-l" onClick={() => move(-1)} aria-label={t("prev")}><ChevronLeft size={20} /></button><button className="nav-r" onClick={() => move(1)} aria-label={t("next")}><ChevronRight size={20} /></button></section>
    {best && <a className="best-strip" href="#/map"><span className="dot" aria-hidden /><span><small>{t("best")}</small><b>{zName(best.zone, lang)}</b></span><small>{best.info.eligible}{lang === "ko" ? "곳" : " places"} · {formatDistance(haversine(start, best.zone))}</small><ChevronRight size={16} /></a>}
    {!best && <a className="best-strip" href="#/map"><span><b>{t("emptyZone")}</b><small>{rec.outside ? `${t("outOfRange")} (${rec.outside})` : t("editRes")}</small></span><ChevronRight size={16} /></a>}
    <div className="grid2 home-grid">{([["map", MapIcon], ["spots", MapPin], ["visited", CircleCheck], ["saved", Bookmark]] as const).map(([k, I]) => <a key={k} className="hcard" href={`#/${k}`}><I size={34} aria-hidden /><b>{t(k)}</b></a>)}</div></div>;
}
