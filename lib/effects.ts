// 코드 창의 effect(무엇, 몇 개, 어디, 크기). 전투 화면과 교실이 같이 쓴다. 보이기만 하고 데미지는 없다
//   이름 목록은 runner.js 의 EFFECTS 와 같다. 목록에 없는 것은 그 글자나 이모지가 그대로 튀어나온다
import { INK, txt } from './art';
import { sfx } from './sound';

type Ctx = CanvasRenderingContext2D;
type Bit = { k: string; x: number; y: number; vx: number; vy: number; g: number; drag: number; s: number; rot: number; vr: number; c: string; t: number; life: number };
const MAX = 700;
const PAPER_COLORS = ['#ff4d6a', '#ffd84d', '#4c9bff', '#3dbf6e', '#ff7ac8', '#a45bff'];
const COLORS: Record<string, string[]> = {
  star: ['#ffd84d', '#ffe98a', '#ff9f1c'], heart: ['#ff4d6a', '#ff7ac8', '#ff9db0'], fire: ['#ff5d2a', '#ff9f1c', '#ffd84d'], water: ['#4cc9f0', '#4c9bff', '#bde6ff'],
  smoke: ['#d9d4cc', '#bcb6ae', '#efeae2'], snow: ['#ffffff', '#dff3ff'], note: PAPER_COLORS, flower: ['#ff9db0', '#ffd1dc', '#c9b3ff', '#ffe98a'], bolt: ['#ffe45c', '#fff6b0'],
  ring: PAPER_COLORS, paper: PAPER_COLORS, skull: ['#ffffff'], boom: ['#ff9f1c', '#ff5d2a', '#ffd84d'], spark: ['#ffffff', '#ffe45c', '#4dff9a'],
};
const SOUND: Record<string, [string, number]> = { boom: ['boom', 1], bolt: ['laser', 0.7], fire: ['boom', 1.5], smoke: ['dash', 0.7] };
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pickOf = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];

function star(ctx: Ctx, r: number, n: number, k: number) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / n) * Math.PI - Math.PI / 2;
    const q = i % 2 ? r * k : r;
    ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  ctx.closePath();
}
function shape(ctx: Ctx, b: Bit, f: number) {
  const r = b.s;
  ctx.fillStyle = b.c;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, Math.min(4, r * 0.14));
  ctx.lineJoin = 'round';
  switch (b.k) {
    case 'star':
      star(ctx, r, 5, 0.48);
      break;
    case 'spark':
      star(ctx, r, 4, 0.25);
      break;
    case 'heart':
      ctx.beginPath();
      ctx.moveTo(0, r * 0.9);
      ctx.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.8, -r * 1.2, 0, -r * 0.45);
      ctx.bezierCurveTo(r * 0.8, -r * 1.2, r * 1.5, -r * 0.1, 0, r * 0.9);
      break;
    case 'fire':
    case 'water':
      // 물방울 모양. 불은 위가 뾰족하고, 안쪽이 밝다
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.35);
      ctx.bezierCurveTo(r * 0.35, -r * 0.6, r * 0.95, -r * 0.1, r * 0.75, r * 0.45);
      ctx.bezierCurveTo(r * 0.5, r * 1.1, -r * 0.5, r * 1.1, -r * 0.75, r * 0.45);
      ctx.bezierCurveTo(-r * 0.95, -r * 0.1, -r * 0.35, -r * 0.6, 0, -r * 1.35);
      break;
    case 'smoke':
      ctx.beginPath();
      for (const [x, y, q] of [[-0.55, 0.15, 0.55], [0.5, 0.2, 0.55], [0, -0.3, 0.7]]) {
        ctx.moveTo((x + q) * r, y * r);
        ctx.arc(x * r, y * r, q * r, 0, Math.PI * 2);
      }
      ctx.fill();
      return;
    case 'snow':
      ctx.strokeStyle = b.c;
      ctx.lineWidth = Math.max(2, r * 0.2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.save();
      ctx.lineWidth += 3;
      ctx.strokeStyle = '#7fb6dd';
      ctx.stroke();
      ctx.restore();
      ctx.stroke();
      return;
    case 'note':
      ctx.beginPath();
      ctx.ellipse(-r * 0.35, r * 0.6, r * 0.48, r * 0.36, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2.5, r * 0.2);
      ctx.beginPath();
      ctx.moveTo(r * 0.1, r * 0.55);
      ctx.lineTo(r * 0.1, -r * 0.95);
      ctx.quadraticCurveTo(r * 0.75, -r * 0.7, r * 0.65, -r * 0.05);
      ctx.stroke();
      return;
    case 'flower':
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd84d';
      break;
    case 'bolt':
      ctx.beginPath();
      for (const [x, y] of [[0.25, -1.2], [-0.6, 0.15], [-0.05, 0.15], [-0.3, 1.2], [0.65, -0.25], [0.08, -0.25]]) ctx.lineTo(x * r, y * r);
      ctx.closePath();
      break;
    case 'ring':
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.4 + f * 5), 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1, r * 0.5 * (1 - f)) + 3;
      ctx.stroke();
      ctx.lineWidth -= 3;
      ctx.strokeStyle = b.c;
      ctx.stroke();
      return;
    case 'paper':
      ctx.beginPath();
      ctx.rect(-r * 0.7, -r * 0.35, r * 1.4, r * 0.7);
      ctx.fill();
      return;
    case 'boom':
      star(ctx, r * (0.6 + 1.6 * Math.sqrt(f)), 9, 0.62);
      ctx.fill();
      ctx.stroke();
      star(ctx, r * (0.3 + 0.9 * Math.sqrt(f)), 9, 0.62);
      ctx.fillStyle = '#fff6d0';
      ctx.fill();
      return;
    case 'skull':
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-r * 0.45, r * 0.45, r * 0.9, r * 0.5, r * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-r * 0.34, -r * 0.1, r * 0.23, 0, Math.PI * 2);
      ctx.arc(r * 0.34, -r * 0.1, r * 0.23, 0, Math.PI * 2);
      ctx.fill();
      return;
    default:
      txt(ctx, b.k, 0, r * 0.6, Math.min(240, r * 1.9), b.c, 'center', INK, 'title', Math.max(3, r * 0.3));
      return;
  }
  ctx.fill();
  ctx.stroke();
}

// slash(대상): 적을 가르는 칼자국. a 는 베는 사람이 보는 쪽
type Cut = { x: number; y: number; a: number; r: number; t: number };
function drawCut(ctx: Ctx, c: Cut) {
  const f = c.t / 0.45;
  const grow = Math.min(1, c.t / 0.07);
  const len = (c.r * 2.4 + 70) * grow;
  const w = (c.r * 0.22 + 9) * (1 - f);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.a + 1.05);
  for (const [k, col] of [[1.9, INK], [1.45, '#ff3b5c'], [0.7, '#ffffff']] as const) {
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -w * k, len, 0);
    ctx.quadraticCurveTo(0, w * k, -len, 0);
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.restore();
}

export function createEffects() {
  let cuts: Cut[] = [];
  let bits: Bit[] = [];
  let last = 0;
  let heard = 0;
  function add(k: string, n: number, x: number, y: number, size: number) {
    const now = performance.now();
    const wide = Math.sqrt(size);
    const colors = (Object.hasOwn(COLORS, k) && COLORS[k]) || ['#ffffff', '#ffd84d', '#4dff9a', '#ff9db0', '#bde6ff'];
    for (let i = 0; i < n && bits.length < MAX; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3) - Math.PI / 2;
      const v = rand(120, 330) * wide;
      const b: Bit = { k, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, drag: 2.6, s: rand(11, 17) * size, rot: rand(-0.4, 0.4), vr: rand(-3, 3), c: pickOf(colors), t: 0, life: rand(0.8, 1.3) };
      const near = Math.min(1, n / 12); // 하나면 그 자리에서
      if (k === 'fire' || k === 'heart' || k === 'note' || k === 'smoke') {
        // 위로 피어오른다
        Object.assign(b, { x: x + rand(-46, 46) * wide * near, y: y + rand(-14, 24) * wide * near, vx: rand(-45, 45) * wide, vy: -rand(k === 'fire' ? 120 : 70, k === 'fire' ? 280 : 170) * wide, drag: 0.7, vr: k === 'smoke' ? rand(-1, 1) : 0, rot: rand(-0.25, 0.25), life: rand(0.8, 1.5) });
        if (k === 'smoke') b.s *= 1.7;
      } else if (k === 'snow') Object.assign(b, { x: x + rand(-160, 160) * wide * near, y: y - rand(60, 220) * wide * near, vx: rand(-25, 25), vy: rand(60, 130) * wide, drag: 0, life: rand(1.6, 2.4) });
      else if (k === 'bolt') Object.assign(b, { x: x + rand(-90, 90) * wide * near, y: y - 260 * wide, vx: 0, vy: 1700 * wide, drag: 0, vr: 0, rot: 0, s: b.s * 1.8, t: -rand(0, 0.35) * near, life: 0.42 });
      else if (k === 'ring') Object.assign(b, { vx: 0, vy: 0, vr: 0, s: 17 * size, t: -Math.min(i * 0.12, 2), life: 0.6 });
      else if (k === 'boom') Object.assign(b, { x: x + rand(-90, 90) * wide * near * (i ? 1 : 0), y: y + rand(-70, 70) * wide * near * (i ? 1 : 0), vx: 0, vy: 0, vr: 0, s: b.s * 2, t: -Math.min(i * 0.05, 0.8), life: 0.4 });
      else if (k === 'paper' || k === 'water' || k === 'flower') Object.assign(b, { vy: b.vy - 170 * wide, g: k === 'flower' ? 260 : 620, drag: 1, vr: k === 'water' ? 0 : rand(-9, 9), rot: 0, life: rand(1, 1.7) });
      bits.push(b);
    }
    if (now - heard > 110) {
      heard = now;
      const [s, pitch] = (Object.hasOwn(SOUND, k) && SOUND[k]) || ['pop', rand(0.9, 1.3)];
      sfx(s, pitch, 0.4);
    }
  }
  function cut(x: number, y: number, a: number, r: number) {
    if (cuts.length < 60) cuts.push({ x, y, a, r, t: 0 });
    add('spark', 8, x, y, 1.4);
    sfx('throw', 0.8, 0.9);
  }
  function draw(ctx: Ctx) {
    const now = performance.now();
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now;
    for (const c of cuts) {
      c.t += dt;
      if (c.t < 0.45) drawCut(ctx, c);
    }
    cuts = cuts.filter((c) => c.t < 0.45);
    if (!bits.length) return;
    for (const b of bits) {
      b.t += dt;
      if (b.t <= 0) continue;
      const f = Math.min(1, b.t / b.life);
      if (b.k === 'bolt' && b.t > 0.153) b.vy = 0; // 땅에 꽂힌다
      b.vy += b.g * dt;
      const k = Math.exp(-b.drag * dt);
      b.vx *= k;
      b.vy *= b.g ? 1 : k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      const pop = b.k === 'ring' || b.k === 'boom' ? 1 : Math.min(1, b.t * 9) * (b.k === 'smoke' ? 0.7 + f * 0.7 : 1);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, (1 - f) * 3) * (b.k === 'smoke' ? 0.75 : 1);
      shape(ctx, b, f);
      ctx.restore();
    }
    bits = bits.filter((b) => b.t < b.life);
  }
  return { add, cut, draw };
}
