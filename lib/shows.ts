// 선생님 특별 능력(shows.js)을 그리는 곳. 바닥 그림(drawShow)과 맨 위 안내판·단어판(drawShowPanel)
import Movement from '../shared/movement';
import { INK, card, drawDrop, font, gauge, spiky, txt } from './art';

type Ctx = CanvasRenderingContext2D;
export type Show = {
  k: 'collect' | 'solve' | 'land' | 'gravity' | 'type';
  name: string;
  how: string;
  wait: number;
  left: number;
  time: number;
  got?: number;
  goal?: number;
  word?: string;
  items?: [number, number, string, number][];
  q?: string;
  cells?: string;
  pawn?: [number, number];
  floor?: number;
  obs?: [number, number, number, number, number][]; // x, y, r, vx, id
  words?: [string, string][];
  pos?: Record<string, number>;
};

// 화면 크기와 맵 크기
const W = 1060; // page.tsx 의 W 와 같은 값
const H = 600;
const MW = Movement.W;
const MH = Movement.H;
const RED = '#e8475f';
const GREEN = '#3dbf6e';
const CELL = 160;
const COLS = 10;
const LAND_Y = 240;

const circle = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
};

// 플라스크 (굴러오는 것)
function flask(ctx: Ctx, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  circle(ctx, 0, 0, r);
  ctx.fillStyle = '#e9fff1';
  ctx.fill();
  ctx.save();
  circle(ctx, 0, 0, r - 1);
  ctx.clip();
  ctx.fillStyle = '#a45bff';
  ctx.fillRect(-r, 1, r * 2, r);
  ctx.restore();
  circle(ctx, 0, 0, r);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-5, -r - 9, 10, 11);
  ctx.strokeRect(-5, -r - 9, 10, 11);
  circle(ctx, -4, 6, 2.4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  circle(ctx, 5, 9, 1.8);
  ctx.fill();
  ctx.restore();
}

export function drawShow(ctx: Ctx, s: Show, t: number, ahead: number) {
  if (s.k === 'collect') {
    for (const [x, y, ch, hit] of s.items || []) {
      const next = !hit && ch === s.word?.[s.got ?? 0];
      ctx.save();
      ctx.translate(x, y + (hit ? 0 : Math.sin(t * 3 + x) * 3));
      ctx.rotate(Math.sin(x) * 0.12);
      ctx.scale(1.9, 1.9);
      ctx.globalAlpha = hit ? 0.25 : 1;
      ctx.beginPath();
      ctx.roundRect(-21, -18, 46, 46, 6);
      ctx.fillStyle = 'rgba(43,34,51,0.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-23, -23, 46, 46, 6);
      ctx.fillStyle = next ? '#fff07a' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = hit ? GREEN : INK;
      ctx.stroke();
      // 원고지 칸 줄
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(232,71,95,0.4)';
      ctx.strokeRect(-18, -18, 36, 36);
      txt(ctx, ch, 0, 11, 31, INK, 'center');
      ctx.restore();
    }
  }

  if (s.k === 'land') {
    [...(s.cells || '')].forEach((c, i) => {
      const x = (i % COLS) * CELL;
      const y = LAND_Y + Math.floor(i / COLS) * CELL;
      if (c === '1') {
        ctx.fillStyle = 'rgba(61,191,110,0.4)';
        ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = c === '1' ? '#2f9a57' : 'rgba(150,100,50,0.45)';
      ctx.setLineDash(c === '1' ? [] : [6, 6]);
      ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
    });
    ctx.setLineDash([]);
    if (s.pawn) {
      const [x, y] = s.pawn;
      ctx.fillStyle = 'rgba(43,34,51,0.2)';
      ctx.beginPath();
      ctx.ellipse(x, y + 42, 45, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      drawDrop(ctx, 'globe', x, y, 43, t * 4);
      txt(ctx, '지우개!', x, y - 56, 30, RED, 'center', '#fff', 'title', 4);
    }
  }

  if (s.k === 'gravity') {
    const f = (s.floor ?? 940) + 10;
    ctx.fillStyle = '#e4f6ea';
    ctx.fillRect(0, 0, MW, f);
    // 실험실 타일 벽
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(61,191,110,0.22)';
    ctx.beginPath();
    for (let x = 0; x <= MW; x += 50) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, f);
    }
    for (let y = f % 50; y <= f; y += 50) {
      ctx.moveTo(0, y);
      ctx.lineTo(MW, y);
    }
    ctx.stroke();
    // 아래로 끌리는 화살표
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 6; i++) {
      const y = 400 + ((t * 150 + i * 71) % 440);
      txt(ctx, '↓', 133 + i * 267, y, 66, '#3dbf6e', 'center');
    }
    ctx.globalAlpha = 1;
    // 바닥
    ctx.fillStyle = '#c98d4f';
    ctx.fillRect(0, f, MW, MH - f);
    ctx.fillStyle = '#e0ab6c';
    ctx.fillRect(0, f, MW, 12);
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(0, f);
    ctx.lineTo(MW, f);
    ctx.stroke();
    for (const [x, y, r, vx] of s.obs || []) {
      const px = x + vx * ahead;
      flask(ctx, px, y, r, px / r);
    }
  }
}

// 수학: 숫자 풍선
export function drawNumber(ctx: Ctx, x: number, y: number, r: number, v: string, hp: number, t: number) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 3 + x * 0.02) * 3);
  spiky(ctx, 0, 0, r + 6, 12, '#ffffff', t * 0.4, 3);
  circle(ctx, 0, 0, r - 2);
  ctx.fillStyle = '#cfe3ff';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  txt(ctx, v, 0, r * 0.36, r, INK, 'center');
  if (hp < 1) gauge(ctx, -32, r + 12, 64, 10, hp, hp, '#4c9bff');
  ctx.restore();
}

export function drawShowPanel(ctx: Ctx, s: Show, players: { id: string; name: string; state: string }[], myId: string, t: number) {
  // 안내판
  let main = s.how;
  if (s.wait <= 0) {
    if (s.k === 'solve') main = s.q || '…';
    if (s.k === 'land') main = `우리 땅 ${s.got} / ${s.goal}칸`;
    if (s.k === 'gravity') main = `W로 점프!  맞은 횟수 ${s.got} (${s.goal}번까지)`;
  }
  const word = s.k === 'collect' ? [...(s.word || '')] : null;
  ctx.font = font(24, 'title');
  const tw = Math.max(280, (word ? word.length * 42 + 20 : ctx.measureText(main).width) + 110);
  card(ctx, W / 2 - tw / 2, 74, tw, 58, '#fff7d6', 14);
  if (word) {
    word.forEach((ch, i) => {
      const x = W / 2 - 24 - ((word.length - 1) * 42) / 2 + i * 42;
      const ok = i < (s.got ?? 0);
      ctx.beginPath();
      ctx.roundRect(x - 18, 80, 36, 36, 6);
      ctx.fillStyle = ok ? '#c9f2d6' : i === s.got ? '#fff07a' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = ok ? GREEN : INK;
      ctx.stroke();
      txt(ctx, ch, x, 107, 24, ok ? '#2f9a57' : INK, 'center');
    });
  } else txt(ctx, main, W / 2 - 24, 107, 24, INK, 'center');
  gauge(ctx, W / 2 - tw / 2 + 14, 119, tw - 28, 8, s.left / s.time, s.left / s.time, s.left < 4 ? RED : '#4c9bff');
  circle(ctx, W / 2 + tw / 2 - 28, 97, 16);
  ctx.fillStyle = s.left < 4 ? RED : INK;
  ctx.fill();
  txt(ctx, String(Math.ceil(s.left)), W / 2 + tw / 2 - 28, 104, 19, '#fff', 'center');

  // 영어: 단어판 (칠판)
  if (s.k === 'type' && s.words) {
    const mine = s.pos?.[myId] ?? 0;
    const bh = s.words.length * 62 + 34;
    const by = 225;
    card(ctx, W / 2 - 235, by, 470, bh, '#2f6b4f', 16, 4);
    let at = 0;
    s.words.forEach(([en, ko], wi) => {
      const y = by + 20 + wi * 62;
      [...en].forEach((ch, i) => {
        const k = at + i;
        const x = W / 2 - 212 + i * 46;
        const done = k < mine;
        const cur = k === mine && s.wait <= 0;
        ctx.beginPath();
        ctx.roundRect(x, y + (cur ? Math.sin(t * 8) * 2 : 0), 42, 46, 8);
        ctx.fillStyle = done ? '#c9f2d6' : cur ? '#ffd84d' : '#fffdf7';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        txt(ctx, ch, x + 21, y + 34, 30, done ? '#2f9a57' : INK, 'center');
      });
      txt(ctx, ko, W / 2 + 216, y + 32, 20, '#ffffff', 'right');
      at += en.length;
    });
    if (mine >= at) txt(ctx, 'Perfect!', W / 2, by + bh + 30, 28, GREEN, 'center', '#fff', 'title', 6);
    // 친구들 진행
    const others = players.filter((p) => p.id !== myId && p.state === 'alive' && s.pos?.[p.id] != null);
    others.forEach((p, i) => txt(ctx, `${p.name} ${Math.round(((s.pos?.[p.id] ?? 0) / at) * 100)}%`, W / 2 + 250, by + 24 + i * 22, 15, INK, 'left', '#fff', 'title', 4));
  }
}
