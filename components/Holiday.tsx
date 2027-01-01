'use client';
// 화면 맨 위의 기념일 카운트다운. 실제 한국 시간으로 간다. 기념일을 늘리려면 DAYS 에 한 줄 더 적는다
import { useEffect, useRef, useState } from 'react';
import { sfx } from '@/lib/sound';

const DAYS = [{ month: 1, day: 1, name: (y: number) => `${y} 신년`, title: 'HAPPY NEW YEAR', sub: (y: number) => `${y}년 새해 복 많이 받아!` }];
const BEFORE = 30; // 며칠 전부터 보일지
const PARTY = 15; // 불꽃놀이 (초)
const DAY = 86400000;
const KST = 9 * 3600000;
const COLORS = ['#ff6b9a', '#ffd84d', '#4c9bff', '#3dbf6e', '#9b6bff', '#ff9d3c'];

// 지금 보여 줄 기념일. left 가 0 이하면 그날이 온 것 (하루 동안)
function find(now: number) {
  const year = new Date(now + KST).getUTCFullYear();
  return DAYS.flatMap((d) => [year, year + 1].map((y) => ({ d, y, at: Date.UTC(y, d.month - 1, d.day) - KST })))
    .filter((q) => now < q.at + DAY && now > q.at - BEFORE * DAY)
    .sort((a, b) => a.at - b.at)[0];
}

function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext('2d');
    if (!cv || !g || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const [w, h] = [(cv.width = innerWidth), (cv.height = innerHeight)];
    let bits: { x: number; y: number; vx: number; vy: number; t: number; c: string; r: number }[] = [];
    let [last, next, id] = [performance.now(), 0, 0];
    const start = last;
    const draw = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (t > next && t - start < (PARTY - 2) * 1000) {
        next = t + 260 + Math.random() * 300;
        const [x, y, c] = [w * (0.1 + Math.random() * 0.8), h * (0.12 + Math.random() * 0.45), COLORS[Math.floor(Math.random() * COLORS.length)]];
        const v = 150 + Math.random() * 170;
        for (let i = 0; i < 44; i++) {
          const a = (i / 44) * Math.PI * 2;
          const k = v * (i % 2 ? 1 : 0.6);
          bits.push({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, t: 1.5, c: i % 2 ? c : '#ffd84d', r: 5 + Math.random() * 3 });
        }
      }
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#2b2233';
      g.lineWidth = 2;
      bits = bits.filter((b) => (b.t -= dt) > 0);
      for (const b of bits) {
        b.vx *= 1 - 1.4 * dt;
        b.vy = b.vy * (1 - 1.4 * dt) + 130 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        g.globalAlpha = Math.min(1, b.t * 1.6);
        g.fillStyle = b.c;
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, 7);
        g.fill();
        g.stroke();
      }
      id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} aria-hidden />;
}

export default function Holiday() {
  const [now, setNow] = useState(0); // 0 이면 아직 화면이 안 떴다
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      id = setTimeout(tick, 1005 - (t % 1000)); // 초가 바뀌는 순간에 맞춘다
    };
    tick();
    return () => clearTimeout(id);
  }, []);
  const q = now ? find(now) : undefined;
  const left = q ? Math.ceil((q.at - now) / 1000) : NaN;
  useEffect(() => {
    if (left > 0 && left <= 10) sfx('pop', left <= 3 ? 1.4 : 1);
    if (left === 0) sfx('jingle');
  }, [left]);
  if (!q) return null;
  const two = (n: number) => String(n).padStart(2, '0');
  const days = Math.floor(left / 86400);
  const clock = `${days ? `${days}일 ` : ''}${two(Math.floor(left / 3600) % 24)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`;
  return (
    <div className="holiday">
      <div className={`hol-pill${left <= 60 ? ' hot' : ''}`} role="timer">
        {left > 0 ? (
          <>
            {q.d.name(q.y)}까지 <b>{clock}</b>
          </>
        ) : (
          q.d.sub(q.y)
        )}
      </div>
      {left > 0 && left <= 10 && (
        <div className="hol-big" key={left}>
          {left}
        </div>
      )}
      {left <= 0 && left > -PARTY && (
        <>
          <Fireworks />
          <div className="hol-big word">
            {q.d.title}
            <small>{q.y}</small>
          </div>
        </>
      )}
    </div>
  );
}
