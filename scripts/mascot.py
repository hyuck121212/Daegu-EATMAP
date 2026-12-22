"""팀 발표 자료(PDF) 23쪽에 들어 있는 캐릭터 원본에서 앱용 이미지와 아이콘을 만든다.
그림은 새로 그리거나 고치지 않고, 127×110 원본을 4배로 키우며 가장자리만 또렷하게 한다.
발표 자료는 저장소에 없으므로 이미지를 다시 만들 때만 쓴다: python scripts/mascot.py <발표자료.pdf>"""
import sys
import cv2
import numpy as np
import pymupdf
from PIL import Image

doc = pymupdf.open(sys.argv[1])
xref, smask = max(((i[0], i[1]) for i in doc[22].get_images(full=True) if (i[2], i[3]) == (127, 110)))
pix = pymupdf.Pixmap(pymupdf.Pixmap(doc, xref), pymupdf.Pixmap(doc, smask))
src = np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.w, 4).astype(np.float32) / 255
src = src.copy(); src[..., :3] *= src[..., 3:]  # 투명한 부분의 색이 가장자리로 번지지 않게 한다
big = np.clip(cv2.resize(src, (508, 440), interpolation=cv2.INTER_CUBIC), 0, 1)
rgb = np.clip(big[..., :3] + (big[..., :3] - cv2.GaussianBlur(big[..., :3], (0, 0), 1.8)) * .7, 0, 1)
a = big[..., 3:]
rgb = np.where(a > .01, np.minimum(rgb, a) / np.maximum(a, .01), 0)
m = Image.fromarray((np.dstack([rgb, a]) * 255 + .5).astype(np.uint8), "RGBA")
m.save("public/icons/mascot.webp", quality=90, method=6)
for s in (192, 512):
    icon = Image.new("RGBA", (s, s), "#fbeccb"); w = int(s * .72); c = m.resize((w, round(w * 440 / 508)), Image.LANCZOS)
    icon.alpha_composite(c, ((s - c.width) // 2, (s - c.height) // 2)); icon.convert("RGB").save(f"public/icons/icon-{s}.png", optimize=True)
