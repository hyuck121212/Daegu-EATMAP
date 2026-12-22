"""이미지와 오프라인 배경지도 생성.

- 업소 외관: photos.py가 만든 썸네일 중 앱 업소에 연결된 것만 복사
- 관광지·홈: 대구시 '하늘에서 본 대구' 영상의 정지 장면과 야시장 사진(이용허락범위 제한 없음)
- 수성구 항공사진(대구미술관·라이온즈파크)은 압축 파일 안에 공공누리 3유형(변경금지) 표시가 있어 쓰지 않는다.
- 배경지도: OpenStreetMap 추출본을 단순화한 GeoJSON(ODbL). 온라인 지도 서버가 없어도 지도가 보이게 한다.
"""
import glob, io, json, math, shutil, subprocess, zipfile
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS = None
from common import RAW, load_json

# 이름: (자료 폴더, 영상 속 위치 비율 또는 zip 안 순번, 연결할 관광지 이름)
PLACES = {
    "suseongmot": ("spot_suseongmot", .1, "수성못유원지"), "dongseongno": ("spot_dongseongno", .5, "동성로"), "cheongna": ("spot_cheongna", .3, "청라언덕"),
    "bullo": ("spot_bullo", .3, "불로동 고분군"), "arboretum": ("spot_arboretum", .1, "대구수목원"),
    "hajungdo": ("spot_bukgu8", 0, "하중도"), "unamji": ("spot_bukgu8", 2, "운암지수변공원"), "paldal": ("spot_bukgu8", 3, "팔달대교 야경"), "knu": ("spot_bukgu8", 4, "경북대학교 캠퍼스"),
    "hamji": ("spot_bukgu8", 5, "함지공원"), "guam": ("spot_bukgu8", 6, "구암서원"), "chimsan": ("spot_bukgu8", 7, "침산정"),
    "seomun": ("nightmarket_image", 0, "서문시장"), "chilseong": ("nightmarket_image", 1, "별별상상칠성야시장"), "gopchang": ("street_jungni", 5, None),
}


def place_image(sid, at):
    f = next(iter(glob.glob(str(RAW / sid / "FILE_*"))), None)
    if not f: return None
    if f.endswith(".zip"):
        z = zipfile.ZipFile(f); return Image.open(io.BytesIO(z.read(z.infolist()[at]))).convert("RGB")
    import imageio_ffmpeg
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    d = next(l for l in subprocess.run([ff, "-i", f], capture_output=True).stderr.decode("utf-8", "replace").splitlines() if "Duration" in l).split()[1].strip(",").split(":")
    sec = int(d[0]) * 3600 + int(d[1]) * 60 + float(d[2])
    raw = subprocess.run([ff, "-loglevel", "error", "-ss", f"{sec*at:.2f}", "-i", f, "-frames:v", "1", "-vf", "scale=1600:-1", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True).stdout
    im = Image.open(io.BytesIO(raw)).convert("RGB"); w, h = im.size
    return im.crop((int(w * .13), int(h * .125), int(w * .97), int(h * .79)))  # 방송 자막·로고 영역 제외


def simplify(p, tol):
    """Douglas-Peucker. tol은 도 단위."""
    if len(p) < 3: return p
    keep, stack = {0, len(p) - 1}, [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop(); (x1, y1), (x2, y2) = p[a], p[b]; dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy); m, mi = 0, 0
        for i in range(a + 1, b):
            x, y = p[i]; d = abs(dy * (x - x1) - dx * (y - y1)) / L if L else math.hypot(x - x1, y - y1)
            if d > m: m, mi = d, i
        if m > tol: keep.add(mi); stack += [(a, mi), (mi, b)]
    return [p[i] for i in sorted(keep)]


def rings(ways):
    """relation의 열린 외곽선들을 이어 닫힌 고리로 만든다."""
    ways, out = [w[:] for w in ways if len(w) > 1], []
    while ways:
        r = ways.pop()
        while r[0] != r[-1]:
            i = next((i for i, w in enumerate(ways) if r[-1] in (w[0], w[-1])), None)
            if i is None: break
            w = ways.pop(i); r += w[1:] if w[0] == r[-1] else w[::-1][1:]
        if r[0] == r[-1] and len(r) > 3: out.append(r)
    return out


def basemap():
    feats = []
    pts = lambda g: [(round(q["lon"], 5), round(q["lat"], 5)) for q in g if q]
    def poly(n, kind, min_span, tol):
        polys = []
        for e in load_json(RAW / f"osm/{n}.json")["elements"]:
            if e["type"] == "way" and e.get("geometry"): rr = [pts(e["geometry"])]; rr = [r for r in rr if r[0] == r[-1]]
            elif e["type"] == "relation": rr = rings([pts(m["geometry"]) for m in e.get("members", []) if m.get("geometry") and m.get("role") != "inner"])
            else: continue
            for r in rr:
                if max(max(x for x, _ in r) - min(x for x, _ in r), max(y for _, y in r) - min(y for _, y in r)) < min_span: continue
                r = simplify(r[:len(r) // 2], tol) + simplify(r[len(r) // 2:], tol)
                if len(r) > 3: polys.append([r])
        feats.append({"type": "Feature", "properties": {"k": kind}, "geometry": {"type": "MultiPolygon", "coordinates": polys}})
    poly("parks", "park", .0012, .00008); poly("water", "water", .0008, .00006)
    lines = {}
    for n in ("roads", "rail"):
        for e in load_json(RAW / f"osm/{n}.json")["elements"]:
            if e["type"] != "way" or not e.get("geometry"): continue
            k = {"motorway": "r1", "trunk": "r1", "primary": "r2", "secondary": "r2", "tertiary": "r3"}.get(e["tags"].get("highway")) or ("metro" if e["tags"].get("railway") in ("subway", "monorail") else "rail")
            lines.setdefault(k, []).append(simplify(pts(e["geometry"]), .00005))
    for k, v in sorted(lines.items()): feats.append({"type": "Feature", "properties": {"k": k}, "geometry": {"type": "MultiLineString", "coordinates": v}})
    seen = set()
    for e in load_json(RAW / "osm/rail.json")["elements"]:
        t = e["tags"]
        if e["type"] == "node" and t.get("name") and t["name"] not in seen:
            seen.add(t["name"]); feats.append({"type": "Feature", "properties": {"k": "station", "ko": t["name"], "en": t.get("name:en", t["name"])}, "geometry": {"type": "Point", "coordinates": [round(e["lon"], 5), round(e["lat"], 5)]}})
    return {"type": "FeatureCollection", "attribution": "© OpenStreetMap contributors (ODbL)", "features": feats}


def build(tmp, rest, attractions, zones):
    (tmp / "photos").mkdir(); (tmp / "places").mkdir()
    for r in rest:
        if r.get("ph"): shutil.copy(RAW / "photos" / f"{r['ph']}.webp", tmp / "photos" / f"{r['ph']}.webp")
    cache = RAW / "places"; cache.mkdir(exist_ok=True)
    for k, (sid, at, name) in PLACES.items():
        f = cache / f"{k}.webp"
        if not f.exists():
            im = place_image(sid, at)
            if not im: print("사진 없음:", k); continue
            ImageOps.fit(im, (960, 600), centering=(.5, .45)).save(f, quality=78, method=6)
        shutil.copy(f, tmp / "places" / f.name)
        a = next((a for a in attractions if a["ko"] == name), None)
        if not name: continue
        if a: a["img"] = k
        else: print("관광지 연결 실패:", name)
    (tmp / "basemap.json").write_text(json.dumps(basemap(), ensure_ascii=False, separators=(",", ":")), "utf-8")
