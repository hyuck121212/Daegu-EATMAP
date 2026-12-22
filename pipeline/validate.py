"""앱 데이터 무결성 검사. 문제가 하나라도 있으면 새 데이터로 교체하지 않는다.
사용: python pipeline/validate.py [데이터폴더]
"""
import json, re, sys
from pathlib import Path
from common import in_daegu

CLAIMS = {"halal_certified", "self_certified", "muslim_friendly", "pork_free", "halal_meat", "halal_menu_reported", "vegan_options", "vegetarian_options", "vegan_restaurant", "vegetarian_restaurant", "gluten_free_options", "muslim_welcome"}


def check(d):
    d, err = Path(d), []
    L = lambda n: json.loads((d / n).read_text("utf-8"))
    rest, zones, meta, tr, att = L("restaurants.json"), L("zones.json"), L("meta.json"), L("menu_i18n.json"), L("attractions.json")
    ns = len(meta["sources"])
    def need(c, m):
        if not c: err.append(m)
    need(len(rest) > 1000, "상세 음식점이 1,000곳보다 적음"); need(len({r["id"] for r in rest}) == len(rest), "음식점 id 중복")
    seen = set()
    for r in rest:
        i = f"{r['id']} {r['n']}"
        need(in_daegu(r["lat"], r["lng"]), f"{i}: 좌표가 대구 밖"); need(r["n"] and r["addr"], f"{i}: 이름/주소 없음")
        k = (r["n"], r["addr"]); need(k not in seen, f"{i}: 이름+주소 중복"); seen.add(k)
        need(r["z"] is None or 0 <= r["z"] < len(zones), f"{i}: 구역 참조 오류")
        need(r["op"] and r["op"][0] < ns, f"{i}: 영업 근거 없음")
        for m in r["m"]:
            need(m[0] and 0 <= m[1] <= 2000000 and -1 <= m[3] < len(tr) and m[4] < ns, f"{i}: 메뉴 오류 {m}")
        if r.get("rt"): need(1 <= r["rt"]["avg"] <= 5 and r["rt"]["n"] > 0, f"{i}: 평점 범위")
        for e in r.get("ev", []):
            need(e["c"] in CLAIMS, f"{i}: 알 수 없는 근거 {e['c']}"); need(e["u"].startswith("http") and e["s"] and e["k"], f"{i}: 근거 출처 누락")
            need(e["t"] in ("official", "past", "dataset", "press", "crowd", "directory", "listing"), f"{i}: 신뢰 등급 {e['t']}")
        need(not re.match(r"01\d", r.get("tel", "")), f"{i}: 휴대전화 번호 포함")
    need(all(z["total"] == sum(r["z"] == z["id"] for r in rest) for z in zones), "구역별 업소 수 불일치")
    for a in att: need(in_daegu(a["lat"], a["lng"]) and a["ko"] and a["s"] < ns, f"관광지 오류 {a['ko']}")
    blob = (d / "restaurants.json").read_text("utf-8")
    need(not re.search(r"\b01[016789]-?\d{3,4}-?\d{4}\b", blob), "휴대전화 번호 패턴 발견"); need(not re.search(r"[\w.]+@[\w-]+\.\w+", blob), "이메일 패턴 발견")
    return err


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    e = check(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent / "public/data")
    print("\n".join(e) or "PASS: 데이터 무결성 검사 통과"); sys.exit(bool(e))
