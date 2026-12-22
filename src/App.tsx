import { useEffect, useMemo, useState } from "react";
import { BottomNav, Empty, Mascot } from "./components/ui";
import { DataContext, loadDataset } from "./lib/data";
import { useAccount } from "./lib/account";
import { useT } from "./lib/i18n";
import { RecContext } from "./lib/rec";
import { go, useRoute } from "./lib/router";
import { recommend } from "./lib/score";
import { useStore } from "./lib/store";
import type { Dataset } from "./lib/types";
import { About } from "./screens/About";
import { AttractionDetail, Nearby, RestaurantDetail } from "./screens/Detail";
import { Home } from "./screens/Home";
import { MapScreen } from "./screens/MapScreen";
import { MyPage, ReviewForm, Saved, Visited } from "./screens/MyPage";
import { Profile, Restrictions, SignUp, Splash, Welcome } from "./screens/Onboarding";
import { Spots } from "./screens/Spots";

export function App() {
  const [data, setData] = useState<Dataset | null>(null), [error, setError] = useState(false), [splash, setSplash] = useState(true), [tryNo, setTry] = useState(0);
  const { parts, raw } = useRoute(), { t, lang } = useT(), { server } = useAccount();
  const prefs = useStore((s) => s.prefs), start = useStore((s) => s.start), radius = useStore((s) => s.radius), onboarded = useStore((s) => s.onboarded);

  useEffect(() => { setError(false); loadDataset().then(setData).catch((e) => { console.error(e); setError(true); }); }, [tryNo]);
  useEffect(() => { const id = setTimeout(() => setSplash(false), 900); return () => clearTimeout(id); }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { document.querySelector(".screen")?.scrollTo(0, 0); }, [raw]);
  const rec = useMemo(() => (data ? recommend(data, prefs, start, undefined, radius ?? Infinity) : null), [data, prefs, start, radius]);

  const page = parts[0] ?? "";
  const open = ["", "welcome", "signup", "profile", "restrictions", "about"].includes(page);
  useEffect(() => { if (!splash && server !== "checking" && (page === "" || (!onboarded && !open))) go(onboarded ? "home" : "welcome", true); }, [splash, server, page, onboarded, open]);

  if (error) return <Frame><div className="screen center"><Empty title={t("dataError")}><button className="btn" onClick={() => setTry((n) => n + 1)}>{t("retry")}</button></Empty></div></Frame>;
  if (splash || server === "checking" || page === "") return <Frame><Splash /></Frame>;
  if (!data || !rec) return <Frame><div className="screen center" role="status"><Mascot /><h2>{t("loading")}</h2></div></Frame>;

  const id = parts[1] ?? "";
  const screens: Record<string, [React.ReactNode, string?]> = {
    welcome: [<Welcome />], signup: [<SignUp />], profile: [<Profile />], restrictions: [<Restrictions />], home: [<Home />, "home"], map: [<MapScreen />, "map"], spots: [<Spots />, "spots"], mypage: [<MyPage />, "mypage"],
    saved: [<Saved />, "home"], visited: [<Visited />, "home"], r: [<RestaurantDetail key={id} id={id} />], a: [<AttractionDetail key={id} id={id} />], nearby: [<Nearby key={id} id={id} />], review: [<ReviewForm key={id} id={id} />], about: [<About />],
  };
  const [node, tab] = screens[page] ?? [<div className="screen center"><Empty title={t("notFound")}><a className="btn" href="#/home">{t("goHome")}</a></Empty></div>, "home"];
  return <DataContext value={data}><RecContext value={rec}><Frame>{node}{tab && <BottomNav active={tab} />}</Frame></RecContext></DataContext>;
}
const Frame = ({ children }: { children: React.ReactNode }) => <div className="phone">{children}</div>;
