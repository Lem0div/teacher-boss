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
  dash: number;
  ult: number;
  respawn: number;
  dealt: number;
};
type GameEvent = (string | number)[];
type PartyState = {
  status: 'waiting' | 'playing' | 'won' | 'lost';
  hostId: string;
  score: number;
  bonus: number;
  rank: string;
  freeze: number;
  wave: [number, number, number] | null;
  players: PPlayer[];
  boss: { x: number; y: number; hp: number; maxHp: number } | null;
  bullets: [number, number, number, number, number][];
  shots: [number, number, number, number, number, number][];
  ev: GameEvent[];
};
type Teacher = { id: string; name: string; color: string };
type Result = {
  won: boolean;
  score: number;
  bonus: number;
  rank: string;
  bossLeft: number;
  players: { name: string; color: string; dealt: number }[];
};
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Floater = { x: number; y: number; text: string; color: string; big: boolean; life: number };
type Trail = { x: number; y: number; color: string; life: number };

const W = 800;
const H = 600;
const PLAYER_SPEED = 220;
const PLAYER_R = 10;
const PLAYER_MAX_HP = 10;
const CD1 = 4000;
const CD2 = 7000;
const ULT_MAX = 100;
const DASH_MS = 160;
const DASH_SPEED = 720;
const DASH_CD = 2000;
const ZOOM = 1.7;
const RANK_COLORS: Record<string, string> = {
  A: '#66bb6a', B: '#9ccc65', C: '#ffee58', D: '#ffa726', E: '#ef5350',
};

const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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
  const [result, setResult] = useState<Result | null>(null);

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

    // ---------- 클라이언트 상태 ----------
    const local = { x: W / 2, y: H - 60, init: false, dashUntil: 0, dashDx: 0, dashDy: 0, dashCdAt: 0 };
    const rp = new Map<string, { x: number; y: number }>();
    const rboss = { x: W / 2, y: 90, init: false };
    const dashUntilMap = new Map<string, number>();
    const fx = {
      particles: [] as Particle[],
      floaters: [] as Floater[],
      trails: [] as Trail[],
      shake: 0,
      hurt: 0,
      flash: 0,
      bossHit: 0,
    };
    let stateAt = performance.now();
    let rankShown = 'A';
    let rankPop = 0;
    let resultShown = false;
    let lastShot = 0;
    let lastHitSfx = 0;

    // ---------- 사운드 (WebAudio) ----------
    let actx: AudioContext | null = null;
    const SFX: Record<string, [OscillatorType, number, number, number, number]> = {
      shot: ['square', 900, 600, 0.04, 0.015],
      hit: ['square', 620, 300, 0.06, 0.04],
      big: ['sawtooth', 320, 90, 0.18, 0.08],
      hurt: ['sawtooth', 240, 60, 0.28, 0.13],
      die: ['sawtooth', 300, 40, 0.55, 0.15],
      dash: ['triangle', 220, 750, 0.12, 0.06],
      skill: ['square', 400, 850, 0.12, 0.05],
      wave: ['sine', 150, 900, 0.5, 0.07],
      freeze: ['sine', 900, 80, 0.7, 0.13],
    };
    const sfx = (kind: string) => {
      try {
        const spec = SFX[kind];
        if (!spec) return;
        if (!actx) {
          const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          actx = new Ctx();
        }
        if (actx.state === 'suspended') actx.resume();
        const [type, f0, f1, dur, vol] = spec;
        const t = actx.currentTime;
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        g.connect(actx.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
      } catch {
        /* 사운드는 실패해도 무시 */
      }
    };

    // ---------- 이펙트 도우미 ----------
    const burst = (x: number, y: number, n: number, color: string, speed: number, size: number, life: number) => {
      for (let i = 0; i < n && fx.particles.length < 500; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.3 + Math.random() * 0.7);
        const l = life * (0.6 + Math.random() * 0.4);
        fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, color, size });
      }
    };
    const floater = (x: number, y: number, text: string, color: string, big: boolean) => {
      if (fx.floaters.length < 60) fx.floaters.push({ x, y, text, color, big, life: 0.8 });
    };

    const handleEvent = (e: GameEvent) => {
      const kind = String(e[0]);
      if (kind === 'bh') {
        const x = Number(e[1]);
        const y = Number(e[2]);
        const dmg = Number(e[3]);
        const big = dmg >= 40;
        burst(x, y, big ? 14 : 5, big ? '#ff80ab' : '#80deea', big ? 260 : 150, big ? 4 : 2.5, 0.45);
        floater(x + (Math.random() - 0.5) * 24, y - 12, String(dmg), big ? '#ffeb3b' : '#ffffff', big);
        fx.bossHit = 1;
        fx.shake = Math.max(fx.shake, big ? 7 : 1.6);
        const nowT = performance.now();
        if (big) sfx('big');
        else if (nowT - lastHitSfx > 45) {
          lastHitSfx = nowT;
          sfx('hit');
        }
      } else if (kind === 'ph') {
        const id = String(e[1]);
        const x = Number(e[2]);
        const y = Number(e[3]);
        const dmg = Number(e[4]);
        burst(x, y, 10, '#ff5252', 200, 3, 0.5);
        floater(x, y - 18, `-${dmg}`, '#ff5252', true);
        if (id === socket.id) {
          fx.shake = Math.max(fx.shake, 14);
          fx.hurt = 1;
          sfx('hurt');
        } else {
          fx.shake = Math.max(fx.shake, 3);
        }
      } else if (kind === 'pd') {
        const id = String(e[1]);
        const x = Number(e[2]);
        const y = Number(e[3]);
        const color = stateRef.current?.players.find((p) => p.id === id)?.color || '#ffffff';
        burst(x, y, 28, color, 280, 3.5, 0.8);
        if (id === socket.id) {
          fx.shake = Math.max(fx.shake, 22);
          sfx('die');
        }
      } else if (kind === 'fz') {
        const x = Number(e[1]);
        const y = Number(e[2]);
        burst(x, y, 36, '#b3e5fc', 320, 3.5, 0.9);
        fx.flash = 1;
        fx.shake = Math.max(fx.shake, 10);
        sfx('freeze');
      } else if (kind === 'wv') {
        sfx('wave');
      } else if (kind === 'dash') {
        const id = String(e[1]);
        if (id !== socket.id) {
          dashUntilMap.set(id, Date.now() + DASH_MS);
          burst(Number(e[2]), Number(e[3]), 5, '#ffffff', 110, 2.5, 0.3);
        }
      }
    };

    socket.on('partyState', (s: PartyState) => {
      stateRef.current = s;
      stateAt = performance.now();
      setStatus(s.status);
      setHostId(s.hostId);
      for (const e of s.ev || []) handleEvent(e);

      if (s.status === 'won' || s.status === 'lost') {
        if (!resultShown) {
          resultShown = true;
          setResult({
            won: s.status === 'won',
            score: s.score,
            bonus: s.bonus,
            rank: s.rank,
            bossLeft: s.boss ? Math.max(0, Math.round((s.boss.hp / s.boss.maxHp) * 100)) : 0,
            players: s.players.map((p) => ({ name: p.name, color: p.color, dealt: p.dealt })),
          });
        }
      } else if (resultShown) {
        resultShown = false;
        setResult(null);
      }
    });

    // ---------- 입력 (e.code 사용 -> 한글 입력 상태에서도 동작) ----------
    const keys = { up: false, down: false, left: false, right: false };
    const moveMap: Record<string, keyof typeof keys> = {
      KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    };
    const skillMap: Record<string, number> = { KeyQ: 1, KeyE: 2, KeyR: 3 };

    const mouse = { x: W / 2, y: 0, down: false, inside: false };
    const toCanvas = (e: MouseEvent) => {
      const c = canvasRef.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * W;
      mouse.y = ((e.clientY - r.top) / r.height) * H;
    };

    const cycleSpec = (dir: number) => {
      const s = stateRef.current;
      if (!s) return;
      const t = s.players.filter((p) => p.state !== 'out');
      if (!t.length) return;
      const i = t.findIndex((p) => p.id === specIdRef.current);
      specIdRef.current = t[(i + dir + t.length) % t.length].id;
    };

    const tryDash = () => {
      const now = Date.now();
      if (now < local.dashCdAt) return;
      const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (!dx && !dy) return;
      const len = Math.hypot(dx, dy);
      local.dashDx = dx / len;
      local.dashDy = dy / len;
      local.dashUntil = now + DASH_MS;
      local.dashCdAt = now + DASH_CD;
      dashUntilMap.set(socket.id || '', local.dashUntil);
      burst(local.x, local.y, 6, '#ffffff', 120, 2.5, 0.3);
      sfx('dash');
      socket.emit('dash');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const s = stateRef.current;
      const me = s?.players.find((p) => p.id === socket.id);

      if (me && me.state === 'out') {
        if (code === 'ArrowLeft' || code === 'KeyA') { e.preventDefault(); if (!e.repeat) cycleSpec(-1); return; }
        if (code === 'ArrowRight' || code === 'KeyD') { e.preventDefault(); if (!e.repeat) cycleSpec(1); return; }
      }

      if (code === 'Space') {
        e.preventDefault();
        if (e.repeat || !me || me.state !== 'alive' || s?.status !== 'playing') return;
        tryDash();
        return;
      }

      const sk = skillMap[code];
      if (sk) {
        if (!me || me.state !== 'alive' || !s || s.status !== 'playing' || e.repeat) return;
        if (sk === 1 && me.cd1 > 0) return;
        if (sk === 2 && me.cd2 > 0) return;
        if (sk === 3 && (me.ult < ULT_MAX || s.wave || s.freeze > 0)) return;
        const ang = Math.atan2(mouse.y - local.y, mouse.x - local.x);
        socket.emit('skill', { id: sk, angle: ang });
        sfx(sk === 3 ? 'wave' : 'skill');
        fx.shake = Math.max(fx.shake, sk === 3 ? 6 : 2);
        burst(
          local.x + Math.cos(ang) * 14,
          local.y + Math.sin(ang) * 14,
          sk === 3 ? 18 : 8,
          sk === 3 ? '#b3e5fc' : sk === 2 ? '#ff80ab' : '#80deea',
          sk === 3 ? 260 : 180,
          3,
          0.35
        );
        return;
      }

      const k = moveMap[code];
      if (!k) return;
      e.preventDefault();
      if (keys[k]) return;
      keys[k] = true;
      socket.emit('partyInput', keys);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault();
      const k = moveMap[e.code];
      if (!k) return;
      e.preventDefault();
      if (!keys[k]) return;
      keys[k] = false;
      socket.emit('partyInput', keys);
    };
    const onBlur = () => {
      keys.up = keys.down = keys.left = keys.right = false;
      mouse.down = false;
      socket.emit('partyInput', keys);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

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
    const me_ = () => { mouse.inside = true; };
    const ml_ = () => { mouse.inside = false; };
    const canvas = canvasRef.current;
    canvas?.addEventListener('mousedown', md);
    canvas?.addEventListener('mouseenter', me_);
    canvas?.addEventListener('mouseleave', ml_);
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);

    // 기본 공격: 쿨타임(250ms)에 정확히 맞춰 연사
    const shootTimer = setInterval(() => {
      const s = stateRef.current;
      if (!mouse.down || !s || s.status !== 'playing') return;
      const me = s.players.find((p) => p.id === socket.id);
      if (!me || me.state !== 'alive') return;
      const now = Date.now();
      if (now - lastShot < 250) return;
      lastShot = now;
      const ang = Math.atan2(mouse.y - local.y, mouse.x - local.x);
      socket.emit('shoot', { angle: ang });
      sfx('shot');
      burst(local.x + Math.cos(ang) * 14, local.y + Math.sin(ang) * 14, 2, '#80deea', 110, 2, 0.18);
    }, 30);

    // ---------- 렌더 ----------
    let raf = 0;
    let lastT = performance.now();
    let cursorStyle = '';

    const drawSkillBox = (
      ctx: CanvasRenderingContext2D,
      x: number,
      label: string,
      sub: string,
      fill: number,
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

    const draw = (t: number) => {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      const s = stateRef.current;

      if (c && ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#0a0a14';
        ctx.fillRect(0, 0, W, H);

        if (s) {
          const nowMs = Date.now();
          const k = 1 - Math.exp(-dt * 20);
          const myS = s.players.find((p) => p.id === socket.id);
          const frozen = s.freeze > 0;

          // 다른 플레이어 보간
          for (const p of s.players) {
            let r = rp.get(p.id);
            if (!r) { r = { x: p.x, y: p.y }; rp.set(p.id, r); }
            if (Math.hypot(p.x - r.x, p.y - r.y) > 120) { r.x = p.x; r.y = p.y; }
            else { r.x += (p.x - r.x) * k; r.y += (p.y - r.y) * k; }
          }

          // 내 캐릭터 예측 이동 (입력 즉시 반응)
          if (myS) {
            if (!local.init || myS.state !== 'alive' || s.status !== 'playing') {
              local.x = myS.x;
              local.y = myS.y;
              local.init = true;
            } else {
              if (nowMs < local.dashUntil) {
                local.x = clampN(local.x + local.dashDx * DASH_SPEED * dt, PLAYER_R, W - PLAYER_R);
                local.y = clampN(local.y + local.dashDy * DASH_SPEED * dt, PLAYER_R, H - PLAYER_R);
              } else {
                const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
                const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
                const len = Math.hypot(dx, dy) || 1;
                local.x = clampN(local.x + (dx / len) * PLAYER_SPEED * dt, PLAYER_R, W - PLAYER_R);
                local.y = clampN(local.y + (dy / len) * PLAYER_SPEED * dt, PLAYER_R, H - PLAYER_R);
              }
              const ex = myS.x - local.x;
              const ey = myS.y - local.y;
              const dist = Math.hypot(ex, ey);
              const busy = keys.up || keys.down || keys.left || keys.right || nowMs < local.dashUntil + 350;
              if (dist > 160) {
                local.x = myS.x;
                local.y = myS.y;
              } else if (!busy) {
                local.x += ex * k;
                local.y += ey * k;
              } else if (dist > 40) {
                local.x += ex * 0.04;
                local.y += ey * 0.04;
              }
            }
          }

          // 보스 보간
          if (s.boss) {
            if (!rboss.init || Math.hypot(s.boss.x - rboss.x, s.boss.y - rboss.y) > 150) {
              rboss.x = s.boss.x;
              rboss.y = s.boss.y;
              rboss.init = true;
            } else {
              rboss.x += (s.boss.x - rboss.x) * k;
              rboss.y += (s.boss.y - rboss.y) * k;
            }
          }

          const posOf = (p: PPlayer): { x: number; y: number } =>
            p.id === socket.id && p.state === 'alive' ? local : rp.get(p.id) ?? p;

          // 이펙트 업데이트
          fx.shake *= Math.exp(-dt * 9);
          if (fx.shake < 0.1) fx.shake = 0;
          fx.hurt = Math.max(0, fx.hurt - dt * 2.2);
          fx.flash = Math.max(0, fx.flash - dt * 1.8);
          fx.bossHit = Math.max(0, fx.bossHit - dt * 9);
          rankPop = Math.max(0, rankPop - dt * 3);
          for (const p of fx.particles) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const damp = Math.exp(-dt * 3);
            p.vx *= damp;
            p.vy *= damp;
            p.life -= dt;
          }
          fx.particles = fx.particles.filter((p) => p.life > 0);
          for (const f of fx.floaters) {
            f.y -= 45 * dt;
            f.life -= dt;
          }
          fx.floaters = fx.floaters.filter((f) => f.life > 0);
          for (const tr of fx.trails) tr.life -= dt;
          fx.trails = fx.trails.filter((tr) => tr.life > 0);
          for (const p of s.players) {
            if (p.state === 'alive' && (dashUntilMap.get(p.id) || 0) > nowMs && fx.trails.length < 80) {
              const pos = posOf(p);
              fx.trails.push({ x: pos.x, y: pos.y, color: p.color, life: 0.25 });
            }
          }

          // 관전 대상 + 카메라
          const spectating = !!myS && myS.state === 'out' && s.status === 'playing';
          let target: PPlayer | undefined;
          if (spectating) {
            const tl = s.players.filter((p) => p.state !== 'out');
            target = tl.find((p) => p.id === specIdRef.current) || tl.find((p) => p.state === 'alive') || tl[0];
            if (target) specIdRef.current = target.id;
          }

          // ---------- 월드 ----------
          ctx.save();
          if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * 2 * fx.shake, (Math.random() - 0.5) * 2 * fx.shake);
          if (spectating && target) {
            const tp = posOf(target);
            const tx = clampN(tp.x, W / 2 / ZOOM, W - W / 2 / ZOOM);
            const ty = clampN(tp.y, H / 2 / ZOOM, H - H / 2 / ZOOM);
            ctx.translate(W / 2, H / 2);
            ctx.scale(ZOOM, ZOOM);
            ctx.translate(-tx, -ty);
          }

          // 필드 + 격자
          ctx.fillStyle = '#12121f';
          ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = '#181830';
          ctx.lineWidth = 1;
          for (let x = 50; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
          for (let y = 50; y < H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
          if (frozen) {
            ctx.fillStyle = 'rgba(100,180,255,0.10)';
            ctx.fillRect(0, 0, W, H);
          }
          ctx.strokeStyle = '#444';
          ctx.lineWidth = 2;
          ctx.strokeRect(0, 0, W, H);

          // 시간정지 파동
          if (s.wave) {
            const [wx, wy, wr] = s.wave;
            ctx.fillStyle = 'rgba(120,200,255,0.07)';
            ctx.beginPath();
            ctx.arc(wx, wy, wr, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#b3e5fc';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(wx, wy, wr, 0, Math.PI * 2);
            ctx.stroke();
          }

          // 보스
          if (s.boss) {
            const bossR = 40 + fx.bossHit * 4;
            ctx.fillStyle = frozen ? '#90caf9' : teacherRef.current?.color || '#f55';
            ctx.beginPath();
            ctx.arc(rboss.x, rboss.y, bossR, 0, Math.PI * 2);
            ctx.fill();
            if (fx.bossHit > 0) {
              ctx.globalAlpha = fx.bossHit * 0.7;
              ctx.fillStyle = '#fff';
              ctx.beginPath();
              ctx.arc(rboss.x, rboss.y, bossR, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha = 1;
            }
            if (frozen) {
              ctx.strokeStyle = '#e1f5fe';
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(rboss.x, rboss.y, bossR + 4, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(teacherRef.current?.name || '', rboss.x, rboss.y + 5);
          }

          // 보스 탄 (속도로 외삽해서 부드럽게)
          const sinceState = Math.min(0.06, (performance.now() - stateAt) / 1000);
          const eb = frozen ? 0 : sinceState;
          for (const [x, y, r, vx, vy] of s.bullets) {
            const bx = x + vx * eb;
            const by = y + vy * eb;
            ctx.fillStyle = frozen ? '#b3e5fc' : '#ffeb3b';
            ctx.beginPath();
            ctx.arc(bx, by, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(bx, by, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }

          // 플레이어 공격
          for (const [x, y, r, breaker, vx, vy] of s.shots) {
            ctx.fillStyle = breaker ? '#ff80ab' : '#80deea';
            ctx.beginPath();
            ctx.arc(x + vx * sinceState, y + vy * sinceState, r, 0, Math.PI * 2);
            ctx.fill();
            if (breaker) {
              ctx.strokeStyle = '#fff';
              ctx.lineWidth = 2;
              ctx.stroke();
            }
          }

          // 대시 잔상
          for (const tr of fx.trails) {
            ctx.globalAlpha = (tr.life / 0.25) * 0.45;
            ctx.fillStyle = tr.color;
            ctx.beginPath();
            ctx.arc(tr.x, tr.y, PLAYER_R, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // 플레이어
          for (const p of s.players) {
            if (p.state !== 'alive') continue;
            if (p.inv && Math.floor(nowMs / 90) % 2 === 0) continue; // 무적 깜빡임
            const pos = posOf(p);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, PLAYER_R, 0, Math.PI * 2);
            ctx.fill();
            if (p.id === socket.id) {
              ctx.strokeStyle = '#fff';
              ctx.lineWidth = 2;
              ctx.stroke();
              // 조준 방향 표시
              const ang = Math.atan2(mouse.y - pos.y, mouse.x - pos.x);
              ctx.strokeStyle = 'rgba(255,255,255,0.75)';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(pos.x + Math.cos(ang) * 10, pos.y + Math.sin(ang) * 10);
              ctx.lineTo(pos.x + Math.cos(ang) * 19, pos.y + Math.sin(ang) * 19);
              ctx.stroke();
            }
            // 체력바 (10칸)
            for (let i = 0; i < PLAYER_MAX_HP; i++) {
              ctx.fillStyle = i < p.hp ? (p.hp <= 3 ? '#ef5350' : '#66bb6a') : '#333';
              ctx.fillRect(pos.x - 17 + i * 3.4, pos.y - 24, 3, 5);
            }
            ctx.fillStyle = '#fff';
            ctx.font = '12px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.name, pos.x, pos.y - 30);
          }

          // 파티클
          for (const p of fx.particles) {
            ctx.globalAlpha = Math.max(0, p.life / p.max);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
          }
          ctx.globalAlpha = 1;

          // 데미지 숫자
          ctx.textAlign = 'center';
          for (const f of fx.floaters) {
            ctx.globalAlpha = Math.min(1, f.life / 0.4);
            ctx.font = f.big ? 'bold 22px sans-serif' : 'bold 14px sans-serif';
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#000';
            ctx.strokeText(f.text, f.x, f.y);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, f.x, f.y);
          }
          ctx.globalAlpha = 1;

          ctx.restore();

          // ---------- 화면 전체 효과 ----------
          if (fx.flash > 0) {
            ctx.fillStyle = `rgba(150,220,255,${fx.flash * 0.45})`;
            ctx.fillRect(0, 0, W, H);
          }
          const lowPulse = myS && myS.state === 'alive' && myS.hp <= 3 && s.status === 'playing'
            ? 0.18 + 0.1 * Math.sin(nowMs / 150)
            : 0;
          const vig = Math.max(fx.hurt * 0.6, lowPulse);
          if (vig > 0) {
            const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
            g.addColorStop(0, 'rgba(255,0,0,0)');
            g.addColorStop(1, `rgba(255,0,0,${vig})`);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
          }

          // ---------- HUD ----------
          // 등급 + 점수
          const rc = RANK_COLORS[s.rank] || '#fff';
          if (s.rank !== rankShown) {
            rankShown = s.rank;
            rankPop = 1;
          }
          ctx.save();
          ctx.translate(34, 30);
          const sc = 1 + rankPop * 0.5;
          ctx.scale(sc, sc);
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fillRect(-22, -22, 44, 44);
          ctx.strokeStyle = rc;
          ctx.lineWidth = 3;
          ctx.strokeRect(-22, -22, 44, 44);
          ctx.fillStyle = rc;
          ctx.font = 'bold 30px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(s.rank, 0, 2);
          ctx.restore();
          ctx.textBaseline = 'alphabetic';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#aaa';
          ctx.font = '11px sans-serif';
          ctx.fillText('SCORE', 66, 18);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 22px sans-serif';
          ctx.fillText(s.score.toLocaleString(), 66, 42);

          // 보스 체력바
          if (s.boss) {
            ctx.fillStyle = '#333';
            ctx.fillRect(230, 12, 340, 14);
            ctx.fillStyle = frozen ? '#81d4fa' : '#e53935';
            ctx.fillRect(230, 12, 340 * Math.max(0, s.boss.hp / s.boss.maxHp), 14);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.strokeRect(230, 12, 340, 14);
            ctx.fillStyle = '#fff';
            ctx.font = '11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${Math.max(0, Math.ceil(s.boss.hp))} / ${s.boss.maxHp}`, 400, 23);
          }
          if (frozen) {
            ctx.fillStyle = '#81d4fa';
            ctx.font = 'bold 16px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`TIME STOP ${(s.freeze / 1000).toFixed(1)}s`, 400, 46);
          }

          // 파티원 상태
          ctx.textAlign = 'left';
          s.players.forEach((p, i) => {
            const y = 70 + i * 24;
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
          if (myS && myS.state !== 'out' && s.status === 'playing') {
            const bx = W / 2 - 176;
            drawSkillBox(ctx, bx, '클릭', '기본', 1, '#80deea');
            drawSkillBox(ctx, bx + 72, 'Q', myS.cd1 > 0 ? `${(myS.cd1 / 1000).toFixed(1)}s` : '산탄', 1 - myS.cd1 / CD1, '#80deea');
            drawSkillBox(ctx, bx + 144, 'E', myS.cd2 > 0 ? `${(myS.cd2 / 1000).toFixed(1)}s` : '파괴탄', 1 - myS.cd2 / CD2, '#ff80ab');
            drawSkillBox(ctx, bx + 216, 'R', myS.ult >= ULT_MAX ? '시간정지!' : `${myS.ult}%`, myS.ult / ULT_MAX, '#b3e5fc');
            drawSkillBox(ctx, bx + 288, 'SPACE', myS.dash > 0 ? `${(myS.dash / 1000).toFixed(1)}s` : '대시', 1 - myS.dash / DASH_CD, '#fff59d');
          }

          // 부활 대기
          if (myS && myS.state === 'respawning' && s.status === 'playing') {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, H / 2 - 50, W, 100);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.font = 'bold 28px sans-serif';
            ctx.fillText(`부활까지 ${Math.ceil(myS.respawn / 1000)}초`, W / 2, H / 2 + 8);
          }

          // 관전 안내
          if (spectating) {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(W / 2 - 220, H - 50, 440, 36);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.font = '15px sans-serif';
            ctx.fillText(`관전 중: ${target ? target.name : '-'}  (클릭 / ← → 로 전환)`, W / 2, H - 27);
          }

          // 조준점 (살아있을 때만, 기본 커서는 숨김)
          const aiming = !!myS && myS.state === 'alive' && s.status === 'playing';
          if (aiming && mouse.inside) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2);
            ctx.moveTo(mouse.x - 15, mouse.y);
            ctx.lineTo(mouse.x - 5, mouse.y);
            ctx.moveTo(mouse.x + 5, mouse.y);
            ctx.lineTo(mouse.x + 15, mouse.y);
            ctx.moveTo(mouse.x, mouse.y - 15);
            ctx.lineTo(mouse.x, mouse.y - 5);
            ctx.moveTo(mouse.x, mouse.y + 5);
            ctx.lineTo(mouse.x, mouse.y + 15);
            ctx.stroke();
          }
          const wantCursor = aiming ? 'none' : 'default';
          if (wantCursor !== cursorStyle) {
            cursorStyle = wantCursor;
            c.style.cursor = wantCursor;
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
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', mu);
      canvas?.removeEventListener('mousedown', md);
      canvas?.removeEventListener('mouseenter', me_);
      canvas?.removeEventListener('mouseleave', ml_);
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
        <canvas ref={canvasRef} width={W} height={H} style={{ maxWidth: '100%', border: '1px solid #444' }} />

        {status !== 'playing' && (
          <div
            style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', gap: 12,
            }}
          >
            {status === 'waiting' && (
              <>
                <h2>파티원 모으는 중... (최대 3명)</h2>
                <div style={{ opacity: 0.85, lineHeight: 1.7 }}>
                  WASD 이동 · 마우스 클릭(꾹) 기본공격 · Space 대시<br />
                  Q 산탄 · E 파괴탄(보스 탄 삭제) · R 시간정지(게이지 100%)<br />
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

            {(status === 'won' || status === 'lost') && (
              <>
                <h1 style={{ margin: 0 }}>{status === 'won' ? '🎉 선생님을 잡았다!' : '💀 전멸...'}</h1>
                {result && (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                      <div style={{ fontSize: 84, fontWeight: 900, lineHeight: 1, color: RANK_COLORS[result.rank] || '#fff' }}>
                        {result.rank}
                      </div>
                      <div style={{ textAlign: 'left' }}>
                        <div style={{ fontSize: 12, opacity: 0.7 }}>SCORE</div>
                        <div style={{ fontSize: 40, fontWeight: 800 }}>{result.score.toLocaleString()}</div>
                        {result.won ? (
                          <div style={{ fontSize: 13, opacity: 0.8 }}>남은 체력 보너스 +{result.bonus}</div>
                        ) : (
                          <div style={{ fontSize: 13, opacity: 0.8 }}>보스 남은 체력 {result.bossLeft}%</div>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 14, lineHeight: 1.7 }}>
                      {result.players.map((p, i) => (
                        <div key={i}>
                          <b style={{ color: p.color }}>{p.name}</b> · 준 데미지 {p.dealt.toLocaleString()}
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {isHost ? (
                  <button onClick={() => socketRef.current?.emit('restartParty')} style={{ padding: '10px 24px', fontSize: 18 }}>
                    대기실로 돌아가기
                  </button>
                ) : (
                  <div>파티장이 다시 시작하길 기다리는 중</div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}