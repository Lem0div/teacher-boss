// 그래픽 전부 (종이 + 카툰 스타일)
// 캐릭터/선생님/아이콘/탄은 미리 작은 캔버스에 3배 해상도로 그려두고(캐시), 하얀 스티커 테두리를 두른다.
// 선은 전부 진한 잉크색(INK)으로 두껍게, 색은 단색으로 깔끔하게.


export const INK = '#2b2233';
export const PAPER = '#fbf6ea';
const SKIN = '#ffd9b8';
const S = 3; // 캐시 해상도 배율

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
const flashCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
const shadowCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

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

// 코드 창의 who.color = "빨강": fn 안에서 그리는 그림을 전부 그 색으로 물들인다
let tint = '';
const tintCache = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
const tintOf = (img: HTMLCanvasElement) => {
  let m = tintCache.get(img);
  if (!m) tintCache.set(img, (m = new Map()));
  let c = m.get(tint);
  if (!c) {
    if (m.size >= 8) m.clear();
    m.set(tint, (c = silhouette(img, tint)));
  }
  return c;
};
export function tinted(color: string | undefined, fn: () => void) {
  const was = tint;
  tint = color || '';
  try {
    fn();
  } finally {
    tint = was;
  }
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
    let sh = shadowCache.get(a.img);
    if (!sh) {
      sh = silhouette(a.img, INK);
      shadowCache.set(a.img, sh);
    }
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * 0.16;
    ctx.drawImage(sh, dx + 2.5 * Math.sign(sx), dy + 3, a.w, a.h);
    ctx.globalAlpha = ga;
  }
  ctx.drawImage(a.img, dx, dy, a.w, a.h);
  if (tint) {
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * 0.62;
    ctx.drawImage(tintOf(a.img), dx, dy, a.w, a.h);
    ctx.globalAlpha = ga;
  }
  if (opt.flash && opt.flash > 0) {
    let fl = flashCache.get(a.img);
    if (!fl) {
      fl = silhouette(a.img, '#ffffff');
      flashCache.set(a.img, fl);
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

// ---------- 플레이어: 위에서 내려다본 동글이 (52 x 52 상자, 몸 중심 (26, 26), 오른쪽을 봄) ----------
// 몸은 전부 같은 동그라미. 직업은 색 + 손에 든 무기 + 머리 장식으로 구분한다.
export const PLAYER_BOX = { w: 52, h: 52, cx: 26, cy: 26 };

// 피구공
export function ball(ctx: Ctx, x: number, y: number, r: number) {
  circle(ctx, x, y, r, '#ff7a3d', 2);
  ctx.beginPath();
  ctx.arc(x - r * 1.1, y, r * 0.95, -0.75, 0.75);
  path(ctx, null, 1.4);
  ctx.beginPath();
  ctx.arc(x + r * 1.1, y, r * 0.95, Math.PI - 0.75, Math.PI + 0.75);
  path(ctx, null, 1.4);
}

// 원점 = 몸 중심, +x = 바라보는 방향. frame: 0 서있기, 1/2 걷기
function drawPlayer(ctx: Ctx, job: string, color: string, frame: number) {
  const hand = (x: number, y: number) => circle(ctx, x, y, 3.6, SKIN, 2);
  // 발 (걸을 때 앞뒤로 살짝)
  const step = frame === 1 ? 5 : frame === 2 ? -5 : 0;
  if (step) {
    ellipse(ctx, step, -7, 5, 3.4, 0, '#3a3350', 1.8);
    ellipse(ctx, -step, 7, 5, 3.4, 0, '#3a3350', 1.8);
  }
  // 몸 뒤로 나오는 장식
  if (job === 'cram') {
    // 머리띠 꼬리
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.quadraticCurveTo(-17, k * 2, -22, k * 7);
      ctx.lineTo(-19, k * 1.5);
      ctx.closePath();
      path(ctx, '#ff4d4d', 1.8);
    }
  }
  if (job === 'kk') {
    // 휘날리는 빨간 목도리
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-9, k * 2);
      ctx.quadraticCurveTo(-18, k * 1, -25, k * 7);
      ctx.lineTo(-22, k * 11);
      ctx.quadraticCurveTo(-15, k * 7, -8, k * 8);
      ctx.closePath();
      path(ctx, '#e8475f', 1.8);
    }
  }
  if (job === 'necro') {
    // 너덜너덜한 망토
    ctx.beginPath();
    ctx.moveTo(-4, -13);
    ctx.lineTo(-20, -12);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-16, 6);
    ctx.lineTo(-20, 12);
    ctx.lineTo(-4, 13);
    ctx.closePath();
    path(ctx, '#43306b', 2.2);
  }
  if (job === 'honor') rrect(ctx, -19, -9, 11, 18, 4, '#c9853f', 2.2); // 책가방
  // 몸
  circle(ctx, 0, 0, 13, color, 2.6);
  // 눈
  for (const y of [-4.2, 4.2]) ellipse(ctx, 7, y, 2.2, 1.7, 0, INK, 0, null);

  switch (job) {
    case 'model': {
      // 안경 + 커다란 연필 창
      for (const y of [-4.4, 4.4]) circle(ctx, 7, y, 3.7, 'rgba(255,255,255,0.45)', 1.7);
      ctx.save();
      ctx.translate(0, 13);
      rrect(ctx, -9, -3, 5, 6, 1.5, '#ff8fa3', 1.8);
      rrect(ctx, -4, -3, 20, 6, 0.5, '#ffd84d', 1.8);
      ctx.beginPath();
      ctx.moveTo(16, -3);
      ctx.lineTo(24, 0);
      ctx.lineTo(16, 3);
      ctx.closePath();
      path(ctx, '#ffe9c9', 1.8);
      circle(ctx, 22.5, 0, 1.3, INK, 0, null);
      ctx.restore();
      hand(5, 13);
      hand(9, -11);
      break;
    }
    case 'cram':
      // 빨간 머리띠 + 샤프 쌍권총
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 11.8, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ff4d4d';
      ctx.fillRect(-3.5, -14, 5, 28);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-3.5, -11.5);
      ctx.lineTo(-3.5, 11.5);
      ctx.moveTo(1.5, -11.7);
      ctx.lineTo(1.5, 11.7);
      path(ctx, null, 1.6);
      for (const y of [-11, 11]) {
        rrect(ctx, 5, y - 2.4, 13, 4.8, 1.5, '#5b6b8c', 1.8);
        rrect(ctx, 18, y - 1.3, 5, 2.6, 0.8, '#e6ebf5', 1.5);
        hand(8, y);
      }
      break;
    case 'sports':
      // 흰 머리띠 + 호루라기 + 한 손에 피구공
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 11.8, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3, -14, 5, 28);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-3, -11.6);
      ctx.lineTo(-3, 11.6);
      ctx.moveTo(2, -11.6);
      ctx.lineTo(2, 11.6);
      path(ctx, null, 1.6);
      circle(ctx, 12.5, 0, 2.6, '#ffd84d', 1.6);
      ball(ctx, 14, 12, 8);
      hand(7, 13);
      hand(9, -11);
      break;
    case 'notes':
      // 베레모 + 알록달록 포스트잇 부채
      circle(ctx, -3.5, 0, 9, '#7a4fe0', 2.2);
      circle(ctx, -3.5, 0, 1.8, '#c9b3ff', 1.5);
      [
        ['#ff9ec4', -0.55],
        ['#8fe3a8', 0.55],
        ['#ffe066', 0],
      ].forEach(([c, a]) => {
        ctx.save();
        ctx.translate(11, 0);
        ctx.rotate(a as number);
        rrect(ctx, 3, -4.5, 9, 9, 1, c as string, 1.8);
        ctx.restore();
      });
      hand(12, -4.5);
      hand(12, 4.5);
      break;
    case 'honor':
      // 초록 모자 + 앞을 막는 커다란 교과서 방패
      circle(ctx, -3, 0, 9, '#2b7d43', 2.2);
      circle(ctx, -3, 0, 1.8, '#ffffff', 1.4);
      rrect(ctx, 14, -15, 8.5, 30, 2, '#e5484d', 2.2);
      rrect(ctx, 14, -12.5, 3, 25, 0.5, '#fffdf7', 1.5);
      hand(13, -9);
      hand(13, 9);
      break;
    case 'kk':
      // 검은 복면 + 이마의 K + 양손에 주사위
      for (const y of [-4.6, 4.6]) ellipse(ctx, 7.5, y, 2.9, 2.2, y > 0 ? 0.5 : -0.5, '#ff4d6a', 1.4, '#ffffff');
      ctx.save();
      ctx.translate(-3.5, 0);
      ctx.rotate(Math.PI / 2);
      kkMark(ctx, 0, 0, 1, '#ffd84d');
      ctx.restore();
      for (const y of [-13, 13]) {
        dice(ctx, 15, y, 5, y > 0 ? '#ffffff' : '#ff8fa3');
        hand(9, y * 0.9);
      }
      break;
    case 'builder':
      // 후드티 + 헤드폰 + 노트북
      circle(ctx, -3.5, 0, 10, '#2b3a44', 2.2);
      ctx.beginPath();
      ctx.arc(-3.5, 0, 10.5, Math.PI / 2, -Math.PI / 2);
      path(ctx, null, 5.5);
      ctx.beginPath();
      ctx.arc(-3.5, 0, 10.5, Math.PI / 2, -Math.PI / 2);
      path(ctx, null, 2.4, '#2fbf71');
      for (const k of [-1, 1]) rrect(ctx, -7.5, k * 11.5 - 2.6, 9, 5.2, 2.4, '#2fbf71', 1.8);
      // 등의 < > (머리 쪽이 위로 보이게 옆으로 눕혀서)
      ctx.beginPath();
      for (const k of [-1, 1]) {
        ctx.moveTo(-0.5, k * 2.4);
        ctx.lineTo(-3.5, k * 5.8);
        ctx.lineTo(-6.5, k * 2.4);
      }
      path(ctx, null, 2, '#4dff9a');
      rrect(ctx, 9.5, -9, 8, 18, 1.8, '#c3c8d4', 1.9);
      rrect(ctx, 17.5, -9, 4, 18, 1.4, '#4dff9a', 1.9);
      hand(10, 6);
      hand(10, -6);
      break;
    case 'necro':
      // 보라색 두건 + 해골 지팡이
      circle(ctx, -3.5, 0, 10, '#5b4390', 2.2);
      circle(ctx, -3.5, 0, 4, '#43306b', 1.4);
      rrect(ctx, -8, 11.4, 25, 3.4, 1.5, '#8a5a2f', 1.8);
      circle(ctx, 19, 13, 5.6, '#f4f1f8', 2);
      circle(ctx, 20.5, 11, 1.4, INK, 0, null);
      circle(ctx, 20.5, 15, 1.4, INK, 0, null);
      hand(6, 13);
      hand(9, -11);
      break;
    case 'leader':
      // 별 머리핀 + 확성기
      star(ctx, -3.5, 0, 8, 5, 0.5, 0);
      path(ctx, '#ffd84d', 2);
      ctx.beginPath();
      ctx.moveTo(8, 8.5);
      ctx.lineTo(21, 3.5);
      ctx.lineTo(21, 20.5);
      ctx.lineTo(8, 15.5);
      ctx.closePath();
      path(ctx, '#ffffff', 2);
      ellipse(ctx, 21, 12, 2.6, 8.5, 0, '#ff5d78', 1.8);
      hand(9, 12);
      hand(9, -11);
      break;
    default:
      hand(9, -11);
      hand(9, 11);
  }
}

// up: 메뉴 화면용 (위쪽을 보는 그림)
export function playerArt(job: string, color: string, frame: number, up = false) {
  return sticker(
    `p:${job}:${color}:${frame}:${up}`,
    PLAYER_BOX.w,
    PLAYER_BOX.h,
    (ctx) => {
      ctx.translate(PLAYER_BOX.cx, PLAYER_BOX.cy);
      if (up) ctx.rotate(-Math.PI / 2);
      drawPlayer(ctx, job, color, frame);
    },
    2
  );
}

// ---------- 선생님 (96 x 104 상자, 중심 (48, 52)) ----------
// 지금은 임시 동그라미. teacher-images/ 폴더에 그림을 넣으면 자동으로 그걸 쓴다 (teacher-images/README.md 참고).
export const BOSS_BOX = { w: 96, h: 104, cx: 48, cy: 52 };
const SUBJECT: Record<string, string> = { korean: '국어', math: '수학', social: '사회', science: '과학', english: '영어', nightmare: '산타', scare: '허수아비', prefect: '학주' };
const MOOD_FILE = ['', '2', '3', '기절'];

const teacherImgs = new Map<string, HTMLImageElement>(); // 확장자를 뺀 파일 이름 → 그림
const imgListeners = new Set<() => void>();
let imgStarted = false;

function loadTeacherImages() {
  if (imgStarted || typeof window === 'undefined') return;
  imgStarted = true;
  fetch('/teacher-art')
    .then((r) => (r.ok ? r.json() : {}))
    .then((list: Record<string, number>) => {
      for (const [file, v] of Object.entries(list)) {
        const img = new Image();
        img.onload = () => {
          teacherImgs.set(file.replace(/\.[^.]+$/, '').toLowerCase(), img);
          for (const k of [...cache.keys()]) if (k.startsWith('b:')) cache.delete(k);
          imgListeners.forEach((f) => f());
        };
        img.src = `/teacher-art?f=${encodeURIComponent(file)}&v=${v}`;
      }
    })
    .catch(() => {});
}
// 그림이 늦게 도착하면 알려준다 (React 쪽에서 다시 그리기용)
export function onTeacherImage(f: () => void) {
  imgListeners.add(f);
  return () => {
    imgListeners.delete(f);
  };
}
function teacherImage(id: string, mood: number) {
  const names = [SUBJECT[id], id].filter(Boolean);
  for (const suffix of mood ? [MOOD_FILE[mood], ''] : ['']) {
    for (const n of names) {
      const img = teacherImgs.get(n + suffix);
      if (img) return img;
    }
  }
  return null;
}
// 네 귀퉁이가 비어 있으면 배경이 투명한 그림
function isCutout(img: HTMLImageElement) {
  const c = newCanvas(32, 32);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 32, 32);
  const d = ctx.getImageData(0, 0, 32, 32).data;
  return [0, 31, 31 * 32, 32 * 32 - 1].filter((i) => d[i * 4 + 3] < 40).length >= 3;
}

// 악몽 kk산타: 창백한 얼굴, 빛나는 빨간 눈, 찢어진 웃음
function drawNightmare(ctx: Ctx, cx: number, cy: number, mood: number) {
  ctx.save();
  ctx.translate(cx, cy);
  circle(ctx, 0, 0, 45, mood === 3 ? '#8b8794' : mood === 2 ? '#5c0f24' : '#8e1f3a', 3.5);
  // 수염
  ctx.beginPath();
  ctx.moveTo(-32, 0);
  for (let i = 0; i <= 8; i++) ctx.lineTo(-32 + i * 8, i % 2 ? 41 - Math.abs(i - 4) * 4 : 30 - Math.abs(i - 4) * 4);
  ctx.lineTo(32, 0);
  ctx.closePath();
  path(ctx, '#e6e1ee', 2.6);
  // 얼굴
  ellipse(ctx, 0, 0, 27, 20, 0, '#d9d3e6', 2.6);
  for (const k of [-1, 1]) {
    ellipse(ctx, k * 11, -2, 8, 6.5, k * 0.35, '#1d1420', 2);
    circle(ctx, k * 11, -1.5, mood === 3 ? 1.5 : 3.4, '#ff2d3f', 0, null);
    circle(ctx, k * 11, -1.5, 1.2, '#ffd0d0', 0, null);
  }
  // 톱니 웃음
  ctx.beginPath();
  ctx.moveTo(-17, 9);
  ctx.quadraticCurveTo(0, 15, 17, 9);
  ctx.quadraticCurveTo(0, 29, -17, 9);
  ctx.closePath();
  path(ctx, '#1d1420', 2);
  ctx.beginPath();
  ctx.moveTo(-13, 11.5);
  for (let i = 1; i <= 8; i++) ctx.lineTo(-13 + i * 3.25, i % 2 ? 17 : 12.5);
  path(ctx, null, 1.8, '#ffffff');
  // 모자
  ctx.beginPath();
  ctx.moveTo(-33, -14);
  ctx.quadraticCurveTo(-20, -50, 8, -46);
  ctx.quadraticCurveTo(38, -42, 41, -12);
  ctx.quadraticCurveTo(33, -26, 27, -24);
  ctx.lineTo(33, -14);
  ctx.closePath();
  path(ctx, mood === 2 ? '#3a0a18' : '#c4213f', 2.8);
  rrect(ctx, -36, -20, 72, 12, 6, '#f4f1f8', 2.6);
  circle(ctx, 41, -9, 6.5, '#f4f1f8', 2.4);
  ctx.restore();
}
// 학생주임: 각진 스포츠머리, 선글라스, 호루라기, 트레이닝복
function drawPrefect(ctx: Ctx, cx: number, cy: number, mood: number) {
  ctx.save();
  ctx.translate(cx, cy);
  // 트레이닝복 어깨
  ctx.beginPath();
  ctx.moveTo(-43, 45);
  ctx.quadraticCurveTo(-42, 20, -18, 19);
  ctx.lineTo(18, 19);
  ctx.quadraticCurveTo(42, 20, 43, 45);
  ctx.closePath();
  path(ctx, '#2f7f86', 3);
  for (const k of [-1, 1])
    for (const d of [0, 6]) {
      ctx.beginPath();
      ctx.moveTo(k * (26 + d), 23 + d * 0.4);
      ctx.lineTo(k * (30 + d), 45);
      path(ctx, null, 2.4, '#ffffff');
    }
  ctx.beginPath();
  ctx.moveTo(-11, 18);
  ctx.lineTo(0, 34);
  ctx.lineTo(11, 18);
  path(ctx, '#ffffff', 2.4);
  // 귀와 얼굴
  for (const k of [-1, 1]) circle(ctx, k * 29, -6, 6, '#e8b48c', 2.6);
  rrect(ctx, -28, -34, 56, 57, 17, mood === 2 ? '#f0907a' : '#f2c49b', 3);
  // 각진 머리
  ctx.beginPath();
  ctx.moveTo(-30, -16);
  ctx.lineTo(-31, -42);
  for (let i = 0; i <= 8; i++) ctx.lineTo(-31 + i * 7.75, i % 2 ? -49 : -44);
  ctx.lineTo(30, -16);
  ctx.lineTo(24, -26);
  ctx.lineTo(-24, -26);
  ctx.closePath();
  path(ctx, '#3a3340', 2.8);
  // 선글라스 (기절하면 흘러내림)
  const gy = mood === 3 ? 3 : -10;
  if (mood === 3) for (const k of [-1, 1]) circle(ctx, k * 11, -11, 2.4, INK, 0, null);
  for (const k of [-1, 1]) rrect(ctx, k * 13 - 11, gy - 6, 22, 13, 5, '#1d1a26', 2.4);
  ctx.beginPath();
  ctx.moveTo(-18, gy + 3);
  ctx.lineTo(-12, gy - 3);
  ctx.moveTo(8, gy + 3);
  ctx.lineTo(14, gy - 3);
  path(ctx, null, 2, '#8fd4ff');
  // 화난 눈썹
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(k * 23, -22);
    ctx.lineTo(k * 6, -17 + (mood === 2 ? 2 : 0));
    path(ctx, null, 4);
  }
  // 입: 호루라기를 물고 있다
  ctx.beginPath();
  ctx.moveTo(-12, 13);
  ctx.quadraticCurveTo(0, 7, 12, 13);
  path(ctx, null, 2.8);
  rrect(ctx, 4, 9, 15, 7, 2, '#ffd84d', 2);
  circle(ctx, 19, 14, 5.5, '#ffd84d', 2);
  circle(ctx, 19, 14, 1.8, INK, 0, null);
  ctx.restore();
}
// 학생주임의 흑역사 증거. 0 졸업사진, 1 학생 때 성적표, 2 교장 선생님의 전화
export const PROOF = [
  { name: '쌤 중학교 졸업사진', hit: '바가지 머리 공개!' },
  { name: '쌤 학생 때 성적표', hit: '수학 32점!!' },
  { name: '교장 선생님의 전화', hit: '교장실로 오세요!' },
];
export function drawProof(ctx: Ctx, k: number, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + t * 0.7;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
    ctx.lineTo(Math.cos(a + 0.12) * 62, Math.sin(a + 0.12) * 62);
    ctx.lineTo(Math.cos(a + 0.3) * 62, Math.sin(a + 0.3) * 62);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,200,40,0.55)';
    ctx.fill();
  }
  ctx.translate(0, Math.sin(t * 4) * 4);
  ctx.rotate(Math.sin(t * 2.4) * 0.1);
  ctx.scale(1.25, 1.25);
  if (k === 0) {
    rrect(ctx, -20, -25, 40, 50, 3, '#ffffff', 2.8);
    rrect(ctx, -15, -20, 30, 33, 1, '#bfe3ff', 1.8);
    circle(ctx, 0, -2, 9.5, '#f2c49b', 1.8);
    ctx.beginPath();
    ctx.arc(0, -3, 11, Math.PI, 0);
    ctx.lineTo(11, -1);
    ctx.lineTo(-11, -1);
    ctx.closePath();
    path(ctx, '#3a3340', 1.8);
    for (const e of [-1, 1]) circle(ctx, e * 3.5, 1.5, 1.3, INK, 0, null);
    txt(ctx, '졸업', 0, 22, 8, INK, 'center', '', 'title');
  } else if (k === 1) {
    rrect(ctx, -20, -25, 40, 50, 3, '#fffdf0', 2.8);
    txt(ctx, '성적표', 0, -13, 9, INK, 'center', '', 'title');
    for (const i of [0, 1]) {
      ctx.beginPath();
      ctx.moveTo(-14, -7 + i * 5);
      ctx.lineTo(14, -7 + i * 5);
      path(ctx, null, 1.4, '#b9ad9a');
    }
    txt(ctx, '32', 0, 18, 20, '#e8475f', 'center', '#ffffff', 'title', 3);
  } else {
    rrect(ctx, -15, -26, 30, 52, 6, '#3a3340', 2.8);
    rrect(ctx, -11, -20, 22, 38, 2, '#dff6e4', 1.6);
    txt(ctx, '교장', 0, -6, 10, INK, 'center', '', 'title');
    circle(ctx, 0, 8, 6 + Math.abs(Math.sin(t * 9)) * 1.5, '#3dbf6e', 1.8);
  }
  ctx.restore();
}
// 허수아비: 자루 얼굴에 밀짚모자, 기운 옷
function drawScarecrow(ctx: Ctx, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);
  rrect(ctx, -3.5, 10, 7, 40, 2, '#8a5a2f', 2.4);
  rrect(ctx, -44, 14, 88, 7, 3, '#8a5a2f', 2.4);
  // 소매 끝 지푸라기
  for (const k of [-1, 1])
    for (const a of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(k * 36, 17);
      ctx.lineTo(k * 46, 17 + a);
      path(ctx, null, 2.4, '#e0b040');
    }
  ctx.beginPath();
  ctx.moveTo(-36, 9);
  ctx.lineTo(36, 9);
  ctx.lineTo(36, 25);
  ctx.lineTo(19, 25);
  ctx.lineTo(22, 44);
  ctx.lineTo(-22, 44);
  ctx.lineTo(-19, 25);
  ctx.lineTo(-36, 25);
  ctx.closePath();
  path(ctx, '#7a9a5a', 2.8);
  rrect(ctx, -9, 27, 10, 10, 1.5, '#e8b04a', 1.8);
  rrect(ctx, 6, 15, 8, 8, 1.5, '#8fc4ff', 1.8);
  circle(ctx, 0, -10, 21, '#e8cd9a', 2.8);
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(k * 8 - 3.5, -13);
    ctx.lineTo(k * 8 + 3.5, -6);
    ctx.moveTo(k * 8 + 3.5, -13);
    ctx.lineTo(k * 8 - 3.5, -6);
    path(ctx, null, 2.4);
  }
  ctx.beginPath();
  ctx.moveTo(-9, 2);
  ctx.quadraticCurveTo(0, 7, 9, 2);
  for (const x of [-5, 0, 5]) {
    ctx.moveTo(x, 1.5);
    ctx.lineTo(x, 7);
  }
  path(ctx, null, 2);
  ellipse(ctx, 0, -23, 33, 7, 0, '#e0b040', 2.6);
  ctx.beginPath();
  ctx.moveTo(-17, -24);
  ctx.quadraticCurveTo(-14, -48, 0, -48);
  ctx.quadraticCurveTo(14, -48, 17, -24);
  ctx.closePath();
  path(ctx, '#f0c65a', 2.6);
  ctx.beginPath();
  ctx.moveTo(-16.5, -28);
  ctx.quadraticCurveTo(0, -24, 16.5, -28);
  path(ctx, null, 4, '#e8475f');
  ctx.restore();
}

// mood: 0 평소, 1 2페이즈, 2 3페이즈, 3 기절
function drawBoss(ctx: Ctx, id: string, color: string, mood: number) {
  const { w, h, cx, cy } = BOSS_BOX;
  const R = 45;
  const img = teacherImage(id, mood);
  ctx.imageSmoothingQuality = 'high';
  if (img && isCutout(img)) {
    const k = Math.min(w / img.width, h / img.height);
    ctx.drawImage(img, cx - (img.width * k) / 2, h - img.height * k, img.width * k, img.height * k);
    return;
  }
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    const k = Math.max((R * 2) / img.width, (R * 2) / img.height);
    ctx.drawImage(img, cx - (img.width * k) / 2, cy - (img.height * k) / 2, img.width * k, img.height * k);
    ctx.restore();
    circle(ctx, cx, cy, R, null, 3.5);
    return;
  }
  if (id === 'nightmare') return drawNightmare(ctx, cx, cy, mood);
  if (id === 'prefect') return drawPrefect(ctx, cx, cy, mood);
  if (id === 'scare') return drawScarecrow(ctx, cx, cy);
  if (id === 'builder' || id === 'necro' || id === 'kk') {
    // PVP 특수 보스: 동그란 판 위에 그 캐릭터를 크게
    circle(ctx, cx, cy, R, mood === 3 ? '#b9b6c4' : id === 'builder' ? '#16211d' : id === 'necro' ? '#d9c8f5' : '#ffd84d', 3.5);
    circle(ctx, cx, cy, R - 6, null, 3.5, mood === 1 ? '#ffd84d' : mood === 2 ? '#ff2d55' : color);
    ctx.save();
    ctx.translate(cx, cy + 3);
    ctx.scale(1.75, 1.75);
    ctx.rotate(-Math.PI / 2);
    drawPlayer(ctx, id, color, 0);
    ctx.restore();
    return;
  }
  // 임시 동그라미: 과목 색 + 과목 이름
  circle(ctx, cx, cy, R, mood === 3 ? '#b9b6c4' : color, 3.5);
  if (mood === 1 || mood === 2) circle(ctx, cx, cy, R - 6, null, 3.5, mood === 1 ? '#ffd84d' : '#ff2d55');
  ctx.font = font(32, 'title');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  const label = SUBJECT[id] || id.slice(0, 2);
  ctx.strokeText(label, cx, cy + 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, cx, cy + 2);
}

export function bossArt(id: string, color: string, mood: number) {
  loadTeacherImages();
  return sticker(`b:${id}:${color}:${mood}`, BOSS_BOX.w, BOSS_BOX.h, (ctx) => drawBoss(ctx, id, color, mood), 4);
}

// ---------- 아이콘 (24 x 24) ----------
// 장난감 블록. s: 폭
export function toyBlock(ctx: Ctx, x: number, y: number, s: number, color: string, lw = 1.8) {
  for (const k of [-0.24, 0.24]) rrect(ctx, x + k * s - s * 0.13, y - s * 0.52, s * 0.26, s * 0.2, s * 0.05, color, lw);
  rrect(ctx, x - s / 2, y - s * 0.36, s, s * 0.8, s * 0.1, color, lw);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x - s * 0.4, y - s * 0.27, s * 0.8, s * 0.1);
}
function drawIcon(ctx: Ctx, name: string) {
  const Y = '#ffd84d';
  if (name === 'robot' || name === 'titan') {
    // 로봇 얼굴 (대왕은 왕관)
    const big = name === 'titan';
    ctx.beginPath();
    ctx.moveTo(12, 7);
    ctx.lineTo(12, 3);
    path(ctx, null, 2);
    circle(ctx, 12, 3, 1.8, '#ff5d4a', 1.4);
    rrect(ctx, 3.5, 7, 17, 13.5, 3.5, big ? '#7fc4ff' : '#4fd58a', 2);
    rrect(ctx, 6, 9.8, 12, 6, 2, '#1e2a26', 1.4);
    circle(ctx, 9.3, 12.8, 1.4, '#4dff9a', 0, null);
    circle(ctx, 14.7, 12.8, 1.4, '#4dff9a', 0, null);
    if (big) {
      ctx.beginPath();
      ctx.moveTo(5.5, 7.5);
      for (const [x, y] of [[5, 1.8], [9, 4.8], [12, 0.8], [15, 4.8], [19, 1.8], [18.5, 7.5]]) ctx.lineTo(x, y);
      ctx.closePath();
      path(ctx, Y, 1.8);
    }
    return;
  }
  if (name === 'build') {
    // 초록 글씨가 뜬 노트북
    rrect(ctx, 3, 3, 18, 13, 2, '#1e2a26', 2);
    ctx.fillStyle = '#4dff9a';
    for (const [x, y, w] of [[5.5, 5.5, 4], [7.5, 8.3, 8], [7.5, 11.1, 5.5]]) ctx.fillRect(x, y, w, 1.5);
    rrect(ctx, 0.8, 16, 22.4, 4.5, 2, '#c3c8d4', 2);
    return;
  }
  switch (name) {
    case 'ball':
      ball(ctx, 12, 12, 9);
      break;
    case 'whirl':
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - 0.6;
        ctx.beginPath();
        ctx.arc(12, 12, 7.5, a + 0.6, a + 1.7);
        path(ctx, null, 2.2);
        ball(ctx, 12 + Math.cos(a) * 7.5, 12 + Math.sin(a) * 7.5, 4);
      }
      break;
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
    case 'haste':
      // 쉬는 시간 종 + 바람줄
      ctx.beginPath();
      ctx.moveTo(6, 17);
      ctx.quadraticCurveTo(8, 14, 8, 10);
      ctx.quadraticCurveTo(8, 4, 13, 4);
      ctx.quadraticCurveTo(18, 4, 18, 10);
      ctx.quadraticCurveTo(18, 14, 20, 17);
      ctx.closePath();
      path(ctx, '#ffd84d', 2.2);
      circle(ctx, 13, 19.5, 2.2, '#ff8a3d', 1.8);
      ctx.beginPath();
      ctx.moveTo(1, 7);
      ctx.lineTo(5, 7);
      ctx.moveTo(0, 11);
      ctx.lineTo(5, 11);
      path(ctx, null, 2.2, '#2e9fe0');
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
    case 'kk':
      kkMark(ctx, 12, 12, 1.9, '#ffd84d');
      break;
    case 'rollPerk':
      wheel(ctx, 12, 13, 9.5, -0.3);
      break;
    case 'rollRate':
      wheel(ctx, 12, 13, 9.5, 0.9);
      break;
    case 'sled':
      // 산타 모자
      ctx.beginPath();
      ctx.moveTo(3, 16);
      ctx.quadraticCurveTo(7, 2, 17, 4);
      ctx.quadraticCurveTo(21, 6, 21, 11);
      ctx.quadraticCurveTo(18, 9, 17, 9.5);
      ctx.lineTo(20, 16);
      ctx.closePath();
      path(ctx, '#e8475f', 2);
      rrect(ctx, 1.5, 15, 20, 6, 3, '#ffffff', 2);
      circle(ctx, 21, 12, 2.8, '#ffffff', 1.8);
      break;
    case 'bone':
      bone(ctx, 12, 12, 1);
      break;
    case 'empower':
      // 불타는 해골
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.quadraticCurveTo(15, 5, 18, 3.5);
      ctx.quadraticCurveTo(24, 11, 20, 18);
      ctx.quadraticCurveTo(16, 24, 12, 24);
      ctx.quadraticCurveTo(8, 24, 4, 18);
      ctx.quadraticCurveTo(0, 11, 6, 3.5);
      ctx.quadraticCurveTo(9, 5, 12, 0);
      ctx.closePath();
      path(ctx, '#ff7a3d', 2);
      circle(ctx, 12, 14, 6.5, '#f4f1f8', 1.8);
      circle(ctx, 9.6, 14, 1.8, '#e8475f', 0, null);
      circle(ctx, 14.4, 14, 1.8, '#e8475f', 0, null);
      break;
    case 'raise':
      // 땅에서 올라오는 해골
      circle(ctx, 12, 9, 6.5, '#f4f1f8', 2);
      circle(ctx, 9.6, 9, 1.7, INK, 0, null);
      circle(ctx, 14.4, 9, 1.7, INK, 0, null);
      ellipse(ctx, 12, 19, 10, 3.6, 0, '#8a63d2', 2);
      break;
    case 'corpse':
      star(ctx, 12, 12, 11, 9, 0.62);
      path(ctx, '#ff9f1c', 2);
      circle(ctx, 12, 11.5, 5, '#f4f1f8', 1.8);
      circle(ctx, 10.2, 11.5, 1.3, INK, 0, null);
      circle(ctx, 13.8, 11.5, 1.3, INK, 0, null);
      break;
    case 'giant':
      circle(ctx, 12, 12, 9, '#f4f1f8', 2.2);
      circle(ctx, 8.8, 12, 2.4, '#8a63d2', 1.2);
      circle(ctx, 15.2, 12, 2.4, '#8a63d2', 1.2);
      ctx.beginPath();
      ctx.moveTo(5, 6);
      ctx.lineTo(6, 0.5);
      ctx.lineTo(9.5, 3.5);
      ctx.lineTo(12, 0);
      ctx.lineTo(14.5, 3.5);
      ctx.lineTo(18, 0.5);
      ctx.lineTo(19, 6);
      ctx.closePath();
      path(ctx, Y, 1.8);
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

// 알파벳 K (kk킬러의 기본 공격). 잉크 테두리 위에 색 획
export function kkMark(ctx: Ctx, x: number, y: number, k: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, -5);
  ctx.lineTo(-3, 5);
  ctx.moveTo(3.6, -5);
  ctx.lineTo(-3, 0.8);
  ctx.moveTo(-0.6, -1.2);
  ctx.lineTo(3.8, 5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}
function dice(ctx: Ctx, x: number, y: number, s: number, color: string) {
  rrect(ctx, x - s, y - s, s * 2, s * 2, s * 0.4, color, 2);
  for (const [a, b] of [
    [-0.5, -0.5],
    [0, 0],
    [0.5, 0.5],
  ])
    circle(ctx, x + a * s, y + b * s, s * 0.17, INK, 0, null);
}

// 뼈다귀 (네크로맨서의 기본 공격)
export function bone(ctx: Ctx, x: number, y: number, k: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.75);
  ctx.scale(k, k);
  for (const e of [-1, 1]) for (const d of [-1, 1]) circle(ctx, e * 7.5, d * 2.7, 3.1, '#f4f1f8', 1.8);
  rrect(ctx, -7.5, -2.2, 15, 4.4, 1, '#f4f1f8', 1.8);
  ctx.fillStyle = '#f4f1f8';
  ctx.fillRect(-8.5, -1.4, 17, 2.8);
  ctx.restore();
}

// 해골 부하. frame 0~7 걸음 (한 바퀴 = 두 걸음), -1 서 있기, 10~17 뼈다귀로 때리기(10 이 맞는 순간, 이때만 그림이 60×56 이고 기준점 24,26). 오른쪽을 보는 그림. big: 왕관 쓴 대왕 해골
export function skeletonArt(frame: number, big: boolean, hot = false) {
  return sticker(`sk:${frame}:${big}:${hot}`, frame >= 10 ? 60 : 40, frame >= 10 ? 56 : 48, (ctx) => {
    const hit = frame >= 10 ? frame - 10 : -1;
    if (hit >= 0) ctx.translate(24, 26);
    else ctx.translate(20, 20);
    const ph = hit >= 0 ? 0.9 : (frame / 8) * Math.PI * 2; // 때릴 때는 다리를 벌리고 버틴다
    const go = frame >= 0;
    // 뼈 하나: 관절 a → b
    const limb = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, w: number, c: string) => {
      for (const [lw, col] of [[w + 3, INK], [w, c]] as const) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        path(ctx, null, lw, col);
      }
    };
    // 다리: 앞뒤로 휘두르고, 앞으로 옮길 때는 무릎을 굽혀 든다
    const leg = (p: number, c: string) => {
      const sw = go ? Math.sin(p) * 7 : 0;
      const up = go ? Math.max(0, Math.cos(p)) * 5 : 0;
      const hx = go ? 0 : p ? 3 : -3;
      limb(hx, 11, hx + sw * 0.5 + up * 0.7, 16 - up * 0.4, hx + sw, 22 - up, 2.6, c);
      limb(hx + sw, 22 - up, hx + sw + 2, 22 - up, hx + sw + 3.5, 22 - up, 2.6, c);
    };
    const arm = (p: number, c: string) => {
      const sw = go ? Math.sin(p) * 7 : 0;
      const hx = go ? 0 : p ? 8 : -8;
      limb(hx * 0.6, 5, hx + sw * 0.6, 9, hx + sw + (go ? 2 : 0), 12, 2.4, c);
    };
    leg(ph + Math.PI, '#cfc7de');
    arm(ph, '#cfc7de');
    rrect(ctx, -6, 3, 12, 9, 3, hot ? '#e8475f' : '#8a63d2', 1.8);
    leg(go ? ph : 0, '#f4f1f8');
    if (hit < 0) arm(go ? ph + Math.PI : 0, '#f4f1f8');
    circle(ctx, 0, -5, 9.5, '#f4f1f8', 2);
    for (const x of go ? [-1.2, 5.2] : [-3.6, 3.6]) circle(ctx, x, -4.5, 2.5, hot ? '#ffb800' : big ? '#e8475f' : INK, big || hot ? 1 : 0, big || hot ? INK : null);
    ctx.beginPath();
    for (const x of go ? [0, 2.4, 4.8] : [-2.5, 0, 2.5]) {
      ctx.moveTo(x, 1);
      ctx.lineTo(x, 3.6);
    }
    path(ctx, null, 1.2);
    if (hit >= 0) {
      // 뼈다귀를 든 팔: 내려친 다음 천천히 머리 위로 다시 든다
      const g = [0.5, 0.75, 0.5, 0, -0.7, -1.3, -1.8, -2.1][hit];
      if (hit < 2) {
        ctx.beginPath();
        ctx.arc(2, 4, 23, hit ? -0.3 : -1.5, g);
        path(ctx, null, hit ? 2 : 4.5, hot ? '#ffb800' : '#c9b3ff');
      }
      const hx = 2 + Math.cos(g) * 9;
      const hy = 5 + Math.sin(g) * 9;
      ctx.save();
      ctx.translate(hx + Math.cos(g) * 7, hy + Math.sin(g) * 7);
      ctx.rotate(g);
      bone(ctx, 0, 0, 0.8);
      ctx.restore();
      limb(1, 5, 2 + Math.cos(g + 0.5) * 5, 5 + Math.sin(g + 0.5) * 5, hx, hy, 2.6, '#f4f1f8');
    }
    if (!big) return;
    ctx.beginPath();
    ctx.moveTo(-7, -11);
    ctx.lineTo(-7, -18);
    ctx.lineTo(-3, -14.5);
    ctx.lineTo(0, -19);
    ctx.lineTo(3, -14.5);
    ctx.lineTo(7, -18);
    ctx.lineTo(7, -11);
    ctx.closePath();
    path(ctx, '#ffd84d', 1.8);
  }, big ? 1.2 : 2);
}

// 빌더가 조립한 블록 로봇. frame 0~7 걸음, 10~17 때리기 (skeletonArt 와 같은 번호). 오른쪽을 본다. 기준점 26,28
export function robotArt(frame: number) {
  return sticker(`rb:${frame}`, 60, 58, (ctx) => {
    ctx.translate(26, 28);
    const hit = frame >= 10 ? frame - 10 : -1;
    const sw = hit >= 0 ? 4 : frame < 0 ? 0 : Math.sin((frame / 8) * Math.PI * 2) * 5;
    for (const k of [-1, 1]) {
      const x = k * (frame < 0 ? 5 : sw);
      rrect(ctx, x - 3.5, 12, 7, 9, 1.5, '#4c9bff', 1.8);
      rrect(ctx, x - 4, 19, 10, 5, 2, '#2f6fd0', 1.8);
    }
    const g = hit >= 0 ? [0.5, 0.7, 0.4, -0.1, -0.8, -1.4, -1.9, -2.1][hit] : 1.2 - sw * 0.1;
    const arm = (a: number, c: string) => {
      ctx.save();
      ctx.translate(0, 3);
      ctx.rotate(a);
      rrect(ctx, 0, -3, 15, 6, 2, c, 1.8);
      toyBlock(ctx, 19, 0, 9, '#ff5d4a', 1.8);
      ctx.restore();
    };
    arm(hit >= 0 ? 0.9 : 1.2 + sw * 0.1, '#2a9f58');
    toyBlock(ctx, 0, 5, 19, '#3dbf6e', 2);
    toyBlock(ctx, 0, -10, 16, '#ffd84d', 2);
    for (const x of [1, 6]) circle(ctx, x, -10, 1.9, INK, 0, null);
    if (hit === 0 || hit === 1) {
      ctx.beginPath();
      ctx.arc(0, 3, 26, hit ? -0.3 : -1.5, g);
      path(ctx, null, hit ? 2 : 4.5, '#ffd84d');
    }
    arm(g, '#3dbf6e');
  }, 1.4);
}

// "개발자" 이름표: 무지개로 흐르는 알약. (x, y) 는 글자 가운데 바닥
export function devTag(ctx: Ctx, x: number, y: number, size: number, t: number, label = '개발자') {
  ctx.save();
  ctx.font = font(size, 'title');
  const tw = ctx.measureText(label).width;
  const w = tw + size * 2.1;
  const h = size * 1.5;
  const x0 = x - w / 2;
  const y0 = y - size * 1.12;
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  const C = ['#ff6fa8', '#ffb020', '#3dbf6e', '#4c9bff', '#a45bff', '#ff6fa8'];
  const off = (t * 0.25) % 1;
  // 색이 옆으로 흐르게 0~1 사이를 잘게 나눠 칠한다
  for (let i = 0; i <= 10; i++) {
    const f = ((i / 10 + off) % 1) * 5;
    const a = rgb(C[Math.floor(f)]);
    const b = rgb(C[Math.min(5, Math.floor(f) + 1)]);
    g.addColorStop(i / 10, `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * (f % 1))).join(',')})`);
  }
  ctx.beginPath();
  ctx.roundRect(x0 - 2, y0 - 2, w + 4, h + 4, h / 2 + 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, h / 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1.6, size * 0.13);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.translate(x0 + size * 0.85, y0 + h / 2);
  ctx.save();
  ctx.rotate(Math.sin(t * 3) * 0.35);
  star(ctx, 0, 0, size * 0.5);
  path(ctx, '#ffd84d', Math.max(1.3, size * 0.1));
  ctx.restore();
  ctx.restore();
  txt(ctx, label, x + size * 0.45, y, size, '#ffffff', 'center', INK, 'title', Math.max(3, size * 0.28));
}

// 큰 수 짧게: 12,345 → 1만, 3억, 2조
export const bigNum = (n: number) => {
  for (const [v, u] of [[1e20, '해'], [1e16, '경'], [1e12, '조'], [1e8, '억'], [1e5, '만']] as const) if (n >= v) return `${Math.floor(n / (u === '만' ? 1e4 : v)).toLocaleString()}${u}`;
  return n.toLocaleString();
};

export function iconArt(name: string) {
  return sticker(`i:${name}`, 24, 24, (ctx) => drawIcon(ctx, name), 2.5);
}

// 스킬 아이콘 이름 (보통은 스킬 종류 그대로)
export const skillIcon = (job: string, type?: string) => (job === 'sports' && type === 'big' ? 'ball' : type || 'star');
// Q 와 E 가 같은 종류(주사위)면 바꾸는 능력치로 구별
export const slotIcon = (job: string, k: { type?: string; stat?: string; icon?: string }) => k.icon || (k.type === 'roll' ? (k.stat === 'perk' ? 'rollPerk' : 'rollRate') : skillIcon(job, k.type));
// 주사위 결과 (game.js 의 ROLL 과 같은 순서)
export const ROLL_VIEW = [
  { t: 'x0.5', c: '#9aa0ad', r: 0.75, mul: 0.5 },
  { t: 'x1', c: '#ffffff', r: 1, mul: 1 },
  { t: 'x2', c: '#ffd84d', r: 1.35, mul: 2 },
  { t: 'x3', c: '#ff9f1c', r: 1.7, mul: 3 },
  { t: '3승!!', c: '#ff4d6a', r: 3.2, mul: 0 },
];
// 발표 룰렛: 다섯 칸짜리 원판. 위쪽 바늘이 가리키는 칸이 결과
const WHEEL_COLOR = ['#c3c8d4', '#ffffff', '#ffd84d', '#ff9f1c', '#ff4d6a'];
export function wheel(ctx: Ctx, x: number, y: number, r: number, rot: number, words = false) {
  const n = ROLL_VIEW.length;
  const w = (Math.PI * 2) / n;
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.rotate(rot);
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, i * w, (i + 1) * w);
    ctx.closePath();
    path(ctx, WHEEL_COLOR[i], Math.max(1.2, r * 0.06));
    if (words) {
      ctx.save();
      ctx.rotate((i + 0.5) * w);
      ctx.translate(r * 0.62, 0);
      ctx.rotate(Math.PI / 2);
      txt(ctx, i === n - 1 ? '3승' : ROLL_VIEW[i].t, 0, r * 0.12, r * 0.34, INK, 'center', '#ffffff', 'title', 3);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  path(ctx, null, Math.max(2, r * 0.1));
  circle(ctx, 0, 0, r * 0.2, '#4a4458', Math.max(1.2, r * 0.05));
  // 바늘
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 1.25);
  ctx.lineTo(r * 0.22, -r * 1.25);
  ctx.lineTo(0, -r * 0.75);
  ctx.closePath();
  path(ctx, '#e8475f', Math.max(1.2, r * 0.07));
  ctx.restore();
}
// k 번 칸이 바늘에 오는 각도. f 0→1 동안 세 바퀴 돌고 멈춘다
export const wheelRot = (k: number, f: number) => -Math.PI / 2 - ((k + 0.5) * Math.PI * 2) / ROLL_VIEW.length - Math.pow(1 - Math.min(1, f), 3) * Math.PI * 6;
// 직업 기본 공격 아이콘 이름
export const BASIC_ICON: Record<string, string> = {
  model: 'pencil',
  cram: 'lead',
  sports: 'ball',
  notes: 'postit',
  honor: 'book',
  leader: 'plane',
  necro: 'raise',
  kk: 'kk',
  builder: 'build',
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

// 넓은 맵 바닥: 공책 종이 + 가장자리 나무 + 색연필 낙서 (움직이는 게 느껴지도록)
export function arena(w: number, h: number, tint = 0) {
  const key = `arena:${w}x${h}:${tint}`;
  let c = paperCache.get(key);
  if (c) return c;
  c = newCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(paper(w, h, tint), 0, 0);
  let seed = 41;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 90; i++) {
    const x = 60 + rnd() * (w - 120);
    const y = 60 + rnd() * (h - 120);
    const k = i % 5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (k < 3) {
      // 풀
      ctx.strokeStyle = '#6fae5a';
      for (const d of [-5, 0, 5]) {
        ctx.moveTo(x + d * 0.5, y);
        ctx.lineTo(x + d, y - 9 - (d ? 0 : 3));
      }
      ctx.stroke();
    } else if (k === 3) {
      // 꽃
      ctx.fillStyle = ['#ff9ec0', '#ffd84d', '#8fc4ff'][Math.floor(rnd() * 3)];
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * Math.PI * 2;
        ctx.moveTo(x + Math.cos(a) * 4 + 3.4, y + Math.sin(a) * 4);
        ctx.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3.4, 0, Math.PI * 2);
      }
      ctx.fill();
    } else {
      // 돌멩이
      ctx.ellipse(x, y, 7 + rnd() * 5, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c9c2b6';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // 가장자리 나무 줄
  const greens = tint === 2 ? ['#d98a6a', '#c9755c', '#e5a07c'] : ['#7fbf6a', '#6aad58', '#94cf7e'];
  const tree = (x: number, y: number) => {
    ctx.beginPath();
    ctx.arc(x, y, 17 + rnd() * 6, 0, Math.PI * 2);
    ctx.fillStyle = greens[Math.floor(rnd() * 3)];
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - 5, y - 5, 6, Math.PI, Math.PI * 1.6);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.stroke();
  };
  for (let x = 0; x <= w; x += 27) {
    tree(x, -6 + rnd() * 5);
    tree(x, h + 6 - rnd() * 5);
  }
  for (let y = 0; y <= h; y += 27) {
    tree(-6 + rnd() * 5, y);
    tree(w + 6 - rnd() * 5, y);
  }
  paperCache.set(key, c);
  return c;
}

// ---------- 캔버스 UI ----------
// 대시 칸: used = 비어 있는 칸 수(소수점은 차는 중)
export function dashPips(ctx: Ctx, cx: number, y: number, used: number, max: number, k = 1) {
  const w = 15 * k;
  const gap = 4 * k;
  const x0 = cx - (w * max + gap * (max - 1)) / 2;
  for (let i = 0; i < max; i++) {
    const f = Math.max(0, Math.min(1, max - used - i));
    const x = x0 + i * (w + gap);
    ctx.beginPath();
    ctx.roundRect(x, y, w, 8 * k, 4 * k);
    ctx.fillStyle = '#e8e0d0';
    ctx.fill();
    if (f > 0) {
      ctx.beginPath();
      ctx.roundRect(x, y, w * f, 8 * k, 4 * k);
      ctx.fillStyle = f >= 1 ? '#4c9bff' : '#a9cdff';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(x, y, w, 8 * k, 4 * k);
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}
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
// 선물 상자. evil: 눈과 이빨이 달린 나쁜 선물
function giftBox(ctx: Ctx, r: number, evil: boolean) {
  rrect(ctx, -r, -r * 0.6, r * 2, r * 1.6, 3, evil ? '#5b2a86' : '#c4213f', 2.4);
  rrect(ctx, -r * 0.22, -r * 0.6, r * 0.44, r * 1.6, 0, '#ffd84d', 1.6);
  rrect(ctx, -r * 1.15, -r * 0.9, r * 2.3, r * 0.5, 2, evil ? '#7a3fb0' : '#e8475f', 2.2);
  for (const k of [-1, 1]) ellipse(ctx, k * r * 0.4, -r * 1.12, r * 0.4, r * 0.22, k * -0.4, '#ffd84d', 1.8);
  if (!evil) return;
  for (const k of [-1, 1]) circle(ctx, k * r * 0.5, -r * 0.05, r * 0.2, '#ff2d3f', 1.4);
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, r * 0.45);
  for (let i = 1; i <= 6; i++) ctx.lineTo(-r * 0.7 + (i * r * 1.4) / 6, r * (i % 2 ? 0.75 : 0.45));
  path(ctx, null, 1.8, '#ffffff');
}
export function drawMinion(ctx: Ctx, look: string, x: number, y: number, r: number, t: number, id: number, hpf: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // 그림자
  ellipse(ctx, 2, r + 3, r * 0.9, r * 0.3, 0, 'rgba(43,34,51,0.15)', 0, null);
  if (tint) circle(ctx, 0, 0, r * 1.45, tint + '99', 0, null);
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
  } else if (look === 'gift') {
    ctx.rotate(Math.sin(t * 9 + id) * 0.2);
    giftBox(ctx, r, true);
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
  } else if (obj === 'gift') {
    giftBox(ctx, s * 1.1, false);
  } else if (obj === 'chalk') {
    rrect(ctx, -s * 1.1, -s * 0.32, s * 2.2, s * 0.64, 4, '#ffffff', 3);
    rrect(ctx, -s * 1.1, -s * 0.32, s * 0.7, s * 0.64, 4, '#ffd84d', 3);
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
