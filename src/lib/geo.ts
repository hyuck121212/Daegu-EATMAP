export interface LatLng { lat: number; lng: number }
/** 두 지점 사이의 직선거리(m). 실제 도보 경로가 아니다. */
export function haversine(a: LatLng, b: LatLng): number {
  const R = 6371008.8, rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const formatDistance = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
export const inDaegu = (p: LatLng) => p.lat > 35.6 && p.lat < 36.33 && p.lng > 128.34 && p.lng < 128.93;
/** 위치 권한 없이 고를 수 있는 출발점. 좌표는 data/curated/hubs.json과 같다. */
export const START_POINTS = [
  { id: "dongseongno", ko: "동성로", en: "Dongseongno", lat: 35.8692, lng: 128.5958 }, { id: "seomun", ko: "서문시장", en: "Seomun Market", lat: 35.869, lng: 128.5806 },
  { id: "knu", ko: "경북대 북문", en: "KNU North Gate", lat: 35.8925, lng: 128.6092 }, { id: "keimyung", ko: "계명대 동문", en: "Keimyung Univ.", lat: 35.8523, lng: 128.4916 },
  { id: "dongdaegu", ko: "동대구역", en: "Dongdaegu Station", lat: 35.8775, lng: 128.6285 },
] as const;
