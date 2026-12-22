"""공공데이터포털(data.go.kr) 파일데이터 수집기.

포털 웹페이지의 공식 다운로드 절차를 그대로 따른다.
1) 상세 페이지에서 최신 파일 식별자와 라이선스 메타데이터를 읽고
2) selectFileDataDownload → check-limit → fileDownload 순서로 내려받는다.
포털이 CAPTCHA를 요구하면 우회하지 않고 해당 출처를 BLOCKED로 기록한다.

사용: python pipeline/collect.py [--only id1,id2] [--refresh]
"""
import argparse, datetime as dt, hashlib, http.cookiejar, json, re, sys, time
import urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
MANIFEST = RAW / "download_log.json"
BASE = "https://www.data.go.kr"
UA = {"User-Agent": "Mozilla/5.0 (compatible; open-data-pipeline)"}

opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def fetch(url, data=None, timeout=60):
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    return opener.open(urllib.request.Request(url, data=body, headers=UA), timeout=timeout)


def page_meta(pk):
    html = fetch(f"{BASE}/data/{pk}/fileData.do").read().decode("utf-8", "replace")
    m = re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
    meta = json.loads(m.group(1), strict=False) if m else {}
    calls = re.findall(r"fn_fileDataDown\('([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)'\)", html)
    detail = calls[0][1] if calls else None
    if not detail:
        m = re.search(r'publicDataDetailPk"?\s*(?:value=|:)\s*"(uddi:[^"]+)"', html)
        detail = m.group(1) if m else None
    return meta, detail


def download(src, refresh=False):
    """성공 시 로그 dict, 실패 시 status가 FAILED/BLOCKED인 dict를 돌려준다."""
    pk, out = src["pk"], RAW / src["id"]
    log = {"id": src["id"], "pk": pk, "url": f"{BASE}/data/{pk}/fileData.do",
           "retrieved_at": dt.datetime.now().astimezone().isoformat(timespec="seconds")}
    meta, detail = page_meta(pk)
    log.update(title=meta.get("name"), version=meta.get("alternateName"), modified=meta.get("dateModified"),
               license=(meta.get("license") or {}).get("name"),
               provider=(meta.get("creator") or {}).get("name"),
               columns=[v["name"] for v in meta.get("variableMeasured", [])])
    if not detail:
        return {**log, "status": "FAILED", "reason": "다운로드 식별자 없음(외부 링크형 데이터일 수 있음)"}
    q = urllib.parse.urlencode({"publicDataPk": pk, "publicDataDetailPk": detail})
    info = json.loads(fetch(f"{BASE}/tcs/dss/selectFileDataDownload.do?{q}").read(), strict=False)
    if not info.get("status") or not info.get("atchFileId"):
        return {**log, "status": "FAILED", "reason": str(info.get("error") or "파일 정보 없음")}
    key = {"atchFileId": info["atchFileId"], "fileDetailSn": info["fileDetailSn"]}
    log["file_id"] = info["atchFileId"]
    old = next((f for f in out.glob(f"{info['atchFileId']}.*")), None) if out.exists() else None
    if old and not refresh:
        return {**log, "status": "CACHED", "file": old.relative_to(ROOT).as_posix(), "bytes": old.stat().st_size}
    limit = json.loads(fetch(f"{BASE}/cmm/cmm/check-limit.json", key).read())
    if limit.get("needCaptcha"):
        return {**log, "status": "BLOCKED", "reason": "포털이 CAPTCHA를 요구함(우회하지 않음)"}
    res = fetch(f"{BASE}/cmm/cmm/fileDownload.do?{urllib.parse.urlencode(key)}", timeout=600)
    if "text/html" in (res.headers.get("Content-Type") or ""):
        return {**log, "status": "FAILED", "reason": "파일 대신 HTML 응답"}
    name = urllib.parse.unquote(res.headers.get("Content-Disposition") or "")
    ext = (re.search(r"\.([A-Za-z0-9]{2,5})\"?;?\s*$", name) or [None, "bin"])[1].lower()
    out.mkdir(parents=True, exist_ok=True)
    tmp, sha, size = out / "download.part", hashlib.sha256(), 0
    with open(tmp, "wb") as f:
        while chunk := res.read(1 << 20):
            f.write(chunk); sha.update(chunk); size += len(chunk)
    # 포털은 대용량 파일에 대해 200 응답으로 안내 문구만 담아 보내기도 한다. 실제 파일인지 확인한다.
    head = tmp.read_bytes()[:4096] if size < 4096 else tmp.open("rb").read(4)
    if (ext in ("zip", "xlsx") and not head.startswith(b"PK")) or size < 200:
        msg = head.decode("utf-8", "replace")[:120] if size < 4096 else "잘못된 파일 형식"
        tmp.unlink()
        return {**log, "status": "FAILED", "reason": msg}
    dest = out / f"{info['atchFileId']}.{ext}"
    tmp.replace(dest)
    return {**log, "status": "OK", "file": dest.relative_to(ROOT).as_posix(), "bytes": size, "sha256": sha.hexdigest()}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--only"); ap.add_argument("--refresh", action="store_true")
    a = ap.parse_args()
    srcs = json.loads((ROOT / "pipeline/sources.json").read_text("utf-8"))["portal"]
    if a.only:
        srcs = [s for s in srcs if s["id"] in a.only.split(",")]
    RAW.mkdir(parents=True, exist_ok=True)
    logs = json.loads(MANIFEST.read_text("utf-8")) if MANIFEST.exists() else {}
    for s in srcs:
        try:
            r = download(s, a.refresh)
        except Exception as e:  # 한 출처의 실패가 전체 수집을 막지 않게 한다
            r = {"id": s["id"], "pk": s["pk"], "status": "FAILED", "reason": f"{type(e).__name__}: {e}"}
        prev = logs.get(s["id"])
        if r["status"] == "CACHED" and prev:  # 최초 수집 시각과 해시를 보존
            r = {**prev, **{k: v for k, v in r.items() if k not in ("retrieved_at", "status")}}
        if r["status"] in ("OK", "CACHED") or not (prev and prev.get("file")):
            logs[s["id"]] = r
        print(f"{r['status']:8}{s['id']:30}{r.get('bytes','')!s:>12}  {r.get('version') or r.get('reason')}", flush=True)
        MANIFEST.write_text(json.dumps(logs, ensure_ascii=False, indent=1), "utf-8")
        time.sleep(1)


if __name__ == "__main__":
    main()
