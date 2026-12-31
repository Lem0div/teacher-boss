// 서울에서 보는 해의 높이(도)와 해 뜨는 시각. 실제 날짜와 시간으로 계산한다
const RAD = Math.PI / 180;
const DAY = 86400000;
const KST = 9 * 3600000;
const [LAT, LON] = [37.57, 126.98];
export const RISE = -0.833; // 해의 윗부분이 지평선에 닿는 높이

export function sunHeight(ms: number) {
  const d = (ms - Date.UTC(2000, 0, 1, 12)) / DAY;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ha = ((18.697374558 + 24.06570982441908 * d) * 15 + LON) * RAD - ra;
  return Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(ha)) / RAD;
}
// 그날(한국 날짜) 해 뜨는 시각
export function sunrise(ms: number) {
  let a = Math.floor((ms + KST) / DAY) * DAY - KST;
  let b = a + DAY / 2;
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    if (sunHeight(m) < RISE) a = m;
    else b = m;
  }
  return b;
}
// 하루가 얼마나 지났나 (한국 시간 0~24)
export const hourOf = (ms: number) => (((ms + KST) % DAY) + DAY) % DAY / 3600000;
