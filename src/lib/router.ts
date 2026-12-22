import { useSyncExternalStore } from "react";
/** 해시 라우팅: GitHub Pages 하위 경로에서도 새로고침과 뒤로 가기가 그대로 동작한다. */
const read = () => window.location.hash.replace(/^#\/?/, "");
export const useRoute = () => {
  const raw = useSyncExternalStore((f) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, read);
  const [path, q = ""] = raw.split("?");
  return { parts: path.split("/").filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q), raw };
};
export const go = (p: string, replace = false) => { if (replace) { history.replaceState(null, "", `#/${p}`); window.dispatchEvent(new HashChangeEvent("hashchange")); } else window.location.hash = `/${p}`; };
export const back = (fallback = "home") => (history.length > 1 ? history.back() : go(fallback, true));
