// 로비의 초원. 앞에서 바라본 2D 그림이고, 하늘은 실제 한국 시간을 따라간다.
// 서버의 세계(위에서 본 좌표)는 그대로다. 세로 위치를 fy 로 눌러서 "앞뒤 거리" 로 보여준다
import { BOSS_BOX, INK, bossArt, drawArt, playerArt, PLAYER_BOX, txt } from './art';
import Room from '@/shared/room';
import { hourOf, sunHeight } from './sun';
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
const STARS = Array.from({ length: 90 }, () => [rnd() * 800, rnd() * 290, 0.7 + rnd() * 1.5, rnd() * 6]);
const CLOUDS = Array.from({ length: 5 }, (_, i) => [i * 210 + rnd() * 90, 50 + rnd() * 120, 0.7 + rnd() * 0.6, 4 + rnd() * 5]);
const TUFTS = Array.from({ length: 70 }, () => [rnd() * 800, 338 + rnd() * 255, rnd() * 6]).sort((a, b) => a[1] - b[1]);
const FLIES = Array.from({ length: 16 }, () => [rnd() * 800, 330 + rnd() * 220, rnd() * 6]);
const FIRE = { x: 380, y: 560 }; // 모닥불 (세계 좌표)
const HILL = 306; // 해가 떠오르는 언덕 높이 (화면)

let land: HTMLCanvasElement | null = null;
function makeLand() {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 1200;
  const g = c.getContext('2d')!;
  g.scale(2, 2);
  g.lineJoin = 'round';
  const ridge = (base: number, amp: number[], color: string, line: number) => {
    g.beginPath();
    g.moveTo(-10, 610);
    for (let x = -10; x <= 810; x += 5) g.lineTo(x, base - amp.reduce((s, a, i) => s + a * Math.sin(x * 0.006 * (i + 1) * 1.7 + i * 2 + base), 0));
    g.lineTo(810, 610);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  };
  ridge(HILL - 6, [16, 9], '#a9d3b0', 1.5);
  ridge(HILL + 8, [10, 6], '#86c987', 2);
  // 먼 나무
  const tree = (x: number, y: number, s: number, color: string) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.lineWidth = 2.5;
    g.strokeStyle = INK;
    g.fillStyle = '#a06a3c';
    g.beginPath();
    g.roundRect(-6, -34, 12, 38, 3);
    g.fill();
    g.stroke();
    g.beginPath();
    for (const [a, b, r] of [[-20, -44, 19], [20, -44, 19], [0, -62, 25]]) {
      g.moveTo(a + r, b);
      g.arc(a, b, r, 0, Math.PI * 2);
    }
    g.stroke();
    g.fillStyle = color;
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.arc(-6, -70, 9, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  for (const [x, s] of [[318, 0.45], [350, 0.55], [470, 0.42]]) tree(x, 312, s, '#5fae6d');
  ridge(GROUND * Room.Z + 2, [3, 2], '#7ccf6c', 2.5);
  // 앞으로 올수록 진한 풀밭
  const grass = g.createLinearGradient(0, 320, 0, 600);
  grass.addColorStop(0, 'rgba(180,235,130,0.55)');
  grass.addColorStop(1, 'rgba(38,140,80,0.35)');
  g.fillStyle = grass;
  g.fillRect(0, 324, 800, 276);
  for (let i = 0; i < 9; i++) {
    const y = 345 + i * i * 3.4;
    g.beginPath();
    for (let x = 0; x <= 800; x += 10) g.lineTo(x, y + Math.sin(x * 0.012 + i * 1.9) * (3 + i));
    g.lineWidth = 3 + i * 0.7;
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.1)' : 'rgba(30,110,60,0.1)';
    g.stroke();
  }
  // 꽃
  for (let i = 0; i < 64; i++) {
    const [x, y] = [rnd() * 800, 340 + rnd() * 250];
    const s = 0.6 + ((y - 340) / 250) * 0.8;
    const color = ['#ff8fb3', '#ffffff', '#ffd84d', '#b79bff'][i % 4];
    g.lineWidth = 1;
    g.strokeStyle = INK;
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.arc(x + Math.cos(k * 1.257) * 3.4 * s, y + Math.sin(k * 1.257) * 3 * s, 2.6 * s, 0, 7);
      g.fillStyle = color;
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.arc(x, y, 2 * s, 0, 7);
    g.fillStyle = '#ffb020';
    g.fill();
  }
  // 울타리
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.fillStyle = '#f4e3c0';
  for (const y of [313, 322]) {
    g.beginPath();
    g.rect(-4, y, 262, 4);
    g.fill();
    g.stroke();
  }
  for (let x = 6; x < 262; x += 28) {
    g.beginPath();
    g.moveTo(x, 334);
    g.lineTo(x, 308);
    g.lineTo(x + 5, 302);
    g.lineTo(x + 10, 308);
    g.lineTo(x + 10, 334);
    g.closePath();
    g.fill();
    g.stroke();
  }
  tree(42, 340, 1.25, '#4fa860');
  return c;
}

// 해돋이 미리 보기: f 는 0~1. 아니면 실제 시간
const heightAt = (now: number, f?: number) => (f == null ? sunHeight(now) : -9 + f * 19);

// 하늘과 땅. 화면 좌표(800 x 600)
export function drawMeadow(ctx: Ctx, t: number, now: number, preview?: number) {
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
    const x = preview == null ? 200 + clamp((h - 7) / 11) * 400 : 240;
    const low = clamp(1 - Math.abs(up - 3) / 9);
    const glow = ctx.createRadialGradient(x, y, 20, x, y, 340);
    glow.addColorStop(0, `rgba(255,225,130,${0.35 + low * 0.5})`);
    glow.addColorStop(0.4, `rgba(255,170,100,${low * 0.4})`);
    glow.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 800, 340);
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
  if (!land) land = makeLand();
  ctx.drawImage(land, 0, 0, 800, 600);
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
  // 밤이면 땅이 어두워지고, 해가 낮으면 노을빛이 돈다. 땅 모양으로만 칠한다
  if (dark > 0) shade(ctx, 0, `rgba(22,26,84,${(dark * 0.56).toFixed(2)})`);
  if (el > -8 && el < 9) shade(ctx, 1, `rgba(255,150,80,${(0.2 * (1 - Math.abs(el) / 9)).toFixed(2)})`);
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
  return dark;
}
const masks: { c: HTMLCanvasElement; color: string }[] = [];
function shade(ctx: Ctx, n: number, color: string) {
  const mask = (masks[n] ||= { c: Object.assign(document.createElement('canvas'), { width: 800, height: 600 }), color: '' });
  if (mask.color !== color && land) {
    const g = mask.c.getContext('2d')!;
    g.globalCompositeOperation = 'copy';
    g.drawImage(land, 0, 0, 800, 600);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, 800, 600);
    mask.color = color;
  }
  ctx.drawImage(mask.c, 0, 0);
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

// 빨랫줄에 걸린 선생님 사진과 꼬마전구. 화면 좌표
export function drawPhotos(ctx: Ctx, ts: Teacher[], t: number, dark: number, colors: string[]) {
  const [x0, x1, top] = [372, 690, 214];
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
  // 꼬마전구: 왼쪽 나무에서 사진 기둥까지
  const wire = (f: number) => [60 + f * (x0 - 60), 262 + (top - 272) * f + Math.sin(f * Math.PI) * 34];
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let f = 0; f <= 1.001; f += 0.04) ctx.lineTo(wire(f)[0], wire(f)[1]);
  ctx.stroke();
  for (let i = 1; i < 14; i++) {
    const [x, y] = wire(i / 14);
    const c = colors[i % colors.length];
    if (dark > 0.2) {
      ctx.globalAlpha = dark * (0.3 + 0.12 * Math.sin(t * 3 + i * 2));
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y + 6, 13, 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 4, 5.5, 0, 0, 7);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();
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

// 앞에서 본 사람: 머리(직업 그림) + 몸 + 다리. (x, y) 는 몸 가운데
export function drawStand(ctx: Ctx, job: string, color: string, x: number, y: number, s: number, t: number, walk: boolean, left: boolean, alpha: number, spin: number) {
  const swing = walk ? Math.sin(t * 15) : 0;
  const hop = walk ? Math.abs(swing) * 3 : Math.sin(t * 2.6 + x * 0.01) * 0.9;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.ellipse(0, 40, 22, 6.5, 0, 0, 7);
  ctx.fillStyle = 'rgba(43,34,51,0.25)';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  for (const k of [-1, 1]) {
    const f = swing * k;
    ctx.beginPath();
    ctx.ellipse(k * 6.5 + f * 5, 37 - Math.max(0, f) * 6, 6.5, 4.5, 0, 0, 7);
    ctx.fillStyle = '#3a3350';
    ctx.fill();
    ctx.stroke();
  }
  ctx.translate(0, -hop);
  ctx.rotate(spin);
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(k * 14, 21 - swing * k * 4, 4.6, 6, k * -0.4, 0, 7);
    ctx.fillStyle = '#ffe0c2';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-11.5, 6, 23, 28, [8, 8, 10, 10]);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.moveTo(-6, 12);
  ctx.lineTo(6, 12);
  ctx.lineTo(0, 21);
  ctx.fill();
  drawArt(ctx, playerArt(job, color, 0, true), 0, -8, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: 1.32, flip: left, alpha });
  ctx.restore();
  ctx.globalAlpha = 1;
}
