'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';

type PPlayer = { id: string; name: string; color: string; x: number; y: number; lives: number; inv: boolean };
type PartyState = {
  status: 'waiting' | 'playing' | 'won' | 'lost';
  hostId: string;
  players: PPlayer[];
  boss: { x: number; y: number; hp: number; maxHp: number } | null;
  bullets: [number, number, number][];
  shots: [number, number][];
};
type Teacher = { id: string; name: string; color: string };

const W = 800;
const H = 600;

export default function PartyPage() {
  const { PartyId } = useParams<{ PartyId: string }>();
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const stateRef = useRef<PartyState | null>(null);
  const teacherRef = useRef<Teacher | null>(null);

  const [status, setStatus] = useState<PartyState['status']>('waiting');
  const [hostId, setHostId] = useState('');
  const [myId, setMyId] = useState('');
  const [teacherName, setTeacherName] = useState('');

  useEffect(() => {
    const name = localStorage.getItem('playerName') || '익명';
    const socket = createSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('joinParty', { partyId: PartyId, name }, (res: { ok?: boolean; error?: string; teacher?: Teacher }) => {
        if (res.error) {
          alert(res.error);
          router.push('/');
          return;
        }
        setMyId(socket.id || '');
        teacherRef.current = res.teacher || null;
        setTeacherName(res.teacher?.name || '');
      });
    });

    socket.on('partyState', (s: PartyState) => {
      stateRef.current = s;
      setStatus(s.status);
      setHostId(s.hostId);
    });

    const keys = { up: false, down: false, left: false, right: false };
    const map: Record<string, keyof typeof keys> = {
      w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down',
      a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
    };
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      const k = map[e.key.toLowerCase()];
      if (!k) return;
      e.preventDefault();
      if (keys[k] === down) return;
      keys[k] = down;
      socket.emit('partyInput', keys);
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);

    const mouse = { x: W / 2, y: 0, down: false };
    const toCanvas = (e: MouseEvent) => {
      const c = canvasRef.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * W;
      mouse.y = ((e.clientY - r.top) / r.height) * H;
    };
    const md = (e: MouseEvent) => { toCanvas(e); mouse.down = true; };
    const mm = (e: MouseEvent) => toCanvas(e);
    const mu = () => { mouse.down = false; };
    const canvas = canvasRef.current;
    canvas?.addEventListener('mousedown', md);
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);

    const shootTimer = setInterval(() => {
      const s = stateRef.current;
      if (!mouse.down || !s || s.status !== 'playing') return;
      const me = s.players.find((p) => p.id === socket.id);
      if (!me || me.lives <= 0) return;
      socket.emit('shoot', { angle: Math.atan2(mouse.y - me.y, mouse.x - me.x) });
    }, 80);

    let raf = 0;
    const draw = () => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      const s = stateRef.current;
      if (c && ctx) {
        ctx.fillStyle = '#12121f';
        ctx.fillRect(0, 0, W, H);

        if (s) {
          if (s.boss) {
            const color = teacherRef.current?.color || '#f55';
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(s.boss.x, s.boss.y, 40, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(teacherRef.current?.name || '', s.boss.x, s.boss.y + 5);

            ctx.fillStyle = '#333';
            ctx.fillRect(100, 12, 600, 14);
            ctx.fillStyle = '#e53935';
            ctx.fillRect(100, 12, 600 * (s.boss.hp / s.boss.maxHp), 14);
            ctx.strokeStyle = '#fff';
            ctx.strokeRect(100, 12, 600, 14);
          }

          ctx.fillStyle = '#ffeb3b';
          for (const [x, y, r] of s.bullets) {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#80deea';
          for (const [x, y] of s.shots) {
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.font = '12px sans-serif';
          ctx.textAlign = 'center';
          for (const p of s.players) {
            const dead = p.lives <= 0;
            if (p.inv && Math.floor(Date.now() / 100) % 2 === 0) continue;
            ctx.globalAlpha = dead ? 0.25 : 1;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
            ctx.fill();
            if (p.id === socket.id) {
              ctx.strokeStyle = '#fff';
              ctx.lineWidth = 2;
              ctx.stroke();
            }
            ctx.fillStyle = '#fff';
            ctx.fillText(p.name, p.x, p.y - 18);
            ctx.globalAlpha = 1;
          }

          ctx.textAlign = 'left';
          ctx.font = '14px sans-serif';
          s.players.forEach((p, i) => {
            ctx.fillStyle = p.color;
            ctx.fillText(`${p.name} ${'♥'.repeat(Math.max(0, p.lives))}${'♡'.repeat(Math.max(0, 3 - p.lives))}`, 10, 50 + i * 20);
          });
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(shootTimer);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', mu);
      canvas?.removeEventListener('mousedown', md);
      socket.disconnect();
    };
  }, [PartyId, router]);

  const isHost = myId !== '' && myId === hostId;

  return (
    <main style={{ color: '#fff', background: '#111', minHeight: '100vh', padding: 20, textAlign: 'center' }}>
      <div style={{ marginBottom: 8 }}>
        <b>{teacherName}</b> 보스전 · 파티 코드 <code>{PartyId}</code>{' '}
        <button onClick={() => navigator.clipboard.writeText(location.href)}>링크 복사</button>{' '}
        <button onClick={() => router.push('/')}>나가기</button>
      </div>

      <div style={{ position: 'relative', display: 'inline-block' }}>
        <canvas ref={canvasRef} width={W} height={H} style={{ maxWidth: '100%', border: '1px solid #444', cursor: 'crosshair' }} />

        {status !== 'playing' && (
          <div
            style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', gap: 12,
            }}
          >
            {status === 'waiting' && (
              <>
                <h2>파티원 모으는 중...</h2>
                <div style={{ opacity: 0.8 }}>WASD 이동 · 마우스 클릭(꾹)으로 공격 · 목숨 3개</div>
                {isHost ? (
                  <button onClick={() => socketRef.current?.emit('startParty')} style={{ padding: '10px 24px', fontSize: 18 }}>
                    전투 시작
                  </button>
                ) : (
                  <div>파티장이 시작하길 기다리는 중</div>
                )}
              </>
            )}
            {status === 'won' && <h1>🎉 선생님을 잡았다!</h1>}
            {status === 'lost' && <h1>💀 전멸...</h1>}
            {(status === 'won' || status === 'lost') &&
              (isHost ? (
                <button onClick={() => socketRef.current?.emit('restartParty')} style={{ padding: '10px 24px', fontSize: 18 }}>
                  대기실로 돌아가기
                </button>
              ) : (
                <div>파티장이 다시 시작하길 기다리는 중</div>
              ))}
          </div>
        )}
      </div>
    </main>
  );
}
