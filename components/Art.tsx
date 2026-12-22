'use client';

// art.ts 그림을 React에서 쓰는 작은 컴포넌트들
import { useEffect, useRef, useState } from 'react';
import { bossArt, iconArt, onTeacherImage, playerArt, type Art } from '@/lib/art';

function useArtCanvas(get: (t: number) => Art, scale: number, animate: boolean, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    let raf = 0;
    let last: HTMLCanvasElement | null = null;
    const draw = (t: number) => {
      const a = get(t);
      if (a.img !== last) {
        last = a.img;
        c.width = Math.ceil(a.w * scale * dpr);
        c.height = Math.ceil(a.h * scale * dpr);
        c.style.width = `${a.w * scale}px`;
        c.style.height = `${a.h * scale}px`;
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(a.img, 0, 0, c.width, c.height);
      }
      if (animate) raf = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export function PlayerSprite({ job, color, scale = 2, run = false }: { job: string; color: string; scale?: number; run?: boolean }) {
  const ref = useArtCanvas((t) => playerArt(job, color, run ? 1 + (Math.floor(t / 140) % 2) : 0, true), scale * 1.0, run, [job, color, scale, run]);
  return <canvas ref={ref} className={run ? 'bob' : undefined} style={{ display: 'block', animationDuration: '0.28s' }} />;
}

export function BossSprite({ id, color, scale = 1, mood = 0 }: { id: string; color: string; scale?: number; mood?: number }) {
  const [ver, setVer] = useState(0);
  useEffect(() => onTeacherImage(() => setVer((v) => v + 1)), []);
  const ref = useArtCanvas(() => bossArt(id, color, mood), scale, false, [id, color, scale, mood, ver]);
  return <canvas ref={ref} style={{ display: 'block' }} />;
}

export function Icon({ name, scale = 1 }: { name: string; scale?: number }) {
  const ref = useArtCanvas(() => iconArt(name), scale, false, [name, scale]);
  return <canvas ref={ref} style={{ display: 'block' }} />;
}

// 배경에 둥둥 떠다니는 낙서들 (연필, 별, 하트, 비행기...)
const DOODLES = ['pencil', 'star', 'heart', 'plane', 'book', 'postit', 'crown', 'timeStop', 'rapid', 'laser'];
export function DoodleBg({ count = 16 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      c.width = w * dpr;
      c.height = h * dpr;
    };
    resize();
    window.addEventListener('resize', resize);
    const items = Array.from({ length: count }, (_, i) => ({
      name: DOODLES[i % DOODLES.length],
      x: Math.random(),
      y: Math.random(),
      s: 1 + Math.random() * 0.9,
      v: 0.006 + Math.random() * 0.01,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.5,
      ph: Math.random() * 10,
    }));
    let raf = 0;
    let last = performance.now();
    const draw = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 0.28;
      for (const d of items) {
        if (!reduce) {
          d.y -= d.v * dt * 3;
          d.rot += d.vr * dt;
          if (d.y < -0.08) {
            d.y = 1.08;
            d.x = Math.random();
          }
        }
        const a = iconArt(d.name);
        const x = d.x * w + Math.sin(t / 1400 + d.ph) * 14;
        const y = d.y * h;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(d.rot);
        ctx.scale(d.s, d.s);
        ctx.drawImage(a.img, -a.w / 2, -a.h / 2, a.w, a.h);
        ctx.restore();
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [count]);
  return <canvas ref={ref} className="doodle-bg" />;
}
