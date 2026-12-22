// Python 없이 저장소에 든 앱 데이터를 검사한다. 원천에서 다시 만들 때의 전체 검사는 pipeline/validate.py가 한다.
import { existsSync, readFileSync } from "node:fs";
const L = (n) => JSON.parse(readFileSync(`public/data/${n}`, "utf8")), err = [], need = (c, m) => c || err.push(m);
const rs = L("restaurants.json"), zs = L("zones.json"), at = L("attractions.json"), tr = L("menu_i18n.json"), meta = L("meta.json"), osm = L("osm_tags.json");
const inDaegu = (o) => o.lat >= 35.6 && o.lat <= 36.33 && o.lng >= 128.34 && o.lng <= 128.93, ids = new Set(rs.map((r) => r.id));
need(meta.kind === "real", "실데이터 표시가 없음");
need(ids.size === rs.length, "음식점 id 중복");
for (const r of rs) {
  need(inDaegu(r), `${r.id}: 좌표가 대구 밖`);
  need(r.n && r.addr && meta.sources[r.op?.[0]], `${r.id}: 이름·주소·영업 근거 누락`);
  need(r.z === null || zs[r.z], `${r.id}: 구역 참조 오류`);
  for (const m of r.m) need(m[0] && m[1] >= 0 && m[3] < tr.length && meta.sources[m[4]], `${r.id}: 메뉴 오류 ${m}`);
  for (const e of r.ev ?? []) need(/^https?:/.test(e.u) && e.s && e.k, `${r.id}: 식단 근거의 출처 누락`);
  need(!r.rt || (r.rt.avg >= 1 && r.rt.avg <= 5 && r.rt.n > 0), `${r.id}: 평점 범위`);
  need(!r.ph || existsSync(`public/data/photos/${r.ph}.webp`), `${r.id}: 사진 파일 없음`);
}
for (const z of zs) need(z.total === rs.filter((r) => r.z === z.id).length, `구역 ${z.id}: 식당 수 불일치`);
for (const a of at) need(inDaegu(a) && a.ko && meta.sources[a.s], `관광지 오류 ${a.ko}`);
for (const id of Object.keys(osm)) need(ids.has(id), `OSM 태그가 없는 식당을 가리킴 ${id}`);
need(!/\b01[016789]-?\d{3,4}-?\d{4}\b/.test(JSON.stringify(rs)), "휴대전화 번호 형식 발견");
console.log(err.length ? `문제 ${err.length}건\n${err.slice(0, 20).join("\n")}` : `이상 없음: 음식점 ${rs.length}, 구역 ${zs.length}, 관광지 ${at.length}`);
process.exit(err.length ? 1 : 0);
