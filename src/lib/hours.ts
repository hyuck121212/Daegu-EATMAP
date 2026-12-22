/** 공공데이터의 한국어 휴무일 표기를 화면 언어로 바꾼다. 모르는 형식은 잘못 옮기지 않고 null을 돌려준다. */
import { tr } from "./i18n";
import type { Lang } from "./types";
const DAYS = "일월화수목금토";
/** 2023-01-01은 일요일이다. */
const day = (i: number, l: Lang) => new Intl.DateTimeFormat(l === "en" ? "en-US" : l, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + i)));
export function closedText(raw: string, l: Lang): string | null {
  if (l === "ko") return raw;
  const out: string[] = [];
  for (const part of raw.trim().replace(/설\s*,\s*추석\s*명절/, "명절").replace(/(\d)\s*,\s*(?=\d)/g, "$1·").split(/\s*,\s*/)) {
    const m = part.match(/^(?:(매주)\s*|((?:\d·)*\d)주\s*)?([일월화수목금토])요일$/);
    if (/^(없음|연중무휴|-)$/.test(part)) out.push(tr("offNone", l));
    else if (part === "명절") out.push(tr("offHoliday", l));
    else if (part === "수시") out.push(tr("offVaries", l));
    else if (part === "주말") out.push(day(6, l), day(0, l));
    else if (m) { const d = day(DAYS.indexOf(m[3]), l); out.push(m[2] ? tr("offWeeks", l).replace("{d}", d).replace("{n}", m[2].replace(/·/g, ", ")) : d); }
    else return null;
  }
  return out.join(", ");
}
