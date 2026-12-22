import { expect, it } from "vitest";
import { closedText } from "../../src/lib/hours";
it("아는 휴무일 표기만 옮긴다", () => {
  expect(closedText("매주 월요일, 명절", "en")).toBe("Monday, Seollal and Chuseok holidays");
  expect(closedText("1,3주 일요일", "en")).toBe("Sunday (weeks 1, 3 of the month)"); expect(closedText("설, 추석 명절", "en")).toBe("Seollal and Chuseok holidays");
  expect(closedText("매주 화요일", "es")).toBe("martes"); expect(closedText("없음", "en")).toBe("None listed");
  for (const x of ["격주 일요일", "명절 2~3일", "백화점 정기휴무일"]) expect(closedText(x, "en")).toBeNull();
  expect(closedText("명절 1일", "ko")).toBe("명절 1일");
});
