/** 서버 API. 서버 없이 배포한 곳(GitHub Pages)에서는 호출하지 않고 기기 저장만 쓴다. */
const BASE = `${import.meta.env.BASE_URL}api`;
export class ApiError extends Error { constructor(public status: number, public code: string) { super(code); } }

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(BASE + path, { method, credentials: "same-origin", signal: AbortSignal.timeout(12000), headers: { ...(method === "GET" ? {} : { "X-EatMap": "1" }), ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError(0, "offline"); }
  const j = await r.json().catch(() => null);
  if (!r.ok || j === null) throw new ApiError(r.status, j?.error ?? "server_error");
  return j as T;
}

/** 이 주소에 서버가 있는지 확인한다. 정적 배포는 빌드할 때 VITE_SERVER=off로 끈다. */
export async function hasServer() {
  if (import.meta.env.VITE_SERVER === "off") return false;
  try { const r = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(2500) }); return r.ok && (await r.json())?.ok === true; } catch { return false; }
}
