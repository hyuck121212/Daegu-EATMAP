/**
 * 데이터베이스 두 개를 쓴다.
 * - data/eatmap.sqlite: 파이프라인이 만드는 식당 데이터. 읽기 전용으로 연다.
 * - server/data/app.sqlite: 회원, 저장, 방문, 후기. 식당 데이터를 다시 만들어도 지워지지 않는다.
 */
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const MIGRATIONS = [`
  CREATE TABLE user(
    id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, country TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL, diet_consent_at TEXT, created_at TEXT NOT NULL);
  CREATE TABLE session(
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX session_user ON session(user_id);
  CREATE TABLE food_pref(
    user_id INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, json TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE mark(
    user_id INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK(kind IN ('saved','visited')),
    place_id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(user_id, kind, place_id)) WITHOUT ROWID;
  CREATE TABLE review(
    user_id INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE, place_id TEXT NOT NULL, stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
    safe INTEGER CHECK(safe IN (0,1)), diet TEXT NOT NULL DEFAULT '[]', ate TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT '',
    share INTEGER NOT NULL DEFAULT 0 CHECK(share IN (0,1)), at TEXT NOT NULL, PRIMARY KEY(user_id, place_id)) WITHOUT ROWID;
  CREATE INDEX review_place ON review(place_id, at) WHERE share = 1;
`];

export function openAppDb(file: string) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL"); db.pragma("foreign_keys = ON"); db.pragma("busy_timeout = 3000");
  const from = db.pragma("user_version", { simple: true }) as number;
  for (let v = from; v < MIGRATIONS.length; v++) db.transaction(() => { db.exec(MIGRATIONS[v]); db.pragma(`user_version = ${v + 1}`); })();
  return db;
}
export const openPlaceDb = (file: string) => new Database(file, { readonly: true, fileMustExist: true });
export type Db = Database.Database;
