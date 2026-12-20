'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';

type PPlayer = {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  hp: number;
  lives: number;
  state: 'alive' | 'respawning' | 'out';
  inv: boolean;
  cd1: number;
  cd2: number;
  ult: number;
  respawn: number;
};
type PartyState = {
  status: 'waiting' | 'playing' | 'won' | 'lost';
  hostId: string;
  players: PPlayer[];
  boss: { x: number; y: number; hp: number; maxHp: number } | null;
  bullets: [number, number, number][];
  shots: [number, number, number, number][];
  fx: [number, number, number, number][];
};
type Teacher = { id: string; name: string; color: string };

const W = 800;
const H = 600;
const PLAYER_MAX_HP = 10;
const CD1 = 4000;
const CD2 = 7000;
const ULT_MAX = 100;
const ZOOM = 1.7;

export default function PartyPage() {
  const { PartyId } = useParams<{ PartyId: string }>();
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const stateRef = useRef<PartyState | null>(null);
  const teacherRef = useRef<Teacher | null>(null);
  const specIdRef = useRef<string>('');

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

    // 마우스 상태
    const mouse = { x: W / 2, y: 0, down: false };
    const toCanvas = (e: MouseEvent) => {
      const c = canvasRef.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * W;
      mouse.y = ((e.clientY - r.top) / r.height) * H;
    };

    // 관전 대상 전환
    const cycleSpec = (dir: number) => {
      const s = stateRef.current;
      if (!s) return;
      const t = s.players.filter((p) => p.state !== 'out');
      if (!t.length) return;
      const i = t.findIndex((p) => p.id === specIdRef.current);
      specIdRef.current = t[(i + dir + t.length) % t.length].id;
    };

    // 키 입력 (이동 + 스킬 + 관전 전환)
    const keys = { up: false, down: false, left: false, right: false };
    const moveMap: Record<string, keyof typeof keys> = {
      w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down',
      a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
    };
    const skillMap: Record<string, number> = { q: 1, e: 2, r: 3 };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const s = stateRef.current;
      const me = s?.players.find((p) => p.id === socket.id);

      if (me && me.state === 'out') {
        if (key === 'arrowleft' || key === 'a') { e.preventDefault(); if (!e.repeat) cycleSpec(-1); return; }
        if (key === 'arrowright' || key === 'd') { e.preventDefault(); if (!e.repeat) cycleSpec(1); return; }
      }

      const sk = skillMap[key];
      if (sk) {
        if (me && me.state === 'alive' && s?.status === 'playing' && !e.repeat) {
          socket.emit('skill', { id: sk, angle: Math.atan2(mouse.y - me.y, mouse.x - me.x) });
        }
        return;
      }

      const k = moveMap[key];
      if (!k) return;
      e.preventDefault();
      if (keys[k]) return;
      keys[k] = true;
      socket.emit('partyInput', keys);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = moveMap[e.key.toLowerCase()];
      if (!k) return;
      e.preventDefault();
      if (!keys[k]) return;
      keys[k] = false;
      socket.emit('partyInput', keys);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // 마우스 (누르고 있으면 기본 공격 연사 / 관전 중엔 클릭으로 대상 전환)
    const md = (e: MouseEvent) => {
      toCanvas(e);
      const me = stateRef.current?.players.find((p) => p.id === socket.id);
      if (me && me.state === 'out') {
        cycleSpec(1);
        return;
      }
      mouse.down = true;
    };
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
      if (!me || me.state !== 'alive') return;
      socket.emit('shoot', { angle: Math.atan2(mouse.y - me.y, mouse.x - me.x) });
    }, 80);

    // ---------- 렌더 ----------
    let raf = 0;

    const drawSkillBox = (
      ctx: CanvasRenderingContext2D,
      x: number,
      label: string,
      sub: string,
      fill: number, // 0~1 (1이면 사용 가능)
      color: string
    ) => {
      const y = H - 56;
      const w = 64;
      const h = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = fill >= 1 ? color : 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, y + h * (1 - fill), w, h * fill);
      ctx.strokeStyle = fill >= 1 ? '#fff' : '#555';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(label, x + w / 2, y + 19);
      ctx.font = '11px sans-serif';
      ctx.fillText(sub, x + w / 2, y + 36);
    };

    const draw = () => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      const s = stateRef.current;
      if (c && ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#0a0a14';
        ctx.fillRect(0, 0, W, H);

        if (s) {
          const me = s.players.find((p) => p.id === socket.id);
          const spectating = !!me && me.state === 'out' && s.status === 'playing';

          // 관전 대상 + 카메라
          let target: PPlayer | undefined;
          if (spectating) {
            const t = s.players.filter((p) => p.state !== 'out');
            target = t.find((p) => p.id === specIdRef.current) || t.find((p) => p.state === 'alive') || t[0];
            if (target) specIdRef.current = target.id;
          }

          ctx.save();
          if (spectating && target) {
            const tx = Math.min(Math.max(target.x, W / 2 / ZOOM), W - W / 2 / ZOOM);
            const ty = Math.min(Math.max(target.y, H / 2 / ZOOM), H - H / 2 / ZOOM);
            ctx.translate(W / 2, H / 2);
            ctx.scale(ZOOM, ZOOM);
            ctx.translate(-tx, -ty);
          }

          // 필드
          ctx.fillStyle = '#12121f';
          ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = '#444';
          ctx.lineWidth = 2;
          ctx.strokeRect(0, 0, W, H);

          // 보스
          if (s.boss) {
            ctx.fillStyle = teacherRef.current?.color || '#f55';
            ctx.beginPath();
            ctx.arc(s.boss.x, s.boss.y, 40, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(teacherRef.current?.name || '', s.boss.x, s.boss.y + 5);
          }

          // 보스 탄
          ctx.fillStyle = '#ffeb3b';
          for (const [x, y, r] of s.bullets) {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }

          // 플레이어 공격
          for (const [x, y, r, breaker] of s.shots) {
            ctx.fillStyle = breaker ? '#ff80ab' : '#80deea';
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            if (breaker) {
              ctx.strokeStyle = '#fff';
              ctx.lineWidth = 2;
              ctx.stroke();
            }
          }

          // 이펙트 (궁극기)
          for (const [x, y, life, type] of s.fx) {
            if (type === 0) {
              const prog = 1 - life / 0.7;
              ctx.globalAlpha = Math.max(0, life / 0.7);
              ctx.strokeStyle = '#fff59d';
              ctx.lineWidth = 8;
              ctx.beginPath();
              ctx.arc(x, y, prog * 600, 0, Math.PI * 2);
              ctx.stroke();
            } else {
              ctx.globalAlpha = Math.max(0, life / 0.4) * 0.7;
              ctx.fillStyle = '#fff59d';
              ctx.beginPath();
              ctx.arc(x, y, 70, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }

          // 플레이어 (살아있는 사람만)
          for (const p of s.players) {
            if (p.state !== 'alive') continue;
            if (p.inv && Math.floor(Date.now() / 100) % 2 === 0) continue; // 무적 깜빡임
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
            ctx.fill();
            if (p.id === socket.id) {
              ctx.strokeStyle = '#fff';
              ctx.lineWidth = 2;
              ctx.stroke();
            }
            // 체력바 (10칸)
            ctx.fillStyle = '#222';
            ctx.fillRect(p.x - 16, p.y - 22, 32, 5);
            ctx.fillStyle = p.hp <= 3 ? '#ef5350' : '#66bb6a';
            ctx.fillRect(p.x - 16, p.y - 22, 32 * (p.hp / PLAYER_MAX_HP), 5);
            ctx.fillStyle = '#fff';
            ctx.font = '12px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.name, p.x, p.y - 28);
          }

          ctx.restore();

          // ---------- HUD (화면 고정) ----------
          // 보스 체력바
          if (s.boss) {
            ctx.fillStyle = '#333';
            ctx.fillRect(100, 12, 600, 14);
            ctx.fillStyle = '#e53935';
            ctx.fillRect(100, 12, 600 * Math.max(0, s.boss.hp / s.boss.maxHp), 14);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.strokeRect(100, 12, 600, 14);
            ctx.fillStyle = '#fff';
            ctx.font = '11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${Math.max(0, Math.ceil(s.boss.hp))} / ${s.boss.maxHp}`, 400, 23);
          }

          // 파티원 상태
          ctx.textAlign = 'left';
          s.players.forEach((p, i) => {
            const y = 48 + i * 24;
            ctx.font = '13px sans-serif';
            ctx.fillStyle = p.color;
            ctx.fillText(p.name, 10, y + 9);
            ctx.fillStyle = '#222';
            ctx.fillRect(90, y, 100, 10);
            ctx.fillStyle = p.hp <= 3 ? '#ef5350' : '#66bb6a';
            ctx.fillRect(90, y, 100 * (p.hp / PLAYER_MAX_HP), 10);
            ctx.strokeStyle = '#666';
            ctx.lineWidth = 1;
            ctx.strokeRect(90, y, 100, 10);
            ctx.fillStyle = '#f48fb1';
            ctx.fillText(p.state === 'out' ? '탈락' : '♥'.repeat(Math.max(0, p.lives)), 198, y + 10);
          });

          // 내 스킬바
          if (me && me.state !== 'out' && s.status === 'playing') {
            drawSkillBox(ctx, W / 2 - 150, '클릭', '기본', 1, '#80deea');
            drawSkillBox(ctx, W / 2 - 78, 'Q', me.cd1 > 0 ? `${(me.cd1 / 1000).toFixed(1)}s` : '산탄', 1 - me.cd1 / CD1, '#80deea');
            drawSkillBox(ctx, W / 2 - 6, 'E', me.cd2 > 0 ? `${(me.cd2 / 1000).toFixed(1)}s` : '파괴탄', 1 - me.cd2 / CD2, '#ff80ab');
            drawSkillBox(ctx, W / 2 + 66, 'R', me.ult >= ULT_MAX ? '궁극기!' : `${me.ult}%`, me.ult / ULT_MAX, '#fff176');
          }

          // 부활 대기
          if (me && me.state === 'respawning' && s.status === 'playing') {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, H / 2 - 50, W, 100);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.font = 'bold 28px sans-serif';
            ctx.fillText(`부활까지 ${Math.ceil(me.respawn / 1000)}초`, W / 2, H / 2 + 8);
          }

          // 관전 안내
          if (spectating) {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(W / 2 - 220, H - 50, 440, 36);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.font = '15px sans-serif';
            ctx.fillText(
              `관전 중: ${target ? target.name : '-'}  (클릭 / ← → 로 전환)`,
              W / 2,
              H - 27
            );
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(shootTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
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
                <h2>파티원 모으는 중... (최대 3명)</h2>
                <div style={{ opacity: 0.85, lineHeight: 1.7 }}>
                  WASD 이동 · 마우스 클릭(꾹) 기본공격<br />
                  Q 산탄 · E 파괴탄(보스 탄 삭제) · R 궁극기(게이지 100%)<br />
                  체력 10 · 목숨 3개 · 죽으면 3초 뒤 부활, 목숨이 없으면 관전
                </div>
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