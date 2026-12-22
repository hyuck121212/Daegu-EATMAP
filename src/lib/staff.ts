import type { Allergen, Prefs } from "./types";
const KO: Record<Allergen, string> = { egg: "달걀", milk: "우유·유제품", wheat: "밀", buckwheat: "메밀", peanut: "땅콩", soy: "대두(콩)", nuts: "견과류", shrimp: "새우", crab: "게", shellfish: "조개류", squid: "오징어", fish: "생선" };
/** 받침이 있으면 '을', 없으면 '를' */
const obj = (w: string) => { const c = w.replace(/\([^)]*\)/g, "").at(-1)!.charCodeAt(0); return w + ((c - 0xac00) % 28 ? "을" : "를"); };
/** 직원에게 보여줄 한국어 문장. 고른 조건만 그대로 옮긴다. */
export function staffText(p: Prefs): string[] {
  const out: string[] = [];
  if (p.halal) out.push("저는 할랄 음식만 먹습니다. 돼지고기와 술(미림·맛술 포함)이 들어간 음식은 먹지 못합니다.", p.halalLevel === "certified" ? "할랄 인증을 받은 고기인가요?" : "할랄 고기를 사용하시나요?");
  if (p.hindu) out.push("저는 소고기와 소고기 육수를 먹지 않습니다.");
  if (p.vegan) out.push("저는 비건입니다. 고기, 해산물, 달걀, 유제품과 육수·젓갈이 들어간 음식은 먹지 않습니다.");
  if (p.vegetarian) out.push("저는 채식을 합니다. 고기, 해산물과 육수·젓갈이 들어간 음식은 먹지 않습니다.");
  const no = [p.noPork && "돼지고기", p.noBeef && "소고기", p.noSeafood && "해산물"].filter(Boolean) as string[];
  if (no.length) out.push(`${obj(no.join(", "))} 먹지 않습니다.`);
  if (p.glutenFree) out.push("글루텐(밀, 보리, 간장 등)이 들어간 음식은 먹지 못합니다.");
  if (p.allergens.length) out.push(`${p.allergens.map((a) => KO[a]).join(", ")} 알레르기가 있습니다. 조금만 들어가도 위험할 수 있습니다.`, "같은 기름이나 조리 도구를 함께 쓰시나요?");
  if (p.lowSpice) out.push("매운 음식을 잘 먹지 못합니다. 안 맵게 해 주실 수 있나요?");
  if (out.length) out.push("제가 먹을 수 있는 메뉴를 알려주시면 감사하겠습니다.");
  return out;
}
