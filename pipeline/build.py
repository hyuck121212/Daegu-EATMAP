"""원본 → 정제 → 결합 → 앱용 JSON / SQLite.

새 결과를 임시 폴더에 만들고 validate.py 검사를 통과했을 때만 public/data와 교체한다.
사용: python pipeline/build.py
"""
import collections, datetime as dt, difflib, hashlib, io, json, re, shutil, sqlite3, statistics, sys
from common import *
from dishes import (BIT, DRINK, RX, SIDE, build_translations, clean_menu, ingredient_tags, load_hansik, menu_key, name_tags)

OUT = ROOT / "public" / "data"
TMP = ROOT / "data" / "build"
CAT = {  # 상권업종 소분류 → 앱 분류
    "백반/한정식": "korean", "돼지고기 구이/찜": "bbq", "소고기 구이/찜": "bbq", "곱창 전골/구이": "bbq", "닭/오리고기 구이/찜": "chicken", "치킨": "chicken",
    "족발/보쌈": "korean", "국수/칼국수": "noodle", "냉면/밀면": "noodle", "국/탕/찌개류": "soup", "횟집": "seafood", "해산물 구이/찜": "seafood", "복 요리 전문": "seafood",
    "전/부침개": "korean", "기타 한식 음식점": "korean", "김밥/만두/분식": "snack", "카페": "cafe", "빵/도넛": "bakery", "떡/한과": "bakery", "아이스크림/빙수": "cafe",
    "토스트/샌드위치/샐러드": "snack", "버거": "western", "피자": "western", "그 외 기타 간이 음식점": "snack", "중국집": "chinese", "마라탕/훠궈": "chinese",
    "경양식": "western", "파스타/스테이크": "western", "패밀리레스토랑": "western", "기타 서양식 음식점": "western", "일식 회/초밥": "japanese", "일식 면 요리": "japanese",
    "일식 카레/돈가스/덮밥": "japanese", "기타 일식 음식점": "japanese", "베트남식 전문": "asian", "기타 동남아식 전문": "asian", "분류 안된 외국식 음식점": "asian",
    "뷔페": "korean", "요리 주점": "pub", "생맥주 전문": "pub"}
EXCLUDED = {"구내식당", "일반 유흥 주점", "무도 유흥 주점"}  # 관광객용 음식점 안내 목적과 맞지 않음
SRC = {}  # 출처 id → 앱에 싣는 출처 요약
report = collections.OrderedDict()


def stable_id(prefix, *parts):
    """데이터를 다시 만들어도 바뀌지 않는 id. 사용자가 저장한 목록이 끊기지 않게 한다."""
    return prefix + hashlib.sha1("|".join(parts).encode()).hexdigest()[:10]


def src_idx(sid):
    """출처를 앱 meta.sources의 순번으로 바꾼다."""
    return list(SRC).index(sid)


def load_base():
    p = raw_file("sbiz_store")
    rows = next(parse_csv(z.read(i)) for n, i, z in zip_entries(p) if "_대구_" in n)
    bld, shops, seen, stats = {}, [], {}, collections.Counter()
    for r in rows:
        lat, lng = float(r["위도"] or 0), float(r["경도"] or 0)
        road = r["도로명"].split()[-1] if r["도로명"] else ""
        key = (road, r["건물본번지"], r["건물부번지"])
        if in_daegu(lat, lng) and road:
            bld.setdefault(key, (round(lat, 6), round(lng, 6), r["시군구명"], r["행정동명"], r["법정동명"]))
        if r["상권업종대분류명"] != "음식":
            continue
        stats["food_rows"] += 1
        if not in_daegu(lat, lng):
            stats["bad_coord"] += 1; continue
        name = clean_name(r["상호명"] + (" " + r["지점명"] if r["지점명"] and r["지점명"] not in r["상호명"] else ""))
        if r["상권업종소분류명"] in EXCLUDED:
            stats["excluded_category"] += 1; continue
        dk = (norm_name(name), key)
        if dk in seen:
            stats["duplicate"] += 1; continue
        s = {"id": r["상가업소번호"], "n": name, "c": CAT[r["상권업종소분류명"]], "sub": r["상권업종소분류명"], "gu": r["시군구명"], "dong": r["행정동명"], "ldong": r["법정동명"],
             "addr": r["도로명주소"], "key": key, "lat": round(lat, 6), "lng": round(lng, 6), "op": ("sbiz_store", "2026-09-30")}
        seen[dk] = s; shops.append(s)
    return shops, bld, stats


class Matcher:
    """상호+도로명주소로 같은 업소를 찾는다. 확실하지 않은 경우는 병합하지 않고 따로 센다."""
    def __init__(self, shops, bld):
        self.by_addr, self.by_name, self.bld = collections.defaultdict(list), collections.defaultdict(list), bld
        for s in shops:
            self.by_addr[s["key"]].append(s); self.by_name[norm_name(s["n"])].append(s)
        self.ambiguous = []

    def coord(self, addr):
        return self.bld.get(addr_key(addr))

    def find(self, name, addr, src=""):
        k, n = addr_key(addr), norm_name(name)
        cand = self.by_addr.get(k, [])
        for s in cand:
            if norm_name(s["n"]) == n:
                return s
        for s in cand:
            a = norm_name(s["n"])
            if min(len(a), len(n)) >= 2 and (a in n or n in a):
                return s
        best = max(cand, key=lambda s: difflib.SequenceMatcher(None, norm_name(s["n"]), n).ratio(), default=None)
        if best:
            ratio = difflib.SequenceMatcher(None, norm_name(best["n"]), n).ratio()
            if ratio >= 0.75:
                return best
            if ratio >= 0.5:
                self.ambiguous.append({"source": src, "name": name, "address": addr, "candidate": best["n"], "ratio": round(ratio, 2)})
        c = self.coord(addr)
        if c:  # 같은 상호가 80m 안에 하나뿐이면 주소 표기 차이로 본다
            near = [s for s in self.by_name.get(n, []) if haversine(c[0], c[1], s["lat"], s["lng"]) <= 80]
            if len(near) == 1:
                return near[0]
        return None


def won(s):
    d = re.sub(r"[^\d]", "", s or "")
    return int(d) if d and 500 <= int(d) <= 2000000 else 0


def split_priced(text):
    """'스끼야끼 20,000 라멘 10,000' 형태의 메뉴 문자열을 나눈다."""
    return [(clean_menu(n), won(p)) for n, p in re.findall(r"([가-힣A-Za-z][^\d]*?)\s*(\d{1,3}(?:,\d{3})+|\d{4,6})\s*원?", text)]


def main():
    global SRC
    sys.stdout.reconfigure(encoding="utf-8")
    log = load_json(RAW / "download_log.json")
    for sid, l in log.items():
        if l.get("file"):
            SRC[sid] = {"id": sid, "title": l["title"].replace("_", " "), "provider": l["provider"], "url": l["url"], "license": l["license"],
                        "version": (re.search(r"(\d{8})$", l.get("version") or "") or [None, None])[1], "retrieved": l["retrieved_at"][:10]}
    SRC["daegufood"] = {"id": "daegufood", "title": "대구푸드 무슬림친화음식점·채식음식점 안내", "provider": "대구광역시", "url": "https://www.daegufood.go.kr/kor/sub/halal.asp?snm=137", "license": "사실 정보만 인용", "version": None, "retrieved": "2026-12-22"}
    SRC["kto_muslim"] = {"id": "kto_muslim", "title": "Muslim-Friendly Restaurants in Korea", "provider": "한국관광공사", "url": "https://english.visitkorea.or.kr/public/asis/upload/Muslim-friendly_restaurants.pdf", "license": "사실 정보만 인용", "version": "202112", "retrieved": "2026-12-22"}
    SRC["osm"] = {"id": "osm", "title": "OpenStreetMap", "provider": "OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright", "license": "ODbL 1.0", "version": "20261222", "retrieved": "2026-12-22"}

    shops, bld, base_stats = load_base()
    M = Matcher(shops, bld)
    report["base"] = dict(base_stats, kept=len(shops))
    join = report["join"] = {}

    def rec(s):
        s.setdefault("menus", []); s.setdefault("tags", []); s.setdefault("ev", []); s["detail"] = True
        return s

    def tag(s, t, sid):
        if t not in [x[0] for x in rec(s)["tags"]]:
            s["tags"].append((t, sid))

    def foreign(s, kind, sid, val=1, langs=None):
        rec(s).setdefault("fo", []).append({"k": kind, "v": val, "s": sid, **({"l": langs} if langs else {})})

    def add_menu(s, items, sid):
        have = {menu_key(m[0]) for m in rec(s)["menus"]}
        for n, p in items:
            k = menu_key(n)
            if n and k and k not in have and not RX["alcohol"].search(n.replace(" ", "")):
                have.add(k); s["menus"].append((n, p, sid))

    def each(sid, name, addr, fn, official_now=False):
        """출처 한 건씩 매칭한다. official_now: 2026년에 갱신된 공식 목록이면 상가정보에 없어도 영업 중으로 본다."""
        st = join[sid] = collections.Counter()
        for r in read(sid):
            a = addr(r) if callable(addr) else r[addr]
            if not a:
                continue
            st["rows"] += 1
            s = M.find(r[name], a, sid)
            if not s and official_now:
                c = M.coord(a)
                if c:
                    k = addr_key(a)
                    s = {"id": stable_id("p", norm_name(r[name]), *k), "n": clean_name(r[name]), "c": "korean", "sub": "", "gu": c[2], "dong": c[3], "ldong": c[4], "addr": f"대구광역시 {c[2]} {k[0]} {k[1]}{'-' + k[2] if k[2] else ''}",
                         "key": k, "lat": c[0], "lng": c[1], "op": (sid, SRC[sid]["version"][:4] + "-" + SRC[sid]["version"][4:6])}
                    shops.append(s); M.by_addr[k].append(s); M.by_name[norm_name(s["n"])].append(s); st["added"] += 1
            if not s:
                st["unmatched"] += 1; continue
            st["matched"] += 1
            fn(s, r)

    # 1) 최신·정확도가 높은 메뉴부터 넣는다(같은 메뉴는 먼저 들어온 값 유지)
    def f(s, r):
        add_menu(s, [(clean_menu(x), 0) for x in re.split(r",(?![^(]*\))", r["대표메뉴"]) if x.strip()], "dalseo_matna_store")
        tag(s, "dalseo_matna", "dalseo_matna_store"); s["tel"] = landline(r["전화번호"]) or s.get("tel", ""); s["hrs"], s["off"], s["seat"] = r["영업시간"], r["휴무일"], r["좌석수"]
        langs = [l for l in ("영어", "중국어", "일본어") if l in r["외국어"]] + re.findall(r"기타 (\S+)", r["외국어"])
        if langs: foreign(s, "lang", "dalseo_matna_store", 1, langs)
    each("dalseo_matna_store", "음식점명", "도로명주소", f)

    def f(s, r):
        add_menu(s, [(clean_menu(r[f"메뉴{i}"]), won(r[f"가격{i}"])) for i in range(1, 5) if r[f"메뉴{i}"]], "moi_goodprice"); tag(s, "good_price", "moi_goodprice")
    FOODISH = re.compile("한식|중식|일식|양식|요식|외식")
    each("moi_goodprice", "업소명", lambda r: r["주소"] if r["시도"].startswith("대구") and FOODISH.search(r["업종"]) else "", f)

    def f(s, r):
        add_menu(s, [(clean_menu(r["대표메뉴"]), won(r["대표메뉴가격"]))], "daegu_goodprice"); tag(s, "good_price", "daegu_goodprice"); s["tel"] = s.get("tel") or landline(r["연락처"])
    each("daegu_goodprice", "업소명", lambda r: f"대구광역시 {r['구군']} {r['주소']}" if FOODISH.search(r["업종"]) else "", f)

    menus = collections.defaultdict(list)
    for r in read("daegu_foodstreet_menu"):
        menus[r["업소 식별번호"]].append((clean_menu(r["메뉴명"]), won(r["가격(원)"])))
    report["foodstreet_menu_rows"] = sum(map(len, menus.values()))
    streets = collections.defaultdict(list)
    def f(s, r):
        add_menu(s, menus[r["업소 식별번호"]], "daegu_foodstreet_menu")
        s["tel"] = s.get("tel") or landline(r["연락처"]); s["street"] = r["골목명"]; streets[r["골목명"]].append(s)
        if not s.get("seat") and r["좌석 수"].isdigit(): s["seat"] = r["좌석 수"]
        if not s.get("off") and r["휴무일"]: s["off"] = r["휴무일"]
        foreign(s, "survey", "daegu_foodstreet_store", 1 if r["외국인 응대 여부"] == "가능" else 0)
        if r["위생등급제 지정등급"] != "미지정": tag(s, "hygiene", "daegu_foodstreet_store")
        if (RAW / "photos" / f"{r['업소 식별번호']}.webp").exists(): s["ph"] = r["업소 식별번호"]
    each("daegu_foodstreet_store", "업소명", "주소", f)

    def f(s, r):
        add_menu(s, split_priced(r["메뉴"]), "junggu_matzip"); tag(s, "junggu_matzip", "junggu_matzip"); s["tel"] = s.get("tel") or landline(r["전화번호"])
        s.setdefault("hrs", r["이용시간"]); s.setdefault("off", r["휴무일"])
        if "모범음식점" in r["분류"]: tag(s, "model", "junggu_matzip")
    each("junggu_matzip", "상호", "도로명주소", f)

    FOOD = re.compile("국밥|똥집|통닭|찜갈비|커피|타르트|막창|파스타|피자|도넛|디저트|무침회|라멘|장어|샤부|곱창|한정식|야끼우동|추어탕|만두|버거|복어|빵|갈비|음료")
    def f(s, r):
        add_menu(s, [(clean_menu(re.sub(r"\s*등$", "", x)), 0) for x in r["주요판매상품"].strip('"').split(",")], "daegu_travel_shop"); tag(s, "travel_shop", "daegu_travel_shop")
        s["tel"] = s.get("tel") or landline(r["사업장대표전화"]); s["hrs"] = r["영업시간"]; s["intro"] = r["소개정보"].strip('"')
        foreign(s, "travel_shop", "daegu_travel_shop", 0.5)
    each("daegu_travel_shop", "여행상점명", lambda r: r["주소"] if FOOD.search(r["주요판매상품"]) else "", f, True)

    def simple(t, sid, menu=None, tel=None):
        def g(s, r):
            tag(s, t, sid)
            if menu and r.get(menu): add_menu(s, [(clean_menu(re.sub(r"\s*등$", "", x)), 0) for x in re.split(r"[,+/·]", r[menu]) if x.strip()], sid)
            if tel: s["tel"] = s.get("tel") or landline(r.get(tel))
        return g
    def f(s, r):
        simple("tour_restaurant", "daegu_tour_restaurant", tel="전화번호")(s, r)
    each("daegu_tour_restaurant", "업체명", "소재지", f, True)
    each("namgu_model", "업소명", "소재지도로명주소", simple("model", "namgu_model", "주된음식", "소재지전화번호"), True)
    each("donggu_model", "업소명", "주소", simple("model", "donggu_model", "주메뉴", "전화번호"), True)
    each("donggu_matzip", "업소명", "주소", simple("donggu_matzip", "donggu_matzip", "주메뉴", "전화번호"), True)
    each("donggu_5mi", "업소명", "주소", simple("donggu_matzip", "donggu_5mi", "주메뉴", "전화번호"), True)
    each("dalseo_matna", "업체명", "주소", simple("dalseo_matna", "dalseo_matna", "주요음식", "전화"), True)
    each("daegu_safe", "안심식당명", "주소1", simple("safe", "daegu_safe", tel="전화번호"))
    each("baeknyeon", "업체명", lambda r: r["업체주소"] if r["업체주소"].startswith("대구") else "", simple("century", "baeknyeon"))
    each("gunwi_food", "상호", lambda r: r["도로명주소"].replace("경상북도", "대구광역시"), lambda s, r: s.update(tel=s.get("tel") or landline(r["전화번호"])))

    # 2) 평점: 달서구가 개방한 리뷰의 평점만 집계한다. 리뷰 제목·본문은 싣지 않는다.
    st, ratings, allr = collections.Counter(), collections.defaultdict(list), []
    for r in read("dalseo_review"):
        st["rows"] += 1
        if r["평점"] not in "12345" or not r["평점"]:
            st["no_rating"] += 1; continue
        allr.append(int(r["평점"]))
        s = M.find(r["음식점명"], r["음식점 주소"], "dalseo_review")
        if s: ratings[s["id"]].append((int(r["평점"]), r["등록일"])); st["matched"] += 1; rec(s)
        else: st["unmatched"] += 1
    join["dalseo_review"] = st
    prior = round(statistics.mean(allr), 3)
    for s in shops:
        if s["id"] in ratings:
            v = ratings[s["id"]]
            s["rt"] = {"n": len(v), "avg": round(statistics.mean(x for x, _ in v), 2), "to": max(d for _, d in v)}

    # 3) 식단 근거
    st = join["diet_evidence"] = collections.Counter(); closed = report["evidence_not_operating"] = []
    for e in load_json(CURATED / "diet_evidence.json")["restaurants"]:
        st["rows"] += 1
        s = M.find(e["name"], e["address"], "diet_evidence")
        if not s:
            st["not_operating"] += 1; closed.append({"name": e["name"], "address": e["address"], "claims": sorted({x["claim"] for x in e["evidence"]})}); continue
        st["matched"] += 1
        rec(s)["ev"] += [{"c": x["claim"], "t": x["trust"], "s": x["source"], "u": x["url"], "d": x["date"], "k": x["checked"], "w": x["wording"]} for x in e["evidence"]]
        if e.get("name_en"): s["en"], s["ens"] = e["name_en"], "official" if any(x["trust"] == "official" for x in e["evidence"]) else "listing"
        if e.get("kto"):
            s["kto"] = {k: e["kto"][k] for k in ("menu", "price", "hours", "cuisine") if e["kto"].get(k)}
            s["c"] = "asian" if re.search("Indian|Uzbek", e["kto"]["cuisine"]) else s["c"]
            foreign(s, "kto_guide", "kto_muslim")
    CUI = {"인도": "asian", "베트남": "asian", "태국": "asian", "이탈리아": "western", "일본": "japanese", "중국": "chinese", "멕시코": "western", "미국": "western", "프랑스": "western", "터키": "asian"}
    def f(s, r):
        s["cui"] = r["카테고리3"].split()[0]
        s["c"] = s["c"] if s["c"] in ("cafe", "bakery", "pub") else CUI.get(s["cui"], s["c"])
        d = r["최종작성일"]
        for col, claim in (("할랄음식 여부", "halal_menu_reported"), ("채식메뉴 보유여부", "vegetarian_options"), ("글루텐프리 음식여부", "gluten_free_options")):
            if r[col] == "Y": rec(s)["ev"].append({"c": claim, "t": "dataset", "s": SRC["world_food"]["title"], "u": SRC["world_food"]["url"], "d": d, "k": "2026-12-22", "w": f"{col}: Y"})
    each("world_food", "시설명", lambda r: r["도로명주소"] if r["시도 명칭"].startswith("대구") else "", f)

    # 4) OSM은 ODbL이라 별도 파일로 분리해 싣는다
    osm, grid = {}, collections.defaultdict(list)
    for s in shops: grid[int(s["lat"] * 500), int(s["lng"] * 500)].append(s)
    food = load_json(RAW / "osm/food.json")["elements"]; st = join["osm"] = collections.Counter(rows=len(food))
    for e in food:
        t = e["tags"]; lat, lng = e.get("lat") or e["center"]["lat"], e.get("lon") or e["center"]["lon"]
        n = norm_name(t.get("name:ko") or t.get("name", ""))
        if len(n) < 2: continue
        near = [s for a in (-1, 0, 1) for b in (-1, 0, 1) for s in grid[int(lat * 500) + a, int(lng * 500) + b] if haversine(lat, lng, s["lat"], s["lng"]) <= 80]
        hit = [s for s in near if norm_name(s["n"]) == n] or [s for s in near if n in norm_name(s["n"]) or (len(norm_name(s["n"])) >= 3 and norm_name(s["n"]) in n)]
        if not hit: continue
        st["matched"] += 1
        o = {k: t[v] for k, v in (("en", "name:en"), ("cui", "cuisine"), ("hrs", "opening_hours")) if t.get(v)}
        diet = {k[5:]: v for k, v in t.items() if k.startswith("diet:") and k[5:] in ("vegan", "vegetarian", "halal", "gluten_free")}
        if diet: o["diet"] = diet; st["diet"] += 1; rec(hit[0])
        if o: osm[hit[0]["id"]] = {**o, "osm": f"{e['type']}/{e['id']}"}

    # 5) 메뉴 번역·태그
    detail = [s for s in shops if s.get("detail")]
    keys = {menu_key(m[0]) for s in detail for m in s["menus"]}
    parts = lambda n: [menu_key(x) for x in re.split(r"[+&,]", re.sub(r"\([^)]*\)", "", n))]
    keys |= {k for s in detail for m in s["menus"] for k in parts(m[0])}
    trans, tr_stats = build_translations(keys); hansik = load_hansik()
    def combo(n):
        """'초밥+우동'처럼 합쳐 적은 메뉴는 각 부분의 번역이 모두 있을 때만 이어 붙인다."""
        ps = parts(n)
        ts = [hansik.get(p) or trans.get(p) for p in ps]
        if len(ps) < 2 or not all(t and t["en"] for t in ts): return None
        return {**{l: " + ".join(t[l] or t["en"] for t in ts) for l in ("en", "ja", "zh")}, "ing": [i for t in ts for i in t.get("ing", [])]}
    tr_out, tr_id, dish_out = [], {}, {}
    cov = collections.Counter()
    for s in detail:
        items = []
        food_items = [m for m in s["menus"] if not SIDE.match(menu_key(m[0]))]
        solid = [m for m in food_items if not DRINK.search(menu_key(m[0]))]
        if solid and s["c"] not in ("cafe", "bakery"): food_items = solid
        for n, p, sid in food_items[:26]:
            k = menu_key(n); h, t = hansik.get(k), trans.get(k) or combo(n)
            tags = name_tags(n)
            if t: tags |= {x for x in ingredient_tags(t["ing"]) if x != "spicy"}
            if h and re.search("고춧가루|고추장|매콤|매운", h["d"]["ko"] or ""): tags.add("spicy")
            if "spicy" in tags: tags.discard("mild")
            tid = -1
            if h or t:
                if k not in tr_id:
                    tr_id[k] = len(tr_out)
                    tr_out.append([(h or t)["en"], (h or t)["ja"], (h or t)["zh"], 1 if h else 0])
                    if h: dish_out[tr_id[k]] = h["d"]
                tid = tr_id[k]; cov["translated"] += 1
            cov["menus"] += 1
            items.append([n, p, sum(BIT[x] for x in tags), tid, src_idx(sid)])
        s["m"] = items

    # 6) 구역
    zones = build_zones(detail, streets)
    # 7) 관광지
    attractions = build_attractions(M)

    # ── 출력 ──
    if TMP.exists(): shutil.rmtree(TMP)
    (TMP / "base").mkdir(parents=True)
    def dump(name, o): (TMP / name).write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":")), "utf-8")
    rest = []
    for s in sorted(detail, key=lambda s: s["id"]):
        r = {"id": s["id"], "n": s["n"], "en": s.get("en") or title_roman(s["n"]), "ens": s.get("ens", "roman"), "c": s["c"], "gu": s["gu"], "dong": s["dong"], "addr": s["addr"], "addrEn": addr_en(s["key"], s["gu"]),
             "lat": s["lat"], "lng": s["lng"], "op": [src_idx(s["op"][0]), s["op"][1]], "z": s.get("z"), "m": s["m"]}
        for k in ("tel", "hrs", "off", "seat", "street", "ph", "rt", "kto", "intro", "cui", "fo"):
            if s.get(k): r[k] = s[k]
        if s.get("fo"): r["fo"] = [{**x, "s": src_idx(x["s"])} for x in s["fo"]]
        if s["ev"]: r["ev"] = s["ev"]
        if s["tags"]: r["tags"] = [[t, src_idx(x)] for t, x in s["tags"]]
        rest.append(r)
    dump("restaurants.json", rest); dump("menu_i18n.json", tr_out); dump("dishes.json", dish_out); dump("zones.json", zones)
    dump("attractions.json", attractions); dump("osm_tags.json", {k: v for k, v in osm.items() if k in {r["id"] for r in rest}})  # 상세가 있는 식당만
    cats = sorted(set(CAT.values())); base_n = {}
    for gu in GU_EN:
        b = [[s["n"], cats.index(s["c"]), s["addr"].replace(f"대구광역시 {gu} ", ""), s["lat"], s["lng"]] for s in shops if s["gu"] == gu and not s.get("detail")]
        dump(f"base/{GU_EN[gu]}.json", b); base_n[gu] = len(b)
    d = rest
    has = lambda f: sum(1 for r in d if f(r))
    report.update({
        "built_at": dt.datetime.now().astimezone().isoformat(timespec="seconds"),
        "restaurants_total": len(shops), "restaurants_detail": len(d), "by_gu": dict(collections.Counter(s["gu"] for s in shops)), "detail_by_gu": dict(collections.Counter(r["gu"] for r in d)),
        "coverage": {"menu": has(lambda r: r["m"]), "price": has(lambda r: any(m[1] for m in r["m"])), "rating": has(lambda r: r.get("rt")), "foreign_known": has(lambda r: r.get("fo")), "foreign_yes": has(lambda r: any(x["v"] >= 1 for x in r.get("fo", []))),
                     "phone": has(lambda r: r.get("tel")), "hours": has(lambda r: r.get("hrs")), "photo": has(lambda r: r.get("ph")), "zone": has(lambda r: r.get("z") is not None), "diet_evidence": has(lambda r: r.get("ev"))},
        "evidence_claims": dict(collections.Counter(c for r in d for c in {x["c"] for x in r.get("ev", [])})),
        "menus": dict(cov), "menu_translation_sources": tr_stats, "hansik_dishes": len(hansik), "rating": {"reviews_with_rating": len(allr), "prior_mean": prior, "shops": len(ratings)},
        "zones": len(zones), "attractions": len(attractions), "base_by_gu": base_n, "ambiguous_matches": len(M.ambiguous), "osm_tags": len(osm)})
    report["join"] = {k: dict(v) for k, v in join.items()}
    dump("meta.json", {"built": report["built_at"][:10], "kind": "real", "sources": list(SRC.values()), "cats": cats, "ratingPrior": prior, "baseCounts": {GU_EN[k]: v for k, v in base_n.items()}, "total": len(shops)})
    import media, validate
    media.build(TMP, rest, attractions, zones)
    dump("attractions.json", attractions)
    errs = validate.check(TMP)
    if errs:
        print("검증 실패 — 기존 데이터를 유지합니다:", *errs[:20], sep="\n  "); sys.exit(1)
    write_sqlite(rest, zones, attractions, shops)
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.parent.mkdir(exist_ok=True); shutil.move(str(TMP), str(OUT))
    (ROOT / "data" / "quality_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), "utf-8")
    (ROOT / "data" / "raw" / "ambiguous_matches.json").write_text(json.dumps(M.ambiguous, ensure_ascii=False, indent=1), "utf-8")
    write_manifest(log)
    print(json.dumps(report, ensure_ascii=False, indent=1))


def build_zones(detail, streets, merge=260, reach=700, cover=500):
    """구역 = 이름이 있는 중심점. 음식점은 700m 안에서 가장 가까운 중심 하나에만 속하므로 중복 집계되지 않는다."""
    en = load_json(CURATED / "street_names_en.json"); anchors = []
    for name, ss in sorted(streets.items(), key=lambda x: (-len(x[1]), x[0])):
        if len(ss) < 2: continue
        lat, lng = statistics.median(s["lat"] for s in ss), statistics.median(s["lng"] for s in ss)
        near = next((a for a in anchors if haversine(lat, lng, a["lat"], a["lng"]) < merge), None)
        if near and near["ko"].count("·") < 1:
            near["ko"] += " · " + name; near["en"] += " · " + en.get(name, title_roman(name))
        elif not near:
            anchors.append({"ko": name, "en": en.get(name, title_roman(name)), "lat": round(lat, 6), "lng": round(lng, 6), "kind": "street"})
    hubs = load_json(CURATED / "hubs.json")
    for h in hubs:
        if all(haversine(h["lat"], h["lng"], a["lat"], a["lng"]) >= merge for a in anchors):
            anchors.append({**{k: h[k] for k in ("ko", "en", "lat", "lng")}, "kind": "hub"})
    near = lambda s: min(anchors, key=lambda a: haversine(s["lat"], s["lng"], a["lat"], a["lng"]))
    todo = [s for s in detail if haversine(s["lat"], s["lng"], near(s)["lat"], near(s)["lng"]) > reach]
    while todo:  # 남은 곳은 가장 많이 묶이는 위치부터 중심점을 추가한다
        score = lambda s: (any(e["t"] in ("official", "dataset", "press") for e in s["ev"]) * 3 + sum(1 for t in todo if abs(t["lat"] - s["lat"]) < .006 and haversine(s["lat"], s["lng"], t["lat"], t["lng"]) <= cover))
        c = max(todo, key=lambda s: (score(s), s["id"]))
        grp = [t for t in todo if haversine(c["lat"], c["lng"], t["lat"], t["lng"]) <= cover]
        if len(grp) < 4 and not any(s["ev"] for s in grp): break
        lat, lng = statistics.mean(s["lat"] for s in grp), statistics.mean(s["lng"] for s in grp)
        dong = collections.Counter(s["ldong"] for s in grp).most_common(1)[0][0]
        same = sum(1 for a in anchors if a["ko"].startswith(f"{dong} 일대"))
        suf = f" {same + 1}" if same else ""
        anchors.append({"ko": f"{dong} 일대{suf}", "en": f"{dong_en(dong)} Area{suf}", "lat": round(lat, 6), "lng": round(lng, 6), "kind": "area"})
        ids = {s["id"] for s in grp}; todo = [s for s in todo if s["id"] not in ids]
    for s in detail:
        a = near(s)
        if haversine(s["lat"], s["lng"], a["lat"], a["lng"]) <= reach: s["z"] = anchors.index(a)
    for i, a in enumerate(anchors):
        mem = [s for s in detail if s.get("z") == i]
        a["id"], a["total"] = i, len(mem)
        a["gu"] = collections.Counter(s["gu"] for s in mem).most_common(1)[0][0] if mem else ""
        a["r"] = round(max((haversine(s["lat"], s["lng"], a["lat"], a["lng"]) for s in mem), default=0))
    return anchors


ATT_CAT = [("culture", "이야기관|맨숀|EXCO"), ("heritage", "사문진|화본역|상회"), ("market", "약령시$|시장|쇼핑거리|패션|로데오"), ("culture", "박물관|미술관|문화|아트|뮤지엄|오페라|갤러리|예술|도서|전시|EXCO|과학관|뮤지컬|수성아트피아"), ("street", "골목|길|거리|동성로|마을"),
           ("theme", "이월드|테마파크|스파|타워|케이블카|체험|놀이|파크랜드|스타디움|라이온즈|사격|캠핑|대공원|패밀리파크"), ("heritage", "서원|향교|고택|유적|고분|동화사|부인사|파계사|사지|성당|교회|성모당|비$|관아|감영|읍성|제일관|갓바위|청라|선교|만세|장사|재$|생가|세거지|각$|갑문|태실|불|종가|옛터"),
           ("nature", "공원|산|못|강|습지|수목원|유원지|계곡|하중도|동산|숲|전망대|폭포|수태골|단산지|올레|자전거|느티나무|철새|고모령|수변|골")]
ATT_SKIP = re.compile(r"홈플러스|이마트|CGV|도서관|호텔|한샘|KBS|보건환경|농장|면세점|동아백화점|로봇산업|회관$|플라이존|범어월드프라자|칼라스퀘어|창의융합|녹색학습원|푸른차|은행$|템플스테이|축제|페스티벌|문화제|뮤지컬|"
                      r"벨벳|베이커리|단팥빵|블루마운틴|패션쥬얼리|체험교육|무형문화재|유아숲|안전테마파크$|휴업|온천엘리바덴|모노레일|빌리웍스|풍국면|만촌점|수성점|보급소|아영장|행사|북구의길|DGB대구은행파크|방송총국|드론|병원|롯데시네마|아울렛|미륵불좌상|능성세가|새심정|송계당")
EN_SUF = [("박물관", "Museum"), ("미술관", "Art Museum"), ("공원", "Park"), ("시장", "Market"), ("서원", "Seowon (Confucian Academy)"), ("향교", "Hyanggyo (Confucian School)"), ("수목원", "Arboretum"), ("전망대", "Observatory"),
          ("케이블카", "Cable Car"), ("성당", "Cathedral"), ("캠퍼스", "Campus"), ("유원지", "Recreation Area"), ("계곡", "Valley"), ("고분군", "Ancient Tombs"), ("벽화마을", "Mural Village"), ("마을", "Village"), ("골목", "Alley"), ("거리", "Street")]


def build_attractions(M):
    en = load_json(CURATED / "attraction_en.json"); out, st = [], collections.Counter()
    def add(name, addr, lat, lng, desc, hp, sid, kind=""):
        st["rows"] += 1
        name = re.sub(r"\s+", " ", name).strip()
        if ATT_SKIP.search(name): st["skipped"] += 1; return
        lat, lng = float(lat or 0), float(lng or 0)
        if not in_daegu(lat, lng):
            c = M.coord(addr)
            if not c: st["no_coord"] += 1; return
            lat, lng = c[0], c[1]; st["geocoded"] += 1
        k = norm_name(name)
        if k == "exco": st["merged"] += 1; return  # 대구전시컨벤션센터(EXCO)와 같은 곳
        for o in out:
            d = haversine(lat, lng, o["lat"], o["lng"]); ok = norm_name(o["ko"])
            if k == ok or (d < 350 and (k in ok or ok in k)) or (d < 1500 and difflib.SequenceMatcher(None, k, ok).ratio() > .8):
                st["merged"] += 1
                if not o["desc"] and desc: o["desc"] = desc
                return
        cat = next((c for c, rx in ATT_CAT if re.search(rx, name)), "culture" if "문화" in kind else "nature")
        desc = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", desc or "")).strip()
        e = en.get(name)
        if not e:
            for ko, suf in EN_SUF:
                if name.endswith(ko) and len(name) > len(ko): e = f"{title_roman(name[:-len(ko)].strip())} {suf}"; break
        hp = hp if (hp or "").startswith("http") else ""
        addr = re.sub(r"^(대구광역시 .+?)\s+대구광역시.*$", r"\1", re.sub(r"\s+", " ", addr)).strip()
        out.append({"id": stable_id("a", k), "ko": name, "en": e or title_roman(name), "c": cat, "lat": round(lat, 6), "lng": round(lng, 6), "addr": addr, "desc": desc[:420] + ("…" if len(desc) > 420 else ""), "hp": hp, "s": src_idx(sid)})
    for r in read("daegu_course_spot"): add(re.sub(r"\(휴업중\)", " 휴업", r["관광지명"]), r["주소"], r["위도"], r["경도"], r["설명"], r["홈페이지"], "daegu_course_spot", r["세부분류"])
    for r in read("daegu_attraction"): add(r["관광명소"], r["주소"], 0, 0, r["내용"], "", "daegu_attraction")
    for r in read("bukgu_attraction"):
        if r["관광종류"] != "북구의길": add(r["관광지명"], r["주소"], r["위도"], r["경도"], "", "", "bukgu_attraction", r["관광종류"])
    for r in read("suseong_attraction"): add(r["관광지명"], r["주소"], r["위도"], r["경도"], r["내용"], r["홈페이지"], "suseong_attraction")
    for r in read("dalseo_sights"): add(r["주변볼거리"], r["주소"], 0, 0, r["설명"], "", "dalseo_sights")
    for p in load_json(CURATED / "prayer_places.json"):  # 관광공사 안내서의 이슬람 기도 장소(2021년 12월 기준)
        c = M.coord(p["address"])
        if c: out.append({"id": stable_id("a", norm_name(p["ko"])), "ko": p["ko"], "en": p["en"], "c": "prayer", "lat": c[0], "lng": c[1], "addr": p["address"], "desc": "", "hp": "", "s": src_idx("kto_muslim")})
    report["attraction_steps"] = dict(st, kept=len(out))
    return out


def write_sqlite(rest, zones, attractions, shops):
    p = ROOT / "data" / "eatmap.sqlite"; p.unlink(missing_ok=True); db = sqlite3.connect(p); src = list(SRC.values())
    db.executescript("""
    CREATE TABLE source(id TEXT PRIMARY KEY,title TEXT,provider TEXT,url TEXT,license TEXT,version TEXT,retrieved TEXT);
    CREATE TABLE zone(id INTEGER PRIMARY KEY,name_ko TEXT,name_en TEXT,kind TEXT,lat REAL,lng REAL,member_count INTEGER);
    CREATE TABLE restaurant(id TEXT PRIMARY KEY,name TEXT,category TEXT,gu TEXT,dong TEXT,address TEXT,lat REAL,lng REAL,operating_source TEXT,operating_date TEXT,has_detail INTEGER,zone_id INTEGER REFERENCES zone(id));
    CREATE TABLE menu(restaurant_id TEXT REFERENCES restaurant(id),name TEXT,price INTEGER,tag_mask INTEGER,source_id TEXT REFERENCES source(id));
    CREATE TABLE diet_evidence(restaurant_id TEXT REFERENCES restaurant(id),claim TEXT,trust TEXT,source TEXT,url TEXT,source_date TEXT,checked_at TEXT,wording TEXT);
    CREATE TABLE designation(restaurant_id TEXT REFERENCES restaurant(id),tag TEXT,source_id TEXT REFERENCES source(id));
    CREATE TABLE foreign_support(restaurant_id TEXT REFERENCES restaurant(id),kind TEXT,value REAL,languages TEXT,source_id TEXT REFERENCES source(id));
    CREATE TABLE rating(restaurant_id TEXT REFERENCES restaurant(id),review_count INTEGER,average REAL,latest TEXT);
    CREATE TABLE attraction(id TEXT PRIMARY KEY,name_ko TEXT,name_en TEXT,category TEXT,lat REAL,lng REAL,address TEXT,source_id TEXT REFERENCES source(id));
    """)
    db.executemany("INSERT INTO source VALUES(?,?,?,?,?,?,?)", [tuple(s[k] for k in ("id", "title", "provider", "url", "license", "version", "retrieved")) for s in src])
    db.executemany("INSERT INTO zone VALUES(?,?,?,?,?,?,?)", [(z["id"], z["ko"], z["en"], z["kind"], z["lat"], z["lng"], z["total"]) for z in zones])
    db.executemany("INSERT INTO restaurant VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", [(s["id"], s["n"], s["c"], s["gu"], s["dong"], s["addr"], s["lat"], s["lng"], s["op"][0], s["op"][1], int(bool(s.get("detail"))), s.get("z")) for s in shops])
    for r in rest:
        db.executemany("INSERT INTO menu VALUES(?,?,?,?,?)", [(r["id"], m[0], m[1] or None, m[2], src[m[4]]["id"]) for m in r["m"]])
        db.executemany("INSERT INTO diet_evidence VALUES(?,?,?,?,?,?,?,?)", [(r["id"], e["c"], e["t"], e["s"], e["u"], e["d"], e["k"], e["w"]) for e in r.get("ev", [])])
        db.executemany("INSERT INTO designation VALUES(?,?,?)", [(r["id"], t, src[i]["id"]) for t, i in r.get("tags", [])])
        db.executemany("INSERT INTO foreign_support VALUES(?,?,?,?,?)", [(r["id"], x["k"], x["v"], ",".join(x.get("l", [])) or None, src[x["s"]]["id"]) for x in r.get("fo", [])])
        if r.get("rt"): db.execute("INSERT INTO rating VALUES(?,?,?,?)", (r["id"], r["rt"]["n"], r["rt"]["avg"], r["rt"]["to"]))
    db.executemany("INSERT INTO attraction VALUES(?,?,?,?,?,?,?,?)", [(a["id"], a["ko"], a["en"], a["c"], a["lat"], a["lng"], a["addr"], src[a["s"]]["id"]) for a in attractions])
    db.commit(); db.close()


def write_manifest(log):
    rows = []
    for sid, l in log.items():
        j = report["join"].get(sid, {})
        rows.append({"id": sid, "title": l.get("title"), "provider": l.get("provider"), "url": l["url"], "license": l.get("license"), "data_version": l.get("version"), "retrieved_at": l.get("retrieved_at"), "status": l["status"], "reason": l.get("reason"),
                     "bytes": l.get("bytes"), "sha256": l.get("sha256"), "fields": l.get("columns"), "rows_considered": j.get("rows"), "rows_matched": j.get("matched"), "raw_in_repository": False})
    (ROOT / "data" / "source_manifest.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), "utf-8")


if __name__ == "__main__":
    main()
