/** 비밀번호 해시(scrypt)와 로그인 세션. 원문 비밀번호와 세션 토큰은 DB에 남기지 않는다. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Db } from "./db";

const N = 2 ** 15, R = 8, P = 1, LEN = 32;
const derive = (pw: string, salt: Buffer, n = N, r = R, p = P) => new Promise<Buffer>((ok, no) => scrypt(pw.normalize("NFKC"), salt, LEN, { N: n, r, p, maxmem: 128 * n * r * 2 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return ["scrypt", N, R, P, salt.toString("base64"), (await derive(pw, salt)).toString("base64")].join("$");
}
export async function verifyPassword(pw: string, stored: string) {
  const [kind, n, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !key) return false;
  const a = Buffer.from(key, "base64"), b = await derive(pw, Buffer.from(salt, "base64"), +n, +r, +p);
  return a.length === b.length && timingSafeEqual(a, b);
}
/** 없는 이메일도 같은 시간만큼 계산해, 응답 시간으로 가입 여부를 알 수 없게 한다. */
export const DUMMY_HASH = await hashPassword(randomBytes(16).toString("hex"));

export const SESSION_DAYS = 30;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
export function createSession(db: Db, userId: number) {
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM session WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO session VALUES (?,?,?,?)").run(sha(token), userId, Date.now() + SESSION_DAYS * 864e5, new Date().toISOString());
  return token;
}
export interface User { id: number; email: string; name: string; country: string; password_hash: string; diet_consent_at: string | null }
export const sessionUser = (db: Db, token: string | undefined) =>
  token ? (db.prepare("SELECT u.* FROM session s JOIN user u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?").get(sha(token), Date.now()) as User | undefined) : undefined;
export const endSession = (db: Db, token: string) => db.prepare("DELETE FROM session WHERE token_hash = ?").run(sha(token));
export const endOtherSessions = (db: Db, userId: number, keep: string) => db.prepare("DELETE FROM session WHERE user_id = ? AND token_hash <> ?").run(userId, sha(keep));

/** 정해진 시간 안의 시도 횟수를 제한한다. 서버 한 대에서만 쓰므로 메모리에 둔다. */
export class RateLimit {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private ms: number) {}
  private recent(k: string) { return (this.hits.get(k) ?? []).filter((t) => t > Date.now() - this.ms); }
  blocked(k: string) { return this.recent(k).length >= this.max; }
  add(k: string) {
    if (this.hits.size > 5000) for (const x of this.hits.keys()) if (!this.recent(x).length) this.hits.delete(x);
    this.hits.set(k, [...this.recent(k), Date.now()]);
  }
  clear(k: string) { this.hits.delete(k); }
}
