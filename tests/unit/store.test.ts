import { expect, it } from "vitest";
import { initial, sanitize, toggleMark, upsertReview, type Review } from "../../src/lib/store";
it("저장·방문은 중복되지 않고 다시 누르면 지워진다", () => { const a = toggleMark([], "x"), b = toggleMark(a, "y"); expect(b.map((m) => m.id)).toEqual(["y", "x"]); expect(toggleMark(b, "x").map((m) => m.id)).toEqual(["y"]); });
it("후기는 식당마다 하나로 갱신된다", () => { const r = (stars: number): Review => ({ rid: "x", safe: null, diet: [], ate: "", comment: "", stars, at: "" }); expect(upsertReview(upsertReview([], r(2)), r(5))).toEqual([r(5)]); });
it("깨진 저장값에서도 안전한 기본값으로 시작한다", () => {
  for (const x of [null, 3, "x", [], { prefs: 1, saved: "a", start: { id: "z" } }]) expect(sanitize(x)).toEqual(initial("en"));
  const s = sanitize({ lang: "xx", prefs: { halal: true, halalLevel: "??", allergens: ["egg", "stone"], noPork: "yes" }, saved: [{ id: "a" }, { id: "a" }, 5], reviews: [{ rid: "a", stars: 9 }, { rid: "b", stars: 4, safe: "?" }], radius: "a" });
  expect(s).toMatchObject({ lang: "en", radius: 3000, saved: [{ id: "a", at: "" }] }); expect(s.prefs).toMatchObject({ halal: true, halalLevel: "friendly", allergens: ["egg"], noPork: false }); expect(s.reviews).toHaveLength(1); expect(s.reviews[0].safe).toBeNull();
});
it("프로필에 비밀번호·연락처 항목이 남지 않는다", () => expect(sanitize({ profile: { nick: "a", from: "b", password: "p", phone: "1" } }).profile).toEqual({ nick: "a", from: "b" }));
