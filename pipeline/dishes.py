"""메뉴명 정규화 · 다국어 번역 · 재료 태그.

번역과 '일반적인 주재료'는 세 지자체의 다국어 메뉴 공공데이터(원주시, 영등포구, 광주 동구)와
한식진흥원 800선에서 다수결로 뽑는다. 다른 지역 식당의 메뉴를 바탕으로 한 '일반적인 재료'이므로
특정 매장의 실제 재료로 단정하지 않으며, 제약 조건을 '충족'했다는 근거로는 쓰지 않는다.
"""
import collections, re
import openpyxl
from common import raw_file, zip_entries, parse_csv

# 비트 순서는 앱(src/lib/types.ts의 TAG)과 같아야 한다.
TAGS = ["pork", "beef", "poultry", "fish", "shrimp", "crab", "shellfish", "squid", "egg", "milk",
        "wheat", "buckwheat", "peanut", "soy", "nuts", "spicy", "mild", "alcohol"]
BIT = {t: 1 << i for i, t in enumerate(TAGS)}

RULES = {
    "pork": r"돼지|돈육|돈까스|돈가스|돈카츠|돈가츠|돈코츠|삼겹|오겹|목살|항정|가브리살|갈매기살|족발|보쌈|수육|제육|탕수육|순대|머릿고기|머리고기|뒷고기|"
            r"베이컨|소세지|소시지|햄|스팸|부대찌개|감자탕|뼈해장국|뼈다귀|돈부리|등갈비|껍데기|꿔바로우|동파육|깐풍육|라조육|탄탄멘|짜장|"
            r"폭립|포크|하몽|프로슈토|페퍼로니|살라미|막창|돈막창|오돌뼈|오소리감투|차슈|챠슈|두루치기|돼지국밥|암뽕|만두|마파두부|잡채|돼지갈비|왕갈비탕수",
    "beef": r"소고기|쇠고기|한우|우육|차돌|갈비살|안심|등심|채끝|꽃살|살치|부채살|안창살|토시살|제비추리|치마살|업진|우삼겹|육회|육사시미|뭉티기|"
            r"생고기|오드레기|양지머리|사골|곰탕|설렁탕|도가니|소머리|우거지국밥|따로국밥|육개장|소막창|소곱창|대창|양구이|소갈비|찜갈비|갈비찜|갈비탕|"
            r"불고기|규동|규카츠|스테이크|함박|햄버그|비프|스지|선지|떡갈비|너비아니|샤브|육전|쌀국수|타다끼소|소불고기|내장탕|천엽|비후까스",
    "poultry": r"닭|치킨|통닭|오리|삼계|백숙|깐풍기|라조기|유린기|똥집|가라아게|야끼도리|윙|봉구이|프라이드|후라이드|너겟|칠면조|탄두리|안동찜닭",
    "fish": r"광어|우럭|연어|참치|회덮밥|모듬회|모둠회|물회|생선|고등어|갈치|조기|명태|황태|북어|동태|코다리|대구탕|대구뽈|아구|아귀|가자미|도다리|도미|참돔|"
            r"방어|장어|아나고|붕장어|메기|매운탕|추어|미꾸라지|복어|복지리|복불고기|멸치|과메기|노가리|먹태|쥐포|삼치|민어|농어|전어|홍어|가오리|미주구리|"
            r"어묵|오뎅|초밥|스시|사시미|세꼬시|명란|알탕|참가자미|돔베|밀치|잡어|회무침|생태|피쉬|안초비|멍게돌돔|붕어|잉어|향어|송어|은어",
    "shrimp": r"새우|대하|쉬림프|에비|멘보샤|크림새우|칠리새우|깐쇼|간장새우|랍스터|바닷가재|가재",
    "crab": r"꽃게|대게|홍게|게장|게살|킹크랩|크랩|간장게|양념게",
    "shellfish": r"조개|굴국|굴전|굴찜|석화|생굴|전복|홍합|가리비|꼬막|바지락|소라|골뱅이|키조개|관자|대합|백합|모시|재첩|논고동|고디|다슬기|올갱이|봉골레|멍게|해삼|해물|해산물|짬뽕",
    "squid": r"오징어|낙지|쭈꾸미|주꾸미|문어|한치|갑오징어|연포탕|타코야끼|타코와사비|산낙지|해물|해산물|짬뽕|팔보채",
    "egg": r"계란|달걀|에그|오므|오믈렛|메추리|지단|까르보나라|카스테라|타마고|키쉬|마요|타르트|머랭|돈까스|돈가스|후라이",
    "milk": r"치즈|우유|라떼|크림|버터|요거트|요구르트|밀크|피자|까르보나라|리조또|로제|카푸치노|마끼아또|마끼야또|카페모카|아이스크림|빙수|치즈볼|그라탕|라씨|티라미수|팥빙수|아포가토|플랫화이트|쉐이크|크로플|와플|파네|라자냐",
    "wheat": r"국수|칼국수|우동|라면|라멘|짜장|짬뽕|파스타|스파게티|피자|빵|만두|수제비|튀김|돈까스|돈가스|카츠|전$|부침|파전|부추전|김치전|해물전|빈대떡부침|버거|샌드위치|"
             r"토스트|케이크|도넛|도너츠|쿠키|와플|크로플|크로와상|난$|또띠아|브리또|소면|사리|볼로네제|봉골레|알리오|까르보나라|후라이드|프라이드|치킨|탕수|유린기|깐풍|꿔바로우|고로케|바게트|타코야끼|오꼬노미야끼|야끼소바|쫄면|떡볶이세트",
    "buckwheat": r"메밀|막국수|소바|모밀|평양냉면|냉면",
    "peanut": r"땅콩|피넛|팟타이|탄탄",
    "soy": r"두부|된장|청국장|콩국|콩나물|두유|유부|간장|순두부|비지|쌈장|콩$|검은콩|낫또|미소|데리야끼|두부김치|고추장",
    "nuts": r"호두|아몬드|잣|견과|피스타치오|헤이즐넛|캐슈|피칸|마카다미아",
    "spicy": r"매운|매콤|불닭|불막창|불곱창|불족|불쭈|불고추|땡초|청양|고추장|얼큰|짬뽕|떡볶이|김치찌개|김치찜|김치전골|제육|두루치기|닭발|닭갈비|낙지볶음|쭈꾸미|주꾸미|"
             r"매운탕|찜갈비|무침회|비빔냉면|비빔국수|쫄면|아구찜|아귀찜|해물찜|낙곱새|낙새|(?<!구)마라|양념치킨|양념통닭|육개장|순두부찌개|부대찌개|감자탕|뼈해장국|뼈찜|닭볶음탕|닭도리탕|안동찜닭|"
             r"빨간|칠리|사천|핫|스파이시|오돌뼈|동태찌개|동태탕|알탕|추어탕|양념장어|비빔막국수|깐풍|라조|마파|회무침|양념게장|김치말이|고추|겉절이|고갈비|양념곱창|야채곱창|두부김치|똠얌",
    "mild": r"^(?!.*(매운|매콤|불|얼큰|고추|(?<!구)마라|양념|비빔냉|땡초|김치|빨간|칠리|핫|커리|카레)).*(설렁탕|곰탕|갈비탕|삼계탕|백숙|칼국수|잔치국수|우동|콩국수|떡국|물냉면|평양냉면|"
            r"초밥|스시|돈까스|돈가스|카츠|오므라이스|계란찜|계란말이|파스타|크림|까르보나라|알리오|봉골레|리조또|피자|샌드위치|토스트|샐러드|불고기|소불고기|스테이크|함박|버거|후라이드|프라이드|"
            r"간장|김밥|유부초밥|만두|찐빵|잡채|탕수육|소금구이|생선구이|고등어구이|갈치구이|삼치구이|연잎밥|곤드레|돌솥밥|죽$|전복죽|호박죽|샤브|샤부|수육|보쌈|된장찌개|된장정식|들깨|누룽지|규동|텐동|튀김|"
            r"돈부리|덮밥|솥밥|미역국|황태국|북엇국|콩나물국밥|순대국|돼지국밥|따로소|스프|수프|빵$|케이크|와플|쌀국수|볶음밥|모밀|메밀국수|소바)",
    "alcohol": r"소주|맥주|막걸리|동동주|청하|백세주|복분자|와인|사케|위스키|보드카|칵테일|하이볼|고량주|이과두주|공부가주|연태|카스|테라|하이트|클라우드|호가든|하이네켄|기네스|칭따오|"
               r"블랑|버드와이저|카프리|스텔라|코로나|아사히|산토리|삿포로|산미구엘|에일|라거|IPA|생맥|병맥|참이슬|처음처럼|진로|한라산|화랑|설중매|매화수|매실주|토닉|잭다니엘|데낄라|호세|준마이|"
               r"간바레|월계관|죽엽청|대나무술|대나무통술|빙탄복|화요|일품진로|안동소주|심술|코젤|크루저|버니니|샴페인|스파클링와인|주류|참소주|맛있는참|좋은데이|이슬톡톡|빅웨이브|필스너|파울라너|"
               r"에델바이스|써머스비|발렌타인|조니워커|앱솔루트|진토닉|모히또주|정종|도쿠리|빼갈|수정방|문배|법주|천국|별빛청하|순하리|예거|봄베이|붐베이|사파이어|마쯔리|마루\d|사와$|간빠레|스미노프|깔루아|럼콕|진빔|짐빔|산사춘|이강주|오량액|노주노교|설화|양하",
}
RX = {k: re.compile(v) for k, v in RULES.items()}
DRINK = re.compile(r"음료|콜라|사이다|환타|스프라이트|아메리카노|라떼|에스프레소|커피|에이드|주스|쥬스|스무디|티$|차$|콜드브루|카푸치노|마끼|모카|쿨피스|탄산|생수|밀크티|아이스티|루이보스|얼그레이|"
                   r"캐모마일|페퍼민트|아인슈페너|요거트|쉐이크|프라페|프라푸치노|레몬슬라이스|샷추가|아포가토|더치|플랫화이트|식혜|수정과|오미자|웰치스|토레타|포카리|제로|비엔나커피|드립|원두")
SIDE = re.compile(r"^(공기밥|공깃밥|.*사리|.*추가|곱빼기|사리.*|소면|치즈추가|밥|야채|쌈.*추가|포장|배달.*|상차림비|단무지)$")
# 재료 설명(한국어)에서 태그로 옮길 단어
ING = {"pork": r"돼지|삼겹|목살|베이컨|햄|소시지|소세지", "beef": r"소고기|쇠고기|한우|사골|차돌|소갈비|소머리|우족|양지", "poultry": r"닭|오리|치킨",
       "fish": r"생선|연어|참치|광어|우럭|고등어|갈치|멸치|명태|북어|황태|대구|아귀|장어|어묵|회$|가자미|조기|미꾸라지",
       "shrimp": r"새우|랍스터", "crab": r"꽃게|대게|게살|홍게|^게$", "shellfish": r"조개|굴|전복|홍합|바지락|가리비|꼬막|소라|골뱅이|해산물|해물",
       "squid": r"오징어|낙지|문어|주꾸미|쭈꾸미|해산물|해물", "egg": r"계란|달걀", "milk": r"치즈|우유|버터|크림", "wheat": r"밀가루|국수|면$|빵|우동|라면|만두|튀김",
       "buckwheat": r"메밀", "peanut": r"땅콩", "soy": r"두부|된장|콩|간장|청국장|고추장", "nuts": r"호두|아몬드|잣|견과", "spicy": r"고추|고춧가루|고추장|매운|김치"}
RI = {k: re.compile(v) for k, v in ING.items()}


def clean_menu(s):
    s = re.sub(r"\s+", " ", s).strip(" .,-*★☆●·")
    return s


def menu_key(s):
    s = re.sub(r"\([^)]*\)?|\[[^\]]*\]|（[^）]*）", "", s)
    s = re.sub(r"\d+\s*(g|kg|ml|cc|인분|인|개|pcs|p|마리|조각|접시|판)(?![가-힣])", "", s, flags=re.I)
    s = re.sub(r"(소|중|대|특대|특)$", "", re.sub(r"[\s\W\d_]", "", s)) if len(re.sub(r"[\s\W\d_]", "", s)) > 3 else re.sub(r"[\s\W\d_]", "", s)
    return s


def name_tags(name):
    k, base = re.sub(r"\s", "", name), menu_key(name)
    t = {tag for tag, rx in RX.items() if rx.search(k) or rx.search(base)}
    if "소막창" in k or "소곱창" in k:
        t.discard("pork")
    if re.search(r"고기만두|만두", k) and re.search(r"김치만두|새우만두|야채만두|납작만두|채식|비건", k):
        t.discard("pork")
    if re.search(r"비건|채식|식물성|콩고기", k):
        t -= {"pork", "beef", "poultry", "fish", "shrimp", "crab", "shellfish", "squid", "egg", "milk"}
    if re.search(r"오리엔탈|오리지널|오리지날", k):
        t.discard("poultry")
    if re.search(r"닭갈비살|돼지갈비살", k):
        t.discard("beef")
    if re.search(r"치킨가스|치킨까스|생선까스|생선가스|치즈돈", k) is None and re.search(r"생선(까|가)스|치킨(까|가)스", k):
        t.discard("pork")
    if re.search(r"곱창|막창|갈비|내장|고기|육전|숯불구이|특수부위|모듬구이", k) and not t & {"pork", "beef", "poultry"} and not re.search(r"비건|채식|식물성|콩고기", k):
        t |= {"pork", "beef"}  # 고기 종류가 적혀 있지 않으면 둘 다 가능한 것으로 본다
    if "spicy" in t:
        t.discard("mild")
    return t


# 번역문 끝에 붙은 원 매장의 용량·크기 표기
SPEC = re.compile(r"\s*[(（][^)）]*(\d\s*(g|kg|ml|cc|l)|small|medium|large|regular|小|中|大|for \d|人)[^)）]*[)）]|\s+[SML]$", re.I)


def build_translations(wanted):
    """wanted: 대구 메뉴 키 집합 → {key: {en, ja, zh, ing:[...]}}"""
    votes = {k: {"en": collections.Counter(), "ja": collections.Counter(), "zh": collections.Counter(), "ing": collections.Counter(), "n": 0} for k in wanted}
    stats = {}
    for sid in ("menu_i18n_wonju", "menu_i18n_ydp", "menu_i18n_gwangju"):
        p = raw_file(sid)
        if not p:
            continue
        lang = {}
        for name, info, z in zip_entries(p):
            code = "ko" if "KOREAN" in name else "en" if "ENG" in name else "ja" if "JPNSE" in name else "zh" if "CHCHR" in name else None
            if code:
                lang[code] = parse_csv(z.read(info))
        stats[sid] = len(lang.get("ko", []))
        ids = {}
        for r in lang["ko"]:
            k = menu_key(r["메뉴명"])
            if k in votes:
                ids[r["메뉴(ID)"]] = k
                votes[k]["n"] += 1
                desc = r.get("메뉴설명(MENU_DSCRN)") or r.get("메뉴설명(MENU_EXPLN)") or ""
                for ing in {x.strip() for x in desc.split(",") if 0 < len(x.strip()) <= 8}:
                    votes[k]["ing"][ing] += 1
        for code in ("en", "ja", "zh"):
            for r in lang.get(code, []):
                k = ids.get(r["메뉴(ID)"])
                if k and r["메뉴명"]:
                    votes[k][code][SPEC.sub("", r["메뉴명"]).strip()] += 1
    out = {}
    for k, v in votes.items():
        if not v["n"]:
            continue
        # 로마자만 옮긴 번역(소문자 시작)은 정보가 없으므로 뺀다
        en = next((t for t, _ in v["en"].most_common(4) if t[:1].isupper()), None)
        ing = [i for i, c in v["ing"].most_common(6) if c >= max(1, v["n"] * 0.3)]
        d = {"en": en, "ja": v["ja"].most_common(1)[0][0] if v["ja"] else None, "zh": v["zh"].most_common(1)[0][0] if v["zh"] else None, "ing": ing}
        if d["zh"] and re.fullmatch(r"[\x00-\x7f]+", d["zh"]):
            d["zh"] = None
        if d["en"] or d["ja"] or d["zh"]:
            out[k] = d
    return out, stats


def load_hansik():
    """한식진흥원 800선: 공식 표기와 설명."""
    p = raw_file("kfood_menu_i18n")
    out = {}
    if not p:
        return out
    ws = openpyxl.load_workbook(p, read_only=True).worksheets[0]
    for r in list(ws.iter_rows(values_only=True))[3:]:
        if r[3]:
            c = [str(x).strip() if x else None for x in r]
            out[menu_key(c[3])] = {"ko": c[3], "en": c[7], "ja": c[9], "zh": c[11], "d": {"ko": c[6], "en": c[8], "ja": c[10], "zh": c[12]}}
    return out


def ingredient_tags(ings):
    return {t for t, rx in RI.items() for i in ings if rx.search(i)}
