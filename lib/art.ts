// 그래픽 전부 (종이 + 카툰 스타일)
// 캐릭터/선생님/아이콘/탄은 미리 작은 캔버스에 2배 해상도로 그려두고(캐시), 하얀 스티커 테두리를 두른다.
// 선은 전부 진한 잉크색(INK)으로 두껍게, 색은 단색으로 깔끔하게.

export const INK = '#2b2233';
export const PAPER = '#fbf6ea';
const SKIN = '#ffd9b8';
const SKIN_D = '#f0b48c';
const BLUSH = 'rgba(255,120,140,0.55)';
const S = 2; // 캐시 해상도 배율

// ---------- 폰트 ----------
const fam: Record<string, string> = {};
export function font(size: number, kind: 'game' | 'title' = 'game') {
  if (!fam[kind] && typeof document !== 'undefined') {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--font-title').trim();
    fam[kind] = v || 'sans-serif';
  }
  return `${size}px ${fam[kind] || 'sans-serif'}`;
}

// ---------- 색 ----------
export function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function shade(hex: string, k: number) {
  const [r, g, b] = rgb(hex);
  const f = (v: number) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function alpha(hex: string, a: number) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------- 캔버스 도우미 ----------
type Ctx = CanvasRenderingContext2D;
function newCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}
function silhouette(src: HTMLCanvasElement, col: string) {
  const c = newCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = col;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

export type Art = { img: HTMLCanvasElement; w: number; h: number; ox: number; oy: number };
const cache = new Map<string, Art>();
const flashCache = new Map<string, HTMLCanvasElement>();
const shadowCache = new Map<string, HTMLCanvasElement>();

// (w x h) 상자 안에 그리고, 하얀 스티커 테두리(border px)를 둘러서 캐시
function sticker(key: string, w: number, h: number, draw: (ctx: Ctx) => void, border = 3): Art {
  const hit = cache.get(key);
  if (hit) return hit;
  const pad = border + 2;
  const base = newCanvas((w + pad * 2) * S, (h + pad * 2) * S);
  const bctx = base.getContext('2d')!;
  bctx.scale(S, S);
  bctx.translate(pad, pad);
  bctx.lineJoin = 'round';
  bctx.lineCap = 'round';
  draw(bctx);
  const out = newCanvas(base.width, base.height);
  const octx = out.getContext('2d')!;
  if (border > 0) {
    const sil = silhouette(base, '#ffffff');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      octx.drawImage(sil, Math.cos(a) * border * S, Math.sin(a) * border * S);
    }
  }
  octx.drawImage(base, 0, 0);
  const art = { img: out, w: w + pad * 2, h: h + pad * 2, ox: pad, oy: pad };
  cache.set(key, art);
  return art;
}

// 상자 기준 (cx, cy) 지점을 (x, y)에 맞춰 그리기
export function drawArt(
  ctx: Ctx,
  a: Art,
  x: number,
  y: number,
  cx: number,
  cy: number,
  opt: { scale?: number; flip?: boolean; rot?: number; sx?: number; sy?: number; flash?: number; shadow?: boolean; alpha?: number } = {}
) {
  const sc = opt.scale ?? 1;
  const sx = (opt.sx ?? 1) * sc * (opt.flip ? -1 : 1);
  const sy = (opt.sy ?? 1) * sc;
  ctx.save();
  ctx.translate(x, y);
  if (opt.rot) ctx.rotate(opt.rot);
  ctx.scale(sx, sy);
  const dx = -(a.ox + cx);
  const dy = -(a.oy + cy);
  if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
  if (opt.shadow) {
    let sh = shadowCache.get(a.img.toString() + a.w);
    if (!sh) {
      sh = silhouette(a.img, INK);
      shadowCache.set(a.img.toString() + a.w, sh);
    }
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * 0.16;
    ctx.drawImage(sh, dx + 2.5 * Math.sign(sx), dy + 3, a.w, a.h);
    ctx.globalAlpha = ga;
  }
  ctx.drawImage(a.img, dx, dy, a.w, a.h);
  if (opt.flash && opt.flash > 0) {
    let fl = flashCache.get(a.img.toString() + a.w + a.h);
    if (!fl) {
      fl = silhouette(a.img, '#ffffff');
      flashCache.set(a.img.toString() + a.w + a.h, fl);
    }
    ctx.globalAlpha *= Math.min(1, opt.flash);
    ctx.drawImage(fl, dx, dy, a.w, a.h);
  }
  ctx.restore();
}

// 자주 쓰는 도형
function path(ctx: Ctx, fill: string | null, lw = 2.2, stroke: string | null = INK) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
function circle(ctx: Ctx, x: number, y: number, r: number, fill: string | null, lw = 2.2, stroke: string | null = INK) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  path(ctx, fill, lw, stroke);
}
function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot: number, fill: string | null, lw = 2.2, stroke: string | null = INK) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  path(ctx, fill, lw, stroke);
}
function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | null, lw = 2.2, stroke: string | null = INK) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  path(ctx, fill, lw, stroke);
}
function star(ctx: Ctx, x: number, y: number, r: number, n = 5, inner = 0.45, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 === 0 ? r : r * inner;
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

// ---------- 플레이어 (28 x 32 상자, 발밑 중심 (14, 31)) ----------
export const PLAYER_BOX = { w: 28, h: 32, cx: 14, cy: 19 };
const HAIR: Record<string, string> = {
  model: '#5a3a2a',
  cram: '#2c3a63',
  notes: '#9a5530',
  honor: '#2a2a30',
  leader: '#7a3060',
};

// frame: 0 서있기, 1/2 걷기
function drawPlayer(ctx: Ctx, job: string, color: string, frame: number) {
  const hair = HAIR[job] || '#4a3426';
  // 발
  const lf = frame === 1 ? -1.5 : 0;
  const rf = frame === 2 ? -1.5 : 0;
  ellipse(ctx, 10, 29.5 + lf, 3.8, 2.4, 0, '#3a3350', 2);
  ellipse(ctx, 18, 29.5 + rf, 3.8, 2.4, 0, '#3a3350', 2);
  // 몸
  rrect(ctx, 7, 18, 14, 11, 5, color, 2.2);
  ctx.beginPath();
  ctx.moveTo(11, 18.5);
  ctx.lineTo(14, 22);
  ctx.lineTo(17, 18.5);
  path(ctx, '#ffffff', 1.6);
  // 팔
  circle(ctx, 6.5, 24, 2.6, SKIN, 1.8);
  circle(ctx, 21.5, 24, 2.6, SKIN, 1.8);

  // 뒷머리 (포니테일 등)
  if (job === 'leader') circle(ctx, 24.5, 9, 3.6, hair, 2);
  if (job === 'cram') {
    // 머리띠 꼬리
    ctx.beginPath();
    ctx.moveTo(22, 7);
    ctx.quadraticCurveTo(27, 5, 27.5, 9);
    ctx.quadraticCurveTo(25, 8, 22, 9.5);
    path(ctx, '#ff4d4d', 1.6);
  }
  // 얼굴
  circle(ctx, 14, 11, 10, SKIN, 2.2);
  // 머리카락
  ctx.beginPath();
  if (job === 'cram') {
    // 삐죽머리
    ctx.moveTo(4.2, 11);
    ctx.lineTo(3, 5);
    ctx.lineTo(7, 4.5);
    ctx.lineTo(8, 0);
    ctx.lineTo(12, 2.6);
    ctx.lineTo(15, -1);
    ctx.lineTo(17.5, 2.6);
    ctx.lineTo(22, 0.5);
    ctx.lineTo(21.5, 4.5);
    ctx.lineTo(25.5, 5.5);
    ctx.lineTo(23.8, 11);
    ctx.quadraticCurveTo(19, 7, 14, 8.5);
    ctx.quadraticCurveTo(9, 7, 4.2, 11);
  } else {
    ctx.arc(14, 11, 10.3, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(22, 9.5, 19, 8.6);
    ctx.quadraticCurveTo(16.5, 10, 14, 8.2);
    ctx.quadraticCurveTo(10.5, 10.5, 8, 8.6);
    ctx.quadraticCurveTo(5, 10, 3.9, 12);
  }
  ctx.closePath();
  path(ctx, hair, 2.2);
  // 볼 + 눈 + 입
  ellipse(ctx, 8.2, 15, 2, 1.2, 0, BLUSH, 0, null);
  ellipse(ctx, 19.8, 15, 2, 1.2, 0, BLUSH, 0, null);
  ellipse(ctx, 10.5, 12.5, 1.35, 1.9, 0, INK, 0, null);
  ellipse(ctx, 17.5, 12.5, 1.35, 1.9, 0, INK, 0, null);
  circle(ctx, 10.9, 11.8, 0.55, '#ffffff', 0, null);
  circle(ctx, 17.9, 11.8, 0.55, '#ffffff', 0, null);
  ctx.beginPath();
  ctx.arc(14, 15, 1.8, 0.2 * Math.PI, 0.8 * Math.PI);
  path(ctx, null, 1.5);

  // 직업 장식
  switch (job) {
    case 'model': {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      circle(ctx, 10.5, 12.5, 3.2, 'rgba(255,255,255,0.35)', 1.5);
      circle(ctx, 17.5, 12.5, 3.2, 'rgba(255,255,255,0.35)', 1.5);
      ctx.beginPath();
      ctx.moveTo(13.7, 12.3);
      ctx.lineTo(14.3, 12.3);
      path(ctx, null, 1.5);
      break;
    }
    case 'cram':
      ctx.save();
      ctx.beginPath();
      ctx.arc(14, 11, 10, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ff4d4d';
      ctx.fillRect(3, 5.6, 22, 3);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(4.6, 5.6);
      ctx.lineTo(23.4, 5.6);
      ctx.moveTo(4.2, 8.6);
      ctx.lineTo(23.8, 8.6);
      path(ctx, null, 1.4);
      break;
    case 'notes':
      ellipse(ctx, 13, 2.8, 11, 4.3, -0.12, '#9b6bff', 2);
      circle(ctx, 12, -1.3, 1.5, '#9b6bff', 1.6);
      ctx.save();
      ctx.translate(24.5, 13);
      ctx.rotate(0.5);
      rrect(ctx, -1.2, -6, 2.4, 10, 1, '#ffcf3f', 1.4);
      ctx.restore();
      break;
    case 'honor':
      ctx.beginPath();
      ctx.arc(14, 9, 10.6, Math.PI, 0);
      ctx.closePath();
      path(ctx, '#3aa35a', 2.2);
      rrect(ctx, 12, 6.6, 16, 3.4, 1.7, '#2b7d43', 2);
      circle(ctx, 14, 3.5, 2, '#ffffff', 1.4);
      break;
    case 'leader':
      star(ctx, 20.5, 3.6, 4, 5, 0.48);
      path(ctx, '#ffd84d', 1.6);
      break;
  }
}

export function playerArt(job: string, color: string, frame: number) {
  return sticker(`p:${job}:${color}:${frame}`, PLAYER_BOX.w, PLAYER_BOX.h, (ctx) => drawPlayer(ctx, job, color, frame), 2.5);
}

// ---------- 선생님 (96 x 104 상자, 얼굴 중심 (48, 42)) ----------
export const BOSS_BOX = { w: 96, h: 104, cx: 48, cy: 52 };
type BossStyle = 'long' | 'bald' | 'cap' | 'hat' | 'lab' | 'curly';
const STYLE_OF: Record<string, BossStyle> = { korean: 'long', math: 'bald', pe: 'cap', social: 'hat', science: 'lab', english: 'curly' };
const STYLES: BossStyle[] = ['long', 'bald', 'cap', 'hat', 'lab', 'curly'];
export function bossStyle(id: string): BossStyle {
  if (STYLE_OF[id]) return STYLE_OF[id];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return STYLES[h % STYLES.length];
}

// mood: 0 평소, 1 화남, 2 폭주, 3 기절
function drawBoss(ctx: Ctx, style: BossStyle, color: string, mood: number) {
  const LW = 3;
  const hair = style === 'long' ? '#3a2433' : style === 'bald' ? '#c9c9d6' : style === 'lab' ? '#e8e8f0' : style === 'curly' ? '#c46a2f' : '#2e2a2a';
  if (style === 'curly') {
    for (const [x, y] of [[18, 56], [20, 70], [76, 70], [78, 56]]) circle(ctx, x, y, 9, hair, LW);
  }
  // 긴 머리 (뒤)
  if (style === 'long') {
    ctx.beginPath();
    ctx.moveTo(18, 40);
    ctx.quadraticCurveTo(14, 70, 20, 90);
    ctx.quadraticCurveTo(48, 98, 76, 90);
    ctx.quadraticCurveTo(82, 70, 78, 40);
    ctx.closePath();
    path(ctx, hair, LW);
  }
  // 몸
  ctx.beginPath();
  ctx.moveTo(18, 104);
  ctx.quadraticCurveTo(16, 74, 30, 70);
  ctx.lineTo(66, 70);
  ctx.quadraticCurveTo(80, 74, 78, 104);
  ctx.closePath();
  path(ctx, color, LW);
  ctx.beginPath();
  ctx.moveTo(38, 70);
  ctx.lineTo(48, 86);
  ctx.lineTo(58, 70);
  ctx.closePath();
  path(ctx, '#ffffff', 2.4);
  if (style === 'bald') {
    ctx.beginPath();
    ctx.moveTo(45, 76);
    ctx.lineTo(51, 76);
    ctx.lineTo(53, 96);
    ctx.lineTo(48, 101);
    ctx.lineTo(43, 96);
    ctx.closePath();
    path(ctx, '#e23d4b', 2.2);
  }
  if (style === 'lab') {
    // 흰 실험 가운 깃
    ctx.beginPath();
    ctx.moveTo(30, 70);
    ctx.lineTo(42, 92);
    ctx.lineTo(36, 104);
    ctx.lineTo(18, 104);
    ctx.quadraticCurveTo(16, 74, 30, 70);
    ctx.moveTo(66, 70);
    ctx.lineTo(54, 92);
    ctx.lineTo(60, 104);
    ctx.lineTo(78, 104);
    ctx.quadraticCurveTo(80, 74, 66, 70);
    path(ctx, '#ffffff', 2.4);
    rrect(ctx, 64, 84, 3, 12, 1.5, '#4c9bff', 1.6);
  }
  if (style === 'hat') {
    // 탐험가 조끼 주머니
    rrect(ctx, 24, 84, 12, 10, 2, shade(color, -0.2), 2);
    rrect(ctx, 60, 84, 12, 10, 2, shade(color, -0.2), 2);
  }
  if (style === 'curly') {
    circle(ctx, 48, 80, 4, '#ffd84d', 2);
  }
  if (style === 'cap') {
    // 트레이닝복 줄무늬 + 호루라기
    ctx.beginPath();
    ctx.moveTo(24, 78);
    ctx.lineTo(21, 104);
    ctx.moveTo(72, 78);
    ctx.lineTo(75, 104);
    path(ctx, null, 4, '#ffffff');
    ctx.beginPath();
    ctx.moveTo(40, 71);
    ctx.quadraticCurveTo(46, 84, 56, 86);
    path(ctx, null, 1.6, '#8a8a9a');
    rrect(ctx, 54, 82, 11, 7, 3, '#ffd84d', 2);
  }
  // 목 + 얼굴 + 귀
  rrect(ctx, 41, 62, 14, 10, 3, SKIN_D, 2.4);
  circle(ctx, 18.5, 46, 5, SKIN, LW);
  circle(ctx, 77.5, 46, 5, SKIN, LW);
  circle(ctx, 48, 42, 29, SKIN, LW);

  // 머리 스타일
  if (style === 'long') {
    ctx.beginPath();
    ctx.arc(48, 42, 30, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(70, 30, 60, 26);
    ctx.quadraticCurveTo(52, 34, 44, 25);
    ctx.quadraticCurveTo(34, 34, 26, 28);
    ctx.quadraticCurveTo(20, 38, 19.5, 46);
    ctx.closePath();
    path(ctx, hair, LW);
    // 리본
    ctx.save();
    ctx.translate(72, 16);
    ctx.rotate(0.3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -7);
    ctx.lineTo(-10, 7);
    ctx.closePath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, -7);
    ctx.lineTo(10, 7);
    ctx.closePath();
    path(ctx, '#ff5d78', 2.4);
    circle(ctx, 0, 0, 3, '#ff8fa3', 2.2);
    ctx.restore();
  } else if (style === 'bald') {
    for (const sx of [21, 75]) {
      ctx.beginPath();
      ctx.arc(sx, 38, 6, Math.PI * 0.5, Math.PI * 1.5, sx > 48);
      ctx.arc(sx + (sx > 48 ? 2 : -2), 30, 5, Math.PI * 0.5, Math.PI * 1.5, sx > 48);
      path(ctx, hair, 2.4);
    }
    ctx.beginPath();
    ctx.arc(40, 24, 7, Math.PI * 1.1, Math.PI * 1.6);
    path(ctx, null, 3, 'rgba(255,255,255,0.9)');
  } else if (style === 'hat') {
    ellipse(ctx, 48, 26, 40, 9, 0, shade('#c9a46a', -0.1), LW);
    ctx.beginPath();
    ctx.moveTo(26, 27);
    ctx.quadraticCurveTo(26, 4, 48, 4);
    ctx.quadraticCurveTo(70, 4, 70, 27);
    ctx.closePath();
    path(ctx, '#d9b77c', LW);
    rrect(ctx, 26, 20, 44, 6, 2, color, 2.2);
  } else if (style === 'lab') {
    // 부스스한 머리 + 보안경
    ctx.beginPath();
    ctx.moveTo(19, 40);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1.02 + i * 0.096);
      const r = i % 2 ? 31 : 38;
      ctx.lineTo(48 + Math.cos(a) * r, 42 + Math.sin(a) * r);
    }
    ctx.lineTo(77, 40);
    ctx.quadraticCurveTo(48, 22, 19, 40);
    path(ctx, hair, LW);
    rrect(ctx, 24, 22, 48, 11, 5, '#3a3a4a', 2.4);
    circle(ctx, 37, 27.5, 6, 'rgba(140,220,255,0.9)', 2.2);
    circle(ctx, 59, 27.5, 6, 'rgba(140,220,255,0.9)', 2.2);
  } else if (style === 'curly') {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.0 + i * 0.125);
      circle(ctx, 48 + Math.cos(a) * 28, 40 + Math.sin(a) * 26, 9, hair, LW);
    }
    // 귀걸이
    circle(ctx, 18.5, 54, 3, '#ffd84d', 1.8);
    circle(ctx, 77.5, 54, 3, '#ffd84d', 1.8);
  } else {
    ctx.beginPath();
    ctx.moveTo(17, 38);
    ctx.quadraticCurveTo(18, 8, 48, 8);
    ctx.quadraticCurveTo(78, 8, 79, 38);
    ctx.closePath();
    path(ctx, color, LW);
    rrect(ctx, 14, 33, 68, 9, 4.5, shade(color, -0.35), LW);
    circle(ctx, 48, 20, 7, '#ffffff', 2.4);
    ctx.font = '700 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText('P', 48, 20.5);
  }

  // 눈
  const ey = 47;
  const ex = [37, 59];
  if (mood === 3) {
    for (const x of ex) {
      ctx.beginPath();
      for (let i = 0; i < 26; i++) {
        const a = i * 0.55;
        const r = 0.6 + i * 0.22;
        ctx.lineTo(x + Math.cos(a) * r, ey + Math.sin(a) * r);
      }
      path(ctx, null, 1.8);
    }
  } else {
    for (const x of ex) {
      if (mood === 2) {
        ellipse(ctx, x, ey, 5, 4.4, 0, '#ffffff', 2.2);
        circle(ctx, x, ey, 2.6, '#ff2d55', 0, null);
        circle(ctx, x, ey, 1, '#ffffff', 0, null);
      } else {
        ellipse(ctx, x, ey, 3.2, 4.2, 0, INK, 0, null);
        circle(ctx, x + 1, ey - 1.5, 1.2, '#ffffff', 0, null);
      }
    }
  }
  // 안경
  if (style === 'long') {
    circle(ctx, 37, ey, 8.5, 'rgba(255,255,255,0.25)', 2.2, '#7a3550');
    circle(ctx, 59, ey, 8.5, 'rgba(255,255,255,0.25)', 2.2, '#7a3550');
    ctx.beginPath();
    ctx.moveTo(45.5, ey - 1);
    ctx.quadraticCurveTo(48, ey - 3, 50.5, ey - 1);
    path(ctx, null, 2.2, '#7a3550');
  } else if (style === 'bald') {
    rrect(ctx, 27, ey - 7, 19, 14, 3, 'rgba(190,230,255,0.35)', 3.2);
    rrect(ctx, 50, ey - 7, 19, 14, 3, 'rgba(190,230,255,0.35)', 3.2);
    ctx.beginPath();
    ctx.moveTo(46, ey - 2);
    ctx.lineTo(50, ey - 2);
    path(ctx, null, 3);
  }
  // 눈썹
  const brow = style === 'bald' ? '#8a8a9c' : INK;
  ctx.beginPath();
  if (mood === 1) {
    ctx.moveTo(29, 33);
    ctx.lineTo(43, 37);
    ctx.moveTo(53, 37);
    ctx.lineTo(67, 33);
  } else if (mood === 2) {
    ctx.moveTo(28, 30);
    ctx.lineTo(44, 38);
    ctx.moveTo(52, 38);
    ctx.lineTo(68, 30);
  } else if (mood === 0) {
    ctx.moveTo(31, 35);
    ctx.quadraticCurveTo(37, 32, 43, 35);
    ctx.moveTo(53, 35);
    ctx.quadraticCurveTo(59, 32, 65, 35);
  }
  path(ctx, null, mood === 2 ? 3.6 : 3, brow);
  // 콧수염
  if (style === 'bald') {
    ctx.beginPath();
    ctx.moveTo(48, 56);
    ctx.quadraticCurveTo(40, 54, 36, 59);
    ctx.quadraticCurveTo(42, 60, 48, 58);
    ctx.quadraticCurveTo(54, 60, 60, 59);
    ctx.quadraticCurveTo(56, 54, 48, 56);
    path(ctx, '#9a9aac', 2);
  }
  // 입
  if (mood === 0) {
    ellipse(ctx, 30, 55, 4, 2.3, 0, BLUSH, 0, null);
    ellipse(ctx, 66, 55, 4, 2.3, 0, BLUSH, 0, null);
    ctx.beginPath();
    ctx.arc(48, 57, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    path(ctx, null, 2.4);
  } else if (mood === 1) {
    ctx.beginPath();
    ctx.arc(48, 66, 6, 1.2 * Math.PI, 1.8 * Math.PI);
    path(ctx, null, 2.6);
  } else if (mood === 2) {
    rrect(ctx, 39, 58, 18, 9, 4, '#5a1428', 2.4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(41, 59.4, 14, 2.6);
    ellipse(ctx, 48, 65, 4, 1.6, 0, '#ff6b81', 0, null);
  } else {
    ctx.beginPath();
    ctx.moveTo(40, 61);
    for (let i = 1; i <= 8; i++) ctx.lineTo(40 + i * 2, 61 + (i % 2 ? -2 : 1));
    path(ctx, null, 2.2);
  }
}

export function bossArt(id: string, color: string, mood: number) {
  return sticker(`b:${id}:${color}:${mood}`, BOSS_BOX.w, BOSS_BOX.h, (ctx) => drawBoss(ctx, bossStyle(id), color, mood), 4);
}

// ---------- 아이콘 (24 x 24) ----------
function drawIcon(ctx: Ctx, name: string) {
  const Y = '#ffd84d';
  switch (name) {
    case 'pencil':
      ctx.save();
      ctx.translate(12, 12);
      ctx.rotate(-0.75);
      rrect(ctx, -11, -3.6, 6, 7.2, 2, '#ff8fa3', 2);
      rrect(ctx, -5.5, -3.6, 12, 7.2, 0, Y, 2);
      ctx.beginPath();
      ctx.moveTo(6.5, -3.6);
      ctx.lineTo(12, 0);
      ctx.lineTo(6.5, 3.6);
      ctx.closePath();
      path(ctx, '#ffe2bd', 2);
      circle(ctx, 11, 0, 1, INK, 0, null);
      ctx.restore();
      break;
    case 'lead':
      for (const [y, l] of [
        [6, 16],
        [12, 20],
        [18, 14],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(2, y);
        ctx.lineTo(2 + l, y);
        path(ctx, null, 3.4);
        ctx.beginPath();
        ctx.moveTo(2, y);
        ctx.lineTo(2 + l, y);
        path(ctx, null, 1.6, '#ffb03a');
      }
      break;
    case 'postit':
      ctx.save();
      ctx.translate(12, 12);
      ctx.rotate(-0.12);
      rrect(ctx, -9, -9, 18, 18, 2, '#fff07a', 2.2);
      ctx.beginPath();
      ctx.moveTo(-5, -2);
      ctx.lineTo(5, -2);
      ctx.moveTo(-5, 2.5);
      ctx.lineTo(3, 2.5);
      path(ctx, null, 1.4, '#b9a23a');
      ctx.restore();
      break;
    case 'book':
      rrect(ctx, 3, 4, 18, 16, 2, '#4caf62', 2.2);
      ctx.beginPath();
      ctx.moveTo(7, 4);
      ctx.lineTo(7, 20);
      path(ctx, null, 2);
      rrect(ctx, 10, 8, 8, 3, 1, Y, 1.4);
      break;
    case 'plane':
      ctx.beginPath();
      ctx.moveTo(22, 4);
      ctx.lineTo(2, 11);
      ctx.lineTo(9, 13);
      ctx.lineTo(11, 21);
      ctx.lineTo(14, 15);
      ctx.closePath();
      path(ctx, '#ffffff', 2.2);
      ctx.beginPath();
      ctx.moveTo(22, 4);
      ctx.lineTo(9, 13);
      path(ctx, null, 1.6);
      break;
    case 'spread':
      for (const a of [-0.5, 0, 0.5]) {
        const x = 12 + Math.sin(a) * 8;
        const y = 12 - Math.cos(a) * 8;
        circle(ctx, x, y, 3.2, Y, 2);
      }
      circle(ctx, 12, 19, 3.4, '#ff8fa3', 2);
      break;
    case 'breaker':
      ctx.save();
      ctx.translate(12, 12);
      ctx.rotate(-0.7);
      rrect(ctx, -10, -4, 15, 8, 2, '#ff6fa8', 2.2);
      rrect(ctx, 5, -3, 5, 6, 1, '#ffd1e3', 2);
      ctx.restore();
      break;
    case 'big':
      rrect(ctx, 2, 3, 20, 18, 3, '#e5484d', 2.4);
      ctx.beginPath();
      ctx.moveTo(6, 3);
      ctx.lineTo(6, 21);
      path(ctx, null, 2);
      rrect(ctx, 9, 7, 10, 4, 1, Y, 1.6);
      rrect(ctx, 9, 13, 7, 2, 1, Y, 0, null);
      break;
    case 'rapid':
      ctx.beginPath();
      ctx.arc(11, 12, 9, 0.6, Math.PI * 2 - 0.6);
      ctx.arc(15, 9, 7, Math.PI * 2 - 1.2, 1.3, true);
      ctx.closePath();
      path(ctx, Y, 2.2);
      star(ctx, 19, 17, 3.4, 4, 0.4);
      path(ctx, '#ffffff', 1.4);
      break;
    case 'laser':
      ctx.beginPath();
      ctx.moveTo(14, 1);
      ctx.lineTo(5, 13);
      ctx.lineTo(11, 13);
      ctx.lineTo(8, 23);
      ctx.lineTo(19, 9);
      ctx.lineTo(13, 9);
      ctx.closePath();
      path(ctx, '#ff9f1c', 2.2);
      break;
    case 'barrier':
      circle(ctx, 12, 12, 10, 'rgba(179,136,255,0.35)', 2.2);
      circle(ctx, 12, 12, 5, '#b388ff', 2);
      break;
    case 'guard':
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(21, 5);
      ctx.quadraticCurveTo(21, 17, 12, 22);
      ctx.quadraticCurveTo(3, 17, 3, 5);
      ctx.closePath();
      path(ctx, '#56c2f5', 2.4);
      ctx.beginPath();
      ctx.moveTo(12, 6);
      ctx.lineTo(12, 18);
      path(ctx, null, 2, '#ffffff');
      break;
    case 'heal':
      ctx.beginPath();
      ctx.moveTo(12, 21);
      ctx.bezierCurveTo(-2, 11, 5, 0, 12, 7);
      ctx.bezierCurveTo(19, 0, 26, 11, 12, 21);
      path(ctx, '#ff5a7a', 2.2);
      ctx.beginPath();
      ctx.moveTo(12, 8.5);
      ctx.lineTo(12, 15.5);
      ctx.moveTo(8.5, 12);
      ctx.lineTo(15.5, 12);
      path(ctx, null, 2.4, '#ffffff');
      break;
    case 'shield':
      for (const [x, c] of [
        [8, '#7cdb6b'],
        [16, '#ff8ad8'],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(x, 3);
        ctx.lineTo(x + 7, 6);
        ctx.quadraticCurveTo(x + 7, 16, x, 21);
        ctx.quadraticCurveTo(x - 7, 16, x - 7, 6);
        ctx.closePath();
        path(ctx, c, 2.2);
      }
      break;
    case 'timeStop':
      circle(ctx, 12, 13, 9.5, '#d7f1ff', 2.4);
      ctx.beginPath();
      ctx.moveTo(12, 13);
      ctx.lineTo(12, 7);
      ctx.moveTo(12, 13);
      ctx.lineTo(16, 15);
      path(ctx, null, 2.2);
      rrect(ctx, 10, 0.5, 4, 3, 1, '#56c2f5', 1.6);
      break;
    case 'beam':
      rrect(ctx, 1, 7, 22, 10, 5, '#ff9f1c', 2.2);
      rrect(ctx, 4, 10, 18, 4, 2, '#ffffff', 0, null);
      circle(ctx, 5, 12, 5.5, '#ffd84d', 2.2);
      break;
    case 'convert':
      star(ctx, 12, 12, 10, 4, 0.38, 0);
      path(ctx, '#c69cff', 2.2);
      circle(ctx, 12, 12, 2.6, '#ffffff', 1.4);
      break;
    case 'fortress':
      ctx.beginPath();
      ctx.moveTo(5, 3);
      ctx.lineTo(19, 3);
      ctx.quadraticCurveTo(19, 14, 12, 15);
      ctx.quadraticCurveTo(5, 14, 5, 3);
      ctx.closePath();
      path(ctx, Y, 2.2);
      ctx.beginPath();
      ctx.moveTo(5, 5);
      ctx.quadraticCurveTo(0, 6, 5, 10);
      ctx.moveTo(19, 5);
      ctx.quadraticCurveTo(24, 6, 19, 10);
      path(ctx, null, 2);
      rrect(ctx, 10, 15, 4, 3, 0, '#e0a800', 1.8);
      rrect(ctx, 6, 18, 12, 4, 1.5, '#a5673f', 2);
      break;
    case 'rally':
      ctx.beginPath();
      ctx.moveTo(5, 22);
      ctx.lineTo(5, 2);
      path(ctx, null, 2.4);
      ctx.beginPath();
      ctx.moveTo(5, 3);
      ctx.lineTo(21, 6);
      ctx.lineTo(5, 12);
      ctx.closePath();
      path(ctx, '#ff6bd6', 2.2);
      star(ctx, 10.5, 7, 2.6, 5, 0.45);
      path(ctx, Y, 0, null);
      break;
    case 'dash':
      ctx.beginPath();
      ctx.moveTo(2, 7);
      ctx.lineTo(12, 7);
      ctx.moveTo(5, 12);
      ctx.lineTo(16, 12);
      ctx.moveTo(2, 17);
      ctx.lineTo(11, 17);
      path(ctx, null, 2.4);
      circle(ctx, 18, 12, 4.5, '#ffffff', 2.2);
      break;
    case 'heart':
      ctx.beginPath();
      ctx.moveTo(12, 21);
      ctx.bezierCurveTo(-2, 11, 5, 0, 12, 7);
      ctx.bezierCurveTo(19, 0, 26, 11, 12, 21);
      path(ctx, '#ff4f6d', 2.2);
      ellipse(ctx, 7.5, 8.5, 2, 1.2, -0.6, '#ffffff', 0, null);
      break;
    case 'crown':
      ctx.beginPath();
      ctx.moveTo(3, 19);
      ctx.lineTo(3, 7);
      ctx.lineTo(8, 12);
      ctx.lineTo(12, 4);
      ctx.lineTo(16, 12);
      ctx.lineTo(21, 7);
      ctx.lineTo(21, 19);
      ctx.closePath();
      path(ctx, Y, 2.2);
      circle(ctx, 12, 15, 2, '#ff4f6d', 1.4);
      break;
    case 'skull':
      circle(ctx, 12, 10, 8.5, '#f4f1f8', 2.2);
      rrect(ctx, 7, 14, 10, 7, 2, '#f4f1f8', 2.2);
      circle(ctx, 9, 10, 2.2, INK, 0, null);
      circle(ctx, 15, 10, 2.2, INK, 0, null);
      break;
    default:
      star(ctx, 12, 12, 10, 5, 0.45);
      path(ctx, Y, 2.2);
  }
}

export function iconArt(name: string) {
  return sticker(`i:${name}`, 24, 24, (ctx) => drawIcon(ctx, name), 2.5);
}

// 직업 기본 공격 아이콘 이름
export const BASIC_ICON: Record<string, string> = {
  model: 'pencil',
  cram: 'lead',
  notes: 'postit',
  honor: 'book',
  leader: 'plane',
};

// ---------- 보스 탄 (잉크 방울) ----------
// teachers.js 의 color 번호와 같은 순서
export const BULLET_COLORS = ['#ff4d6a', '#ffc61a', '#2ec5ff', '#a45bff', '#2fd477', '#ff7a1a', '#7d8bff', '#ff4fc8'];

// shape: 0 구슬, 1 쌀알, 2 별, 3 큰 구슬, 4 마름모
export function bulletArt(shape: number, color: number, r: number) {
  const col = BULLET_COLORS[color] || BULLET_COLORS[0];
  const s = r * 3.2 + 4;
  return sticker(
    `bl:${shape}:${color}:${r}`,
    s,
    s,
    (ctx) => {
      const m = s / 2;
      ctx.translate(m, m);
      ctx.beginPath();
      if (shape === 1) ctx.ellipse(0, 0, r * 1.55, r * 0.8, 0, 0, Math.PI * 2);
      else if (shape === 4) {
        ctx.moveTo(r * 1.55, 0);
        ctx.lineTo(0, r * 0.85);
        ctx.lineTo(-r * 1.55, 0);
        ctx.lineTo(0, -r * 0.85);
        ctx.closePath();
      } else if (shape === 2) star(ctx, 0, 0, r * 1.4, 5, 0.5);
      else ctx.arc(0, 0, shape === 3 ? r * 1.05 : r, 0, Math.PI * 2);
      path(ctx, col, Math.max(1.6, r * 0.32));
      ellipse(ctx, -r * 0.3, -r * 0.32, r * 0.38, r * 0.24, -0.6, 'rgba(255,255,255,0.85)', 0, null);
    },
    1.2
  );
}

// ---------- 공책 종이 배경 ----------
const paperCache = new Map<string, HTMLCanvasElement>();
export function paper(w: number, h: number, tint = 0) {
  const key = `${w}x${h}:${tint}`;
  let c = paperCache.get(key);
  if (c) return c;
  c = newCanvas(w, h);
  const ctx = c.getContext('2d')!;
  const bases = ['#fbf6ea', '#fbefe2', '#f7e4df'];
  ctx.fillStyle = bases[tint] || bases[0];
  ctx.fillRect(0, 0, w, h);
  // 종이 결
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(120,90,60,0.035)' : 'rgba(255,255,255,0.5)';
    ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  }
  // 줄
  ctx.fillStyle = tint === 2 ? 'rgba(220,120,130,0.28)' : 'rgba(110,160,215,0.28)';
  for (let y = 46; y < h; y += 30) ctx.fillRect(0, y, w, 1.5);
  // 빨간 여백선 + 구멍
  ctx.fillStyle = 'rgba(235,110,120,0.45)';
  ctx.fillRect(58, 0, 1.5, h);
  ctx.fillRect(62, 0, 1, h);
  for (const y of [h * 0.18, h * 0.5, h * 0.82]) {
    ctx.beginPath();
    ctx.arc(26, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(43,34,51,0.08)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(26, y - 1, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e9e1d0';
    ctx.fill();
  }
  paperCache.set(key, c);
  return c;
}

// ---------- 캔버스 UI ----------
// 카툰 카드: 하얀 종이 + 두꺼운 잉크 테두리 + 딱 떨어지는 그림자
export function card(ctx: Ctx, x: number, y: number, w: number, h: number, fill = '#fffdf7', r = 10, lw = 2.5) {
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3.5, w, h, r);
  ctx.fillStyle = 'rgba(43,34,51,0.9)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

// 글씨 (테두리 색을 주면 외곽선)
export function txt(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  size: number,
  color = INK,
  align: CanvasTextAlign = 'center',
  edge = '',
  kind: 'game' | 'title' = 'game',
  edgeW = 0
) {
  ctx.font = font(size, kind);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (edge) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = edgeW || Math.max(3, size / 5);
    ctx.strokeStyle = edge;
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// 둥근 게이지
export function gauge(ctx: Ctx, x: number, y: number, w: number, h: number, f: number, ghost: number, color: string, segs = 0) {
  const r = h / 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = '#e8e0d0';
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  const cf = Math.max(0, Math.min(1, f));
  const gf = Math.max(0, Math.min(1, ghost));
  if (gf > cf) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w * gf, h);
  }
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * cf, h);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(x, y + h * 0.18, w * cf, Math.max(1.5, h * 0.22));
  if (segs > 1 && segs <= 30) {
    ctx.fillStyle = 'rgba(43,34,51,0.35)';
    for (let i = 1; i < segs; i++) ctx.fillRect(x + (w * i) / segs - 0.75, y, 1.5, h);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

// 만화 "퍽!" 터지는 모양
export function spiky(ctx: Ctx, x: number, y: number, r: number, n: number, fill: string, rot = 0, lw = 2.4) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 === 0 ? r : r * 0.62;
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  path(ctx, fill, lw);
}

// ---------- 부하 (공책 / 숫자 / 공) ----------
const DIGIT_COLORS = ['#4c9bff', '#ff7a1a', '#a45bff', '#2fd477', '#ff4d6a'];
export function drawMinion(ctx: Ctx, look: string, x: number, y: number, r: number, t: number, id: number, hpf: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // 그림자
  ellipse(ctx, 2, r + 3, r * 0.9, r * 0.3, 0, 'rgba(43,34,51,0.15)', 0, null);
  if (look === 'note') {
    const flap = Math.sin(t * 14 + id) * 0.35;
    ctx.rotate(Math.sin(t * 6 + id) * 0.12);
    rrect(ctx, -r, -r * 0.8, r * 2, r * 1.6, 3, '#5aa8ff', 2.4);
    ctx.save();
    ctx.translate(-r, -r * 0.8);
    ctx.scale(1 - Math.abs(flap), 1);
    rrect(ctx, 0, 0, r * 1.15, r * 1.6, 3, '#8fc4ff', 2.2);
    ctx.restore();
    for (let i = 0; i < 4; i++) circle(ctx, -r + 1, -r * 0.55 + i * r * 0.38, 1.4, '#ffffff', 1.2);
    ellipse(ctx, r * 0.2, -1, 1.6, 2.4, 0, INK, 0, null);
    ellipse(ctx, r * 0.65, -1, 1.6, 2.4, 0, INK, 0, null);
    ctx.beginPath();
    ctx.moveTo(r * 0.05, -4.5);
    ctx.lineTo(r * 0.4, -3);
    ctx.moveTo(r * 0.85, -4.5);
    ctx.lineTo(r * 0.5, -3);
    path(ctx, null, 1.6);
  } else if (look === 'num' || look === 'abc') {
    const d = look === 'abc' ? 'ABCDEFGHKR'[(id * 7) % 10] : String((id * 7) % 10);
    const col = DIGIT_COLORS[id % DIGIT_COLORS.length];
    ctx.rotate(Math.sin(t * 5 + id) * 0.2);
    ctx.font = font(r * 2.6, 'title');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(d, 0, 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.strokeText(d, 0, 2);
    ctx.fillStyle = col;
    ctx.fillText(d, 0, 2);
    circle(ctx, -3, -2, 1.6, '#ffffff', 1.2);
    circle(ctx, 3, -2, 1.6, '#ffffff', 1.2);
  } else if (look === 'flask') {
    // 플라스크 (출렁이는 초록 용액)
    ctx.rotate(Math.sin(t * 7 + id) * 0.22);
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 1.1);
    ctx.lineTo(-r * 0.32, -r * 0.3);
    ctx.lineTo(-r, r * 0.8);
    ctx.quadraticCurveTo(-r, r, -r * 0.8, r);
    ctx.lineTo(r * 0.8, r);
    ctx.quadraticCurveTo(r, r, r, r * 0.8);
    ctx.lineTo(r * 0.32, -r * 0.3);
    ctx.lineTo(r * 0.32, -r * 1.1);
    ctx.closePath();
    path(ctx, '#ffffff', 2.4);
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.1);
    ctx.lineTo(r * 0.62, r * 0.1);
    ctx.lineTo(r * 0.92, r * 0.85);
    ctx.lineTo(-r * 0.92, r * 0.85);
    ctx.closePath();
    path(ctx, '#6fdc8c', 0, null);
    rrect(ctx, -r * 0.48, -r * 1.25, r * 0.96, r * 0.28, 2, '#ffffff', 2);
    circle(ctx, -r * 0.3, r * 0.45, 1.8, INK, 0, null);
    circle(ctx, r * 0.3, r * 0.45, 1.8, INK, 0, null);
  } else if (look === 'compass') {
    circle(ctx, 0, 0, r, '#ffd84d', 2.4);
    circle(ctx, 0, 0, r * 0.72, '#fffdf7', 1.8);
    ctx.rotate(t * 4 + id);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.22, 0);
    ctx.lineTo(-r * 0.22, 0);
    ctx.closePath();
    path(ctx, '#ff5a4d', 1.4);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.62);
    ctx.lineTo(r * 0.22, 0);
    ctx.lineTo(-r * 0.22, 0);
    ctx.closePath();
    path(ctx, '#4c9bff', 1.4);
  } else {
    // 공 (피구공)
    ctx.rotate(t * 6 + id);
    circle(ctx, 0, 0, r, '#ff5a4d', 2.4);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.quadraticCurveTo(0, -r * 0.5, r, 0);
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.5, 0, 0, r);
    path(ctx, null, 1.8);
    ellipse(ctx, -r * 0.35, -r * 0.4, r * 0.3, r * 0.18, -0.6, 'rgba(255,255,255,0.8)', 0, null);
  }
  ctx.restore();
  if (hpf < 1) {
    ctx.beginPath();
    ctx.roundRect(x - r, y - r - 9, r * 2, 4, 2);
    ctx.fillStyle = '#e8e0d0';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - r, y - r - 9, r * 2 * Math.max(0, hpf), 4, 2);
    ctx.fillStyle = '#ff4d6a';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - r, y - r - 9, r * 2, 4, 2);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

// 하늘에서 떨어지는 물건 (광역기 obj)
export function drawDrop(ctx: Ctx, obj: string, x: number, y: number, s: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineJoin = 'round';
  if (obj === 'globe') {
    // 지구본
    circle(ctx, 0, 0, s, '#5ab8ff', 3);
    ellipse(ctx, -s * 0.35, -s * 0.3, s * 0.38, s * 0.28, 0.4, '#6fdc8c', 1.8);
    ellipse(ctx, s * 0.35, s * 0.2, s * 0.34, s * 0.42, -0.3, '#6fdc8c', 1.8);
    ellipse(ctx, -s * 0.3, s * 0.55, s * 0.24, s * 0.14, 0, '#6fdc8c', 1.6);
    ctx.beginPath();
    ctx.arc(0, 0, s * 1.25, -Math.PI * 0.45, Math.PI * 0.45);
    path(ctx, null, 3, '#c9853f');
  } else if (obj === 'ball') {
    circle(ctx, 0, 0, s, '#ff8a2a', 3);
    ctx.beginPath();
    ctx.moveTo(-s, 0);
    ctx.lineTo(s, 0);
    ctx.moveTo(0, -s);
    ctx.lineTo(0, s);
    ctx.moveTo(-s * 0.7, -s * 0.7);
    ctx.quadraticCurveTo(0, 0, -s * 0.7, s * 0.7);
    ctx.moveTo(s * 0.7, -s * 0.7);
    ctx.quadraticCurveTo(0, 0, s * 0.7, s * 0.7);
    path(ctx, null, 2);
  } else {
    rrect(ctx, -s * 1.2, -s * 0.8, s * 2.4, s * 1.6, 4, '#e5484d', 3);
    rrect(ctx, -s * 1.2, s * 0.45, s * 2.4, s * 0.35, 2, '#fffdf7', 2);
    ctx.beginPath();
    ctx.moveTo(-s * 0.8, -s * 0.8);
    ctx.lineTo(-s * 0.8, s * 0.45);
    path(ctx, null, 2.2);
    ctx.font = font(s * 0.9, 'title');
    ctx.fillStyle = '#ffd84d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('사전', s * 0.2, -s * 0.15);
  }
  ctx.restore();
}
