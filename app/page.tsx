'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';

type Teacher = { id: string; name: string; subject: string; color: string; hp: number; desc: string };
type LobbyPlayer = { id: string; name: string; x: number; y: number; color: string };
type PartyInfo = { id: string; teacherName: string; color: string; count: number; status: string };

const W = 800;
const H = 600;

// ---------- 튜토리얼 ----------
function Key({ label, on, wide }: { label: string; on?: boolean; wide?: boolean }) {
  return (
    <span
      style={{
        display: 'inline-block',
        minWidth: wide ? 120 : 36,
        padding: '8px 10px',
        margin: 3,
        textAlign: 'center',
        borderRadius: 6,
        border: `2px solid ${on ? '#ffd54f' : '#555'}`,
        background: on ? '#ffd54f' : '#222',
        color: on ? '#000' : '#fff',
        fontWeight: 700,
        transition: 'all .05s',
      }}
    >
      {label}
    </span>
  );
}

function Tutorial({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [pressed, setPressed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const dn = (e: KeyboardEvent) => setPressed((p) => ({ ...p, [e.code]: true }));
    const up = (e: KeyboardEvent) => setPressed((p) => ({ ...p, [e.code]: false }));
    const blur = () => setPressed({});
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const k = (code: string, label: string, wide?: boolean) => <Key label={label} on={!!pressed[code]} wide={wide} />;

  const pages: { title: string; content: ReactNode }[] = [
    {
      title: '1. 게임 목표',
      content: (
        <div style={{ lineHeight: 1.8 }}>
          <p>선생님(보스)을 <b>최대 3명</b>이 파티로 잡는 2D 탄막 보스전이야.</p>
          <p>
            ① 오른쪽에서 선생님을 고르고 <b>파티 만들기</b><br />
            ② 친구는 <b>열린 파티</b>에서 참가하거나 파티 링크로 들어와<br />
            ③ 파티장이 <b>전투 시작</b>을 누르면 시작!
          </p>
          <p>보스 체력은 <b>인원이 많을수록 늘어나</b>서 1명이어도 충분히 이길 수 있어.</p>
        </div>
      ),
    },
    {
      title: '2. 이동 · 공격 · 대시',
      content: (
        <div style={{ lineHeight: 1.8 }}>
          <p>직접 눌러봐. 누르는 키가 노랗게 켜져.</p>
          <div style={{ textAlign: 'center', margin: '8px 0' }}>
            <div>{k('KeyW', 'W')}</div>
            <div>{k('KeyA', 'A')}{k('KeyS', 'S')}{k('KeyD', 'D')}</div>
            <div style={{ marginTop: 6 }}>{k('Space', 'SPACE', true)}</div>
          </div>
          <p>
            <b>WASD / 방향키</b>: 이동 (한글 입력 상태여도 돼)<br />
            <b>마우스 클릭(꾹)</b>: 마우스 방향으로 기본 공격<br />
            <b>Space</b>: 가는 방향으로 대시 — 짧은 무적, 쿨타임 2초
          </p>
        </div>
      ),
    },
    {
      title: '3. 스킬 Q · E · R',
      content: (
        <div style={{ lineHeight: 1.8 }}>
          <div style={{ textAlign: 'center', margin: '8px 0' }}>
            {k('KeyQ', 'Q')}{k('KeyE', 'E')}{k('KeyR', 'R')}
          </div>
          <p>
            <b>Q 산탄</b>: 5발 부채꼴 (쿨 4초)<br />
            <b>E 파괴탄</b>: 큰 탄이 보스 탄을 지우며 날아가 (쿨 7초)<br />
            <b>R 시간정지</b>: 보스에게 공격을 맞혀 게이지 100%를 채우면 사용 가능.
            퍼지는 파동이 <b>보스에 닿으면 5초 동안 정지</b>하고, 그동안 탄도 멈춰서 안전해!
          </p>
        </div>
      ),
    },
    {
      title: '4. 체력 · 목숨 · 관전',
      content: (
        <div style={{ lineHeight: 1.8 }}>
          <p>
            체력은 <b>10</b>, 목숨은 <b>3개</b>야.<br />
            체력이 0이 되면 <b>3초 뒤 중앙 아래에서 부활</b>(2초 무적)해.<br />
            목숨이 다 떨어지면 <b>관전</b>으로 넘어가서 살아있는 파티원을 따라가.
            (클릭 또는 ← → 로 대상 변경)
          </p>
          <p>맞으면 화면이 흔들리고 붉게 번쩍여. 체력이 3 이하면 가장자리가 빨갛게 깜빡여!</p>
        </div>
      ),
    },
    {
      title: '5. 점수 · 등급',
      content: (
        <div style={{ lineHeight: 1.8 }}>
          <p>
            <b>점수</b> = 보스에게 준 데미지 합계. 이기면 <b>남은 체력 보너스(최대 1000)</b>가 붙어.
            져도 점수는 보여줘.
          </p>
          <p>점수 왼쪽의 <b>등급</b>은 파티 전체의 남은 체력(목숨 포함)으로 정해져.</p>
          <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 18 }}>
            <span style={{ color: '#66bb6a' }}>A 80%↑</span>{' · '}
            <span style={{ color: '#9ccc65' }}>B 60%↑</span>{' · '}
            <span style={{ color: '#ffee58' }}>C 40%↑</span>{' · '}
            <span style={{ color: '#ffa726' }}>D 20%↑</span>{' · '}
            <span style={{ color: '#ef5350' }}>E</span>
          </div>
          <p style={{ marginTop: 12 }}>준비 끝! 선생님을 골라서 파티를 만들어보자.</p>
        </div>
      ),
    },
  ];

  const last = step === pages.length - 1;
  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
    >
      <div
        style={{
          background: '#1c1c2b', color: '#fff', border: '1px solid #444', borderRadius: 12,
          padding: 24, width: 'min(560px, 100%)', maxHeight: '90vh', overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>{pages[step].title}</h2>
          <span style={{ opacity: 0.6 }}>{step + 1} / {pages.length}</span>
        </div>
        <div style={{ marginTop: 12 }}>{pages[step].content}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
          <button onClick={onClose} style={{ padding: '8px 14px' }}>건너뛰기</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button disabled={step === 0} onClick={() => setStep(step - 1)} style={{ padding: '8px 14px' }}>이전</button>
            <button
              onClick={() => (last ? onClose() : setStep(step + 1))}
              style={{ padding: '8px 18px', fontWeight: 700 }}
            >
              {last ? '시작하기' : '다음'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- 로비 ----------
export default function LobbyPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [entered, setEntered] = useState(false);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [parties, setParties] = useState<PartyInfo[]>([]);
  const [showTutorial, setShowTutorial] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const playersRef = useRef<LobbyPlayer[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setName(localStorage.getItem('playerName') || '');
  }, []);

  useEffect(() => {
    if (!entered) return;
    const socket = createSocket();
    socketRef.current = socket;

    const enter = () => socket.emit('enterLobby', { name });
    socket.on('connect', enter);
    socket.on('teachers', (list: Teacher[]) => {
      setTeachers(list);
      setSelected((s) => s || list[0]?.id || '');
    });
    socket.on('lobbyState', (list: LobbyPlayer[]) => (playersRef.current = list));
    socket.on('parties', (list: PartyInfo[]) => setParties(list));

    // 입력 (e.code 사용 -> 한글 입력 상태에서도 WASD 동작)
    const keys = { up: false, down: false, left: false, right: false };
    const map: Record<string, keyof typeof keys> = {
      KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    };
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = map[e.code];
      if (!k) return;
      e.preventDefault();
      if (keys[k] === down) return;
      keys[k] = down;
      socket.emit('lobbyInput', keys);
    };
    const kd = onKey(true);
    const ku = onKey(false);
    const onBlur = () => {
      keys.up = keys.down = keys.left = keys.right = false;
      socket.emit('lobbyInput', keys);
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', onBlur);

    // 렌더 (서버 좌표를 부드럽게 보간)
    const renderPos = new Map<string, { x: number; y: number }>();
    let raf = 0;
    let last = performance.now();
    const draw = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const k = 1 - Math.exp(-dt * 20);
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2a2a4a';
        ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const list = playersRef.current;
        const ids = new Set(list.map((p) => p.id));
        for (const id of [...renderPos.keys()]) if (!ids.has(id)) renderPos.delete(id);

        ctx.textAlign = 'center';
        ctx.font = '13px sans-serif';
        for (const p of list) {
          let r = renderPos.get(p.id);
          if (!r) { r = { x: p.x, y: p.y }; renderPos.set(p.id, r); }
          if (Math.hypot(p.x - r.x, p.y - r.y) > 120) { r.x = p.x; r.y = p.y; }
          else { r.x += (p.x - r.x) * k; r.y += (p.y - r.y) * k; }

          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(r.x, r.y, 12, 0, Math.PI * 2);
          ctx.fill();
          if (p.id === socket.id) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.fillStyle = '#fff';
          ctx.fillText(p.name, r.x, r.y - 20);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', onBlur);
      socket.disconnect();
    };
  }, [entered, name]);

  const closeTutorial = () => {
    localStorage.setItem('tutorialSeen', '1');
    setShowTutorial(false);
  };

  const createParty = () => {
    socketRef.current?.emit('createParty', { teacherId: selected }, (res: { id?: string; error?: string }) => {
      if (res.error) return alert(res.error);
      router.push(`/${res.id}`);
    });
  };

  if (!entered) {
    return (
      <main style={{ padding: 40, color: '#fff', background: '#111', minHeight: '100vh' }}>
        <h1>선생님 보스전</h1>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="닉네임"
          maxLength={12}
          style={{ padding: 8, marginRight: 8 }}
        />
        <button
          onClick={() => {
            const n = name.trim() || '익명';
            setName(n);
            localStorage.setItem('playerName', n);
            if (!localStorage.getItem('tutorialSeen')) setShowTutorial(true);
            setEntered(true);
          }}
          style={{ padding: '8px 16px' }}
        >
          입장
        </button>
      </main>
    );
  }

  return (
    <main style={{ padding: 20, color: '#fff', background: '#111', minHeight: '100vh', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
      {showTutorial && <Tutorial onClose={closeTutorial} />}

      <div>
        <h2>로비 (WASD / 방향키로 이동)</h2>
        <canvas ref={canvasRef} width={W} height={H} style={{ maxWidth: '100%', border: '1px solid #444' }} />
      </div>

      <div style={{ minWidth: 280, flex: 1 }}>
        <button onClick={() => setShowTutorial(true)} style={{ padding: '8px 14px', marginBottom: 12 }}>
          📖 튜토리얼 (조작법 / 규칙)
        </button>

        <h3>1. 선생님 고르기</h3>
        {teachers.map((t) => (
          <div
            key={t.id}
            onClick={() => setSelected(t.id)}
            style={{
              padding: 10, marginBottom: 8, cursor: 'pointer', borderRadius: 6,
              border: `2px solid ${selected === t.id ? t.color : '#333'}`,
              background: selected === t.id ? '#222' : '#181818',
            }}
          >
            <b style={{ color: t.color }}>{t.name}</b> <small>HP {t.hp}</small>
            <div style={{ fontSize: 13, opacity: 0.8 }}>{t.desc}</div>
          </div>
        ))}
        <button onClick={createParty} style={{ padding: '10px 16px', marginTop: 4 }}>
          이 선생님으로 파티 만들기
        </button>

        <h3 style={{ marginTop: 24 }}>2. 열린 파티</h3>
        {parties.length === 0 && <div style={{ opacity: 0.6 }}>아직 파티가 없어</div>}
        {parties.map((p) => (
          <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, borderBottom: '1px solid #333' }}>
            <span>
              <b style={{ color: p.color }}>{p.teacherName}</b> · {p.count}/3명 · {p.status === 'waiting' ? '대기중' : '전투중'}
            </span>
            <button disabled={p.status !== 'waiting' || p.count >= 3} onClick={() => router.push(`/${p.id}`)}>
              참가
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}