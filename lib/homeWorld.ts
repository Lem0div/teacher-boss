// 홈 교실의 놀이(미니게임, 보스, PVP 상태) 그리기. 규칙은 서버의 home.js
import { BASIC_ICON, BOSS_BOX, INK, bossArt, drawArt, drawDrop, iconArt, spiky, txt, tinted } from './art';
import { createEffects } from './effects';
import { type Tags, drawTag, drawBubble, drawLook, drawSummon, type Bubbles } from './looks';
import { sfx } from './sound';
import { GROUND, K, fa, far, fy } from './meadow';
import Room from '@/shared/room';

type Ctx = CanvasRenderingContext2D;
export type HomeState = {
  pvp: boolean;
  tags?: Tags; // 머리 위 글상자
  tints?: Record<string, string>; // 물든 색
  dark?: boolean;
  ice?: boolean;
  size?: boolean;
  ball?: [number, number, number, number, number]; // x, y, 왼쪽 팀 점수, 오른쪽 팀 점수, 빠르기
  boss: { id: string; name: string; color: string; x: number; y: number; hp: number; size?: number; look?: string } | null;
  units?: [number, number, number, number, string, number, number][]; // 소환한 것: id, x, y, 크기, 모습, 적인지, 체력(%)
  flip?: boolean;
  dance?: boolean;
  still?: boolean; // 시간 정지
  sun?: number; // 해돋이 미리 보기 (0~1)
  ny?: number; // 신년 행사 미리 보기 (정각에서 몇 초 지났나)
  speed?: number;
  game: { k: string; name: string; ready: number; left: number; it: string; over: boolean; stars: [number, number, number, number][]; red?: boolean; tiles?: string; who?: string[]; chairs?: [number, number, number][]; hot?: number } | null;
  shots: [number, number, number, number, number, number, string, string][];
  ev: (string | number)[][];
};
type Burst = (x: number, y: number, n: number, colors: string[], sp?: number) => void;
type Float = { x: number; y: number; text: string; color: string; size: number; t: number };
const RED = '#e8475f';
const { W, H, TOP, TILE, GOAL, FINISH, Z } = Room;
const COLS = Math.floor(W / TILE);
const TILE_COLORS = ['#ff6b9a', '#4c9bff', '#ffd84d', '#3dbf6e', '#9b6bff', '#ff9f1c', '#4cc9f0', '#c98d4f'];
export const tileColor = (i: number) => TILE_COLORS[i % TILE_COLORS.length];

// 서버의 자리를 앞에서 본 자리로 바꾼다 (사건마다 세로 위치가 몇 번째 칸인지)
const EV_Y: Record<string, number[]> = { hit: [3], ko: [3], star: [3], tag: [3], caught: [3], fx: [4], bhit: [2], boom: [2], del: [2], win: [2], kick: [2], cut: [2], cboom: [2], ray: [2], fw: [2], warp: [2, 4] };
const front = (s: HomeState): HomeState => ({
  ...s,
  boss: s.boss && { ...s.boss, y: fy(s.boss.y) },
  units: s.units?.map((u) => [u[0], u[1], fy(u[2]), u[3], u[4], u[5], u[6]]),
  ball: s.ball && [s.ball[0], fy(s.ball[1]), s.ball[2], s.ball[3], s.ball[4]],
  game: s.game && { ...s.game, stars: s.game.stars.map((q) => [q[0], fy(q[1]), q[2], q[3]]), chairs: s.game.chairs?.map((q) => [q[0], fy(q[1]), q[2]]) },
  shots: s.shots.map((q) => [q[0], fy(q[1]), q[2], q[3] * K, q[4], q[5], q[6], q[7]]),
  ev: s.ev.map((e) => {
    const ys = EV_Y[String(e[0])];
    if (!ys) return e;
    const q = [...e];
    for (const i of ys) q[i] = fy(Number(q[i]));
    if (e[0] === 'cut' || e[0] === 'ray') q[3] = fa(Number(q[3]));
    return q;
  }),
});

export function createHomeWorld() {
  let st: HomeState | null = null;
  let at = 0;
  let banner = { text: '', sub: '', color: '', t: 9 };
  let floats: Float[] = [];
  const boss = { x: 0, y: 0, init: false };
  const ball = { x: 0, y: 0, rot: 0, init: false };
  const effects = createEffects(); // 코드 창의 effect
  const bubbles: Bubbles = new Map();
  const units = new Map<number, { x: number; y: number }>();
  let rays: { x: number; y: number; a: number; w: number; t: number }[] = [];
  let rings: { x: number; y: number; r: number; color: string; t: number }[] = [];
  let night: HTMLCanvasElement | null = null;

  function recv(raw: HomeState, me: string, burst: Burst, posOf: (id: string) => { x: number; y: number } | undefined, out: (text: string, bad: boolean) => void, driving: () => void) {
    const s = front(raw);
    st = s;
    at = performance.now();
    if (!s.boss) boss.init = false;
    if (!s.ball) ball.init = false;
    const float = (x: unknown, y: unknown, text: string, color: string, size = 28) => floats.length < 60 && floats.push({ x: Number(x), y: Number(y), text, color, size, t: 0 });
    for (const e of s.ev) {
      const [k, a, b, c, d] = e;
      const [x, y] = [Number(b), Number(c)];
      if (k === 'say') {
        banner = { text: String(a), sub: String(b), color: String(c), t: 0 };
        sfx('bell');
      } else if (k === 'no') {
        if (a === me) banner = { text: String(b), sub: '', color: '#ffd84d', t: 0.6 };
      } else if (k === 'hit') {
        burst(x, y, 6, [RED, '#ffffff'], 150);
        float(x, y - 30, `-${d}`, RED);
        if (a === me) sfx('hit');
      } else if (k === 'ko') {
        burst(x, y, 26, [RED, '#ffd84d', '#ffffff'], 260);
        float(x, y - 44, d ? `${d} → ${e[5]}` : String(e[5]), INK, 25);
        sfx('pop', 0.7);
      } else if (k === 'bhit') float(a, b, `-${c}`, '#ffb800', 26);
      else if (k === 'boom' || k === 'del' || k === 'win') {
        burst(Number(a), Number(b), 60, k === 'del' ? ['#4dff9a', '#1e2a26', '#2fbf71'] : ['#ff6b9a', '#ffd84d', '#4c9bff', '#3dbf6e'], 380);
        sfx(k === 'win' ? 'ult' : 'boom');
      } else if (k === 'star') {
        burst(x, y, 7, ['#ffd84d', '#ffffff'], 140);
        if (d) float(x, y - 14, `+${d}`, '#ffb800');
        if (a === me) sfx('good', 1.2, 0.5);
      } else if (k === 'tag') {
        burst(x, y, 20, [RED, '#ffffff'], 240);
        float(x, y - 50, d ? (a === me ? '내가 폭탄!' : '폭탄!') : a === me ? '내가 술래!' : '술래!', RED, 32);
        sfx('warn');
      } else if (k === 'light') {
        const chair = s.game?.k === 'chairs';
        if (a) banner = { text: chair ? '앉아!' : '멈춰!', sub: '', color: RED, t: 1.4 };
        else if (!chair) banner = { text: '무궁화 꽃이...', sub: '', color: '#3dbf6e', t: 1.4 };
        sfx(a ? 'warn' : 'bell');
      } else if (k === 'caught') {
        burst(x, y, 24, [RED, '#ffffff'], 260);
        float(x, y - 44, a === me ? '걸렸다!' : '들켰다!', RED, 30);
        if (a === me) sfx('hit');
      } else if (k === 'kick') {
        burst(Number(a), Number(b), 6, ['#ffffff', '#e8dcc4'], 160);
        sfx('pop', 1.4, 0.5);
      } else if (k === 'cout') {
        if (a === me) out(String(b), !!c);
      } else if (k === 'bub') {
        bubbles.set(String(a), { text: String(b), at: performance.now() });
        sfx('pop', 1.3, 0.6);
      } else if (k === 'drv') {
        sfx('ult');
        if (a === me) driving();
      } else if (k === 'cast') {
        const p = posOf(String(a));
        if (p) {
          float(p.x, p.y - 70, `${b}!`, '#2fbf71', 30);
          rings.push({ x: p.x, y: p.y, r: 60, color: '#4dff9a', t: 0 });
        }
        sfx('skill', 1.2, a === me ? 1 : 0.4);
      } else if (k === 'cut') effects.cut(Number(a), Number(b), Number(c), Number(d));
      else if (k === 'fx') effects.add(String(a), Number(b), Number(c), Number(d), Number(e[5]));
      else if (k === 'cboom') {
        const color = d ? '#3dbf6e' : '#ff9f1c';
        if (rings.length < 60) rings.push({ x: Number(a), y: Number(b), r: Number(c), color, t: 0 });
        burst(Number(a), Number(b), 14, [color, '#ffd84d', '#ffffff'], 300);
        sfx(d ? 'pop' : 'boom', 1.1, 0.45);
      } else if (k === 'ray') {
        if (rays.length < 60) rays.push({ x: Number(a), y: Number(b), a: Number(c), w: Number(d), t: 0 });
        sfx('laser', 1.2, 0.3);
      } else if (k === 'warp') {
        for (const [x1, y1] of [[Number(a), Number(b)], [Number(c), Number(d)]]) burst(x1, y1, 24, ['#b388ff', '#4dff9a', '#ffffff'], 300);
        sfx('dash', 0.7);
      } else if (k === 'rew') {
        banner = { text: '되감기!', sub: '', color: '#4cc9f0', t: 1.4 };
        sfx('ult', 0.6);
      } else if (k === 'fw') {
        const c2 = TILE_COLORS[Math.floor(Math.random() * 6)];
        burst(Number(a), Number(b), 34, [c2, '#ffffff', '#ffd84d'], 420);
        sfx('pop', 0.6 + Math.random() * 0.8, 0.5);
      }
    }
  }

  // 사람보다 먼저 그리는 것
  function under(ctx: Ctx, t: number, dt: number) {
    if (!st) return;
    if (st.pvp) {
      ctx.fillStyle = `rgba(232,71,95,${0.05 + 0.03 * Math.sin(t * 3)})`;
      ctx.fillRect(0, GROUND, W, H - GROUND);
    }
    if (st.ice) {
      ctx.fillStyle = 'rgba(120,205,255,0.28)';
      ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const x = (i * 211) % (W - 80);
        const y = GROUND + 40 + ((i * 137) % (H - GROUND - 80));
        ctx.moveTo(x, y + 26);
        ctx.lineTo(x + 46, y);
      }
      ctx.stroke();
    }
    const g = st.game;
    if (g?.tiles)
      for (let i = 0; i < g.tiles.length; i++) {
        const c = g.tiles.charCodeAt(i) - 97;
        if (c < 0) continue;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = tileColor(c);
        ctx.fillRect((i % COLS) * TILE + 2, fy(TOP + Math.floor(i / COLS) * TILE) + 30, TILE - 4, TILE * K - 2);
        ctx.globalAlpha = 1;
      }
    if (g?.k === 'light') {
      if (g.red) {
        ctx.fillStyle = 'rgba(232,71,95,0.16)';
        ctx.fillRect(0, GROUND, W, H - GROUND);
      }
      for (let y = GROUND + 10, i = 0; y < H; y += 24, i++)
        for (let q = 0; q < 2; q++) {
          ctx.fillStyle = (i + q) % 2 ? INK : '#ffffff';
          ctx.fillRect(FINISH + q * 24, y, 24, 24);
        }
      drawArt(ctx, bossArt('korean', '#ff6b8a', g.red ? 1 : 0), FINISH + 100, fy(700), BOSS_BOX.cx, BOSS_BOX.cy, { scale: g.red ? 1.5 : 1.3, rot: g.red ? 0 : Math.sin(t * 4) * 0.1 });
    }
    for (const [x, y, by] of g?.chairs || []) {
      ctx.globalAlpha = by ? 0.45 : 1;
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#c98d4f';
      for (const [a, b2, c, d] of [[-20, 12, 7, 26], [13, 12, 7, 26], [-22, -40, 44, 30], [-26, -4, 52, 18]]) {
        ctx.beginPath();
        ctx.roundRect(x + a, y + b2, c, d, 4);
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (st.ball) goals(ctx);
    for (const [x, y, big, id] of st.game?.stars || []) drawArt(ctx, iconArt('star'), x, y + Math.sin(t * 4 + id) * 3, 12, 12, { scale: big ? 2.6 : 1.7, rot: Math.sin(t * 2 + id) * 0.25 });
  }
  // 사람과 앞뒤 순서를 맞춰서 그릴 것: 소환한 것과 선생님
  function things(t: number, dt: number) {
    const out: { y: number; draw: (ctx: Ctx) => void }[] = [];
    if (!st) return out;
    const s = st;
    const seen = new Set<number>();
    const ku = 1 - Math.exp(-dt * 16);
    for (const [id, x, y, r, look, foe, hp] of s.units || []) {
      seen.add(id);
      const u = units.get(id) || { x, y };
      units.set(id, u);
      if (Math.hypot(x - u.x, y - u.y) > 260) Object.assign(u, { x, y });
      u.x += (x - u.x) * ku;
      u.y += (y - u.y) * ku;
      out.push({
        y: u.y,
        draw: (ctx) => {
          tinted(s.tints?.[`u:${id}`], () => drawSummon(ctx, look, u.x, u.y, r * 1.3 * far(u.y), s.still ? id : t, id, foe && s.pvp ? hp / 100 : 1, !foe));
          if (s.dance) txt(ctx, '♪', u.x + 26, u.y - 40 - Math.abs(Math.sin(t * 6 + id)) * 14, 30, '#ff6b9a', 'center', '#fff', 'title', 6);
        },
      });
    }
    for (const id of units.keys()) if (!seen.has(id)) units.delete(id);
    const b = s.boss;
    if (!b) return out;
    if (!boss.init) Object.assign(boss, { x: b.x, y: b.y, init: true });
    const k = 1 - Math.exp(-dt * 14);
    boss.x += (b.x - boss.x) * k;
    boss.y += (b.y - boss.y) * k;
    const z = (b.size || 1) * far(boss.y);
    out.push({
      y: boss.y + 40 * z,
      draw: (ctx) => {
        ctx.beginPath();
        ctx.ellipse(boss.x, boss.y + 70 * z, 62 * z, 16 * z, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(43,34,51,0.25)';
        ctx.fill();
        const sway = Math.sin(t * (s.dance ? 9 : 5)) * (s.dance ? 0.35 : 0.03);
        tinted(s.tints?.b, () => {
          if (b.look) drawLook(ctx, b.look, boss.x, boss.y, 60 * z, t, sway);
          else drawArt(ctx, bossArt(b.id, b.color, s.pvp ? 1 : 0), boss.x, boss.y + Math.sin(t * 5) * 4, BOSS_BOX.cx, BOSS_BOX.cy, { scale: 1.5 * z, rot: sway });
        });
        txt(ctx, b.name, boss.x, boss.y - 104 * z, 25, b.color, 'center', '#fff', 'title', 7);
        if (s.pvp) bar(ctx, boss.x, boss.y - 104 * z + 10, 130, b.hp, RED);
      },
    });
    return out;
  }
  function goals(ctx: Ctx) {
    for (const [x, color] of [[0, '#4c9bff'], [W - 26, RED]] as const) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      const y = fy(GOAL.y - GOAL.h / 2) - 60; // 골대는 서 있으니까 위로 더 높게
      const h = GOAL.h * K + 90;
      ctx.fillRect(x, y, 26, h);
      ctx.lineWidth = 7;
      ctx.strokeStyle = color;
      ctx.strokeRect(x, y, 26, h);
    }
  }
  function drawBall(ctx: Ctx, dt: number) {
    const b = st?.ball;
    if (!b) return;
    if (!ball.init || Math.hypot(b[0] - ball.x, b[1] - ball.y) > 300) Object.assign(ball, { x: b[0], y: b[1], init: true });
    const k = 1 - Math.exp(-dt * 22);
    ball.x += (b[0] - ball.x) * k;
    ball.y += (b[1] - ball.y) * k;
    ball.rot += (b[4] / 26) * dt * (b[0] < ball.x ? -1 : 1);
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 24, 24, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(43,34,51,0.2)';
    ctx.fill();
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.rot);
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = INK;
    for (let i = 0; i < 6; i++) {
      const a = (i / 5) * Math.PI * 2;
      const d = i === 5 ? 0 : 19;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, i === 5 ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const bar = (ctx: Ctx, x: number, y: number, w: number, f: number, color: string) => {
    ctx.fillStyle = INK;
    ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, 10);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - w / 2, y, w, 6);
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), 6);
  };
  // 사람 한 명에 덧붙이는 것
  function person(ctx: Ctx, p: { id: string; hp?: number; pts?: number }, x: number, y: number, t: number) {
    if (!st) return;
    if (st.pvp && p.hp != null) bar(ctx, x, y + 34, 56, p.hp, '#3dbf6e');
    if (p.pts) txt(ctx, st.pvp ? `${p.pts}킬` : st.game?.k === 'paint' ? `${p.pts}칸` : `별 ${p.pts}`, x, y + 64, 21, '#e09a00', 'center', '#fff', 'title', 6);
    if (st.game?.it === p.id && !st.game.over) {
      const bomb = st.game.k === 'bomb';
      const fast = bomb ? 26 - (st.game.hot || 0) * 6 : 9; // 터질 때가 가까우면 빨리 뛴다
      spiky(ctx, x, y - 92, 27 + Math.sin(t * fast) * (bomb ? 5 : 2), 9, bomb && Math.sin(t * fast) > 0 ? '#ff9f1c' : RED, t * 2);
      txt(ctx, bomb ? '폭탄' : '술래', x, y - 85, 20, '#fff', 'center', INK, 'title', 6);
    }
    const n = st.game?.who?.indexOf(p.id) ?? -1;
    if (st.game?.k === 'paint' && n >= 0) {
      ctx.beginPath();
      ctx.arc(x, y - 78, 9, 0, Math.PI * 2);
      ctx.fillStyle = tileColor(n);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }
  // 여기까지는 세계 좌표, hud 와 dark 는 화면 좌표
  function over(ctx: Ctx, t: number, dt: number, posOf: (id: string) => { x: number; y: number } | undefined) {
    if (st) {
      drawBall(ctx, dt);
      const age = st.still ? 0 : Math.min(0.1, (performance.now() - at) / 1000) * (st.speed || 1);
      for (const [x, y, vx, vy, r, who, job] of st.shots) {
        const px = x + vx * age;
        const py = y + vy * age;
        if (who === 2) drawDrop(ctx, 'chalk', px, py, r * 1.2, Math.PI / 2 + t * 4);
        else if (who === 1) {
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fillStyle = '#ff4d6a';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = INK;
          ctx.stroke();
        } else drawArt(ctx, iconArt(BASIC_ICON[job] || 'star'), px, py, 12, 12, { scale: r / 6.5, rot: Math.atan2(vy, vx) + Math.PI / 4 });
      }
    }
    for (const r of rays) {
      r.t += dt;
      const f = Math.max(0, 1 - r.t / 0.25);
      for (const [w, color] of [[r.w * 2, '#4dff9a'], [r.w, '#ffffff']] as const) {
        ctx.globalAlpha = f;
        ctx.lineWidth = w * f + 1;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(r.x + Math.cos(r.a) * 24, r.y + Math.sin(r.a) * 24);
        ctx.lineTo(r.x + Math.cos(r.a) * 1800, r.y + Math.sin(r.a) * 1800);
        ctx.stroke();
      }
    }
    rays = rays.filter((r) => r.t < 0.25);
    for (const r of rings) {
      r.t += dt;
      const f = Math.min(1, r.t / 0.4);
      ctx.globalAlpha = (1 - f) * 0.45;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * (0.4 + 0.6 * f), 0, Math.PI * 2);
      ctx.fillStyle = r.color;
      ctx.fill();
      ctx.globalAlpha = 1 - f;
      ctx.lineWidth = 6;
      ctx.strokeStyle = r.color;
      ctx.stroke();
    }
    rings = rings.filter((r) => r.t < 0.4);
    ctx.globalAlpha = 1;
    effects.draw(ctx);
    for (const key of new Set([...Object.keys(st?.tags || {}), ...bubbles.keys()])) {
      const [kind, id] = [key[0], key.slice(2)];
      const at2 = kind === 'b' ? (st?.boss ? { x: boss.x, y: boss.y - 120 * (st.boss.size || 1) } : undefined) : kind === 'u' ? units.get(Number(id)) : posOf(id);
      const y2 = at2 ? at2.y - (kind === 'b' ? 0 : 74) : 0;
      if (at2) drawBubble(bubbles, ctx, key, at2.x, y2 - drawTag(st?.tags, ctx, key, at2.x, y2));
      else if (bubbles.has(key) && performance.now() - bubbles.get(key)!.at > 3200) bubbles.delete(key);
    }
    for (const f of floats) {
      f.t += dt;
      ctx.globalAlpha = Math.max(0, 1 - f.t);
      txt(ctx, f.text, f.x, f.y - f.t * 50, f.size, f.color, 'center', '#fff', 'title', 7);
    }
    ctx.globalAlpha = 1;
    floats = floats.filter((f) => f.t < 1);
  }
  // 불 끄기: 사람 둘레만 밝다
  function dark(ctx: Ctx, people: { x: number; y: number }[], cam: number) {
    if (!st?.dark) return;
    if (!night) {
      night = document.createElement('canvas');
      night.width = 800;
      night.height = 600;
    }
    const c = night.getContext('2d');
    if (!c) return;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, 800, 600);
    c.fillStyle = 'rgba(18,14,34,0.95)';
    c.fillRect(0, 0, 800, 600);
    c.globalCompositeOperation = 'destination-out';
    const hole = (x: number, y: number, r: number) => {
      const g = c.createRadialGradient(x, y, r * 0.3, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const p of people) hole((p.x - cam) * Z, p.y * Z, 95);
    for (const s of st.shots.slice(0, 60)) hole((s[0] - cam) * Z, s[1] * Z, 26);
    if (st.ball) hole((ball.x - cam) * Z, ball.y * Z, 40);
    ctx.drawImage(night, 0, 0);
  }
  function hud(ctx: Ctx, dt: number) {
    if (st) {
      const g = st.game;
      if (g && !g.over) {
        if (g.ready) txt(ctx, String(g.ready), 400, 420, 90, RED, 'center', '#fff', 'title', 12);
        else txt(ctx, `${g.name} · ${g.left}${g.k === 'bomb' || g.k === 'chairs' ? '명 남음' : '초'}`, 400, 158, 22, g.left < 6 && g.k !== 'bomb' && g.k !== 'chairs' ? RED : INK, 'center', '#fff', 'title', 6);
      } else if (st.ball) {
        txt(ctx, `${st.ball[2]} : ${st.ball[3]}`, 400, 160, 28, INK, 'center', '#fff', 'title', 7);
        if (st.pvp) txt(ctx, 'PVP 상태', 510, 158, 18, RED, 'center', '#fff', 'title', 6);
      } else if (st.pvp) txt(ctx, 'PVP 상태', 400, 158, 20, RED, 'center', '#fff', 'title', 6);
    }
    banner.t += dt;
    if (banner.t < 2.6) {
      ctx.globalAlpha = Math.min(1, (2.6 - banner.t) * 3);
      const pop = 1 + Math.max(0, 0.2 - banner.t) * 2;
      txt(ctx, banner.text, 400, 252, (banner.text.length > 12 ? 32 : 46) * pop, banner.color, 'center', INK, 'title', 10);
      if (banner.sub) txt(ctx, banner.sub, 400, 286, 19, INK, 'center', '#fff', 'title', 6);
      ctx.globalAlpha = 1;
    }
  }
  const note = (x: number, y: number, text: string, bad: boolean) => void (floats.length < 60 && floats.push({ x, y, text: text.slice(0, 40), color: bad ? RED : INK, size: 22, t: 0 }));
  return { note, recv, under, things, person, over, dark, hud, state: () => st, reset: () => (st = null) };
}
