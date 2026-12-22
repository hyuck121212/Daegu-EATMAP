import { Header } from "../components/ui";
import { useData } from "../lib/data";
import { useAccount } from "../lib/account";
import { useT } from "../lib/i18n";
import { DEFAULT_CONFIG as C } from "../lib/score";

export function About() {
  const { t } = useT(), { server } = useAccount(), d = useData(), m = d.meta, w = C.weights;
  return <div className="screen about"><Header title={t("about")} onBack /><div className="pad">{t("aiTranslated") && <p className="note">{t("aiTranslated")}</p>}
    <section className="card"><h2>{t("rankH")}</h2><p>{t("rankP")}</p>
      <p className="formula">{w.count} × {t("p_count")}<br />+ {w.distance} × {t("p_distance")}<br />+ {w.rating} × {t("p_rating")}<br />+ {w.diversity} × {t("p_diversity")}<br />+ {w.foreign} × {t("p_foreign")}</p><p className="note">{t("scoreNote")}</p></section>
    <section className="card"><h2>{t("dataH")}</h2><p>{t("dataP").replace("{total}", m.total.toLocaleString()).replace("{detail}", d.restaurants.length.toLocaleString()).replace("{date}", m.built)}</p><p>{t("safety")}</p></section>
    <section className="card"><h2>{t("privacyH")}</h2><p>{t(server === "on" ? "privacyServer" : "privacyLocal")} {t("privacyMap")}</p></section>
    <section className="card"><h2>{t("source")}</h2><ul className="src-list">{m.sources.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a><small>{s.provider}{s.version ? ` · ${s.version}` : ""} · {s.license}</small></li>)}<li><a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a><small>© OpenMapTiles · Data from OpenStreetMap</small></li></ul></section></div></div>;
}
