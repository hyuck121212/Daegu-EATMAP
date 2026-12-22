import { describe, expect, it } from "vitest";
import { diff } from "../../src/lib/account";
import { NO_PREFS } from "../../src/lib/types";
const at = "2026-01-01T00:00:00.000Z", none = { saved: [], visited: [], reviews: [], prefs: null };
const rv = { rid: "r1", stars: 4, safe: true, diet: ["halal"], ate: "a", comment: "", share: false, at };
describe("동기화할 차이", () => {
  it("같으면 보낼 것이 없다(항목 순서와 식단 순서는 무시)", () => { const x = { saved: [{ id: "a", at }, { id: "b", at }], visited: [], reviews: [{ ...rv, diet: ["halal", "vegan"] }], prefs: NO_PREFS }; expect(diff(x, { ...x, saved: [...x.saved].reverse(), reviews: [{ ...rv, diet: ["vegan", "halal"] }] }, true)).toEqual([]); });
  it("추가·수정·삭제만 보낸다", () => {
    const ops = diff({ ...none, saved: [{ id: "a", at }], reviews: [rv, { ...rv, rid: "r2" }] }, { ...none, saved: [{ id: "a/1", at }], visited: [{ id: "a", at }], reviews: [{ ...rv, stars: 5 }] }, true);
    expect(ops.map((o) => `${o.method} ${o.path}`)).toEqual(["PUT /me/marks/saved/a%2F1", "DELETE /me/marks/saved/a", "PUT /me/marks/visited/a", "PUT /me/reviews/r1", "DELETE /me/reviews/r2"]);
  });
  it("식단 정보는 동의했을 때만 보낸다", () => { const b = { ...none, prefs: { ...NO_PREFS, halal: true } }; expect(diff(none, b, false)).toEqual([]); expect(diff(none, b, true)).toHaveLength(1); expect(diff(b, b, true)).toEqual([]); });
});
