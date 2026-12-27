// 코드 창으로 부르거나 바꾼 모습. 전투 화면과 교실이 같이 쓴다
import { BOSS_BOX, INK, PLAYER_BOX, bossArt, drawArt, drawMinion, font, playerArt, robotArt, skeletonArt, txt } from './art';

type Ctx = CanvasRenderingContext2D;
const PS = 0.95; // 플레이어 그림 배율

// 직접 만든 스킬: 키, 이름, 남은 쿨타임(ms), 쿨타임(ms)
export type Bind = [string, string, number, number];
// 휴대폰 버튼. list 는 "F:불꽃,G:점프" 모양
export const bindText = (b?: Bind[]) => (b || []).map((q) => `${q[0]}:${q[1]}`).join(',');
export const bindKeys = (list: string) => (list ? list.split(',') : []).filter((q) => !/^[QE]:/.test(q)).map((q) => ({ code: (/^\d/.test(q) ? 'Digit' : 'Key') + q[0], label: q.slice(2, 6) }));
export const keyChar = (code: string) => /^(?:Key|Digit|Numpad)([A-Z0-9])$/.exec(code)?.[1] || '';

export const drawSummon = (ctx: Ctx, look: string, x: number, y: number, r: number, t: number, id: number, hpf: number, ally: boolean, big = 1) => {
  const [kind, name, color] = look.split(':');
  const col = ally ? '#3dbf6e' : '#ff4d6a';
  const bob = Math.sin(t * 5 + id) * 2.5;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 1.05, r * 1.15 * big, r * 0.42 * big, 0, 0, Math.PI * 2);
  ctx.fillStyle = col + '38';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = col;
  ctx.stroke();
  if (kind === 't') drawArt(ctx, bossArt(name, color, ally ? 0 : 1), x, y + bob, BOSS_BOX.cx, BOSS_BOX.cy, { scale: (r / 40) * big, rot: Math.sin(t * 3 + id) * 0.05 });
  else if (kind === 'p') drawArt(ctx, playerArt(name, color, Math.floor(t * 4 + id) % 2, true), x, y + bob, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: (r / 18) * PS * big });
  else if (name === 'robot' || name === 'titan') drawArt(ctx, robotArt(Math.floor(t * 11 + id) % 8), x, y, 26, 28, { scale: (r / 18) * 0.95 * big });
  else if (name === 'skel' || name === 'skelking') drawArt(ctx, skeletonArt(Math.floor(t * 11 + id) % 8, name === 'skelking', false), x, y, 20, 20, { scale: (r / 18) * 0.95 * big });
  else drawMinion(ctx, name, x, y + bob, r * big, t, id, 1);
  if (hpf < 1) {
    ctx.fillStyle = INK;
    ctx.fillRect(x - r - 1, y - r - 15, r * 2 + 2, 7);
    ctx.fillStyle = col;
    ctx.fillRect(x - r, y - r - 14, r * 2 * Math.max(0, hpf), 5);
  }
};
// 코드로 바꾼 모습 그대로 그리기 (땅의 고리와 체력은 빼고)
export const drawLook = (ctx: Ctx, look: string, x: number, y: number, r: number, t: number, rot: number) => {
  const [kind, name, color] = look.split(':');
  if (kind === 't') drawArt(ctx, bossArt(name, color, 0), x, y, BOSS_BOX.cx, BOSS_BOX.cy, { scale: r / 40, rot, shadow: true });
  else if (kind === 'p') drawArt(ctx, playerArt(name, color, Math.floor(t * 6) % 2, true), x, y, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: (r / 18) * PS, rot, shadow: true });
  else if (name === 'robot' || name === 'titan') drawArt(ctx, robotArt(Math.floor(t * 11) % 8), x, y, 26, 28, { scale: (r / 18) * 0.95, rot });
  else if (name === 'skel' || name === 'skelking') drawArt(ctx, skeletonArt(Math.floor(t * 11) % 8, name === 'skelking', false), x, y, 20, 20, { scale: (r / 18) * 0.95, rot });
  else drawMinion(ctx, name, x, y, r, t, 1, 1);
};

// say() 로 띄운 말풍선
// 머리 위 글상자 [글, 색, 크기]. y 는 아래쪽 끝. 그린 높이를 돌려준다. \n 이라고 쓰면 줄이 바뀐다
export type Tags = Record<string, [string, string, number]>;
export const drawTag = (tags: Tags | undefined, ctx: Ctx, key: string, x: number, y: number) => {
  const t = tags?.[key];
  if (!t) return 0;
  const lines = t[0].split('\\n').slice(0, 4);
  const size = 22 * t[2];
  ctx.save();
  ctx.font = font(size, 'title');
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 20 * t[2];
  const h = lines.length * size * 1.25 + 10 * t[2];
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h, w, h, 8 * t[2]);
  ctx.fillStyle = 'rgba(255,253,247,0.95)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
  lines.forEach((l, i) => txt(ctx, l, x, y - h + 5 * t[2] + size * (0.98 + i * 1.25), size, t[1], 'center', undefined, 'title'));
  return h + 4;
};
export type Bubbles = Map<string, { text: string; at: number }>;
export const drawBubble = (bubbles: Bubbles, ctx: Ctx, key: string, x: number, y: number) => {
  const b = bubbles.get(key);
  if (!b) return;
  const age = (performance.now() - b.at) / 1000;
  if (age > 3.2) return void bubbles.delete(key);
  const pop = Math.min(1, age * 7) * Math.min(1, (3.2 - age) * 5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pop, pop);
  const w = Math.max(50, b.text.length * 20 + 26);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -40, w, 36, 14);
  ctx.moveTo(-8, -5);
  ctx.lineTo(0, 9);
  ctx.lineTo(9, -5);
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  txt(ctx, b.text, 0, -15, 20, INK, 'center', '', 'title');
  ctx.restore();
};
