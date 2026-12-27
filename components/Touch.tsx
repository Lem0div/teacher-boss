'use client';
// 휴대폰 조작: 왼쪽 조이스틱과 오른쪽 버튼. 누르면 키보드를 친 것과 똑같이 처리된다 (손가락으로 쓰는 기기에서만 보인다, globals.css 의 .touch)
import { useEffect, useRef, useState } from 'react';

const press = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
const MOVE = ['KeyW', 'KeyS', 'KeyA', 'KeyD'];
const R = 46; // 손잡이가 움직이는 거리

export const isTouch = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

export type TouchKey = { code: string; label: string; big?: boolean };
export default function Touch({ keys, letters, inside }: { keys: TouchKey[]; letters?: boolean; inside?: boolean }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const held = useRef<Set<string>>(new Set());
  const hold = (want: string[]) => {
    for (const c of MOVE) {
      const on = want.includes(c);
      if (on === held.current.has(c)) continue;
      if (on) held.current.add(c);
      else held.current.delete(c);
      press(c, on);
    }
  };
  useEffect(() => () => hold([]), []); // 사라질 때 손을 뗀 것으로
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = e.clientX - r.left - r.width / 2;
    let y = e.clientY - r.top - r.height / 2;
    const d = Math.hypot(x, y);
    if (d > R) [x, y] = [(x / d) * R, (y / d) * R];
    setKnob({ x, y });
    if (d < 12) return hold([]);
    // 8방향
    const [cx, cy] = [x / Math.hypot(x, y), y / Math.hypot(x, y)];
    hold([cy < -0.38 && 'KeyW', cy > 0.38 && 'KeyS', cx < -0.38 && 'KeyA', cx > 0.38 && 'KeyD'].filter((v): v is string => !!v));
  };
  const end = () => {
    setKnob({ x: 0, y: 0 });
    hold([]);
  };
  const tap = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      press(code, true);
    },
    onPointerUp: () => press(code, false),
    onPointerCancel: () => press(code, false),
  });
  if (letters)
    return (
      <div className="touch letters">
        {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((row) => (
          <div key={row}>
            {[...row].map((c) => (
              <button key={c} {...tap(`Key${c}`)}>
                {c}
              </button>
            ))}
          </div>
        ))}
      </div>
    );
  return (
    <div className={`touch${inside ? ' inside' : ''}`} onContextMenu={(e) => e.preventDefault()}>
      <div
        className="stick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <div className="btns">
        {keys.map((k) => (
          <button key={k.code} className={k.big ? 'big' : ''} {...tap(k.code)}>
            {k.label}
          </button>
        ))}
      </div>
    </div>
  );
}
