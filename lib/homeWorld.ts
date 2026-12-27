// 홈 교실의 놀이(미니게임, 보스, PVP 상태) 그리기. 규칙은 서버의 home.js
import { BASIC_ICON, BOSS_BOX, INK, bossArt, drawArt, drawDrop, iconArt, spiky, txt } from './art';
import { sfx } from './sound';

type Ctx = CanvasRenderingContext2D;
export type HomeState = {
  pvp: boolean;
  boss: { id: string; name: string; color: string; x: number; y: number; hp: number } | null;
  game: { k: string; name: string; ready: number; left: number; it: string; over: boolean; stars: [number, number, number, number][] } | null;
  shots: [number, number, number, number, number, number, string, string][];
  ev: (string | number)[][];
};
type Burst = (x: number, y: number, n: number, colors: string[], sp?: number) => void;
type Float = { x: number; y: number; text: string; color: string; size: number; t: number };
const RED = '#e8475f';

export function createHomeWorld() {
  let st: HomeState | null = null;
  let at = 0;
  let banner = { text: '', sub: '', color: '', t: 9 };
  let floats: Float[] = [];
  const boss = { x: 0, y: 0, init: false };

  function recv(s: HomeState, me: string, burst: Burst) {
    st = s;
    at = performance.now();
    if (!s.boss) boss.init = false;
    const float = (x: unknown, y: unknown, text: string, color: string, size = 20) => floats.length < 60 && floats.push({ x: Number(x), y: Number(y), text, color, size, t: 0 });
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
        float(x, y - 44, d ? `${d} → ${e[5]}` : String(e[5]), INK, 17);
        sfx('pop', 0.7);
      } else if (k === 'bhit') float(a, b, `-${c}`, '#ffb800', 18);
      else if (k === 'boom' || k === 'del' || k === 'win') {
        burst(Number(a), Number(b), 60, k === 'del' ? ['#4dff9a', '#1e2a26', '#2fbf71'] : ['#ff6b9a', '#ffd84d', '#4c9bff', '#3dbf6e'], 380);
        sfx(k === 'win' ? 'ult' : 'boom');
      } else if (k === 'star') {
        burst(x, y, 7, ['#ffd84d', '#ffffff'], 140);
        float(x, y - 14, `+${d}`, '#ffb800');
        if (a === me) sfx('good', 1.2, 0.5);
      } else if (k === 'tag') {
        burst(x, y, 20, [RED, '#ffffff'], 240);
        float(x, y - 50, a === me ? '내가 술래!' : '술래!', RED, 22);
        sfx('warn');
      }
    }
  }

  // 사람보다 먼저 그리는 것
  function under(ctx: Ctx, t: number, dt: number) {
    if (!st) return;
    if (st.pvp) {
      ctx.fillStyle = `rgba(232,71,95,${0.05 + 0.03 * Math.sin(t * 3)})`;
      ctx.fillRect(0, 128, 800, 472);
    }
    for (const [x, y, big, id] of st.game?.stars || []) drawArt(ctx, iconArt('star'), x, y + Math.sin(t * 4 + id) * 3, 12, 12, { scale: big ? 1.9 : 1.15, rot: Math.sin(t * 2 + id) * 0.25 });
    const b = st.boss;
    if (!b) return;
    if (!boss.init) Object.assign(boss, { x: b.x, y: b.y, init: true });
    const k = 1 - Math.exp(-dt * 14);
    boss.x += (b.x - boss.x) * k;
    boss.y += (b.y - boss.y) * k;
    ctx.beginPath();
    ctx.ellipse(boss.x, boss.y + 50, 44, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(43,34,51,0.2)';
    ctx.fill();
    drawArt(ctx, bossArt(b.id, b.color, st.pvp ? 1 : 0), boss.x, boss.y + Math.sin(t * 5) * 3, BOSS_BOX.cx, BOSS_BOX.cy, { scale: 1.05, rot: Math.sin(t * 5) * 0.03 });
    txt(ctx, b.name, boss.x, boss.y - 72, 17, b.color, 'center', '#fff', 'title', 5);
    if (st.pvp) bar(ctx, boss.x, boss.y - 66, 90, b.hp, RED);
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
    if (st.pvp && p.hp != null) bar(ctx, x, y + 30, 40, p.hp / 5, '#3dbf6e');
    if (p.pts) txt(ctx, st.pvp ? `${p.pts}킬` : `별 ${p.pts}`, x, y + 54, 14, '#e09a00', 'center', '#fff', 'title', 4);
    if (st.game?.it === p.id && !st.game.over) {
      spiky(ctx, x, y - 66, 17 + Math.sin(t * 9) * 2, 9, RED, t * 2);
      txt(ctx, '술래', x, y - 61, 14, '#fff', 'center', INK, 'title', 4);
    }
  }
  function over(ctx: Ctx, t: number, dt: number) {
    if (st) {
      const age = Math.min(0.1, (performance.now() - at) / 1000);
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
        } else drawArt(ctx, iconArt(BASIC_ICON[job] || 'star'), px, py, 12, 12, { scale: r / 8, rot: Math.atan2(vy, vx) + Math.PI / 4 });
      }
      const g = st.game;
      if (g && !g.over) {
        if (g.ready) txt(ctx, String(g.ready), 400, 420, 90, RED, 'center', '#fff', 'title', 12);
        else txt(ctx, `${g.name} · ${g.left}초`, 400, 158, 22, g.left < 6 ? RED : INK, 'center', '#fff', 'title', 6);
      } else if (st.pvp) txt(ctx, 'PVP 상태', 400, 158, 20, RED, 'center', '#fff', 'title', 6);
    }
    for (const f of floats) {
      f.t += dt;
      ctx.globalAlpha = Math.max(0, 1 - f.t);
      txt(ctx, f.text, f.x, f.y - f.t * 34, f.size, f.color, 'center', '#fff', 'title', 5);
    }
    ctx.globalAlpha = 1;
    floats = floats.filter((f) => f.t < 1);
    banner.t += dt;
    if (banner.t < 2.6) {
      ctx.globalAlpha = Math.min(1, (2.6 - banner.t) * 3);
      const pop = 1 + Math.max(0, 0.2 - banner.t) * 2;
      txt(ctx, banner.text, 400, 252, (banner.text.length > 12 ? 32 : 46) * pop, banner.color, 'center', INK, 'title', 10);
      if (banner.sub) txt(ctx, banner.sub, 400, 286, 19, INK, 'center', '#fff', 'title', 6);
      ctx.globalAlpha = 1;
    }
  }
  return { recv, under, person, over, state: () => st, reset: () => (st = null) };
}
