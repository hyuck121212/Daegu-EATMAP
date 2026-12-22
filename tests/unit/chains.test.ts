import { expect, it } from "vitest";
import { chainOf } from "../../src/lib/chains";
it("체인점 상호만 공식 알레르기 표로 연결한다", () => {
  expect(chainOf("맥도날드 대구동성로점")?.brand).toBe("McDonald's"); expect(chainOf("파리바게트 수성점")?.brand).toBe("Paris Baguette");
  for (const n of ["할매국밥", "신던킨분식", "옛날맥도날드옆집"]) expect(chainOf(n)).toBeUndefined();
});
