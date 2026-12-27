'use client';

import { useEffect, useRef, useState } from 'react';
import { initSound, justTyped, setSound, settings, sfx } from '@/lib/sound';

// 스피커 버튼: 누르면 배경음악·효과음 크기 조절, M 키는 음소거
export default function SoundControl() {
  const [open, setOpen] = useState(false);
  const [, redraw] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const change = (p: Parameters<typeof setSound>[0]) => {
    setSound(p);
    redraw((n) => n + 1);
  };

  useEffect(() => {
    initSound();
    redraw((n) => n + 1);
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLInputElement;
      if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || el?.tagName === 'TEXTAREA' || (el?.tagName === 'INPUT' && el.type !== 'range')) return;
      // 게임 쪽에서 글자로 썼는지 확인한 다음에
      setTimeout(() => {
        if (!justTyped()) change({ mute: !settings.mute });
      });
    };
    const click = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest?.('button, .job-card, .teacher-card')) sfx('click');
    };
    const out = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('click', click);
    window.addEventListener('pointerdown', out);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('click', click);
      window.removeEventListener('pointerdown', out);
    };
  }, []);

  const slider = (id: 'bgm' | 'sfx', label: string) => (
    <label>
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(settings[id] * 100)}
        onChange={(e) => change({ [id]: Number(e.target.value) / 100, mute: false })}
        onPointerUp={(e) => {
          e.currentTarget.blur(); // 방향키가 다시 캐릭터로 가게
          if (id === 'sfx') sfx('pop');
        }}
      />
      <b>{Math.round(settings[id] * 100)}</b>
    </label>
  );

  return (
    <div className="sound" ref={box}>
      <button
        className="btn"
        aria-label="소리 설정"
        aria-expanded={open}
        onClick={(e) => {
          e.currentTarget.blur(); // 스페이스(대시)로 다시 눌리지 않게
          setOpen(!open);
        }}
      >
        <svg width="20" height="18" viewBox="0 0 20 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 6.5h3.2L10 2.5v13l-4.8-4H2z" fill="currentColor" />
          {settings.mute ? <path d="M13.5 6.5l5 5m0-5l-5 5" /> : <path d="M13.3 6.2q2 2.8 0 5.6M16 3.8q3.6 5.2 0 10.4" />}
        </svg>
      </button>
      {open && (
        <div className="sound-pop card">
          {slider('bgm', '배경음악')}
          {slider('sfx', '효과음')}
          <button
            className="btn btn-block"
            onClick={(e) => {
              e.currentTarget.blur();
              change({ mute: !settings.mute });
            }}
          >
            {settings.mute ? '소리 켜기' : '소리 끄기'} (M)
          </button>
        </div>
      )}
    </div>
  );
}
