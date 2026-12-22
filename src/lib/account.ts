/**
 * 회원 상태와 서버 동기화.
 * 화면은 항상 기기 저장소(store.ts)를 읽고 쓴다. 로그인 중이면 마지막으로 서버와 맞춘 상태와 비교해 달라진 것만 보낸다.
 * 연결이 끊겨도 기록은 기기에 남아 있다가, 다시 연결되면 보내진다.
 */
import { useSyncExternalStore } from "react";
import { api, ApiError, hasServer } from "./api";
import { getState, initial, sanitize, setState, subscribe, SYNC_KEY, type Mark, type Review, type State } from "./store";
import { NO_PREFS, type Prefs } from "./types";

export interface User { email: string; name: string; country: string; dietConsent: boolean }
export interface Account { server: "checking" | "on" | "off"; user: User | null; sync: "idle" | "busy" | "offline" }
type Records = Pick<State, "saved" | "visited" | "reviews"> & { prefs: Prefs | null };
interface Base extends Records { email: string }
interface Me extends Records { user: User }
export type Op = { method: "PUT" | "DELETE"; path: string; body?: unknown };

const EMPTY: Records = { saved: [], visited: [], reviews: [], prefs: null };
let acc: Account = { server: "checking", user: null, sync: "idle" };
const subs = new Set<() => void>();
const set = (p: Partial<Account>) => { acc = { ...acc, ...p }; subs.forEach((f) => f()); };
export const getAccount = () => acc;
export const useAccount = () => useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => acc);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** 서버와 마지막으로 맞춘 상태(a)에서 지금 상태(b)로 가는 데 필요한 요청 목록 */
export function diff(a: Records, b: Records, dietConsent: boolean): Op[] {
  const out: Op[] = [], enc = encodeURIComponent;
  for (const kind of ["saved", "visited"] as const) {
    const old = new Set(a[kind].map((m) => m.id)), now = new Set(b[kind].map((m) => m.id));
    for (const m of b[kind]) if (!old.has(m.id)) out.push({ method: "PUT", path: `/me/marks/${kind}/${enc(m.id)}`, body: { at: m.at } });
    for (const m of a[kind]) if (!now.has(m.id)) out.push({ method: "DELETE", path: `/me/marks/${kind}/${enc(m.id)}` });
  }
  const old = new Map(a.reviews.map((r) => [r.rid, r])), now = new Set(b.reviews.map((r) => r.rid));
  for (const { rid, ...r } of b.reviews) { const o = old.get(rid); if (!o || !same(canon(o), canon({ rid, ...r }))) out.push({ method: "PUT", path: `/me/reviews/${enc(rid)}`, body: r }); }
  for (const r of a.reviews) if (!now.has(r.rid)) out.push({ method: "DELETE", path: `/me/reviews/${enc(r.rid)}` });
  if (dietConsent && b.prefs && !same(prefKey(a.prefs), prefKey(b.prefs))) out.push({ method: "PUT", path: "/me/prefs", body: b.prefs });
  return out;
}
const canon = (r: Review) => [r.rid, r.stars, r.safe, [...r.diet].sort(), r.ate, r.comment, !!r.share, r.at];
const prefKey = (p: Prefs | null) => p && Object.keys(NO_PREFS).map((k) => p[k as keyof Prefs]);

const readBase = (): Base | null => { try { const b = JSON.parse(localStorage.getItem(SYNC_KEY) ?? "null"); if (typeof b?.email !== "string") return null; const s = sanitize(b); return { email: b.email, saved: s.saved, visited: s.visited, reviews: s.reviews, prefs: b.prefs ? s.prefs : null }; } catch { return null; } };
const writeBase = (b: Base | null) => { try { if (b) localStorage.setItem(SYNC_KEY, JSON.stringify(b)); else localStorage.removeItem(SYNC_KEY); } catch { /* 저장이 막힌 브라우저 */ } };
const records = (s: State): Records => ({ saved: s.saved, visited: s.visited, reviews: s.reviews, prefs: s.onboarded ? s.prefs : null });
/** 이 기기에 남은 개인 기록을 지운다. 언어·지도 설정은 그대로 둔다. */
const clearLocal = () => { const s = getState(), d = initial(s.lang); writeBase(null); setState({ profile: null, prefs: d.prefs, saved: [], visited: [], reviews: [], recent: [], onboarded: false }); };

let retry: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null, again = false, applying = false;
/** 달라진 기록을 보낸다. pull이면 이어서 서버의 최신 기록을 받아 온다. 동시에 한 번만 실행한다. */
export function sync(pull = false): Promise<void> {
  if (!acc.user) return Promise.resolve();
  if (running) { again = true; return running.then(() => (pull ? sync(true) : undefined)); }
  running = run(pull).finally(() => { running = null; if (again) { again = false; void sync(); } });
  return running;
}
async function run(pull: boolean) {
  const user = acc.user!; set({ sync: "busy" });
  try {
    for (;;) {
      const now = records(getState()), base = readBase() ?? { email: user.email, ...EMPTY };
      for (const op of diff(base, now, user.dietConsent)) await api(op.method, op.path, op.body).catch((e: ApiError) => { if (e.status !== 404 && e.status !== 400) throw e; }); // 없어진 식당 등 받을 수 없는 기록은 건너뛴다
      if (!acc.user) return;
      writeBase({ email: user.email, ...now });
      const me = pull ? await api<Me>("GET", "/me") : null, cur = records(getState());
      if (cur.saved !== now.saved || cur.visited !== now.visited || cur.reviews !== now.reviews || cur.prefs !== now.prefs) continue; // 그 사이 바뀐 것이 있으면 다시 보낸다
      if (me) apply(me);
      break;
    }
    set({ sync: "idle" });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) set({ user: null, sync: "idle" }); else { set({ sync: "offline" }); clearTimeout(retry); retry = setTimeout(() => void sync(), 15000); }
  }
}
function apply(me: Me) {
  const s = sanitize({ ...getState(), saved: me.saved, visited: me.visited, reviews: me.reviews, prefs: me.prefs ?? getState().prefs });
  applying = true;
  setState({ saved: s.saved, visited: s.visited, reviews: s.reviews, prefs: s.prefs, onboarded: getState().onboarded || !!me.prefs, profile: { nick: me.user.name, from: me.user.country } });
  applying = false;
  writeBase({ email: me.user.email, ...records(getState()) }); set({ user: me.user });
}

async function enter(user: User) {
  const base = readBase(), local = getState();
  if (base && base.email !== user.email) clearLocal(); // 다른 회원의 기록이 섞이지 않게 한다
  else if (!base) {
    // 처음 로그인하는 기기: 비회원으로 남긴 기록은 합치고, 서버에 있는 식단 설정과 후기는 서버 것을 우선한다.
    const me = await api<Me>("GET", "/me"), has = new Set(me.reviews.map((r) => r.rid)), ids = (l: Mark[]) => new Set(l.map((m) => m.id));
    const merge = (a: Mark[], b: Mark[]) => { const k = ids(b); return [...b, ...a.filter((m) => !k.has(m.id))]; };
    writeBase({ email: user.email, saved: me.saved, visited: me.visited, reviews: me.reviews, prefs: me.prefs });
    setState({ saved: merge(local.saved, me.saved), visited: merge(local.visited, me.visited), reviews: [...me.reviews, ...local.reviews.filter((r) => !has.has(r.rid))], ...(me.prefs ? { prefs: me.prefs, onboarded: true } : {}) });
  }
  setState({ profile: { nick: user.name, from: user.country } }); set({ user }); await sync(true);
}

export async function start() {
  if (!(await hasServer())) { set({ server: "off" }); return; }
  set({ server: "on" });
  try { const me = await api<Me>("GET", "/me/session"); if (me?.user) await enter(me.user); } catch { /* 로그인하지 않은 상태 */ }
}
export interface SignUp { email: string; password: string; name: string; country: string; consent: boolean; dietConsent: boolean }
export const signup = async (f: SignUp) => enter((await api<{ user: User }>("POST", "/auth/signup", f)).user);
export const login = async (email: string, password: string) => enter((await api<{ user: User }>("POST", "/auth/login", { email, password })).user);
/** 보내지 못한 기록이 있으면 로그아웃을 멈춰 기록이 사라지지 않게 한다. */
export async function logout() {
  await sync(); if (acc.user && acc.sync === "offline") throw new ApiError(0, "offline");
  await api("POST", "/auth/logout"); set({ user: null, sync: "idle" }); clearLocal();
}
export async function updateMe(p: Partial<{ name: string; country: string; dietConsent: boolean }>) {
  const { user } = await api<{ user: User }>("PATCH", "/me", p); set({ user }); setState({ profile: { nick: user.name, from: user.country } });
  if (p.dietConsent !== undefined) { const b = readBase(); if (b) writeBase({ ...b, prefs: null }); await sync(); }
}
export const changePassword = (current: string, next: string) => api("POST", "/me/password", { current, next });
export async function deleteAccount(password: string) { await api("POST", "/me/delete", { password }); set({ user: null, sync: "idle" }); clearLocal(); }

if (typeof window !== "undefined") {
  let t = 0;
  subscribe(() => { if (!acc.user || applying) return; clearTimeout(t); t = window.setTimeout(() => void sync(), 250); });
  const wake = () => void (acc.server === "off" ? start() : sync(true)); // 서버가 꺼진 채 열었던 앱도 다시 연결한다
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); else void sync(); });
}
