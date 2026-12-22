"""OpenStreetMap(ODbL) 대구 지역 추출 — Overpass API로 구역·주제를 나눠 소량만 요청한다.

받은 파일이 있으면 다시 요청하지 않는다. 갱신하려면 data/raw/osm/<주제>.json을 옮긴 뒤 실행한다.
"""
import json, sys, time, urllib.parse, urllib.request
from common import RAW

B = "(35.60,128.34,36.03,128.78)"
CORE = "(35.78,128.40,35.97,128.78)"
QUERIES = {
    "food": 'area["ISO3166-2"="KR-27"]->.d;(nwr["amenity"~"restaurant|cafe|fast_food|food_court|pub|bar"](area.d);'
            'nwr["shop"~"bakery|pastry"](area.d););out center tags;',
    "roads": f'way["highway"~"^(motorway|trunk|primary|secondary)$"]{B};out geom tags;',
    "rail": f'(way["railway"~"^(subway|monorail|rail)$"]{B};node["railway"="station"]{B};);out geom tags;',
    "water": f'(way["natural"="water"]{B};relation["natural"="water"]{B};);out geom tags;',
    "parks": f'(way["leisure"="park"]{B};way["amenity"="university"]{B};);out geom tags;',
    "admin": f'relation["boundary"="administrative"]["admin_level"~"^(4|6)$"]{B};out geom tags;',
}
HOSTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]


def main():
    out = RAW / "osm"; out.mkdir(parents=True, exist_ok=True)
    for name, q in QUERIES.items():
        dest = out / f"{name}.json"
        if dest.exists():
            print("CACHED", name); continue
        for t in range(6):
            try:
                body = urllib.parse.urlencode({"data": "[out:json][timeout:60];" + q}).encode()
                req = urllib.request.Request(HOSTS[t % 2], data=body, headers={"User-Agent": "open-data-pipeline/1.0"})
                raw = urllib.request.urlopen(req, timeout=90).read()
                n = len(json.loads(raw)["elements"])
                dest.write_bytes(raw); print("OK", name, n); break
            except Exception as e:
                print("retry", name, e); time.sleep(8)
        time.sleep(3)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
