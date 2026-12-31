// 로비. 구름보다 높은 산 위의 고원을 앞에서 바라본 2D 그림이고, 하늘은 실제 한국 시간을 따라간다.
// 서버의 세계(위에서 본 좌표)는 그대로다. 세로 위치를 fy 로 눌러서 "앞뒤 거리" 로 보여준다
import { BOSS_BOX, INK, bossArt, drawArt, playerArt, PLAYER_BOX, txt, font } from './art';
import Room from '@/shared/room';
import { RISE, hourOf, sunHeight, sunrise } from './sun';
import type { Teacher } from './types';

type Ctx = CanvasRenderingContext2D;
const { H, TOP } = Room;
const BACK = 560; // 제일 먼 곳(TOP)이 그려지는 높이
export const K = (H - 34 - BACK) / (H - TOP); // 앞뒤 거리를 누르는 정도
export const GROUND = 505; // 땅이 시작하는 높이 (세계 크기)
// 세계 세로 위치 ↔ 화면에 그리는 세로 위치. TOP 보다 위는 하늘이다
export const fy = (y: number) => (y < TOP ? (y * BACK) / TOP : BACK + (y - TOP) * K);
export const gy = (v: number) => (v < BACK ? (v * TOP) / BACK : TOP + (v - BACK) / K);
export const fa = (a: number) => Math.atan2(Math.sin(a) * K, Math.cos(a)); // 각도
export const far = (v: number) => 0.84 + 0.28 * Math.max(0, Math.min(1, (v - BACK) / (H - BACK))); // 멀면 작게

const mix = (a: number[], b: number[], f: number) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const css = (c: number[], a = 1) => `rgba(${c.join()},${a})`;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
// 해의 높이(도)에 따른 하늘색 [높이, 위, 가운데, 아래]
const SKY = (
  [
    [-18, '#121838', '#232b60', '#41447f'],
    [-10, '#1c2858', '#4a478a', '#a8638f'],
    [-4, '#35509a', '#c97a9c', '#ff9d6b'],
    [0, '#5b86cc', '#f7a98f', '#ffc861'],
    [5, '#74b8ec', '#ffdcae', '#ffe9a0'],
    [14, '#6cc3f5', '#aee2fb', '#eaf8ff'],
  ] as [number, string, string, string][]
).map(([e, ...c]) => ({ e, c: c.map(hex) }));

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const LAND = Room.W * Room.Z; // 고원의 가로 (화면 크기)
const MID = LAND / 2; // 전망대
const STARS = Array.from({ length: 110 }, () => [rnd() * 800, rnd() * 270, 0.7 + rnd() * 1.5, rnd() * 6]);
const CLOUDS = Array.from({ length: 5 }, (_, i) => [i * 210 + rnd() * 90, 40 + rnd() * 100, 0.7 + rnd() * 0.6, 4 + rnd() * 5]);
const TUFTS = Array.from({ length: 140 }, () => [rnd() * LAND, 338 + rnd() * 255, rnd() * 6]).sort((a, b) => a[1] - b[1]);
const FLIES = Array.from({ length: 30 }, () => [rnd() * LAND, 330 + rnd() * 220, rnd() * 6]);
const FIRE = { x: 980, y: 600 }; // 모닥불 (세계 좌표)
const HILL = 300; // 해가 올라오는 구름바다 높이 (화면)

// ---------- 신년 행사 ----------
const YEAR = (now: number) => new Date(now + 9 * 3600000 + 43200000 * 14).getUTCFullYear(); // 연말이면 다음 해
export function festival(now: number, preview?: number) {
  const year = YEAR(now);
  const zero = Date.UTC(year, 0, 1) - 9 * 3600000;
  const t = preview ?? (now - zero) / 1000; // 정각에서 몇 초 지났나
  return { year, t, on: preview != null || (t > -86400 && t < 86400), rise: (now - sunrise(zero + 3600000)) / 1000 };
}

// ---------- 땅과 산 (층마다 한 번만 그려 두고, 밤낮 색을 입힌다) ----------
type Layer = { img: HTMLCanvasElement; dyed: HTMLCanvasElement; key: string; w: number };
function layer(w: number, draw: (g: Ctx) => void): Layer {
  const make = () => Object.assign(document.createElement('canvas'), { width: w * 2, height: 1200 });
  const img = make();
  const g = img.getContext('2d')!;
  g.scale(2, 2);
  g.lineJoin = 'round';
  draw(g);
  return { img, dyed: make(), key: '', w };
}
function dye(l: Layer, colors: string[]) {
  const key = colors.join();
  if (l.key === key) return l.dyed;
  l.key = key;
  const g = l.dyed.getContext('2d')!;
  g.globalCompositeOperation = 'copy';
  g.drawImage(l.img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  for (const c of colors) {
    g.fillStyle = c;
    g.fillRect(0, 0, l.dyed.width, 1200);
  }
  return l.dyed;
}
const PEAK = (x: number, w: number, base: number, high: number, k: number) => {
  // 뾰족뾰족한 산줄기. 가운데는 해가 보이게 낮다
  const tri = (v: number) => Math.abs((((v % 1) + 1) % 1) * 2 - 1);
  const gap = 1 - 0.93 * Math.exp(-(((x - w / 2) / 105) ** 2));
  return base - gap * high * (0.45 * tri(x / 210 + k) + 0.33 * tri(x / 97 + k * 2.3) + 0.12 * tri(x / 31 + k) + 0.12);
};
function mountains(g: Ctx, w: number, base: number, high: number, k: number, color: string, snow: number) {
  const path = () => {
    g.beginPath();
    g.moveTo(-10, 610);
    for (let x = -10; x <= w + 10; x += 3) g.lineTo(x, PEAK(x, w, base, high, k));
    g.lineTo(w + 10, 610);
    g.closePath();
  };
  path();
  g.fillStyle = color;
  g.fill();
  if (snow) {
    g.save();
    g.clip();
    g.beginPath();
    g.moveTo(-10, 0);
    for (let x = -10; x <= w + 10; x += 9) g.lineTo(x, snow + (Math.round(x / 9) % 2 ? 9 : -5));
    g.lineTo(w + 10, 0);
    g.fillStyle = '#f7fbff';
    g.fill();
    g.restore();
  }
  path();
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.stroke();
}
function pine(g: Ctx, x: number, y: number, s: number) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineWidth = 2.5;
  g.strokeStyle = INK;
  g.fillStyle = '#8a5a38';
  g.beginPath();
  g.roundRect(-5, -22, 10, 26, 2);
  g.fill();
  g.stroke();
  for (const [y0, w, h] of [[-16, 30, 34], [-38, 24, 30], [-58, 17, 28]]) {
    g.beginPath();
    g.moveTo(-w, y0);
    g.quadraticCurveTo(0, y0 + 9, w, y0);
    g.lineTo(0, y0 - h);
    g.closePath();
    g.fillStyle = '#3f8f62';
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-w * 0.36, y0 - h * 0.62);
    g.lineTo(0, y0 - h);
    g.lineTo(w * 0.36, y0 - h * 0.62);
    g.quadraticCurveTo(0, y0 - h * 0.45, -w * 0.36, y0 - h * 0.62);
    g.fillStyle = '#ffffff';
    g.fill();
  }
  g.restore();
}
function plateau(g: Ctx) {
  const top = GROUND * Room.Z;
  const edge = (x: number) => top + Math.sin(x * 0.013) * 3 + Math.sin(x * 0.047) * 1.5;
  const box = (x: number, y: number, w: number, h: number, c: string, r = 2) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = c;
    g.fill();
    g.stroke();
  };
  for (const [x, k] of [[36, 1.5], [96, 1], [300, 1.2], [352, 0.8], [590, 1.15], [1012, 1.1], [1420, 0.9], [1466, 1.3], [1592, 1.2]]) pine(g, x, top + 8, k);
  g.beginPath();
  g.moveTo(-10, 610);
  for (let x = -10; x <= LAND + 10; x += 5) g.lineTo(x, edge(x));
  g.lineTo(LAND + 10, 610);
  g.closePath();
  g.fillStyle = '#8ccf74';
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = INK;
  g.stroke();
  const grass = g.createLinearGradient(0, 320, 0, 600);
  grass.addColorStop(0, 'rgba(215,235,150,0.55)');
  grass.addColorStop(1, 'rgba(38,140,80,0.38)');
  g.fillStyle = grass;
  g.fillRect(0, top + 5, LAND, 300);
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    for (let x = 0; x <= LAND; x += 10) g.lineTo(x, 345 + i * i * 3.4 + Math.sin(x * 0.012 + i * 1.9) * (3 + i));
    g.lineWidth = 3 + i * 0.7;
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.1)' : 'rgba(30,110,60,0.1)';
    g.stroke();
  }
  // 벼랑 끝의 바위
  g.lineWidth = 2;
  g.strokeStyle = INK;
  for (let i = 0; i < 26; i++) {
    const x = rnd() * LAND;
    if (Math.abs(x - MID) < 135) continue;
    const s = 6 + rnd() * 10;
    g.beginPath();
    g.moveTo(x - s, edge(x) + 5);
    g.lineTo(x - s * 0.7, edge(x) - s * 0.5);
    g.lineTo(x + s * 0.1, edge(x) - s * 0.9);
    g.lineTo(x + s * 0.8, edge(x) - s * 0.3);
    g.lineTo(x + s, edge(x) + 5);
    g.closePath();
    g.fillStyle = i % 2 ? '#b9bcc6' : '#a3a7b4';
    g.fill();
    g.stroke();
  }
  // 꽃과 억새
  for (let i = 0; i < 110; i++) {
    const [x, y] = [rnd() * LAND, 352 + rnd() * 240];
    if (Math.abs(x - MID) < 125 && y < 385) continue;
    const s = 0.55 + ((y - 340) / 250) * 0.7;
    g.lineWidth = 1;
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.arc(x + Math.cos(k * 1.257) * 3.4 * s, y + Math.sin(k * 1.257) * 3 * s, 2.6 * s, 0, 7);
      g.fillStyle = ['#ff8fb3', '#ffffff', '#ffd84d', '#b79bff'][i % 4];
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.arc(x, y, 2 * s, 0, 7);
    g.fillStyle = '#ffb020';
    g.fill();
  }
  // 해돋이 전망대: 나무 바닥과 난간
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(MID - 118, 322);
  g.lineTo(MID + 118, 322);
  g.lineTo(MID + 138, 372);
  g.lineTo(MID - 138, 372);
  g.closePath();
  g.fillStyle = '#d9a566';
  g.fill();
  g.stroke();
  box(MID - 138, 372, 276, 9, '#b07a42', 1);
  g.lineWidth = 1.4;
  g.strokeStyle = 'rgba(43,34,51,0.45)';
  for (let i = -5; i <= 5; i++) {
    g.beginPath();
    g.moveTo(MID + i * 21.5, 323);
    g.lineTo(MID + i * 25, 371);
    g.stroke();
  }
  g.lineWidth = 2;
  g.strokeStyle = INK;
  for (const y of [300, 311]) box(MID - 120, y, 240, 4.5, '#c98d4f', 1);
  for (let i = 0; i <= 8; i++) box(MID - 121 + i * 29.6, 296, 6, 30, '#b07a42', 1);
  // 안내판
  box(MID + 206, 330, 6, 34, '#a06a3c');
  box(MID + 168, 312, 82, 24, '#ffe9a8', 5);
  txt(g, '해돋이 전망대', MID + 209, 328, 11, INK, 'center', '', 'title');
  // 텐트
  for (const [x, y, c, c2] of [[190, 372, '#ff8a5c', '#ffd9b0'], [262, 392, '#5aa9f0', '#d6ecff']] as const) {
    g.beginPath();
    g.moveTo(x - 44, y);
    g.lineTo(x, y - 58);
    g.lineTo(x + 44, y);
    g.closePath();
    g.lineWidth = 2.5;
    g.fillStyle = c;
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x - 15, y);
    g.lineTo(x, y - 44);
    g.lineTo(x + 15, y);
    g.closePath();
    g.fillStyle = c2;
    g.fill();
    g.stroke();
  }
}
let layers: { back: Layer; near: Layer; sea: Layer; land: Layer } | null = null;
const PAR = { back: 0.12, near: 0.3, sea: 0.45, land: 1 }; // 멀수록 카메라를 덜 따라온다
const wide = (p: number) => 800 + (LAND - 800) * p;
const makeLayers = () => ({
  back: layer(wide(PAR.back), (g) => mountains(g, wide(PAR.back), 304, 176, 0.13, '#9fb4d8', 206)),
  near: layer(wide(PAR.near), (g) => mountains(g, wide(PAR.near), 312, 104, 0.57, '#6f97a8', 0)),
  // 산 밑에 깔린 구름바다
  sea: layer(wide(PAR.sea) + 80, (g) => {
    for (const [y, r, c] of [[304, 15, '#dfe9f8'], [313, 19, '#ffffff']] as const) {
      g.fillStyle = c;
      g.beginPath();
      for (let x = -10; x < wide(PAR.sea) + 100; x += 24) {
        const q = r * (0.75 + rnd() * 0.5);
        g.moveTo(x + q, y);
        g.ellipse(x, y, q * 1.5, q * 0.72, 0, 0, 7);
      }
      g.fill();
      g.fillRect(0, y, wide(PAR.sea) + 80, 60);
    }
  }),
  land: layer(LAND, plateau),
});

// 해돋이 미리 보기: f 는 0~1. 아니면 실제 시간
const heightAt = (now: number, f?: number) => (f == null ? sunHeight(now) : -9 + f * 19);
export const PREVIEW_RISE = (RISE + 9) / 19;

// 하늘과 땅. 화면 좌표(800 x 600). cam 은 카메라가 오른쪽으로 간 만큼, sky 는 하늘에 띄울 것(불꽃, 풍등)
export function drawMeadow(ctx: Ctx, t: number, now: number, cam: number, preview: number | undefined, sky2: (dark: number) => void) {
  if (!layers) layers = makeLayers();
  const shift = (LAND - 800) / 2 - cam; // 가운데에서 벗어난 만큼
  const el = heightAt(now, preview);
  let i = SKY.findIndex((q) => q.e > el);
  if (i < 0) i = SKY.length;
  const [a, b] = [SKY[Math.max(0, i - 1)], SKY[Math.min(SKY.length - 1, i)]];
  const f = a === b ? 0 : (el - a.e) / (b.e - a.e);
  const c = a.c.map((q, k) => mix(q, b.c[k], f));
  const sky = ctx.createLinearGradient(0, 0, 0, 320);
  c.forEach((q, k) => sky.addColorStop(k / 2, css(q)));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 330);
  const dark = clamp((3 - el) / 15);

  const h = hourOf(now);
  if (dark > 0.35) {
    ctx.fillStyle = '#ffffff';
    for (const [x, y, r, p] of STARS) {
      ctx.globalAlpha = clamp((dark - 0.35) * 2) * (0.45 + 0.55 * Math.sin(t * 1.6 + p) ** 2);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
    // 달은 저녁에 왼쪽에서 떠서 아침에 오른쪽으로 진다
    const m = clamp(((h + 6) % 24) / 13);
    const [x, y] = [130 + m * 540, 190 - Math.sin(m * Math.PI) * 110];
    ctx.globalAlpha = clamp((dark - 0.35) * 2);
    const halo = ctx.createRadialGradient(x, y, 10, x, y, 90);
    halo.addColorStop(0, 'rgba(255,244,190,0.45)');
    halo.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 90, y - 90, 180, 180);
    disc(ctx, x, y, 25, '#fff0b8');
    ctx.fillStyle = 'rgba(214,184,110,0.5)';
    for (const [p, q, r] of [[-8, -6, 5], [7, 5, 6], [5, -11, 3]]) {
      ctx.beginPath();
      ctx.arc(x + p, y + q, r, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (el > -7) {
    // 낮은 해는 1도에 17칸씩 떠오르고, 높이 뜨면 천천히
    const up = el + 0.833;
    const y = HILL + 6 - (up < 9 ? up * 17 : 153 + (up - 9) * 1.4);
    const x = 400 + (preview == null ? Math.max(-120, Math.min(330, (h - 7.7) * 34)) : 0) + shift * PAR.back;
    const low = clamp(1 - Math.abs(up - 3) / 9);
    const glow = ctx.createRadialGradient(x, y, 20, x, y, 340);
    glow.addColorStop(0, `rgba(255,225,130,${0.35 + low * 0.5})`);
    glow.addColorStop(0.4, `rgba(255,170,100,${low * 0.4})`);
    glow.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 800, 345);
    if (up > -0.5 && low > 0) {
      ctx.fillStyle = `rgba(255,236,150,${low * 0.3})`;
      for (let k = 0; k < 14; k++) {
        const g = (k / 14) * Math.PI * 2 + t * 0.06;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(g - 0.09) * 620, y + Math.sin(g - 0.09) * 620);
        ctx.lineTo(x + Math.cos(g + 0.09) * 620, y + Math.sin(g + 0.09) * 620);
        ctx.fill();
      }
    }
    disc(ctx, x, y, 34, low > 0.25 ? '#ff8a4c' : '#ffd84d');
    ctx.fillStyle = 'rgba(255,240,170,0.55)';
    ctx.beginPath();
    ctx.arc(x - 6, y - 7, 20, 0, 7);
    ctx.fill();
  }
  const cloud = mix([255, 255, 255], el < -6 ? [92, 96, 150] : [255, 196, 170], el < 10 ? clamp((10 - el) / 12) : 0);
  for (const [x0, y, s, v] of CLOUDS) {
    const x = ((x0 + t * v) % 1000) - 100;
    ctx.beginPath();
    for (const [p, q, r] of [[-26, 4, 14], [-8, -6, 19], [14, -2, 16], [30, 6, 11]]) {
      ctx.moveTo(x + p * s + r * s, y + q * s);
      ctx.arc(x + p * s, y + q * s, r * s, 0, 7);
    }
    ctx.fillStyle = css(cloud, 0.85);
    ctx.fill();
  }
  sky2(dark);
  // 밤이면 어두워지고, 해가 낮으면 노을빛이 돈다
  const warm = el > -8 && el < 9 ? 1 - Math.abs(el) / 9 : 0;
  const night = (k: number) => `rgba(22,26,84,${(dark * k).toFixed(2)})`;
  const glow2 = (k: number) => `rgba(255,140,90,${(warm * k).toFixed(2)})`;
  const put = (l: Layer, p: number, colors: string[], dx = 0) => ctx.drawImage(dye(l, colors), dx - cam * p, 0, l.w, 600);
  put(layers.back, PAR.back, [night(0.62), glow2(0.38)]);
  put(layers.near, PAR.near, [night(0.62), glow2(0.26)]);
  put(layers.sea, PAR.sea, [night(0.55), glow2(0.36)], -40 + Math.sin(t * 0.06) * 38);
  put(layers.land, PAR.land, [night(0.52), glow2(0.18)]);
  ctx.save();
  ctx.translate(-cam, 0);
  // 바람에 흔들리는 풀
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2f8f4e';
  ctx.beginPath();
  for (const [x, y, p] of TUFTS) {
    const w = Math.sin(t * 1.7 + p + x * 0.01) * 3;
    const s = 5 + ((y - 338) / 255) * 7;
    for (const k of [-1, 0, 1]) {
      ctx.moveTo(x + k * 2, y);
      ctx.quadraticCurveTo(x + k * 3, y - s * 0.6, x + k * 5 + w, y - s);
    }
  }
  ctx.stroke();
  if (dark > 0.4)
    for (const [x, y, p] of FLIES) {
      const [fx, fyy] = [x + Math.sin(t * 0.5 + p) * 26, y + Math.cos(t * 0.7 + p * 2) * 14];
      ctx.globalAlpha = (0.3 + 0.7 * Math.sin(t * 2 + p) ** 2) * dark;
      ctx.fillStyle = 'rgba(230,255,120,0.28)';
      ctx.beginPath();
      ctx.arc(fx, fyy, 7, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#f4ff9a';
      ctx.beginPath();
      ctx.arc(fx, fyy, 2.2, 0, 7);
      ctx.fill();
    }
  ctx.globalAlpha = 1;
  ctx.restore();
  return dark;
}

// ---------- 불꽃놀이와 풍등. 시간만으로 정해져서 모두에게 똑같이 보인다 ----------
const dice = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const FW = ['#ff6b9a', '#ffd84d', '#4c9bff', '#3dff9e', '#b98bff', '#ff9d3c', '#ffffff'];
const GAP = 0.34; // 몇 초마다 한 발
// T: 시작하고 몇 초 지났나, long: 몇 초 동안 쏘나
export function drawFireworks(ctx: Ctx, T: number, long: number) {
  if (T < 0 || T > long + 3) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = Math.max(0, Math.floor((T - 3) / GAP)); i <= T / GAP && i * GAP < long; i++) {
    const age = T - i * GAP;
    const [x, y] = [50 + dice(i) * 700, 45 + dice(i + 0.5) * 135];
    const c = FW[Math.floor(dice(i + 0.2) * FW.length)];
    if (age < 0.7) {
      // 올라가는 중
      const f = age / 0.7;
      const yy = 310 + (y - 310) * (1 - (1 - f) ** 2);
      ctx.strokeStyle = '#ffe9a0';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(x, yy + 24 * (1 - f));
      ctx.lineTo(x, yy);
      ctx.stroke();
      continue;
    }
    const q = age - 0.7;
    if (q > 2) continue;
    const big = dice(i + 0.7) > 0.75 ? 1.5 : 1;
    const R = (1 - Math.exp(-q * 3.2)) * 78 * big;
    const fade = clamp((2 - q) / 1.2);
    if (q < 0.18) {
      ctx.globalAlpha = (0.18 - q) * 1.6;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 34 * big, 0, 7);
      ctx.fill();
    }
    const kind = Math.floor(dice(i + 0.9) * 3);
    const n = kind === 2 ? 14 : 22;
    for (const [part, col] of [[1, c], [0.56, FW[(i * 3 + 1) % FW.length]]] as const)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i;
        const star = kind === 1 ? 0.72 + 0.28 * Math.cos(a * 5) : 1;
        const [r1, r0] = [R * part * star, Math.max(0, R * part * star - 16 * fade)];
        const drop = q * q * 13;
        ctx.globalAlpha = fade * (q > 1 ? 0.55 + 0.45 * Math.sin(q * 40 + k) : 1);
        ctx.strokeStyle = col;
        ctx.lineWidth = kind === 2 ? 4 : 2.6;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 + drop * 0.8);
        ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 + drop);
        ctx.stroke();
      }
  }
  ctx.restore();
}
// 소원을 적어 날리는 풍등
export function drawLanterns(ctx: Ctx, t: number, n: number, alpha: number) {
  if (alpha <= 0) return;
  for (let i = 0; i < n; i++) {
    const life = 34 + dice(i) * 22;
    const f = (t / life + dice(i + 0.3)) % 1;
    const s = 0.55 + dice(i + 0.6) * 0.6;
    const [x, y] = [dice(i + 0.8) * 860 - 30 + Math.sin(t * 0.3 + i) * 14, 316 - f * 350];
    ctx.globalAlpha = alpha * clamp(f * 8);
    ctx.fillStyle = 'rgba(255,170,70,0.2)';
    ctx.beginPath();
    ctx.arc(x, y, 21 * s, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 6 * s, y + 10 * s);
    ctx.quadraticCurveTo(x - 13 * s, y - 12 * s, x, y - 13 * s);
    ctx.quadraticCurveTo(x + 13 * s, y - 12 * s, x + 6 * s, y + 10 * s);
    ctx.closePath();
    ctx.fillStyle = '#ffb14d';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = '#fff2b8';
    ctx.beginPath();
    ctx.ellipse(x, y + 4 * s, 4 * s, 5 * s, 0, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
// ---------- 광장의 네온 전광판. 맵에 세워져 있어서 전망대에 와야 보인다 ----------
function neon(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, power: number) {
  ctx.font = font(size, 'title');
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.35 + 0.65 * power;
  ctx.shadowColor = color;
  ctx.shadowBlur = 26 * power;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, size * 0.09);
  ctx.strokeText(s, x, y);
  ctx.shadowBlur = 9 * power;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(s, x, y);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}
export function drawBoard(ctx: Ctx, t: number, fest: { t: number; on: boolean; year: number }, rise: number) {
  const T = fest.t;
  const party = T >= 0 && T < 180;
  if (!fest.on || (!party && T >= 0 && rise >= 0)) return; // 첫 해가 뜨면 해가 보이게 치운다
  const [x0, x1, y0, y1] = [MID - 152, MID + 152, 74, 194];
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  for (const x of [x0 + 4, x1 - 4]) {
    ctx.beginPath();
    ctx.roundRect(x - 6, y0 + 20, 12, 326 - y0 - 20, 3);
    ctx.fillStyle = '#5b5470';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 18);
  ctx.fillStyle = '#1b1533';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  // 네온 테두리 두 줄. 색이 천천히 돈다
  const hue = (k: number) => `hsl(${(t * (party ? 160 : 28) + k) % 360} 100% 66%)`;
  for (const [pad, k, w] of [[8, 0, 3.5], [15, 150, 2]]) {
    ctx.beginPath();
    ctx.roundRect(x0 + pad, y0 + pad, x1 - x0 - pad * 2, y1 - y0 - pad * 2, 14 - pad / 3);
    ctx.shadowColor = ctx.strokeStyle = hue(k);
    ctx.shadowBlur = 16;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  // 테두리를 도는 전구
  const [bw, bh] = [x1 - x0 - 4, y1 - y0 - 4];
  const round = 2 * (bw + bh);
  for (let i = 0; i < 40; i++) {
    let d = (i / 40) * round;
    let p = [0, 0];
    if (d < bw) p = [d, 0];
    else if ((d -= bw) < bh) p = [bw, d];
    else if ((d -= bh) < bw) p = [bw - d, bh];
    else p = [0, bh - (d - bw)];
    ctx.beginPath();
    ctx.arc(x0 + 2 + p[0], y0 + 2 + p[1], 3.2, 0, 7);
    ctx.fillStyle = (i + Math.floor(t * 4)) % 3 ? '#8a6a3a' : '#fff0a0';
    ctx.fill();
  }
  // 별 장식
  const buzz = 0.93 + 0.07 * Math.sin(t * 23) * Math.sin(t * 7); // 네온이 살짝 떨린다
  neon(ctx, '★', x0 + 2, y0 + 12, 30, '#ffd84d', buzz);
  neon(ctx, '★', x1 - 2, y0 + 12, 30, '#ffd84d', buzz);
  if (party) {
    neon(ctx, 'HAPPY NEW YEAR', MID, 114, 27, hue(90), 1);
    neon(ctx, String(fest.year), MID, 174, 62, hue(0), Math.floor(t * 4) % 2 ? 1 : 0.7);
  } else {
    const left = Math.ceil(T < 0 ? -T : -rise);
    const two = (n: number) => String(n).padStart(2, '0');
    const last = T < 0 && left <= 60;
    const color = last ? '#ff4f8f' : T < 0 ? '#39d8ff' : '#ff9d3c';
    neon(ctx, T < 0 ? `${fest.year}년까지` : '첫 해돋이까지', MID, 114, 22, T < 0 ? '#ff6bd0' : '#ffd84d', buzz);
    if (last) {
      const f = -T - Math.floor(-T);
      neon(ctx, String(left), MID, 173, left <= 10 ? 60 + Math.max(0, f - 0.8) * 50 : 58, color, 1);
    } else {
      // 숫자마다 자리를 정해 둬서 흔들리지 않는다
      let x = MID - (6 * 34 + 2 * 18) / 2;
      for (const ch of `${two(Math.floor(left / 3600))}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`) {
        const w = ch === ':' ? 18 : 34;
        neon(ctx, ch, x + w / 2, ch === ':' ? 168 : 171, 54, color, ch === ':' && Math.floor(t * 2) % 2 ? 0.4 : buzz);
        x += w;
      }
    }
  }
  ctx.restore();
}
function disc(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

// 빨랫줄에 걸린 선생님 사진, 청사초롱, 행사 꾸미기. 고원 좌표 (카메라만큼 옮긴 화면 크기)
export function drawPhotos(ctx: Ctx, ts: Teacher[], t: number, dark: number, fest: { on: boolean; year: number }) {
  const [x0, x1, top] = [1070, 1388, 214];
  const sag = (x: number) => top + Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 13;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  for (const x of [x0, x1]) {
    ctx.beginPath();
    ctx.roundRect(x - 5, top - 14, 10, 128, 3);
    ctx.fillStyle = '#c98d4f';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 6) ctx.lineTo(x, sag(x));
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.roundRect((x0 + x1) / 2 - 66, top - 42, 132, 26, 8);
  ctx.fill();
  ctx.stroke();
  txt(ctx, '이번 학기 보스', (x0 + x1) / 2, top - 23, 15, INK, 'center', '', 'title');
  ts.forEach((tc, i) => {
    const x = x0 + ((i + 0.5) / ts.length) * (x1 - x0);
    ctx.save();
    ctx.translate(x, sag(x));
    ctx.rotate((i % 2 ? 1 : -1) * 0.03 + Math.sin(t * 1.3 + i) * 0.045);
    const s = Math.min(1, (x1 - x0) / ts.length / 64);
    ctx.scale(s, s);
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-27, 4, 54, 68);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(-22, 9, 44, 43);
    ctx.fillStyle = tc.color + '44';
    ctx.fill();
    ctx.clip();
    drawArt(ctx, bossArt(tc.id, tc.color, 0), 0, 31, BOSS_BOX.cx, BOSS_BOX.cy, { scale: 0.4 });
    ctx.restore();
    ctx.strokeRect(-22, 9, 44, 43);
    txt(ctx, tc.subject, 0, 67, 12, INK, 'center', '', 'title');
    ctx.fillStyle = '#c98d4f';
    ctx.beginPath();
    ctx.roundRect(-4, -5, 8, 14, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
  // 청사초롱 줄. 가운데는 해가 보이게 비워 둔다
  const pole = (x: number, y: number) => {
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - 4, y, 8, 326 - y, 3);
    ctx.fillStyle = '#c98d4f';
    ctx.fill();
    ctx.stroke();
  };
  ctx.strokeStyle = INK;
  for (const x of [400, MID - 148, MID + 148]) pole(x, 206);
  for (const [a, b, n] of [[400, MID - 148, 8], [MID + 148, x0, 5]]) {
    const at = (f: number) => [a + f * (b - a), 212 + Math.sin(f * Math.PI) * 26];
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let f = 0; f <= 1.001; f += 0.05) ctx.lineTo(at(f)[0], at(f)[1]);
    ctx.stroke();
    for (let i = 1; i < n; i++) {
      const [x, y] = at(i / n);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 1.4 + i) * 0.09);
      if (dark > 0.2) {
        ctx.globalAlpha = dark * (0.3 + 0.08 * Math.sin(t * 3 + i * 2));
        ctx.fillStyle = '#ffcf70';
        ctx.beginPath();
        ctx.arc(0, 16, 24, 0, 7);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = 1.8;
      for (const [y0, c] of [[5, '#ff5d6e'], [16, '#4c8dff']] as const) {
        ctx.beginPath();
        ctx.roundRect(-9, y0, 18, 11, y0 === 5 ? [6, 6, 0, 0] : [0, 0, 6, 6]);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 5);
      ctx.moveTo(0, 27);
      ctx.lineTo(0, 35);
      ctx.stroke();
      ctx.restore();
    }
  }
  if (fest.on) {
    // 떡국 가게
    const [x, y] = [470, 372];
    ctx.lineWidth = 2.5;
    for (const k of [-46, 40]) {
      ctx.beginPath();
      ctx.rect(x + k, y - 66, 6, 66);
      ctx.fillStyle = '#c98d4f';
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.roundRect(x - 50, y - 27, 100, 27, 3);
    ctx.fillStyle = '#e0a868';
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.roundRect(x - 57 + i * 19, y - 82, 19, 24, [0, 0, 9, 9]);
      ctx.fillStyle = i % 2 ? '#ffffff' : '#ff6b7e';
      ctx.fill();
      ctx.stroke();
    }
    txt(ctx, '떡국', x, y - 8, 17, '#ffffff', 'center', INK, 'title', 5);
    for (const k of [-26, 0, 26]) {
      ctx.beginPath();
      ctx.arc(x + k, y - 34, 9, 0, Math.PI);
      ctx.closePath();
      ctx.fillStyle = '#fffdf7';
      ctx.fill();
      ctx.stroke();
      const f = (t * 0.6 + k * 0.1 + 9) % 1;
      ctx.globalAlpha = 0.7 * (1 - f);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + k + Math.sin(t * 3 + k) * 2, y - 38 - f * 16, 3 + f * 3, 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 전망대 앞 행사 이름표
    ctx.beginPath();
    ctx.roundRect(MID - 92, 384, 184, 30, 6);
    ctx.fillStyle = '#ff6b7e';
    ctx.fill();
    ctx.stroke();
    txt(ctx, `${fest.year} 해맞이 축제`, MID, 406, 20, '#ffffff', 'center', INK, 'title', 5);
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const [bx, by] = [MID + k * (104 + i * 11), 352 - i * 13 + (i % 2) * 20 + Math.sin(t * 1.6 + i + k) * 3];
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(MID + k * 96, 400);
        ctx.quadraticCurveTo(bx, by + 30, bx, by + 11);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by, 9, 11, 0, 0, 7);
        ctx.fillStyle = ['#ffd84d', '#4c9bff', '#3dbf6e'][i];
        ctx.fill();
        ctx.stroke();
      }
  }
}

// 모닥불. 세계 크기로 그린다. 다른 것들과 앞뒤 순서를 맞추려고 자리를 알려준다
export const fireAt = fy(FIRE.y);
export function drawFire(ctx: Ctx, t: number, dark: number) {
  const [x, y] = [FIRE.x, fireAt];
  if (dark > 0) {
    ctx.save();
    ctx.translate(x, y + 10);
    ctx.scale(1, 0.5);
    const r = 260 + Math.sin(t * 9) * 8;
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, r);
    g.addColorStop(0, `rgba(255,180,80,${0.62 * dark})`);
    g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  for (const k of [-1, 1]) {
    ctx.save();
    ctx.translate(x, y + 18);
    ctx.rotate(k * 0.32);
    ctx.beginPath();
    ctx.roundRect(-36, -7, 72, 14, 7);
    ctx.fillStyle = '#a06a3c';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const [s, c] of [[1, '#ff7a3d'], [0.62, '#ffc93d'], [0.3, '#fff3b0']] as const) {
    const w = Math.sin(t * 11 + s * 5) * 6 * s;
    const h = (70 + Math.sin(t * 8 + s) * 8) * s;
    ctx.beginPath();
    ctx.moveTo(x, y + 14);
    ctx.bezierCurveTo(x - 38 * s, y + 10, x - 26 * s, y - h * 0.4, x + w, y + 8 - h);
    ctx.bezierCurveTo(x + 12 * s, y - h * 0.5, x + 38 * s, y - 6 * s, x, y + 14);
    ctx.fillStyle = c;
    ctx.fill();
    if (s === 1) ctx.stroke();
  }
  ctx.fillStyle = '#ffd84d';
  for (let i = 0; i < 5; i++) {
    const f = (t * 0.5 + i / 5) % 1;
    ctx.globalAlpha = 1 - f;
    ctx.beginPath();
    ctx.arc(x + Math.sin(i * 9 + t * 2) * 16, y - 40 - f * 90, 3, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// 앞에서 본 사람: 직업 그림 그대로에 발만 달았다. (x, y) 는 몸 가운데
export function drawStand(ctx: Ctx, job: string, color: string, x: number, y: number, s: number, t: number, walk: boolean, left: boolean, alpha: number, spin: number) {
  const w = walk ? Math.sin(t * 14) : 0;
  const hop = walk ? Math.abs(w) * 6 : 0;
  const breath = walk ? 0 : Math.sin(t * 2.8 + x * 0.01) * 0.02;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.ellipse(0, 28, 24 - hop * 0.7, 6.5, 0, 0, 7);
  ctx.fillStyle = 'rgba(43,34,51,0.28)';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(k * 8, 24 - Math.max(0, w * k) * 8, 7, 4.6, 0, 0, 7);
    ctx.fillStyle = '#3a3350';
    ctx.fill();
    ctx.stroke();
  }
  ctx.translate(0, -hop);
  ctx.rotate(spin + w * 0.07);
  drawArt(ctx, playerArt(job, color, 0, true), 0, 0, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: 1.65, sx: 1 - breath, sy: 1 + breath, flip: left, alpha });
  ctx.restore();
  ctx.globalAlpha = 1;
}
