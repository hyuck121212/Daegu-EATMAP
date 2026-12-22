"""수집 원본을 읽고 정규화하는 공통 함수."""
import csv, io, json, math, re, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
CURATED = ROOT / "data" / "curated"
# 군위군(2023년 편입)을 포함한 대구광역시 외접 사각형
BBOX = (35.60, 36.33, 128.34, 128.93)
csv.field_size_limit(10**9)


def decode(b):
    for enc in ("utf-8-sig", "cp949"):
        try:
            return b.decode(enc)
        except UnicodeDecodeError:
            pass
    return b.decode("cp949", "replace")


def parse_csv(b):
    return [{(k or "").strip(): (v or "").strip() if isinstance(v, str) else "" for k, v in r.items()}
            for r in csv.DictReader(io.StringIO(decode(b)))]


def raw_file(sid):
    files = [p for p in (RAW / sid).glob("FILE_*") if p.is_file()] if (RAW / sid).exists() else []
    return max(files, key=lambda p: p.stat().st_mtime) if files else None


def read(sid):
    p = raw_file(sid)
    return parse_csv(p.read_bytes()) if p else []


def zip_entries(p):
    z = zipfile.ZipFile(p)
    for i in z.infolist():
        name = i.filename if i.flag_bits & 0x800 else i.filename.encode("cp437", "replace").decode("cp949", "replace")
        yield name, i, z


def load_json(p):
    return json.loads(Path(p).read_text("utf-8"))


def clean_name(s):
    """원본에 구분 기호로 들어 있는 세미콜론을 읽기 쉬운 가운뎃점으로 바꾼다."""
    return re.sub(r"\s*;+\s*", "·", s).strip("· ")


def norm_name(s):
    s = re.sub(r"\(주\)|㈜|주식회사", "", s)
    s = re.sub(r"\([^)]*\)", "", s) or s
    return re.sub(r"[\s\W_]", "", s).lower()


ROAD = re.compile(r"([가-힣A-Za-z0-9·.]+(?:로|길))\s*(\d+)(?:-(\d+))?(?!\d|\s*(?:번|가|길|동|층|호))")


def addr_key(a):
    """도로명주소 → (도로명, 본번, 부번). '동성로 2길 18-4'처럼 띄어 쓴 표기도 같은 키가 된다."""
    a = re.sub(r"\([^)]*\)?", " ", a)
    a = re.sub(r"(로)\s+(\d+(?:번|안|[가-힣])?길)", r"\1\2", a)
    a = re.sub(r"(길)\s*(\d+)\s*-\s*(\d+)", r"\1 \2-\3", a)
    m = ROAD.search(a)
    return (m.group(1), m.group(2), m.group(3) or "") if m else None


def haversine(lat1, lng1, lat2, lng2):
    r, p = 6371008.8, math.pi / 180
    h = math.sin((lat2 - lat1) * p / 2) ** 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lng2 - lng1) * p / 2) ** 2
    return 2 * r * math.asin(min(1, math.sqrt(h)))


def in_daegu(lat, lng):
    return BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lng <= BBOX[3]


def landline(t):
    """개인 휴대전화일 수 있는 010 번호와 마스킹된 번호는 버린다."""
    d = re.sub(r"\D", "", t or "")
    if "*" in (t or "") or len(d) < 8 or d.startswith("01"):
        return ""
    if len(d) == 7:
        d = "053" + d
    m = re.match(r"(02|0505|050\d|0\d{2})(\d{3,4})(\d{4})$", d)
    return "-".join(m.groups()) if m else ""


# ── 국어의 로마자 표기법(문화체육관광부 고시)의 주요 규칙 ─────────────────
_L = "g kk n d tt r m b pp s ss _ j jj ch k t p h".split()
_V = "a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split()
_T = [""] + "ㄱ ㄲ ㄳ ㄴ ㄵ ㄶ ㄷ ㄹ ㄺ ㄻ ㄼ ㄽ ㄾ ㄿ ㅀ ㅁ ㅂ ㅄ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ".split()
_REP = {"ㄱ": "k", "ㄲ": "k", "ㄳ": "k", "ㄴ": "n", "ㄵ": "n", "ㄶ": "n", "ㄷ": "t", "ㄹ": "l", "ㄺ": "k", "ㄻ": "m",
        "ㄼ": "l", "ㄽ": "l", "ㄾ": "l", "ㄿ": "p", "ㅀ": "l", "ㅁ": "m", "ㅂ": "p", "ㅄ": "p", "ㅅ": "t", "ㅆ": "t",
        "ㅇ": "ng", "ㅈ": "t", "ㅊ": "t", "ㅋ": "k", "ㅌ": "t", "ㅍ": "p", "ㅎ": ""}
_LIAISON = {"ㄱ": "g", "ㄲ": "kk", "ㄳ": "ks", "ㄴ": "n", "ㄵ": "nj", "ㄶ": "n", "ㄷ": "d", "ㄹ": "r", "ㄺ": "lg", "ㄻ": "lm",
            "ㄼ": "lb", "ㄽ": "ls", "ㄾ": "lt", "ㄿ": "lp", "ㅀ": "r", "ㅁ": "m", "ㅂ": "b", "ㅄ": "ps", "ㅅ": "s", "ㅆ": "ss",
            "ㅇ": "ng", "ㅈ": "j", "ㅊ": "ch", "ㅋ": "k", "ㅌ": "t", "ㅍ": "p", "ㅎ": ""}


def romanize(text):
    out, syl = [], []
    for ch in text:
        c = ord(ch) - 0xAC00
        syl.append((c // 588, c % 588 // 28, c % 28) if 0 <= c < 11172 else ch)
    for i, s in enumerate(syl):
        if isinstance(s, str):
            out.append(s); continue
        onset, vowel, coda = s
        prev = syl[i - 1] if i and not isinstance(syl[i - 1], str) else None
        ini = _L[onset].replace("_", "")
        if prev and prev[2]:
            pr = _REP[_T[prev[2]]]
            if ini == "r":
                ini = "l" if pr in ("l", "n") else "n" if pr in ("m", "ng", "k", "p", "t") else ini
            elif ini == "n" and pr == "l":
                ini = "l"
        out.append(ini + _V[vowel])
        if coda:
            nxt = syl[i + 1] if i + 1 < len(syl) and not isinstance(syl[i + 1], str) else None
            t, r = _T[coda], _REP[_T[coda]]
            if nxt:
                n = _L[nxt[0]]
                if n == "_":
                    r = _LIAISON[t]
                elif n in ("n", "m") or (n == "r" and r in ("k", "t", "p")):
                    r = {"k": "ng", "t": "n", "p": "m"}.get(r, r)
                elif n == "r" and r == "n":
                    r = "l"
            out.append(r)
    return "".join(out)


def title_roman(text):
    return re.sub(r"(^|[\s(&,/])([a-z])", lambda m: m.group(1) + m.group(2).upper(), romanize(text)).strip()


GU_EN = {"중구": "Jung-gu", "동구": "Dong-gu", "서구": "Seo-gu", "남구": "Nam-gu", "북구": "Buk-gu", "수성구": "Suseong-gu",
         "달서구": "Dalseo-gu", "달성군": "Dalseong-gun", "군위군": "Gunwi-gun"}


def cap(s):
    return s[:1].upper() + s[1:]


def road_en(road):
    m = re.match(r"^(.{2,}?)(대로)(?:(\d+)(번|안)?([가-힣])?길)?$", road) or re.match(r"^(.*?)(로)(?:(\d+)(번|안)?([가-힣])?길)?$", road)
    if m and m.group(1):
        base = cap(romanize(m.group(1))) + ("-daero" if m.group(2) == "대로" else "-ro")
        if m.group(3):
            mid = {"번": "beon", "안": "an"}.get(m.group(4), "") + (romanize(m.group(5)) if m.group(5) else "")
            base += f" {m.group(3)}{mid}-gil"
        return base
    m = re.match(r"^(.*?)(\d*)길$", road)
    return f"{cap(romanize(m.group(1)))}{' ' if m.group(2) else ''}{m.group(2)}-gil" if m and m.group(1) else cap(romanize(road))


def dong_en(d):
    m = re.match(r"^(.+)로(\d)가$", d)
    if m:
        return f"{cap(romanize(m.group(1)))}-ro {m.group(2)}-ga"
    m = re.match(r"^(.+?)(\d*)(동|읍|면|리)(\d+가)?$", d)
    if not m:
        return cap(romanize(d))
    suf = {"동": "dong", "읍": "eup", "면": "myeon", "리": "ri"}[m.group(3)]
    ga = f" {m.group(4)[:-1]}-ga" if m.group(4) else ""
    return f"{cap(romanize(m.group(1)))}{' ' + m.group(2) if m.group(2) else ''}-{suf}{ga}"


def addr_en(key, gu):
    if not key:
        return ""
    no = key[1] + ("-" + key[2] if key[2] else "")
    return f"{no}, {road_en(key[0])}, {GU_EN.get(gu, gu)}, Daegu"
