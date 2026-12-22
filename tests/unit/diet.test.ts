import { describe, expect, it } from "vitest";
import { evaluate } from "../../src/lib/diet";
import { staffText } from "../../src/lib/staff";
import { ev, menu, prefs, shop } from "../fixtures/synthetic";

const st = (r: ReturnType<typeof shop>, p: Parameters<typeof prefs>[0], osm?: any) => evaluate(r, prefs(p), osm).status;

describe("할랄", () => {
  it("공식 근거가 있어야 충족이고, 수준보다 낮으면 확인 필요다", () => {
    const friendly = shop({ ev: [ev("muslim_friendly")] }), self = shop({ ev: [ev("self_certified")] });
    expect(st(friendly, { halal: true })).toBe("met");
    expect(st(friendly, { halal: true, halalLevel: "self" })).toBe("ask");
    expect(st(self, { halal: true, halalLevel: "self" })).toBe("met");
    expect(st(self, { halal: true, halalLevel: "certified" })).toBe("ask");
  });
  it("끝난 제도(past)의 분류만으로는 충족시키지 않고, 다른 단서와 합쳐도 독립 출처로 세지 않는다", () => {
    expect(evaluate(shop({ ev: [ev("muslim_friendly", "past")] }), prefs({ halal: true })).checks[0]).toMatchObject({ status: "ask", note: "halal.past" });
    expect(st(shop({ ev: [ev("muslim_friendly", "past"), ev("muslim_friendly")] }), { halal: true })).toBe("met");
    expect(st(shop({ ev: [ev("vegan_options", "past", "가상 기관"), ev("vegan_options", "press", "가상 잡지")] }), { vegan: true })).toBe("ask");
  });
  it("돼지고기 미사용·공공데이터 표시·크라우드 태그만으로는 충족시키지 않는다", () => {
    expect(st(shop({ ev: [ev("pork_free")] }), { halal: true })).toBe("ask");
    expect(st(shop({ ev: [ev("halal_menu_reported", "dataset")] }), { halal: true })).toBe("ask");
    expect(st(shop(), { halal: true }, { osm: "node/1", diet: { halal: "yes" } })).toBe("ask");
    expect(st(shop(), { halal: true }, { osm: "node/1", diet: { halal: "no" } })).toBe("not_met");
  });
  it("상호나 메뉴에 할랄이라고 적혀 있어도 근거로 쓰지 않는다", () => expect(st(shop({ n: "할랄식당", m: [menu("할랄 닭고기", "poultry"), menu("할랄 커리", "poultry"), menu("할랄 양고기")] }), { halal: true })).toBe("unknown"));
});

describe("비건·채식·힌두·글루텐프리", () => {
  it("비건은 채식 조건도 충족하지만 채식은 비건을 충족하지 않는다", () => {
    expect(st(shop({ ev: [ev("vegan_options")] }), { vegetarian: true })).toBe("met");
    expect(st(shop({ ev: [ev("vegetarian_options")] }), { vegan: true })).toBe("ask");
  });
  it("비공식 단서는 서로 다른 두 곳이 일치할 때만 '보고됨'이 된다", () => {
    const press = shop({ ev: [ev("vegan_options", "press", "가상 잡지")] });
    expect(st(press, { vegan: true })).toBe("ask");
    const e = evaluate(press, prefs({ vegan: true }), { osm: "node/1", diet: { vegan: "yes" } });
    expect([e.status, e.checks[0].basis]).toEqual(["met", "reported"]);
    expect(st(shop({ ev: [ev("vegan_options", "press", "같은 곳"), ev("vegan_options", "press", "같은 곳")] }), { vegan: true })).toBe("ask");
  });
  it("인도 음식점이라는 이유만으로 힌두 조건을 충족시키지 않는다", () => expect(st(shop({ cui: "인도" }), { hindu: true })).toBe("ask"));
  it("글루텐프리는 공식 근거만 인정한다", () => { expect(st(shop({ ev: [ev("gluten_free_options", "dataset")] }), { glutenFree: true })).toBe("ask"); expect(st(shop({ ev: [ev("gluten_free_options")] }), { glutenFree: true })).toBe("met"); });
});

describe("알레르기", () => {
  const free = [menu("삼겹살", "pork"), menu("갈비탕", "beef"), menu("백숙", "poultry")];
  it("메뉴명이 아무리 안전해 보여도 충족이 되지 않는다", () => { const e = evaluate(shop({ m: free }), prefs({ allergens: ["egg"] })); expect([e.status, e.weight]).toEqual(["ask", 0]); });
  it("확인된 메뉴에 모두 들어 있으면 제외, 메뉴가 없으면 정보 없음", () => {
    expect(st(shop({ m: [menu("계란찜", "egg"), menu("오므라이스", "egg"), menu("계란말이", "egg")] }), { allergens: ["egg"] })).toBe("not_met");
    expect(st(shop(), { allergens: ["egg"] })).toBe("unknown");
  });
});

describe("메뉴명 추정 선호 조건", () => {
  it("모든 조건을 같은 메뉴가 만족해야 한다", () => {
    const m = [menu("매운닭", "poultry", "spicy"), menu("매운생선", "fish", "spicy"), menu("매운두부", "soy", "spicy"), menu("돼지수육", "pork", "mild"), menu("돈까스", "pork", "mild"), menu("보쌈", "pork", "mild")];
    expect(st(shop({ m }), { noPork: true })).toBe("met");
    expect(st(shop({ m }), { noPork: true, lowSpice: true })).toBe("not_met");
  });
  it("재료를 알 수 없는 메뉴는 '돼지고기 없음'으로 세지 않는다", () => { const e = evaluate(shop({ m: [menu("오늘의 메뉴"), menu("정식"), menu("모둠")] }), prefs({ noPork: true })); expect([e.status, e.okMenus]).toEqual(["unknown", []]); });
  it("맵기를 모르면 0.5로 세고, 필수로 바꾸면 제외한다", () => {
    const r = shop({ m: [menu("국밥", "beef"), menu("정식", "beef"), menu("백반", "fish")] });
    expect(evaluate(r, prefs({ lowSpice: true }))).toMatchObject({ status: "met", weight: 0.5, okMenus: [] });
    expect(evaluate(r, prefs({ lowSpice: true, spiceRequired: true }))).toMatchObject({ status: "unknown", weight: 0 });
  });
  it("술은 맞는 메뉴로 세지 않는다", () => expect(evaluate(shop({ m: [menu("소주", "alcohol")] }), prefs({ noPork: true })).okMenus).toEqual([]));
});

it("필수 조건은 모두 만족해야 한다(AND)", () => {
  const r = shop({ ev: [ev("muslim_friendly"), ev("vegetarian_options")] });
  expect(st(r, { halal: true, vegetarian: true })).toBe("met");
  expect(st(r, { halal: true, vegan: true })).toBe("ask");
  expect(st(r, { halal: true, vegetarian: true, allergens: ["peanut"] })).toBe("unknown");
});
it("조건이 없으면 모두 대상이고, 선택하지 않은 조건으로 제외하지 않는다", () => expect(evaluate(shop({ m: [menu("돼지국밥", "pork", "spicy")] }), prefs())).toMatchObject({ status: "met", weight: 1, checks: [] }));
it("직원용 문장은 고른 조건만 담고 조사를 맞춘다", () => { expect(staffText(prefs())).toEqual([]); expect(staffText(prefs({ noPork: true, noSeafood: true })).join()).toContain("돼지고기, 해산물을 먹지 않습니다"); expect(staffText(prefs({ allergens: ["peanut"] })).join()).toContain("땅콩 알레르기"); });
