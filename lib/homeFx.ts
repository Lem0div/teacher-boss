// 홈 교실에서 쓰는 스킬 이펙트. 보기만 좋고 피해는 없다 (전투 규칙은 game.js)
import { BASIC_ICON, INK, drawArt, skeletonArt, iconArt, slotIcon, wheel, wheelRot, ROLL_VIEW, spiky, txt } from './art';
import { fa, fy } from './meadow';
import Room from '@/shared/room';
import type { Job } from './types';

type Ctx = CanvasRenderingContext2D;
export type SkillKey = 'q' | 'e' | 'r';
export type Pos = { x: number; y: number };
type Shot = { x: number; y: number; vx: number; vy: number; icon: string; sc: number; life: number; bounce: boolean; color: string; home?: string };
type Aura = { id: string; type: string; key: SkillKey; ang: number; color: string; job: string; k: number; t: number; dur: number };
type Bit = { x: number; y: number; vx: number; vy: number; r: number; color: string; life: number; max: number };

// 홈에서는 가볍게 놀 수 있게 쿨타임이 짧다. 서버(server.js 의 HOME_CD)와 같은 값
export const HOME_CD: Record<SkillKey, number> = { q: 1500, e: 2500, r: 6000 };
const DUR: Record<string, number> = { laser: 0.4, beam: 2.2, whirl: 5, empower: 3.5, corpse: 1, giant: 5, roll: 1, sled: 1.6, barrier: 0.6, guard: 1.6, heal: 1.2, haste: 4, rapid: 3, timeStop: 1.6, convert: 0.8, fortress: 2.2, rally: 1.8 };
// 여기서 쓰는 좌표는 전부 교실 세계 좌표 (화면에 그릴 때 page.tsx 가 줄인다)
const { W, H, BOARD: TOP } = Room;

export const specOf = (job: Job, key: SkillKey) => (key === 'r' ? job.ult : job[key]);
export const homeIcon = (job: Job, key: SkillKey) => slotIcon(job.id, specOf(job, key));

export function createHomeFx() {
  let shots: Shot[] = [];
  let auras: Aura[] = [];
  let bits: Bit[] = [];
  let shake = 0;

  // 자리는 화면에 그리는 높이(fy)로 받는다
  const burst = (x: number, y: number, n: number, colors: string[], sp = 180) => {
    for (let i = 0; i < n && bits.length < 400; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = sp * (0.3 + Math.random() * 0.7);
      const life = 0.3 + Math.random() * 0.35;
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 3.5, color: colors[i % colors.length], life, max: life });
    }
  };
  const shoot = (at: Pos, ang: number, job: Job, sc: number, speed: number, more: Partial<Shot> = {}) =>
    shots.push({ x: at.x + Math.cos(ang) * 22, y: at.y + Math.sin(ang) * 22, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, icon: BASIC_ICON[job.id] || 'star', sc, life: 2.6, bounce: false, color: job.color, ...more });

  function cast(id: string, job: Job, key: SkillKey, ang: number, at: Pos) {
    const spec = specOf(job, key);
    const { type } = spec;
    const k = spec as { count?: number; spread?: number; speed?: number };
    burst(at.x + Math.cos(ang) * 16, fy(at.y) + Math.sin(ang) * 16, 12, [job.color, '#ffffff']);
    if (type === 'spread') {
      const n = k.count || 5;
      for (let i = 0; i < n; i++) shoot(at, ang + (i - (n - 1) / 2) * (k.spread || 0.15), job, 0.9, 560);
    } else if (type === 'breaker' || type === 'big') shoot(at, ang, job, 2.3, 430, { icon: homeIcon(job, key) });
    else {
      auras = auras.filter((a) => a.id !== id || a.type !== type);
      auras.push({ id, type: type || '', key, ang, color: job.color, job: job.id, k: Math.random() < 0.01 ? 4 : Math.floor(Math.random() * 4), t: 0, dur: DUR[type || ''] || 1 });
      if (type === 'robot' || type === 'titan') for (let i = 0; i < (type === 'titan' ? 1 : 3); i++) shoot(at, ang + (i - 1) * 0.5 * (type === 'titan' ? 0 : 1), job, type === 'titan' ? 2 : 1.2, 300, { icon: type, life: 3, bounce: true });
      if (type === 'convert') for (let i = 0; i < 14; i++) shoot(at, (i / 14) * Math.PI * 2, job, 0.9, 260, { icon: 'star', life: 3, home: 'board' });
      if (type === 'laser' || type === 'beam') shake = 5;
    }
  }

  function step(dt: number, posOf: (id: string) => Pos | undefined) {
    shake = Math.max(0, shake - dt * 14);
    for (const a of auras) a.t += dt;
    auras = auras.filter((a) => a.t < a.dur && posOf(a.id));
    shots = shots.filter((s) => {
      s.life -= dt;
      if (s.home && s.life < 2.5) {
        // 요약 정리: 게시판의 선생님 사진으로 날아간다
        const to = Math.atan2(171 - s.y, 1952 - s.x);
        s.vx += (Math.cos(to) * 620 - s.vx) * Math.min(1, dt * 5);
        s.vy += (Math.sin(to) * 620 - s.vy) * Math.min(1, dt * 5);
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const out = s.x < 8 || s.x > W - 8 || s.y > H - 8 || s.y < (s.home ? 105 : TOP);
      if (out && s.bounce) {
        if (s.x < 8 || s.x > W - 8) s.vx *= -1;
        else s.vy *= -1;
        s.x = Math.max(8, Math.min(W - 8, s.x));
        s.y = Math.max(TOP, Math.min(H - 8, s.y));
        burst(s.x, fy(s.y), 4, [s.color, '#ffffff'], 110);
        return s.life > 0;
      }
      if (out || s.life <= 0) {
        burst(s.x, fy(s.y), s.sc > 2 ? 26 : 7, [s.color, '#ffffff', '#ffd84d'], s.sc > 2 ? 300 : 150);
        if (s.sc > 2) shake = 6;
        return false;
      }
      return true;
    });
    for (const b of bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 1 - dt * 3;
      b.vy *= 1 - dt * 3;
      b.life -= dt;
    }
    bits = bits.filter((b) => b.life > 0);
  }

  const circle = (ctx: Ctx, x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  };
  const ray = (ctx: Ctx, p: Pos, turn: number, w: number, color: string, t: number) => {
    const ang = fa(turn);
    ctx.save();
    ctx.lineCap = 'round';
    for (const [lw, c] of [
      [w + 8, INK],
      [w + 2, color],
      [w * (0.4 + 0.1 * Math.sin(t * 40)), '#ffffff'],
    ] as const) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(ang) * 26, p.y + Math.sin(ang) * 26);
      ctx.lineTo(p.x + Math.cos(ang) * 1700, p.y + Math.sin(ang) * 1700);
      ctx.stroke();
    }
    ctx.restore();
  };
  const bubble = (ctx: Ctx, p: Pos, r: number, color: string, a: number) => {
    circle(ctx, p.x, p.y, r);
    ctx.globalAlpha = 0.22 * a;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const wave = (ctx: Ctx, p: Pos, r: number, color: string, a: number, w = 8) => {
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 30, r, r * 0.5, 0, 0, Math.PI * 2); // 땅에 누운 동그라미
    ctx.globalAlpha = a * 0.12;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  // under: 캐릭터보다 먼저 그리는 것
  function draw(ctx: Ctx, t: number, under: boolean, posOf: (id: string) => Pos | undefined, all: () => Pos[], angOf: (id: string) => number | null) {
    for (const a of auras) {
      const p = posOf(a.id);
      if (!p) continue;
      const f = a.t / a.dur;
      const fade = Math.min(1, (a.dur - a.t) * 4);
      if (under) {
        if (a.type === 'barrier') wave(ctx, p, 165 * Math.min(1, f * 2), '#b388ff', fade);
        if (a.type === 'timeStop') wave(ctx, p, 900 * f, '#4cc9f0', fade, 14);
        if (a.type === 'convert') wave(ctx, p, 420 * f, '#b388ff', fade);
        if (a.type === 'heal') wave(ctx, p, 90 * Math.min(1, f * 2), '#3dbf6e', fade);
        if (a.type === 'rally' || a.type === 'fortress') wave(ctx, p, 700 * f, a.color, fade, 10);
        if (a.type === 'haste' || a.type === 'rapid') {
          ctx.globalAlpha = fade;
          spiky(ctx, p.x, p.y, 34 + Math.sin(t * 20) * 3, 10, a.type === 'haste' ? '#ffd9f3' : '#ffd08a', t * 5);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      if (a.type === 'laser') ray(ctx, p, a.ang, 14 * fade, a.color, t);
      if (a.type === 'beam') ray(ctx, p, angOf(a.id) ?? a.ang, 26 * fade, a.color, t);
      if (a.type === 'guard') bubble(ctx, p, 38, '#7cff6b', fade);
      if (a.type === 'fortress') for (const q of all()) bubble(ctx, q, 36, '#ffd84d', fade);
      if (a.type === 'whirl')
        [44, 72, 100].forEach((r, k) => {
          for (let i = 0; i < 3 + k; i++) {
            const g = ((k % 2 ? -1 : 1) * t * 150) / r + (i / (3 + k)) * Math.PI * 2;
            drawArt(ctx, iconArt('ball'), p.x + Math.cos(g) * r, p.y + Math.sin(g) * r, 12, 12, { scale: 1.1 * fade, rot: g });
          }
        });
      if (a.type === 'roll') {
        // 홈에서는 그냥 굴려 보기만 (3승도 가끔 나온다)
        const v = ROLL_VIEW[a.k];
        wheel(ctx, p.x, p.y - 66, 26, wheelRot(a.k, f / 0.45), true);
        if (f > 0.45) txt(ctx, `${a.key === 'q' ? '능력' : '속도'} ${v.t}`, p.x, p.y - 100 - f * 14, v.mul ? 17 + a.k * 3 : 34, v.c === '#ffffff' ? INK : v.c, 'center', '#fff', 'title', 5);
      }
      if (a.type === 'sled') {
        const x = -80 + f * (W + 160);
        const y = p.y - 20 + Math.sin(t * 10) * 6;
        drawArt(ctx, iconArt('sled'), x, y, 12, 12, { scale: 3.4, rot: 0.15 });
        txt(ctx, '돌격!', x, y - 54, 26, '#e8475f', 'center', '#fff', 'title', 5);
      }
      if (a.type === 'empower' || a.type === 'corpse' || a.type === 'giant') {
        const n = a.type === 'giant' ? 6 : 8;
        for (let i = 0; i < n; i++) {
          const g = (i / n) * Math.PI * 2 + t * 0.9;
          const d = a.type === 'corpse' ? 40 + f * 260 : 58;
          drawArt(ctx, skeletonArt(Math.floor(t * 12 + i) % 8, false, a.type === 'empower'), p.x + Math.cos(g) * d, p.y + Math.sin(g) * d * 0.8, 20, 20, { scale: Math.min(1, a.t * 5) * fade });
        }
        if (a.type === 'giant') drawArt(ctx, skeletonArt(Math.floor(t * 9) % 8, true), p.x, p.y - 62, 20, 20, { scale: 2.6 * Math.min(1, a.t * 3) * fade });
      }
      if (a.type === 'heal' || a.type === 'rally')
        for (const q of a.type === 'heal' ? [p] : all())
          for (let i = 0; i < 3; i++) txt(ctx, a.type === 'heal' ? '+' : '♥', q.x + (i - 1) * 20, q.y - 14 - ((f * 60 + i * 16) % 56), 24, a.type === 'heal' ? '#3dbf6e' : '#ff5a8a', 'center', '#fff', 'title', 5);
    }
    if (under) return;
    for (const s of shots) drawArt(ctx, iconArt(s.icon), s.x, fy(s.y), 12, 12, { scale: s.sc, rot: s.sc > 2 || s.bounce ? t * 9 : fa(Math.atan2(s.vy, s.vx)) + Math.PI / 4 });
    for (const b of bits) {
      circle(ctx, b.x, b.y, b.r * (b.life / b.max));
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }

  return { cast, step, draw, burst, shake: () => shake, hasty: (id: string) => auras.some((a) => a.id === id && a.type === 'haste') };
}

// 아래쪽 스킬 칸
export function drawHomeSlot(ctx: Ctx, x: number, y: number, key: string, icon: string, label: string, left: number, max: number) {
  const S = 44;
  const ready = left <= 0;
  ctx.beginPath();
  ctx.roundRect(x, y, S, S, 10);
  ctx.fillStyle = ready ? '#ffffff' : '#ece5d6';
  ctx.fill();
  drawArt(ctx, iconArt(icon), x + S / 2, y + S / 2, 12, 12, { scale: 1.4, alpha: ready ? 1 : 0.5 });
  if (!ready) {
    ctx.fillStyle = 'rgba(43,34,51,0.4)';
    ctx.beginPath();
    ctx.roundRect(x, y + S * (1 - left / max), S, (S * left) / max, 6);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(x, y, S, S, 10);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const w = key.length * 8 + 12;
  ctx.beginPath();
  ctx.roundRect(x - 6, y - 9, w, 17, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();
  txt(ctx, key, x - 6 + w / 2, y + 4, 11, INK, 'center');
  txt(ctx, label, x + S / 2, y + S + 14, 12, INK, 'center', '#fff', 'title', 4);
}
