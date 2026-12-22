import { Header } from "../components/ui";
import { useData } from "../lib/data";
import { useT } from "../lib/i18n";
import { DEFAULT_CONFIG as C } from "../lib/score";

export function About() {
  const { ko, t } = useT(), d = useData(), m = d.meta, w = C.weights;
  return <div className="screen about"><Header title={t("about")} onBack /><div className="pad">
    <section className="card"><h2>{ko ? "추천 방식" : "How zones are ranked"}</h2><p>{ko ? "먼저 고른 조건을 모두 충족하는 식당만 남기고, 그 식당이 모인 구역에 점수를 매깁니다. 확인되지 않은 식당은 점수에 넣지 않습니다." : "We first keep only restaurants that meet every restriction you chose, then score the zones where they cluster. Unverified places never count."}</p>
      <p className="formula">{w.count} × {t("p_count")}<br />+ {w.distance} × {t("p_distance")}<br />+ {w.rating} × {t("p_rating")}<br />+ {w.diversity} × {t("p_diversity")}<br />+ {w.foreign} × {t("p_foreign")}</p><p className="note">{t("scoreNote")}</p></section>
    <section className="card"><h2>{ko ? "사용한 데이터" : "Data in this app"}</h2><p>{ko ? `대구 음식점 ${m.total.toLocaleString()}곳의 상호·주소와, 메뉴·지정·식단 근거가 있는 ${d.restaurants.length.toLocaleString()}곳의 상세 정보를 담았습니다. ${m.built} 기준으로 정리했습니다.` : `Names and addresses of ${m.total.toLocaleString()} restaurants in Daegu, with details for ${d.restaurants.length.toLocaleString()} that have menus, official listings or dietary records. Built ${m.built}.`}</p><p>{t("safety")}</p></section>
    <section className="card"><h2>{ko ? "개인정보" : "Privacy"}</h2><p>{ko ? "음식 제약, 위치, 저장 기록은 이 기기에만 저장합니다. 온라인 지도를 쓰면 보고 있는 지역의 지도 조각을 OpenFreeMap 서버에 요청합니다. 원하지 않으면 마이페이지에서 간이 지도만 쓰도록 바꿀 수 있습니다." : "Your restrictions, location and history stay on this device. The online map requests tiles for the area you view from OpenFreeMap. You can switch to the simple map in My page."}</p></section>
    <section className="card"><h2>{t("source")}</h2><ul className="src-list">{m.sources.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a><small>{s.provider}{s.version ? ` · ${s.version}` : ""} · {s.license}</small></li>)}<li><a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a><small>© OpenMapTiles · Data from OpenStreetMap</small></li></ul></section></div></div>;
}
