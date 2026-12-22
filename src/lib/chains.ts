/** 메뉴별 알레르기 정보를 공식 사이트에 공개하는 체인점. 표 내용은 옮기지 않고 링크만 보여준다. (2026-12-22 확인) */
const CHAINS: [RegExp, string, string][] = [
  [/^맥도날드/, "McDonald's", "https://www.mcdonalds.co.kr/kor/menu/information/allergens"],
  [/^롯데리아/, "Lotteria", "https://www.lotteeatz.com/upload/stg/etc/ria/items.html"],
  [/^(KFC|케이에프씨)/i, "KFC", "https://www.kfckorea.com/nas/kfcimg/info/info_allergy.png"],
  [/^맘스터치/, "Mom's Touch", "https://www.momstouch.co.kr/menu/view.php?idx=324"],
  [/^도미노피자/, "Domino's Pizza", "https://web.dominos.co.kr/contents/ingredient"],
  [/^던킨/, "Dunkin'", "https://www.dunkindonuts.co.kr/nutrition"],
  [/^(배스킨라빈스|베스킨라빈스)/, "Baskin-Robbins", "https://www.baskinrobbins.co.kr/menu/list.php"],
  [/^파리바게[뜨트]/, "Paris Baguette", "https://www.paris.co.kr/products/"],
  [/^이디야/, "Ediya Coffee", "https://www.ediya.com/contents/drink.html"],
  [/^노브랜드\s?버거/, "No Brand Burger", "https://www.shinsegaefood.com/popup/nobrandburger_02.html?type=allergy"],
];
export function chainOf(name: string) { const c = CHAINS.find(([re]) => re.test(name.trim())); return c && { brand: c[1], url: c[2] }; }
