import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/blinker/latin-400.css";
import "@fontsource/blinker/latin-600.css";
import "@fontsource/blinker/latin-700.css";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./styles.css";
import { App } from "./App";
import { start } from "./lib/account";
import { loadLocale } from "./lib/i18n";
import { getState } from "./lib/store";

void loadLocale(getState().lang).then(() => createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>));
void start();
if (import.meta.env.PROD && "serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
