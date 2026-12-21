'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';
import Movement from '@/shared/movement';
import { avatar, chalkboard, font, nameTag, panel, roundRect, text } from '@/lib/draw';
import type { Config, Job, Teacher } from '@/lib/types';

type PPlayer = {
  id: string;
  name: string;
  color: string;
  job: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  lives: number;
  state: 'alive' | 'respawning' | 'out';
  inv: boolean;
  dinv: boolean;
  dashing: boolean;
  cdQ: number;
  cdE: number;
  dash: number;
  rapid: number;
  beam: number;
  buff: number;
  aim: number;
  ult: number;
  ultMax: number;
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
  time: number;
  freeze: number;
  wave: [number, number, number] | null;
  players: PPlayer[];
  boss: { x: number; y: number; hp: number; maxHp: number } | null;
  bullets: [number, number, number, number, number, number][];
  // x, y, r, kind(0 기본 1 형광펜 2 백과사전 3 유도탄 4 스킬), vx, vy, 직업 번호
  shots: [number, number, number, number, number, number, number][];
  ev: GameEvent[];
};
type JoinRes = { ok?: boolean; error?: string; teacher?: Teacher; jobs?: Job[]; config?: Config };
type Result = {
  won: boolean;
  score: number;
  bonus: number;
  rank: string;
  time: number;
  bossLeft: number;
  players: { name: string; color: string; job: string; dealt: number }[];
};
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Floater = { x: number; y: number; text: string; color: string; size: number; life: number };
type Trail = { x: number; y: number; color: string; life: number };
type Laser = { x: number; y: number; ang: number; len: number; color: string; life: number };
type Ring = { x: number; y: number; r: number; color: string; life: number; max: number; grow: number };
type Banner = { title: string; sub: string; icon: string; color: string; life: number };
type Ghost = { v: number; last: number; hold: number };

const W = 800;
const H = 600;
const PLAYER_R = 10;
const BOSS_R = 40;
const ZOOM = 1.7;
const BANNER_LIFE = 1.4;
const RANK_COLORS: Record<string, string> = {
  E: '#ef5350',
  D: '#ffa726',
  C: '#ffee58',
  B: '#9ccc65',
  A: '#66bb6a',
};
const POSTIT = ['#fff176', '#f48fb1', '#80deea', '#c5e1a5'];

const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const cssVar = (c: string) => ({ '--c': c }) as CSSProperties;

export default function PartyPage() {
  const { PartyId } = useParams<{ PartyId: string }>();
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const stateRef = useRef<PartyState | null>(null);
  const teacherRef = useRef<Teacher | null>(null);
  const jobsRef = useRef<Job[]>([]);
  const configRef = useRef<Config | null>(null);
  const specIdRef = useRef<string>('');

  const [status, setStatus] = useState<PartyState['status']>('waiting');
  const [hostId, setHostId] = useState('');
  const [myId, setMyId] = useState('');
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [players, setPlayers] = useState<{ id: string; name: string; color: string; job: string }[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const name = localStorage.getItem('playerName') || '익명';
    const jobId = localStorage.getItem('playerJob') || '';
    const socket = createSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('joinParty', { partyId: PartyId, name, job: jobId }, (res: JoinRes) => {
        if (res.error) {
          alert(res.error);
          router.push('/');
          return;
        }
        setMyId(socket.id || '');
        teacherRef.current = res.teacher || null;
        jobsRef.current = res.jobs || [];
        configRef.current = res.config || null;
        setJobs(res.jobs || []);
        setTeacher(res.teacher || null);
      });
    });

    const jobOf = (id: string | undefined) => jobsRef.current.find((j) => j.id === id);
    const dashCd = () => configRef.current?.DASH_CD ?? Movement.DASH_CD;

    // ---------- 클라이언트 상태 ----------
    const local = { x: W / 2, y: H - 130, moveT: 0, dashLeft: 0, dashDx: 0, dashDy: 0, init: false, dashCdAt: 0 };
    // 서버 위치는 왕복 지연(RTT)만큼 늦게 도착한다. 그래서 "지금 내 위치"가 아니라
    // "RTT 전의 내 위치"와 비교해야 대시처럼 빠르게 움직일 때 뒤로 끌려가지 않는다.
    const hist: { t: number; x: number; y: number }[] = [];
    const corr = { x: 0, y: 0 };
    let rtt = 0;
    let newSnap = false;
    const rp = new Map<string, { x: number; y: number }>();
    const rboss = { x: W / 2, y: 90, init: false };
    const ghosts = new Map<string, Ghost>();
    const fx = {
      particles: [] as Particle[],
      floaters: [] as Floater[],
      trails: [] as Trail[],
      lasers: [] as Laser[],
      rings: [] as Ring[],
      banners: [] as Banner[],
      shake: 0,
      hurt: 0,
      flash: 0,
      flashColor: '150,220,255',
      bossHit: 0,
    };
    let stateAt = performance.now();
    let rankShown = 'E';
    let rankPop = 0;
    let resultShown = false;
    let lastHitSfx = 0;
    let rosterKey = '';

    // ---------- 사운드 (WebAudio) ----------
    let actx: AudioContext | null = null;
    const SFX: Record<string, [OscillatorType, number, number, number, number]> = {
      shot: ['square', 900, 600, 0.04, 0.012],
      hit: ['square', 620, 300, 0.06, 0.035],
      big: ['sawtooth', 320, 90, 0.18, 0.08],
      hurt: ['sawtooth', 240, 60, 0.28, 0.13],
      die: ['sawtooth', 300, 40, 0.55, 0.15],
      dash: ['triangle', 300, 1100, 0.08, 0.07],
      skill: ['square', 400, 850, 0.12, 0.05],
      heal: ['sine', 500, 1000, 0.25, 0.07],
      laser: ['sawtooth', 1200, 200, 0.3, 0.07],
      ult: ['sawtooth', 120, 700, 0.45, 0.09],
      freeze: ['sine', 900, 80, 0.7, 0.13],
    };
    // 직업마다 기본 공격 소리 높이가 다름
    const SHOT_PITCH: Record<string, number> = { model: 1, cram: 1.5, notes: 1.25, honor: 0.55, leader: 1.15 };
    const sfx = (kind: string, pitch = 1) => {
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
        o.frequency.setValueAtTime(f0 * pitch, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(1, f1 * pitch), t + dur);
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
      for (let i = 0; i < n && fx.particles.length < 600; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.3 + Math.random() * 0.7);
        const l = life * (0.6 + Math.random() * 0.4);
        fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, color, size });
      }
    };
    const floater = (x: number, y: number, s: string, color: string, size: number) => {
      if (fx.floaters.length < 60) fx.floaters.push({ x, y, text: s, color, size, life: 0.8 });
    };
    const ring = (x: number, y: number, r: number, color: string, life: number, grow = 0.2) => {
      if (fx.rings.length < 40) fx.rings.push({ x, y, r, color, life, max: life, grow });
    };
    const playerOf = (id: string) => stateRef.current?.players.find((p) => p.id === id);
    const colorOf = (id: string) => playerOf(id)?.color || '#ffffff';

    // 체력바 잔상: 맞으면 잠깐 하얗게 남았다가 주르륵 줄어듦
    const ghostOf = (key: string, hp: number, max: number, dt: number) => {
      let g = ghosts.get(key);
      if (!g) {
        g = { v: hp, last: hp, hold: 0 };
        ghosts.set(key, g);
      }
      if (hp < g.last) g.hold = 0.45;
      g.last = hp;
      if (hp >= g.v) {
        g.v = hp;
        g.hold = 0;
      } else if (g.hold > 0) {
        g.hold -= dt;
      } else {
        g.v = Math.max(hp, g.v - Math.max(max * 0.9 * dt, (g.v - hp) * 5 * dt));
      }
      return g.v;
    };

    const drawBar = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      hp: number,
      max: number,
      ghostV: number,
      color: string
    ) => {
      const r = Math.min(h / 2, 4);
      roundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fill();
      ctx.save();
      roundRect(ctx, x, y, w, h, r);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(x, y, w * clampN(ghostV / max, 0, 1), h);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w * clampN(hp / max, 0, 1), h);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, y, w, h * 0.4);
      ctx.restore();
    };

    // ---------- 직업별 탄 모양 ----------
    const drawShot = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      r: number,
      kind: number,
      vx: number,
      vy: number,
      ji: number,
      t: number
    ) => {
      const job = jobsRef.current[ji];
      const id = job?.id || 'model';
      const col = job?.color || '#80deea';
      const ang = Math.atan2(vy, vx);
      const sp = Math.hypot(vx, vy) || 1;

      // 꼬리 (모든 탄 공통, 직업 색)
      const tl = kind === 3 ? 0.06 : 0.035;
      const grad = ctx.createLinearGradient(x - vx * tl, y - vy * tl, x, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, col);
      ctx.strokeStyle = grad;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(2, r * 1.2);
      ctx.beginPath();
      ctx.moveTo(x - vx * tl, y - vy * tl);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineCap = 'butt';

      ctx.save();
      ctx.translate(x, y);

      if (kind === 1) {
        // 형광펜: 반투명한 굵은 형광 획
        ctx.rotate(ang);
        ctx.shadowColor = '#ff80ab';
        ctx.shadowBlur = 14;
        roundRect(ctx, -26, -r * 0.8, 40, r * 1.6, r * 0.8);
        ctx.fillStyle = 'rgba(255,128,171,0.55)';
        ctx.fill();
        ctx.shadowBlur = 0;
        roundRect(ctx, -6, -r * 0.45, 18, r * 0.9, r * 0.45);
        ctx.fillStyle = '#ffd1e3';
        ctx.fill();
      } else if (kind === 2) {
        // 백과사전: 큰 책이 빙글빙글
        ctx.rotate(t * 7 + x * 0.01);
        ctx.fillStyle = '#2e7d32';
        roundRect(ctx, -r, -r * 0.75, r * 2, r * 1.5, 3);
        ctx.fill();
        ctx.fillStyle = '#f1f8e9';
        ctx.fillRect(-r + 3, r * 0.75 - 5, r * 2 - 6, 3);
        ctx.fillStyle = '#ffd54f';
        ctx.fillRect(-r * 0.5, -r * 0.3, r, 3);
        ctx.fillRect(-r * 0.35, r * 0.05, r * 0.7, 2);
        ctx.strokeStyle = '#1b5e20';
        ctx.lineWidth = 2;
        roundRect(ctx, -r, -r * 0.75, r * 2, r * 1.5, 3);
        ctx.stroke();
      } else if (kind === 3) {
        // 유도탄 (요약 정리): 반짝이는 보라 별
        ctx.rotate(t * 10);
        ctx.fillStyle = '#e1bee7';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rr = i % 2 === 0 ? r * 1.6 : r * 0.6;
          const a = (i / 8) * Math.PI * 2;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const big = kind === 4 ? 1.3 : 1;
        if (id === 'model') {
          // 연필
          ctx.rotate(ang);
          ctx.scale(big, big);
          ctx.fillStyle = '#ffca28';
          ctx.fillRect(-9, -2.5, 14, 5);
          ctx.fillStyle = '#e0a800';
          ctx.fillRect(-9, -0.6, 14, 1.2);
          ctx.fillStyle = '#f48fb1';
          ctx.fillRect(-13, -2.5, 3, 5);
          ctx.fillStyle = '#cfd8dc';
          ctx.fillRect(-10, -2.5, 1.5, 5);
          ctx.fillStyle = '#ffe0b2';
          ctx.beginPath();
          ctx.moveTo(5, -2.5);
          ctx.lineTo(11, 0);
          ctx.lineTo(5, 2.5);
          ctx.fill();
          ctx.fillStyle = '#37474f';
          ctx.beginPath();
          ctx.moveTo(9, -0.9);
          ctx.lineTo(11, 0);
          ctx.lineTo(9, 0.9);
          ctx.fill();
        } else if (id === 'cram') {
          // 샤프심: 가늘고 빠른 빛줄기
          ctx.rotate(ang);
          const len = Math.min(26, sp * 0.03);
          ctx.strokeStyle = 'rgba(255,183,77,0.55)';
          ctx.lineWidth = 5 * big;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(4, 0);
          ctx.stroke();
          ctx.strokeStyle = '#fff3e0';
          ctx.lineWidth = 1.8 * big;
          ctx.beginPath();
          ctx.moveTo(-len * 0.8, 0);
          ctx.lineTo(5, 0);
          ctx.stroke();
          ctx.lineCap = 'butt';
        } else if (id === 'notes') {
          // 포스트잇: 알록달록 네모가 팔랑팔랑
          ctx.rotate(t * 9 + (x + y) * 0.05);
          const s = 9 * big;
          ctx.fillStyle = POSTIT[Math.abs(Math.round(x * 0.13 + y * 0.07)) % POSTIT.length];
          ctx.fillRect(-s / 2, -s / 2, s, s);
          ctx.fillStyle = 'rgba(0,0,0,0.15)';
          ctx.fillRect(-s / 2, -s / 2, s, s * 0.25);
        } else if (id === 'honor') {
          // 두꺼운 교과서
          ctx.rotate(t * 5 + x * 0.02);
          const w = 15 * big;
          const h = 11 * big;
          ctx.fillStyle = '#43a047';
          roundRect(ctx, -w / 2, -h / 2, w, h, 2);
          ctx.fill();
          ctx.fillStyle = '#f1f8e9';
          ctx.fillRect(-w / 2 + 2, h / 2 - 3, w - 4, 2);
          ctx.fillStyle = '#ffd54f';
          ctx.fillRect(-w / 4, -h / 4, w / 2, 2);
        } else {
          // 힌트 쪽지: 종이비행기
          ctx.rotate(ang);
          ctx.scale(big, big);
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(-7, -6);
          ctx.lineTo(-3, 0);
          ctx.lineTo(-7, 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#f06292';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(-3, 0);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const handleEvent = (e: GameEvent) => {
      const kind = String(e[0]);
      if (kind === 'bh') {
        const x = Number(e[1]);
        const y = Number(e[2]);
        const dmg = Number(e[3]);
        const job = jobsRef.current[Number(e[4]) || 0];
        const col = job?.color || '#80deea';
        const big = dmg >= 40;
        burst(x, y, big ? 16 : 5, col, big ? 280 : 150, big ? 4 : 2.5, 0.45);
        if (job?.id === 'notes') burst(x, y, 2, POSTIT[Math.floor(Math.random() * 4)], 120, 4, 0.5);
        floater(x + (Math.random() - 0.5) * 24, y - 12, String(dmg), big ? '#ffeb3b' : '#ffffff', big ? 24 : 15);
        fx.bossHit = 1;
        fx.shake = Math.max(fx.shake, big ? 7 : 1.4);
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
        burst(x, y, 12, '#ff5252', 210, 3, 0.5);
        floater(x, y - 18, `-${dmg}`, '#ff5252', 22);
        if (id === socket.id) {
          fx.shake = Math.max(fx.shake, 14);
          fx.hurt = 1;
          sfx('hurt');
        } else {
          fx.shake = Math.max(fx.shake, 3);
        }
      } else if (kind === 'pd') {
        const id = String(e[1]);
        burst(Number(e[2]), Number(e[3]), 30, colorOf(id), 280, 3.5, 0.8);
        ring(Number(e[2]), Number(e[3]), 20, colorOf(id), 0.6, 2.5);
        if (id === socket.id) {
          fx.shake = Math.max(fx.shake, 22);
          sfx('die');
        }
      } else if (kind === 'fz') {
        burst(Number(e[1]), Number(e[2]), 40, '#b3e5fc', 320, 3.5, 0.9);
        fx.flash = 1;
        fx.flashColor = '150,220,255';
        fx.shake = Math.max(fx.shake, 10);
        sfx('freeze');
      } else if (kind === 'dash') {
        if (String(e[1]) !== socket.id) {
          burst(Number(e[2]), Number(e[3]), 6, '#ffffff', 120, 2.5, 0.3);
          ring(Number(e[2]), Number(e[3]), 10, 'rgba(255,255,255,0.8)', 0.25, 1.5);
        }
      } else if (kind === 'lz') {
        const id = String(e[1]);
        fx.lasers.push({ x: Number(e[2]), y: Number(e[3]), ang: Number(e[4]), len: Number(e[5]), color: colorOf(id), life: 0.3 });
        fx.shake = Math.max(fx.shake, 5);
        if (id !== socket.id) sfx('laser');
      } else if (kind === 'br') {
        const x = Number(e[2]);
        const y = Number(e[3]);
        ring(x, y, Number(e[4]), '#e1bee7', 0.45, 0.25);
        burst(x, y, 24, '#e1bee7', 230, 3, 0.4);
      } else if (kind === 'gd') {
        ring(Number(e[2]), Number(e[3]), 24, '#fff59d', 0.5, 0.4);
      } else if (kind === 'hl') {
        const x = Number(e[2]);
        const y = Number(e[3]);
        floater(x, y - 18, `+${e[4]}`, '#69f0ae', 22);
        burst(x, y, 12, '#69f0ae', 120, 3, 0.6);
        if (String(e[1]) === socket.id) sfx('heal');
      } else if (kind === 'rv') {
        if (String(e[1]) === socket.id) sfx('heal');
      } else if (kind === 'cv') {
        const x = Number(e[2]);
        const y = Number(e[3]);
        ring(x, y, 40, '#ce93d8', 0.7, 12);
        fx.flash = 0.8;
        fx.flashColor = '206,147,216';
        floater(x, y - 30, `요약! ${e[4]}개`, '#e1bee7', 22);
      } else if (kind === 'ult') {
        const id = String(e[1]);
        const x = Number(e[2]);
        const y = Number(e[3]);
        const type = String(e[4]);
        const p = playerOf(id);
        const job = jobOf(p?.job);
        fx.banners.push({
          title: `${job?.ult.name || '궁극기'}!`,
          sub: p?.name || '',
          icon: job?.icon || '★',
          color: job?.color || '#ffd54f',
          life: BANNER_LIFE,
        });
        if (fx.banners.length > 2) fx.banners.shift();
        sfx('ult');
        fx.shake = Math.max(fx.shake, 8);
        burst(x, y, 30, job?.color || '#fff', 300, 3.5, 0.6);
        if (type === 'timeStop') sfx('freeze', 2);
        if (type === 'beam') sfx('laser', 0.6);
        if (type === 'fortress') {
          ring(x, y, 30, '#ffd54f', 0.8, 10);
          fx.flash = 0.6;
          fx.flashColor = '255,213,79';
        }
        if (type === 'rally') {
          ring(x, y, 30, '#69f0ae', 0.8, 12);
          fx.flash = 0.6;
          fx.flashColor = '105,240,174';
        }
      }
    };

    socket.on('partyState', (s: PartyState) => {
      stateRef.current = s;
      stateAt = performance.now();
      newSnap = true;
      setStatus(s.status);
      setHostId(s.hostId);
      const key = s.players.map((p) => p.id + p.job + p.name).join('|');
      if (key !== rosterKey) {
        rosterKey = key;
        setPlayers(s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, job: p.job })));
      }
      for (const e of s.ev || []) handleEvent(e);

      if (s.status === 'won' || s.status === 'lost') {
        if (!resultShown) {
          resultShown = true;
          setResult({
            won: s.status === 'won',
            score: s.score,
            bonus: s.bonus,
            rank: s.rank,
            time: s.time,
            bossLeft: s.boss ? Math.max(0, Math.round((s.boss.hp / s.boss.maxHp) * 100)) : 0,
            players: s.players.map((p) => ({ name: p.name, color: p.color, job: p.job, dealt: p.dealt })),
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
      KeyW: 'up',
      ArrowUp: 'up',
      KeyS: 'down',
      ArrowDown: 'down',
      KeyA: 'left',
      ArrowLeft: 'left',
      KeyD: 'right',
      ArrowRight: 'right',
    };
    const skillMap: Record<string, 'q' | 'e' | 'r'> = { KeyQ: 'q', KeyE: 'e', KeyR: 'r' };

    const mouse = { x: W / 2, y: 0, inside: false };
    const toCanvas = (e: MouseEvent) => {
      const c = canvasRef.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * W;
      mouse.y = ((e.clientY - r.top) / r.height) * H;
    };
    const aimAngle = () => Math.atan2(mouse.y - local.y, mouse.x - local.x);
    const meNow = () => stateRef.current?.players.find((p) => p.id === socket.id);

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
      // 서버가 알려준 쿨타임도 끝났을 때만 (서버가 대시를 거부하면 뒤로 끌려감)
      if (now < local.dashCdAt || local.dashLeft > 0 || (meNow()?.dash ?? 0) > 0) return;
      const fromX = local.x;
      const fromY = local.y;
      if (!Movement.startDash(local, keys)) return;
      local.dashCdAt = now + dashCd();
      burst(fromX, fromY, 8, '#ffffff', 140, 2.5, 0.3);
      ring(fromX, fromY, 10, 'rgba(255,255,255,0.8)', 0.25, 1.5);
      sfx('dash');
      socket.emit('dash');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const s = stateRef.current;
      const me = meNow();

      if (me && me.state === 'out') {
        if (code === 'ArrowLeft' || code === 'KeyA') {
          e.preventDefault();
          if (!e.repeat) cycleSpec(-1);
          return;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
          e.preventDefault();
          if (!e.repeat) cycleSpec(1);
          return;
        }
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
        const job = jobOf(me.job);
        if (sk === 'q' && me.cdQ > 0) return;
        if (sk === 'e' && me.cdE > 0) return;
        if (sk === 'r') {
          if (me.ult < me.ultMax || me.beam > 0) return;
          if (job?.ult.type === 'timeStop' && (s.wave || s.freeze > 0)) return;
        }
        const ang = aimAngle();
        socket.emit('skill', { key: sk, angle: ang });
        if (sk !== 'r') {
          const type = sk === 'q' ? job?.q.type : job?.e.type;
          sfx(type === 'laser' ? 'laser' : 'skill');
          fx.shake = Math.max(fx.shake, 2);
          burst(local.x + Math.cos(ang) * 14, local.y + Math.sin(ang) * 14, 10, job?.color || '#80deea', 180, 3, 0.35);
        }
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
      socket.emit('partyInput', keys);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const md = (e: MouseEvent) => {
      if (e.button !== 0) return;
      toCanvas(e);
      const me = meNow();
      if (me && me.state === 'out') cycleSpec(1);
    };
    const mm = (e: MouseEvent) => toCanvas(e);
    const me_ = () => {
      mouse.inside = true;
    };
    const ml_ = () => {
      mouse.inside = false;
    };
    const canvas = canvasRef.current;
    canvas?.addEventListener('mousedown', md);
    canvas?.addEventListener('mouseenter', me_);
    canvas?.addEventListener('mouseleave', ml_);
    window.addEventListener('mousemove', mm);

    // 왕복 지연(RTT) 측정: 1초마다
    const pingTimer = setInterval(() => {
      const t0 = performance.now();
      socket.emit('png', () => {
        const sample = performance.now() - t0;
        rtt = rtt ? rtt * 0.8 + sample * 0.2 : sample;
      });
    }, 1000);

    // 기본 공격: 살아있는 동안 항상 마우스 방향으로 자동 연사 (클릭 필요 없음).
    // 각도가 바뀔 때만 다시 보내고, 죽거나 전투가 끝나면 반드시 stopShoot.
    let shootingSent = false;
    let sentAngle = 0;
    let sentAt = 0;
    let lastShotFx = 0;
    const shootTimer = setInterval(() => {
      const s = stateRef.current;
      const me = meNow();
      const can = !!s && s.status === 'playing' && !!me && me.state === 'alive';
      const now = Date.now();
      if (!can) {
        if (shootingSent) {
          socket.emit('stopShoot');
          shootingSent = false;
        }
        return;
      }
      const ang = aimAngle();
      if (!shootingSent || Math.abs(ang - sentAngle) > 0.02 || now - sentAt > 250) {
        socket.emit('shoot', { angle: ang });
        shootingSent = true;
        sentAngle = ang;
        sentAt = now;
      }
      // 발사음/총구 이펙트는 직업 연사 속도에 맞춰 화면에서만
      const job = jobOf(me.job);
      const cd = (job?.basic.cd ?? 250) / (me.rapid > 0 ? 1.7 : 1);
      if (now - lastShotFx >= cd) {
        lastShotFx = now;
        sfx('shot', SHOT_PITCH[me.job] ?? 1);
        burst(local.x + Math.cos(ang) * 14, local.y + Math.sin(ang) * 14, 2, job?.color || '#80deea', 110, 2, 0.18);
      }
    }, 30);

    // ---------- 렌더 ----------
    let raf = 0;
    let lastT = performance.now();
    let cursorStyle = '';

    // 스킬 칸: 쿨타임은 시계 방향으로 걷히는 어두운 부채꼴
    const drawSlot = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      size: number,
      key: string,
      icon: string,
      label: string,
      left: number,
      max: number,
      color: string,
      active = false
    ) => {
      const ready = left <= 0;
      roundRect(ctx, x, y, size, size, 12);
      ctx.fillStyle = 'rgba(8,16,13,0.78)';
      ctx.fill();
      if (ready || active) {
        ctx.save();
        roundRect(ctx, x, y, size, size, 12);
        ctx.clip();
        const g = ctx.createLinearGradient(x, y, x, y + size);
        g.addColorStop(0, color + '55');
        g.addColorStop(1, color + '11');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, size, size);
        ctx.restore();
      }
      ctx.font = `${Math.round(size * 0.42)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = ready || active ? 1 : 0.5;
      ctx.fillText(icon, x + size / 2, y + size / 2 + 1);
      ctx.globalAlpha = 1;
      ctx.textBaseline = 'alphabetic';
      if (!ready && max > 0) {
        const f = clampN(left / max, 0, 1);
        ctx.save();
        roundRect(ctx, x, y, size, size, 12);
        ctx.clip();
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.beginPath();
        ctx.moveTo(x + size / 2, y + size / 2);
        ctx.arc(x + size / 2, y + size / 2, size, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        text(ctx, (left / 1000).toFixed(1), x + size / 2, y + size / 2 + 6, 17, '#fff');
      }
      roundRect(ctx, x, y, size, size, 12);
      ctx.lineWidth = ready || active ? 2 : 1.5;
      ctx.strokeStyle = ready || active ? color : 'rgba(255,255,255,0.15)';
      ctx.stroke();
      // 키 표시
      roundRect(ctx, x - 4, y - 6, Math.max(18, key.length * 8 + 8), 16, 5);
      ctx.fillStyle = '#0b1012';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      text(ctx, key, x - 4 + Math.max(18, key.length * 8 + 8) / 2, y + 6, 11, '#f6f2e4', 'center', 0);
      text(ctx, label, x + size / 2, y + size + 13, 11, ready || active ? '#f6f2e4' : 'rgba(246,242,228,0.55)', 'center', 2);
    };

    const draw = (t: number) => {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;
      const tSec = t / 1000;
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      const s = stateRef.current;

      if (c && ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        chalkboard(ctx, W, H);

        if (s) {
          const nowMs = Date.now();
          const k = 1 - Math.exp(-dt * 20);
          const myS = s.players.find((p) => p.id === socket.id);
          const myJob = jobOf(myS?.job);
          const frozen = s.freeze > 0;

          // 다른 플레이어 보간
          for (const p of s.players) {
            let r = rp.get(p.id);
            if (!r) {
              r = { x: p.x, y: p.y };
              rp.set(p.id, r);
            }
            if (Math.hypot(p.x - r.x, p.y - r.y) > 120) {
              r.x = p.x;
              r.y = p.y;
            } else {
              r.x += (p.x - r.x) * k;
              r.y += (p.y - r.y) * k;
            }
          }

          // 내 캐릭터 예측 이동 (서버와 같은 shared/movement.js)
          if (myS) {
            const pt = performance.now();
            if (!local.init || myS.state !== 'alive' || s.status !== 'playing') {
              local.x = myS.x;
              local.y = myS.y;
              local.moveT = 0;
              local.dashLeft = 0;
              local.init = true;
              hist.length = 0;
              corr.x = corr.y = 0;
            } else {
              Movement.step(local, keys, dt, myJob?.move ?? 1);

              // 새 스냅샷이 오면: RTT 전 내 위치와 서버 위치의 차이만 보정
              if (newSnap && hist.length) {
                const want = pt - rtt - 17; // 서버 틱 절반만큼 더 과거
                let h = hist[0];
                for (const e of hist) {
                  if (e.t <= want) h = e;
                  else break;
                }
                const ex = myS.x - h.x;
                const ey = myS.y - h.y;
                const err = Math.hypot(ex, ey);
                if (err > 220) {
                  local.x += ex;
                  local.y += ey;
                  for (const e of hist) {
                    e.x += ex;
                    e.y += ey;
                  }
                  corr.x = corr.y = 0;
                } else if (err > 2) {
                  corr.x = ex;
                  corr.y = ey;
                } else {
                  corr.x = corr.y = 0;
                }
              }
              // 보정은 몇 프레임에 나눠서 부드럽게
              const a = Math.min(1, dt * 10);
              const cx = corr.x * a;
              const cy = corr.y * a;
              if (cx || cy) {
                local.x = clampN(local.x + cx, PLAYER_R, W - PLAYER_R);
                local.y = clampN(local.y + cy, PLAYER_R, H - PLAYER_R);
                corr.x -= cx;
                corr.y -= cy;
                for (const e of hist) {
                  e.x += cx;
                  e.y += cy;
                }
              }
            }
            hist.push({ t: pt, x: local.x, y: local.y });
            while (hist.length && pt - hist[0].t > 1500) hist.shift();
            newSnap = false;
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
          const aimOf = (p: PPlayer) => (p.id === socket.id ? aimAngle() : p.aim);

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
          for (const l of fx.lasers) l.life -= dt;
          fx.lasers = fx.lasers.filter((l) => l.life > 0);
          for (const r of fx.rings) r.life -= dt;
          fx.rings = fx.rings.filter((r) => r.life > 0);
          for (const b of fx.banners) b.life -= dt;
          fx.banners = fx.banners.filter((b) => b.life > 0);
          for (const p of s.players) {
            const dashing = p.id === socket.id ? local.dashLeft > 0 : p.dashing;
            if (p.state === 'alive' && dashing && fx.trails.length < 80) {
              const pos = posOf(p);
              fx.trails.push({ x: pos.x, y: pos.y, color: p.color, life: 0.3 });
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
            chalkboard(ctx, W, H);
          }
          if (frozen) {
            ctx.fillStyle = 'rgba(120,190,255,0.12)';
            ctx.fillRect(0, 0, W, H);
          }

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
            ctx.strokeStyle = 'rgba(255,255,255,0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(wx, wy, Math.max(0, wr - 14), 0, Math.PI * 2);
            ctx.stroke();
          }

          // 보스
          if (s.boss) {
            const bossR = BOSS_R + fx.bossHit * 4;
            const tc = teacherRef.current;
            const phase2 = s.boss.hp < s.boss.maxHp / 2;
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.beginPath();
            ctx.ellipse(rboss.x, rboss.y + bossR * 0.95, bossR * 0.9, bossR * 0.3, 0, 0, Math.PI * 2);
            ctx.fill();
            if (phase2 && !frozen) {
              const g = ctx.createRadialGradient(rboss.x, rboss.y, bossR * 0.8, rboss.x, rboss.y, bossR * 1.7);
              g.addColorStop(0, 'rgba(255,60,60,0.35)');
              g.addColorStop(1, 'rgba(255,60,60,0)');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(rboss.x, rboss.y, bossR * 1.7, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = frozen ? '#90caf9' : tc?.color || '#f55';
            ctx.beginPath();
            ctx.arc(rboss.x, rboss.y, bossR, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.beginPath();
            ctx.arc(rboss.x - bossR * 0.3, rboss.y - bossR * 0.35, bossR * 0.42, 0, Math.PI * 2);
            ctx.fill();
            // 안경
            ctx.strokeStyle = '#1b1b1b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(rboss.x - 13, rboss.y - 6, 9, 0, Math.PI * 2);
            ctx.moveTo(rboss.x + 22, rboss.y - 6);
            ctx.arc(rboss.x + 13, rboss.y - 6, 9, 0, Math.PI * 2);
            ctx.moveTo(rboss.x - 4, rboss.y - 6);
            ctx.lineTo(rboss.x + 4, rboss.y - 6);
            ctx.stroke();
            if (fx.bossHit > 0) {
              ctx.globalAlpha = fx.bossHit * 0.6;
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
            text(ctx, tc?.subject || '', rboss.x, rboss.y + 22, 14, '#fff');
          }

          // 보스 탄 (속도로 외삽해서 부드럽게). 피해 2짜리는 주황색
          const sinceState = Math.min(0.06, (performance.now() - stateAt) / 1000);
          const eb = frozen ? 0 : sinceState;
          for (const [x, y, r, vx, vy, dmg] of s.bullets) {
            const bx = x + vx * eb;
            const by = y + vy * eb;
            ctx.fillStyle = frozen ? '#b3e5fc' : dmg >= 2 ? '#ff7043' : '#ffee58';
            ctx.beginPath();
            ctx.arc(bx, by, r + 1.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fffde7';
            ctx.beginPath();
            ctx.arc(bx, by, r * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // 플레이어 공격 (직업별 모양)
          for (const [x, y, r, kind, vx, vy, ji] of s.shots) {
            drawShot(ctx, x + vx * sinceState, y + vy * sinceState, r, kind, vx, vy, ji, tSec);
          }

          // 올나이트 레이저 (지속형)
          for (const p of s.players) {
            if (p.state !== 'alive' || p.beam <= 0) continue;
            const pos = posOf(p);
            const ang = aimOf(p);
            const len = 1100;
            const ex = pos.x + Math.cos(ang) * len;
            const ey = pos.y + Math.sin(ang) * len;
            const wob = 1 + Math.sin(tSec * 40) * 0.15;
            ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(255,152,0,0.35)';
            ctx.lineWidth = 44 * wob;
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255,213,79,0.85)';
            ctx.lineWidth = 22 * wob;
            ctx.stroke();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 8 * wob;
            ctx.stroke();
            ctx.lineCap = 'butt';
            if (Math.random() < 0.6) burst(pos.x + Math.cos(ang) * 16, pos.y + Math.sin(ang) * 16, 1, '#ffcc80', 200, 3, 0.25);
          }

          // 레이저 (마감 임박)
          for (const l of fx.lasers) {
            const a = l.life / 0.3;
            ctx.globalAlpha = a;
            ctx.lineCap = 'round';
            ctx.strokeStyle = l.color;
            ctx.lineWidth = 18 * a + 4;
            ctx.beginPath();
            ctx.moveTo(l.x, l.y);
            ctx.lineTo(l.x + Math.cos(l.ang) * l.len, l.y + Math.sin(l.ang) * l.len);
            ctx.stroke();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 4 * a + 1;
            ctx.stroke();
            ctx.lineCap = 'butt';
          }
          ctx.globalAlpha = 1;

          // 원형 이펙트
          for (const r of fx.rings) {
            const a = r.life / r.max;
            ctx.globalAlpha = a;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 3 + (1 - a) * 2;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r * (1 + (1 - a) * r.grow), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;

          // 대시 잔상
          for (const tr of fx.trails) {
            ctx.globalAlpha = (tr.life / 0.3) * 0.45;
            ctx.fillStyle = tr.color;
            ctx.beginPath();
            ctx.arc(tr.x, tr.y, PLAYER_R + 1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // 플레이어
          for (const p of s.players) {
            if (p.state !== 'alive') continue;
            const pos = posOf(p);
            const pj = jobOf(p.job);
            const isMe = p.id === socket.id;
            // 직업 오라
            if (p.rapid > 0) {
              ctx.strokeStyle = `rgba(255,183,77,${0.5 + 0.4 * Math.sin(nowMs / 60)})`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(pos.x, pos.y, PLAYER_R + 6, 0, Math.PI * 2);
              ctx.stroke();
            }
            if (p.buff > 0) {
              ctx.save();
              ctx.translate(pos.x, pos.y);
              ctx.rotate(tSec * 3);
              ctx.strokeStyle = '#ffd54f';
              ctx.lineWidth = 3;
              ctx.setLineDash([6, 5]);
              ctx.beginPath();
              ctx.arc(0, 0, PLAYER_R + 8, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
            }
            if (p.dinv && !p.inv) {
              // 대시 무적: 반투명 흰 막 (깜빡이지 않음)
              ctx.fillStyle = 'rgba(255,255,255,0.18)';
              ctx.beginPath();
              ctx.arc(pos.x, pos.y, PLAYER_R + 5, 0, Math.PI * 2);
              ctx.fill();
            }
            const blink = p.inv && Math.floor(nowMs / 90) % 2 === 0; // 피격/스킬 무적만 깜빡임
            if (!blink) {
              avatar(ctx, pos.x, pos.y, PLAYER_R + 2, p.color, pj?.icon || '', isMe);
              if (isMe) {
                const ang = aimAngle();
                ctx.strokeStyle = 'rgba(255,255,255,0.8)';
                ctx.lineWidth = 3;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(pos.x + Math.cos(ang) * 15, pos.y + Math.sin(ang) * 15);
                ctx.lineTo(pos.x + Math.cos(ang) * 22, pos.y + Math.sin(ang) * 22);
                ctx.stroke();
                ctx.lineCap = 'butt';
              }
              // 실제 피격 판정 점
              ctx.fillStyle = '#fff';
              ctx.strokeStyle = '#000';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.arc(pos.x, pos.y + 4, 2.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
            // 머리 위 체력바 (잔상 포함)
            const gv = ghostOf('h:' + p.id, p.hp, p.maxHp, dt);
            drawBar(ctx, pos.x - 18, pos.y - 24, 36, 5, p.hp, p.maxHp, gv, p.hp <= 3 ? '#ef5350' : '#66bb6a');
            nameTag(ctx, p.name, pos.x, pos.y - 29, isMe ? '#ffd54f' : '#fff');
          }

          // 파티클
          for (const p of fx.particles) {
            ctx.globalAlpha = Math.max(0, p.life / p.max);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
          }
          ctx.globalAlpha = 1;

          // 데미지 숫자
          for (const f of fx.floaters) {
            ctx.globalAlpha = Math.min(1, f.life / 0.4);
            text(ctx, f.text, f.x, f.y, f.size, f.color, 'center', 4);
          }
          ctx.globalAlpha = 1;

          ctx.restore();

          // ---------- 화면 전체 효과 ----------
          if (fx.flash > 0) {
            ctx.fillStyle = `rgba(${fx.flashColor},${fx.flash * 0.4})`;
            ctx.fillRect(0, 0, W, H);
          }
          const lowPulse =
            myS && myS.state === 'alive' && myS.hp <= 3 && s.status === 'playing' ? 0.18 + 0.1 * Math.sin(nowMs / 150) : 0;
          const vig = Math.max(fx.hurt * 0.6, lowPulse);
          if (vig > 0) {
            const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
            g.addColorStop(0, 'rgba(255,0,0,0)');
            g.addColorStop(1, `rgba(255,0,0,${vig})`);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
          }

          // 궁극기 컷인 배너
          for (const b of fx.banners) {
            const age = BANNER_LIFE - b.life;
            const inT = clampN(age / 0.22, 0, 1);
            const ease = 1 - Math.pow(1 - inT, 3);
            const alpha = Math.min(1, b.life / 0.3);
            const y = H * 0.4;
            const off = (1 - ease) * -W;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.beginPath();
            ctx.moveTo(off - 20, y - 40);
            ctx.lineTo(off + W + 40, y - 52);
            ctx.lineTo(off + W + 40, y + 34);
            ctx.lineTo(off - 20, y + 46);
            ctx.fill();
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.moveTo(off - 20, y - 32);
            ctx.lineTo(off + W + 40, y - 44);
            ctx.lineTo(off + W + 40, y + 26);
            ctx.lineTo(off - 20, y + 38);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.25)';
            ctx.fillRect(off, y - 30, W, 4);
            ctx.font = '40px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(b.icon, off + W / 2 - 150 + (1 - ease) * 60, y + 2);
            ctx.textBaseline = 'alphabetic';
            text(ctx, b.title, off + W / 2 + 20, y + 14, 40, '#fff', 'center', 6);
            text(ctx, b.sub, off + W / 2 + 20, y + 34, 14, 'rgba(255,255,255,0.85)', 'center', 3);
            ctx.globalAlpha = 1;
          }

          // ---------- HUD ----------
          // 등급 + 점수 (왼쪽 위)
          panel(ctx, 8, 8, 164, 54, 12);
          const rc = RANK_COLORS[s.rank] || '#fff';
          if (s.rank !== rankShown) {
            rankShown = s.rank;
            rankPop = 1;
          }
          ctx.save();
          ctx.translate(37, 35);
          const sc = 1 + rankPop * 0.5;
          ctx.scale(sc, sc);
          roundRect(ctx, -19, -19, 38, 38, 9);
          ctx.fillStyle = rc + '33';
          ctx.fill();
          ctx.strokeStyle = rc;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.font = font(28);
          ctx.fillStyle = rc;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(s.rank, 0, 2);
          ctx.textBaseline = 'alphabetic';
          ctx.restore();
          text(ctx, 'SCORE', 66, 27, 11, 'rgba(246,242,228,0.6)', 'left', 0);
          text(ctx, s.score.toLocaleString(), 66, 50, 22, '#fff', 'left', 0);

          // 보스 (가운데 위)
          if (s.boss) {
            const tc = teacherRef.current;
            const phase2 = s.boss.hp < s.boss.maxHp / 2;
            panel(ctx, 190, 8, 420, 52, 12);
            text(ctx, tc?.name || '', 204, 28, 16, tc?.color || '#fff', 'left', 2);
            if (phase2) {
              roundRect(ctx, 536, 15, 64, 18, 9);
              ctx.fillStyle = 'rgba(239,83,80,0.85)';
              ctx.fill();
              text(ctx, '2페이즈', 568, 28, 11, '#fff', 'center', 0);
            }
            const pct = Math.max(0, Math.ceil((s.boss.hp / s.boss.maxHp) * 100));
            text(ctx, `${pct}%`, phase2 ? 526 : 596, 28, 13, 'rgba(246,242,228,0.8)', 'right', 0);
            const gv = ghostOf('boss', s.boss.hp, s.boss.maxHp, dt);
            drawBar(ctx, 204, 36, 392, 14, s.boss.hp, s.boss.maxHp, gv, frozen ? '#81d4fa' : '#e53935');
          }
          if (frozen) {
            panel(ctx, 320, 66, 160, 26, 13, 0.5);
            text(ctx, `⏸ 시간 정지 ${(s.freeze / 1000).toFixed(1)}`, 400, 84, 15, '#b3e5fc', 'center', 0);
          }

          // 파티원 (왼쪽)
          s.players.forEach((p, i) => {
            const y = 70 + i * 46;
            const pj = jobOf(p.job);
            panel(ctx, 8, y, 164, 40, 10, 0.55);
            ctx.globalAlpha = p.state === 'out' ? 0.4 : 1;
            avatar(ctx, 28, y + 20, 11, p.color, pj?.icon || '', p.id === socket.id);
            text(ctx, p.name, 46, y + 15, 12, p.id === socket.id ? '#ffd54f' : '#fff', 'left', 0);
            const hearts = p.state === 'out' ? '탈락' : '♥'.repeat(Math.max(0, p.lives));
            text(ctx, hearts, 164, y + 15, 11, '#f48fb1', 'right', 0);
            const gv = ghostOf('p:' + p.id, p.hp, p.maxHp, dt);
            drawBar(ctx, 46, y + 21, 116, 7, p.state === 'alive' ? p.hp : 0, p.maxHp, gv, p.hp <= 3 ? '#ef5350' : '#66bb6a');
            // 궁극기 게이지
            const uf = clampN(p.ult / (p.ultMax || 200), 0, 1);
            roundRect(ctx, 46, y + 31, 116, 3, 1.5);
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fill();
            ctx.fillStyle = uf >= 1 ? '#ffd54f' : 'rgba(255,213,79,0.6)';
            ctx.fillRect(46, y + 31, 116 * uf, 3);
            if (p.state === 'respawning') text(ctx, `${Math.ceil(p.respawn / 1000)}`, 28, y + 25, 14, '#fff');
            ctx.globalAlpha = 1;
          });

          // 내 스킬바 (아래 가운데)
          if (myS && myS.state !== 'out' && s.status === 'playing' && myJob) {
            // 내 캐릭터가 스킬바 근처로 내려오면 스킬바를 흐리게
            const near = myS.state === 'alive' && local.y > H - 115 && Math.abs(local.x - W / 2) < 200;
            ctx.globalAlpha = near ? 0.3 : 1;
            const S = 52;
            const R = 62;
            const gap = 10;
            const total = S * 4 + R + gap * 4;
            let x = W / 2 - total / 2;
            const yS = H - 76;
            drawSlot(ctx, x, yS + (R - S), S, '자동', myJob.icon, myS.rapid > 0 ? `밤샘 ${(myS.rapid / 1000).toFixed(1)}` : myJob.basic.name, 0, 0, myJob.color, myS.rapid > 0);
            x += S + gap;
            drawSlot(ctx, x, yS + (R - S), S, 'Q', myJob.q.type === 'heal' ? '💚' : myJob.q.type === 'guard' ? '🛡️' : myJob.q.type === 'barrier' ? '📓' : myJob.q.type === 'rapid' ? '🌙' : '✨', myJob.q.name, myS.cdQ, myJob.q.cd, myJob.color);
            x += S + gap;
            drawSlot(ctx, x, yS + (R - S), S, 'E', myJob.e.type === 'laser' ? '🔥' : myJob.e.type === 'shield' ? '🤝' : myJob.e.type === 'big' ? '📕' : myJob.e.type === 'breaker' ? '🖍️' : '💥', myJob.e.name, myS.cdE, myJob.e.cd, '#ff80ab');
            x += S + gap;
            // R: 게이지가 원형으로 차오름
            const uf = clampN(myS.ult / (myS.ultMax || 200), 0, 1);
            const ready = uf >= 1 && myS.beam <= 0;
            if (ready) {
              const pulse = 0.5 + 0.5 * Math.sin(nowMs / 160);
              ctx.shadowColor = '#ffd54f';
              ctx.shadowBlur = 12 + pulse * 14;
            }
            drawSlot(ctx, x, yS, R, 'R', myJob.icon, myJob.ult.name, ready ? 0 : 1, 0, '#ffd54f', myS.beam > 0);
            ctx.shadowBlur = 0;
            if (!ready) {
              ctx.strokeStyle = '#ffd54f';
              ctx.lineWidth = 4;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(x + R / 2, yS + R / 2, R / 2 - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * uf);
              ctx.stroke();
              ctx.lineCap = 'butt';
              text(ctx, `${Math.floor(uf * 100)}%`, x + R / 2, yS + R / 2 + 6, 16, '#fff');
            } else {
              text(ctx, 'READY', x + R / 2, yS + R - 6, 11, '#ffd54f', 'center', 3);
            }
            x += R + gap;
            drawSlot(ctx, x, yS + (R - S), S, 'SPACE', '💨', '대시', myS.dash, dashCd(), '#fff59d');
            ctx.globalAlpha = 1;
          }

          // 부활 대기
          if (myS && myS.state === 'respawning' && s.status === 'playing') {
            panel(ctx, W / 2 - 150, H / 2 - 40, 300, 80, 16, 0.7);
            text(ctx, `부활까지 ${Math.ceil(myS.respawn / 1000)}초`, W / 2, H / 2 + 10, 30, '#fff');
          }

          // 관전 안내
          if (spectating) {
            panel(ctx, W / 2 - 210, H - 52, 420, 36, 18, 0.7);
            text(ctx, `👀 관전 중: ${target ? target.name : '-'}   (클릭 / ← → 로 전환)`, W / 2, H - 28, 15, '#fff', 'center', 0);
          }

          // 조준점
          const aiming = !!myS && myS.state === 'alive' && s.status === 'playing';
          if (aiming && mouse.inside) {
            const col = myJob?.color || '#fff';
            ctx.strokeStyle = 'rgba(0,0,0,0.6)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = col;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2);
            ctx.moveTo(mouse.x - 16, mouse.y);
            ctx.lineTo(mouse.x - 5, mouse.y);
            ctx.moveTo(mouse.x + 5, mouse.y);
            ctx.lineTo(mouse.x + 16, mouse.y);
            ctx.moveTo(mouse.x, mouse.y - 16);
            ctx.lineTo(mouse.x, mouse.y - 5);
            ctx.moveTo(mouse.x, mouse.y + 5);
            ctx.lineTo(mouse.x, mouse.y + 16);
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
      clearInterval(pingTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', mm);
      canvas?.removeEventListener('mousedown', md);
      canvas?.removeEventListener('mouseenter', me_);
      canvas?.removeEventListener('mouseleave', ml_);
      socket.disconnect();
    };
  }, [PartyId, router]);

  const isHost = myId !== '' && myId === hostId;
  const jobOf = (id: string) => jobs.find((j) => j.id === id);
  const maxDealt = Math.max(1, ...(result?.players.map((p) => p.dealt) ?? [1]));

  return (
    <main className="page battle">
      <header className="topbar">
        <div className="row">
          <span className="logo" style={{ fontSize: 22 }}>
            {teacher ? <span style={{ color: teacher.color }}>{teacher.name}</span> : '…'} 보스전
          </span>
          <span className="chip">
            파티 코드 <code>{PartyId}</code>
          </span>
        </div>
        <div className="row">
          <button
            className="btn"
            onClick={() => {
              navigator.clipboard.writeText(location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? '✅ 복사됨' : '🔗 초대 링크 복사'}
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              socketRef.current?.emit('leaveParty');
              router.push('/');
            }}
          >
            나가기
          </button>
        </div>
      </header>

      <div className="stage board-frame">
        <canvas ref={canvasRef} width={W} height={H} />

        {status !== 'playing' && (
          <div className="overlay">
            {status === 'waiting' && (
              <div className="overlay-card">
                <h2>파티원 모으는 중</h2>
                <div className="slots">
                  {[0, 1, 2].map((i) => {
                    const p = players[i];
                    if (!p)
                      return (
                        <div key={i} className="slot empty-slot">
                          빈 자리
                          <small>링크로 초대해봐</small>
                        </div>
                      );
                    const j = jobOf(p.job);
                    return (
                      <div key={p.id} className="slot" style={cssVar(p.color)}>
                        {p.id === hostId && <span className="crown">👑</span>}
                        <span className="ic">{j?.icon}</span>
                        <span style={{ color: p.id === myId ? '#ffd54f' : undefined }}>{p.name}</span>
                        <small>{j?.name}</small>
                      </div>
                    );
                  })}
                </div>
                <div className="controls">
                  <span>
                    <span className="kbd">WASD</span> 이동
                  </span>
                  <span>
                    <span className="kbd">마우스</span> 조준 (자동 공격)
                  </span>
                  <span>
                    <span className="kbd">SPACE</span> 대시
                  </span>
                  <span>
                    <span className="kbd">Q</span>
                    <span className="kbd">E</span> 스킬
                  </span>
                  <span>
                    <span className="kbd">R</span> 궁극기
                  </span>
                </div>
                {isHost ? (
                  <button className="btn btn-primary btn-lg" onClick={() => socketRef.current?.emit('startParty')}>
                    ⚔️ 전투 시작
                  </button>
                ) : (
                  <div className="muted">파티장이 시작하길 기다리는 중…</div>
                )}
              </div>
            )}

            {(status === 'won' || status === 'lost') && (
              <div className="overlay-card">
                <h2>{status === 'won' ? '🎉 선생님을 잡았다!' : '💀 전멸…'}</h2>
                {result && (
                  <>
                    <div className="result-head">
                      <div className="rank-big" style={{ color: RANK_COLORS[result.rank] || '#fff' }}>
                        {result.rank}
                      </div>
                      <div style={{ textAlign: 'left' }}>
                        <div className="muted" style={{ fontSize: 13 }}>
                          SCORE
                        </div>
                        <div className="score-big">{result.score.toLocaleString()}</div>
                        <div className="muted" style={{ fontSize: 14 }}>
                          {result.won
                            ? `남은 체력 보너스 +${result.bonus} · ${result.time.toFixed(1)}초`
                            : `보스 남은 체력 ${result.bossLeft}%`}
                        </div>
                      </div>
                    </div>
                    <table className="stat-table">
                      <tbody>
                        {result.players.map((p, i) => {
                          const j = jobOf(p.job);
                          return (
                            <tr key={i}>
                              <td style={{ width: '45%' }}>
                                {j?.icon} <span style={{ color: p.color }}>{p.name}</span>{' '}
                                <small className="muted">{j?.name}</small>
                              </td>
                              <td>
                                <div className="bar">
                                  <i style={{ width: `${(p.dealt / maxDealt) * 100}%`, background: p.color }} />
                                </div>
                              </td>
                              <td style={{ width: 80 }}>{p.dealt.toLocaleString()}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </>
                )}
                {isHost ? (
                  <button className="btn btn-primary btn-lg" onClick={() => socketRef.current?.emit('restartParty')}>
                    대기실로 돌아가기
                  </button>
                ) : (
                  <div className="muted">파티장이 다시 시작하길 기다리는 중…</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
