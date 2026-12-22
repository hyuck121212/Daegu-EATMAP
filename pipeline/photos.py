"""먹거리골목 업소 외관 사진 → 앱용 썸네일.

- 원본: 대구광역시 먹거리골목 업소이미지(2021년 조사, 이용허락범위 제한 없음)
- '외부' 사진만 쓴다. 내부 사진은 손님이 찍힐 수 있어 제외한다.
- 얼굴로 감지된 영역은 흐리게 처리하고 480px로 줄여 저장한다. 원본 zip은 처리 후 지운다.

사용: python pipeline/photos.py [데이터번호 ...]
"""
import csv, io, json, sys, zipfile
from pathlib import Path
import cv2, numpy as np
from PIL import Image, ImageOps
import collect

ROOT = collect.ROOT
OUT = ROOT / "data" / "raw" / "photos"
STATE = OUT / "state.json"
PKS = ("15097302 15097312 15097313 15097316 15097318 15097321 15097324 15097325 15097326 15097327 15097329 15097330 "
       "15097331 15097332 15097333 15097334 15097335 15097336 15097337 15097340 15097341 15097342 15097343 15097345 "
       "15097346 15097352 15097354 15097356 15097358 15097360 15097361 15097363 15097364 15097366").split()
FACE = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")


def zip_name(i):
    return i.filename if i.flag_bits & 0x800 else i.filename.encode("cp437", "replace").decode("cp949", "replace")


def thumb(raw):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    im.thumbnail((1600, 1600))
    a = np.array(im)
    for x, y, w, h in FACE.detectMultiScale(cv2.cvtColor(a, cv2.COLOR_RGB2GRAY), 1.1, 6, minSize=(24, 24)):
        a[y:y+h, x:x+w] = cv2.GaussianBlur(a[y:y+h, x:x+w], (0, 0), max(6, w / 5))
    return ImageOps.fit(Image.fromarray(a), (480, 360))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    state = json.loads(STATE.read_text("utf-8")) if STATE.exists() else {}
    idx_file = next((ROOT / "data/raw/daegu_foodstreet_image_index").glob("*.csv"))
    ids = {}
    for r in csv.DictReader(io.StringIO(idx_file.read_bytes().decode("cp949", "replace"))):
        ids[r["파일명"].strip(), r["골목명"].strip()] = r["업소 식별번호"]
    for pk in sys.argv[1:] or PKS:
        if state.get(pk, {}).get("status") == "DONE":
            continue
        src = {"id": f"img_{pk}", "pk": pk}
        old = list((ROOT / "data/raw/img_junggu4").glob("*.zip")) if pk == "15097316" else []
        try:
            r = {"status": "OK", "file": old[0].relative_to(ROOT).as_posix()} if old else collect.download(src)
        except Exception as e:
            r = {"status": "FAILED", "reason": repr(e)}
        n = 0
        if r.get("file"):
            z = zipfile.ZipFile(ROOT / r["file"])
            for i in z.infolist():
                parts = zip_name(i).split("/")
                if i.is_dir() or "외부" not in parts[-1] or len(parts) < 3:
                    continue
                sid = ids.get((parts[-1], parts[-3].strip()))
                if sid is None or (OUT / f"{sid}.webp").exists():
                    continue
                try:
                    thumb(z.read(i)).save(OUT / f"{sid}.webp", quality=62, method=5); n += 1
                except Exception as e:
                    print("skip", parts[-1], e)
            z.close(); (ROOT / r["file"]).unlink()
        state[pk] = {"status": "DONE" if r.get("file") else r["status"], "reason": r.get("reason"), "thumbs": n}
        STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1), "utf-8")
        print(pk, state[pk], flush=True)
        if r["status"] == "BLOCKED":
            break


if __name__ == "__main__":
    main()
