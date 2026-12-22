import { ChevronLeft, ChevronRight } from "lucide-react";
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
/** 시연 영상의 홈 메뉴처럼 속이 찬 아이콘 */
const ICONS = {
  map: "M2 5.2 8 3v15.8L2 21zM9.4 3l5.2 2.2V21l-5.2-2.2zM16 5.2 22 3v15.8L16 21z",
  spots: "M12 1.8a7.6 7.6 0 0 0-7.6 7.6c0 5.4 7.6 12.8 7.6 12.8s7.6-7.4 7.6-12.8A7.6 7.6 0 0 0 12 1.8zm0 10.3a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6z",
  visited: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 14.6-4.3-4.3 1.8-1.8 2.5 2.5 5.6-5.6 1.8 1.8z",
  saved: "M5 2.5h14v19.3l-7-4.6-7 4.6z",
};
export function Home() {
  const { t, lang } = useT(), data = useData(), rec = useRec(), [i, setI] = useState(0), start = useStore((s) => s.start), best = rec.ranked[0];
  const s = SLIDES[i], target = data.attractions.find((a) => a.img === s.img), zone = data.zones.find((z) => z.ko.includes(s.ko)), move = (d: number) => setI((i + d + SLIDES.length) % SLIDES.length);
  const href = zone ? `#/map?zone=${zone.id}` : `#/a/${target?.id}`;
  return <div className="screen with-nav home"><header className="header left"><Logo /></header>
    <section className="hero-card" aria-roledescription="carousel"><a href={href}><img src={asset(`places/${s.img}.webp`)} alt={zName(s, lang)} /><span>{zName(s, lang)}</span></a>
      <button className="nav-l" onClick={() => move(-1)} aria-label={t("prev")}><ChevronLeft size={20} /></button><button className="nav-r" onClick={() => move(1)} aria-label={t("next")}><ChevronRight size={20} /></button></section>
    {best && <a className="best-strip" href="#/map"><span className="dot" aria-hidden /><span><small>{t("best")}</small><b>{zName(best.zone, lang)}</b></span><small>{best.info.eligible}{t("results")} · {formatDistance(haversine(start, best.zone))}</small><ChevronRight size={16} /></a>}
    {!best && <a className="best-strip" href="#/map"><span><b>{t("emptyZone")}</b><small>{rec.outside ? `${t("outOfRange")} (${rec.outside})` : t("editRes")}</small></span><ChevronRight size={16} /></a>}
    <div className="grid2 home-grid">{(["map", "spots", "visited", "saved"] as const).map((k) => <a key={k} className="hcard" href={`#/${k}`}><svg width={42} height={42} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden><path d={ICONS[k]} /></svg><b>{t(k)}</b></a>)}</div></div>;
}
