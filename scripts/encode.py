"""scripts/record.mjs가 저장한 프레임으로 MP4와 README용 움직이는 WebP를 만든다: python scripts/encode.py <프레임 폴더> <출력 이름(확장자 제외)>"""
import json
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg

src, out = Path(sys.argv[1]), sys.argv[2]
fr = json.loads((src / "frames.json").read_text())
lst = src / "list.txt"
lst.write_text("".join(f"file '{n}'\nduration {max(.001, (fr[i + 1][1] if i + 1 < len(fr) else t + .8) - t):.4f}\n" for i, (n, t) in enumerate(fr)) + f"file '{fr[-1][0]}'\n")
ff = [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error"]
subprocess.run(ff + ["-f", "concat", "-safe", "0", "-i", str(lst), "-an", "-vf", "fps=30,scale=590:-2:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "21", "-preset", "slow", "-map_metadata", "-1", "-movflags", "+faststart", f"{out}.mp4"], check=True)
subprocess.run(ff + ["-i", f"{out}.mp4", "-vf", "fps=10,scale=300:-2:flags=lanczos", "-c:v", "libwebp_anim", "-q:v", "62", "-loop", "0", "-an", f"{out}.webp"], check=True)
print([(p, Path(p).stat().st_size // 1024) for p in (f"{out}.mp4", f"{out}.webp")])
