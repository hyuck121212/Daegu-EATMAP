"""docs/DATA.md의 출처 표를 data/source_manifest.json에서 다시 만든다. 사용: python scripts/source_table.py"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
rows = json.loads((ROOT / "data/source_manifest.json").read_text("utf-8"))
out = ["| 자료 | 제공 | 기준일 | 이용 조건 | 받기 |", "| --- | --- | --- | --- | --- |"]
for r in rows:
    d = re.search(r"(\d{4})(\d{2})(\d{2})$", r.get("data_version") or "")
    lic = "변경금지 조건이 있어 **사용하지 않음**" if "변경금지" in r["license"] else r["license"]
    out.append(f"| [{r['title'].replace('|', '/')}]({r['url']}) | {r['provider']} | {'-'.join(d.groups()) if d else '—'} | {lic} | {'완료' if r['status'] in ('OK', 'CACHED') else '실패: ' + (r.get('reason') or '')} |")
p = ROOT / "docs/DATA.md"; s = p.read_text("utf-8")
a, b = "<!-- sources:start -->", "<!-- sources:end -->"
p.write_text(s[: s.index(a) + len(a)] + "\n" + "\n".join(out) + "\n" + s[s.index(b):], "utf-8", newline="\n")
print(len(rows), "건")
