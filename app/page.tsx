'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';

type Teacher = { id: string; name: string; subject: string; color: string; hp: number; desc: string };
type LobbyPlayer = { id: string; name: string; x: number; y: number; color: string };
type PartyInfo = { id: string; teacherName: string; color: string; count: number; status: string };

const W = 800;
const H = 600;

export default function LobbyPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [entered, setEntered] = useState(false);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [parties, setParties] = useState<PartyInfo[]>([]);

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

    const keys = { up: false, down: false, left: false, right: false };
    const map: Record<string, keyof typeof keys> = {
      w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down',
      a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
    };
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = map[e.key.toLowerCase()];
      if (!k) return;
      e.preventDefault();
      if (keys[k] === down) return;
      keys[k] = down;
      socket.emit('lobbyInput', keys);
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);

    let raf = 0;
    const draw = () => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2a2a4a';
        for (let x = 0; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        ctx.textAlign = 'center';
        ctx.font = '13px sans-serif';
        for (const p of playersRef.current) {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
          ctx.fill();
          if (p.id === socket.id) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.fillStyle = '#fff';
          ctx.fillText(p.name, p.x, p.y - 20);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      socket.disconnect();
    };
  }, [entered, name]);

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
      <div>
        <h2>로비 (WASD / 방향키로 이동)</h2>
        <canvas ref={canvasRef} width={W} height={H} style={{ maxWidth: '100%', border: '1px solid #444' }} />
      </div>

      <div style={{ minWidth: 280, flex: 1 }}>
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
              <b style={{ color: p.color }}>{p.teacherName}</b> · {p.count}명 · {p.status === 'waiting' ? '대기중' : '전투중'}
            </span>
            <button disabled={p.status !== 'waiting'} onClick={() => router.push(`/${p.id}`)}>
              참가
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
