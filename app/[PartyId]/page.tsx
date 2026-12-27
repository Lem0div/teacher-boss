'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import SoundControl from '@/components/SoundControl';
import { SKILL_SFX, muffle, rewindMusic, setMusic, sfx, typed } from '@/lib/sound';
import type { CSSProperties } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';
import Movement from '@/shared/movement';
import Touch, { isTouch } from '@/components/Touch';
import Roll, { type Perk } from '@/shared/roll';
import Script from '@/shared/script';
import Gun, { type Gun as GunSpec } from '@/shared/gun';
import { createEffects } from '@/lib/effects';
import { type Tags, drawTag, drawBubble, drawLook, drawSummon, bindKeys, bindText, keyChar, type Bind, type Bubbles } from '@/lib/looks';
import { drawHomeSlot } from '@/lib/homeFx';
import CodePane, { type CodeOut } from '@/components/CodePane';
import { tinted, BULLET_COLORS, dashPips, bone, kkMark, skeletonArt, robotArt, toyBlock, devTag, ball, slotIcon, PROOF, drawProof, wheel, wheelRot, ROLL_VIEW, bigNum,
  BASIC_ICON,
  BOSS_BOX,
  INK,
  PLAYER_BOX,
  bossArt,
  bulletArt,
  font,
  card,
  drawArt,
  drawDrop,
  drawMinion,
  gauge,
  iconArt,
  arena,
  paper,
  playerArt,
  spiky,
  txt,
} from '@/lib/art';
import { drawNumber, drawShow, drawShowPanel, type Show } from '@/lib/shows';
import { BossSprite, Icon, PlayerSprite } from '@/components/Art';
import { DIFF_COLOR, type Config, type Diff, type Job, type ShotSpec, type Teacher } from '@/lib/types';

// ---------- 서버 데이터 모양 ----------
type PState = 'alive' | 'respawning' | 'out' | 'down';
type PPlayer = {
  id: string;
  name: string;
  dev?: boolean; // 히든 이름이면 "개발자" 이름표
  gun?: GunSpec; // 코드 창에서 바꾼 기본 공격
  away?: number; // 연결이 끊겨 자리만 남은 사람
  ctl?: string; // 다른 사람이 나를 조종하는 중 (drive 는 빌더)
  sz?: number; // 코드로 바꾼 크기
  look?: string; // 코드로 바꾼 모습
  drv?: [string, string | number, string, number]; // 내가 직접 조종하는 것: 종류, id, 이름, 적인지
  jobs?: number; // 코드 창에서 돌고 있는 코드 수
  binds?: Bind[]; // 직접 만든 스킬
  kk?: [number, number, number]; // 빌더가 코드로 돌린 룰렛: 데미지, 연사, 대시 배수
  bd?: [number]; // 빌더: 드론 수
  color: string;
  job: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  lives: number;
  state: PState;
  inv: boolean;
  dinv: boolean;
  dashing: boolean;
  cdQ: number;
  cdE: number;
  dash: number;
  rapid: number;
  haste: number;
  mul: number; // 지금 이동 속도 배율
  seq: number; // 서버가 받은 내 위치 번호
  ep: number; // 서버가 자리를 옮긴 횟수
  beam: number;
  whirl: number;
  buff: number;
  emp?: number; // 해골 강화가 남은 ms (켜져 있을 때만)
  pets?: number; // 네크로맨서가 지금까지 모은 해골 수
  roll?: [number, number, Perk]; // kk킬러: 고른 능력 배수, 속도 배수, 고른 능력
  aim: number;
  ult: number;
  ultMax: number;
  cdR?: number; // 쿨타임형 궁극기: 남은 ms
  respawn: number;
  rev: number;
  dealt: number;
  revives: number;
};
type Hz = {
  i: number;
  k: string;
  rem: number;
  tot: number;
  x?: number;
  y?: number;
  r?: number;
  f?: number; // 1이면 보스를 따라다니는 공격
  x2?: number;
  y2?: number;
  w?: number;
  end?: number;
  th?: number;
  g?: number[];
  gw?: number;
  c?: number;
  sf?: number[];
  st?: string;
  q?: string;
  lb?: string[];
  rv?: number;
  n?: number;
  t?: string;
  a?: number;
  rot?: number;
  obj?: string;
};
type Boss = {
  x: number;
  y: number;
  vx: number;
  hp: number;
  maxHp: number;
  phase: number;
  phases: number;
  endless?: boolean; // 허수아비 무한 단계
  left?: number; // 버티기: 이번 페이즈에 남은 시간(초)
  proof?: [number, number, number]; // 떨어진 흑역사 증거: x, y, 종류
  th: number[];
  shield: boolean;
  trans: number;
  stun: number;
  air: number;
  intro: number; // 등장 연출이 남은 시간(초)
  act: string;
  spin: [number, number, number, number, number] | null; // 각도, 도는 속도, 갈래, 색, 준비 중
};
type Seal = { pads: [number, number, number][]; prog: number; left: number; need: number; r: number; cnt: number };
type GameEvent = (string | number)[];
type PartyState = {
  status: 'waiting' | 'playing' | 'won' | 'lost';
  hostId: string;
  diff: string;
  score: number;
  bonus: number;
  rank: string;
  time: number;
  freeze: number;
  wave: [number, number, number] | null;
  players: PPlayer[];
  boss: Boss | null;
  seal: Seal | null;
  show: Show | null; // 선생님 특별 능력
  hazards: Hz[];
  // 벽(책장): id, 가운데 x, y, 폭, 높이, 단단해졌는지
  walls: [number, number, number, number, number, number][];
  // 산타 선물: x, y, vx, vy, 종류(B C D E, 0 = 0점, - = 감점), id
  btn?: [number, number, number]; // 허수아비 부수기 버튼: x, y, 반지름
  gifts: [number, number, number, number, string, number][];
  potions?: [number, number, number][]; // 회복 물약: x, y, id
  santa: [number, number, number] | null; // x, y, vx
  // x, y, r, kind(0 쫓아옴 1 튕김 2 부숴야 하는 것 3 암산 숫자), 체력%, id, 모양, 남은 시간
  minions: [number, number, number, number, number, number, string, number][];
  sleds?: number[][]; // 우리 편 산타: x, y, vx, vy, id
  tags?: Tags; // 머리 위 글상자
  tints?: Record<string, string>; // 물든 색
  still?: boolean; // freeze(all, 초)
  tr?: { flip?: boolean; dark?: boolean; ice?: boolean; zoom: number; size: number; speed: number; look?: string; dance?: boolean }; // 코드 창의 장난 (trick.js)
  allies?: (number[] & { 11?: string | number })[]; // 해골 부하: x, y, vx, vy, 대왕인지, id, 돌격 중인지
  // x, y, r, vx, vy, 피해, 모양, 색
  bullets: [number, number, number, number, number, number, number, number][];
  // x, y, r, kind(0 기본 1 형광펜 2 백과사전 3 유도탄 4 스킬 5 왕복·공전하는 공), vx, vy, 직업 번호
  shots: [number, number, number, number, number, number, number, number?][];
  ev: GameEvent[];
  bt: number;
  pvp?: PvpInfo;
};
// PVP서버: 한 명이 보스. 대기실에서 보스가 선생님 모습과 스킬 6개를 고른다
type PvpInfo = { bossId: string; bossName: string; look: string; picks: string[]; cds: number[]; seq: number; ep: number; spd: number; left: number; canKind?: Kind; kind?: Kind; pw?: [number, number, number, number, number]; code?: boolean; jobs?: number; bug?: [number, number] };
// 히든 이름만 고를 수 있는 특수 보스와, 그때 도전자가 쓰는 막는 기술(F)
type Kind = 'builder' | 'necro' | 'kk';
const KINDS: Record<Kind, { name: string; color: string; skill: string; big: string; word: string; mine: string; end: string; endMine: string; endAll: string; boss: string; foe: string }> = {
  builder: { name: '빌더', color: '#2fbf71', skill: '버그발생', big: '버그 발생!', word: 'ERROR!', mine: '코드를 못 써요', end: '버그 수정됨', endMine: '다시 코드를 쓸 수 있어요 (R)', endAll: '코드가 다시 돌아가요', boss: 'R 로 코드 창을 열어 코드로 싸워요.', foe: '코드로 나까지 조종하는 보스!' },
  necro: { name: '네크로맨서', color: '#8a63d2', skill: '해골 무효화', big: '해골 무효화!', word: '소멸!', mine: '해골이 안 나와요', end: '해골이 돌아왔다', endMine: '다시 해골을 부를 수 있어요 (Q, E)', endAll: '해골이 다시 나와요', boss: '해골이 저절로 나와요. Q 해골 강화, E 대왕 해골.', foe: '해골이 끝없이 쫓아오는 보스!' },
  kk: { name: 'kk킬러', color: '#4a4458', skill: '룰렛 부수기', big: '룰렛 부수기!', word: '와장창!', mine: '룰렛을 못 돌려요', end: '룰렛 수리 끝', endMine: '1배부터 다시 돌려요 (Q, E)', endAll: '룰렛이 다시 돌아가요', boss: '룰렛을 돌릴수록 세져요. Q 데미지, E 속도.', foe: '룰렛을 돌릴수록 세지는 보스!' },
};
// 코드 창 공격 중 오래 보이는 것 (codeskill.js 의 LIST)
type CodeFx = { id: string; pid: string; x: number; y: number; ang: number; life: number; max: number; pts: number[] };
type BossSkill = { id: string; name: string; icon: string; cd: number; desc: string; big: boolean; star: number; aim: '' | 'spot' | 'move' | 'dir'; r: number };
// 보스 스킬 칸: 1~3번은 1성(1페이즈부터), 4~5번은 2성(2페이즈부터), 6번은 3성(3페이즈부터)
const SLOT_STAR = [1, 1, 1, 2, 2, 3];
const STAR_COLOR = ['', '#4c9bff', '#9b6bff', '#ffb800'];
type JoinRes = { teachers?: Teacher[]; skills?: BossSkill[]; ok?: boolean; error?: string; teacher?: Teacher; jobs?: Job[]; config?: Config; diff?: Diff };
type Result = {
  won: boolean;
  score: number;
  bonus: number;
  rank: string;
  time: number;
  bossLeft: number;
  players: { name: string; dev?: boolean; color: string; job: string; dealt: number; revives: number }[];
};

// ---------- 화면 효과 ----------
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; rot: number; vr: number; g: number; round: boolean };
type Floater = { vx?: number; vy?: number; key?: string; x: number; y: number; text: string; color: string; size: number; life: number; max: number };
type Ring = { x: number; y: number; r: number; color: string; life: number; max: number; grow: number; w: number };
type Boom = { x: number; y: number; r: number; word: string; color: string; life: number; max: number; rot: number };
type Laser = { x: number; y: number; ang: number; len: number; color: string; life: number; w: number };
// 서버를 기다리지 않고 내 화면에서 바로 날아가는 내 총알 (피해 계산은 서버가 함)
type MyShot = { x: number; y: number; vx: number; vy: number; r: number; kind: number; ji: number; left?: number; ball?: boolean; hit?: Set<number> };
// 쌓인 배수: x0.5, x6, x1,296, x9.9만
// 네크로맨서: 해골 less 마리마다 1초 감소 (game.js 의 cdOf 와 같은 계산)
const cdOf = (p: { pets?: number }, k?: { cd: number; less?: number; min?: number }) => (k?.less ? Math.max(k.min || 10, k.cd - Math.floor((p.pets || 0) / k.less) * 1000) : k?.cd || 0);
// 소환 쿨타임이 0.1초까지 줄면 자동 소환 (game.js 의 AUTO_CD)
const autoOn = (p: { pets?: number }, k?: { cd: number; less?: number }) => !!k?.less && cdOf(p, k) <= 100;
const mulText = (m: number) => (m >= Roll.MAX ? 'MAX' : 'x' + (m >= 1e5 ? bigNum(m) : m < 10 ? Math.round(m * 10) / 10 : Math.round(m).toLocaleString()));
// 빌더의 변수 값. 끝없이 커지다가 ∞
const numText = (v: number) => (v < 0 ? '-' : '') + (Math.abs(v) >= Script.INF ? '∞' : bigNum(Math.abs(v)));
const dmgText = (m: number, pvp: boolean) => {
  const v = Roll.dmg('dmg', m, pvp);
  return v < 10 ? Math.round(v * 10) / 10 : Math.round(v).toLocaleString();
};
// kk킬러 스킬 칸 글자. i 0 고른 능력의 실제 효과, 1 속도 배수
const rollView = ([m, rate, perk]: [number, number, Perk], i: number, pvp = false) => {
  if (!i && perk === 'hp' && !pvp) return `체력 ${m >= Roll.MAX ? '104만배' : mulText(m)}`;
  if (i) return `속도 ${mulText(rate)}`;
  if (perk === 'dash') return m >= Roll.MAX ? '대시 무제한' : `대시 ${Roll.dash(perk, m, rate).max}칸`;
  if (perk === 'dmg') return `데미지 ${dmgText(m, pvp)}배`;
  return `${perk === 'move' ? '이동' : '체력'} ${Math.round((perk === 'move' ? Roll.move(perk, m) : Roll.hp(perk, m, 100, true) / 100) * 10) / 10}배`;
};
const SANTA_FILES = ['boss_english_sled_kkkk', 'boss_english_sled', 'boss_english_sled_kkkk_left', 'proj_card_B', 'proj_card_C', 'proj_card_D', 'proj_card_E', 'proj_card_0', 'proj_minus100'];
type Banner = { title: string; sub: string; job: string; color: string; life: number };
type BigText = { text: string; sub: string; color: string; life: number; max: number };
type Callout = { text: string; life: number };
type Trail = { x: number; y: number; job: string; color: string; ang: number; life: number };
type Ghost = { v: number; last: number; hold: number };

// 화면(카메라) 크기와 맵 크기. 맵은 shared/movement.js 와 같다
const W = 1060; // 가로로 넓은 화면 (globals.css 의 .stage 비율과 같이 바꿀 것)
const H = 600;
const VIEW_Z = 0.85; // 카메라 배율. 작을수록 더 넓게 보인다
const MW = Movement.W;
const MH = Movement.H;
const BOSS_HIT_R = 75; // game.js 의 BOSS_R
const BIG = BOSS_HIT_R / 40; // 선생님 그림 배율
const PS = 0.95; // 플레이어 그림 배율 (작게)
const PLAYER_R = 10;
const BANNER_LIFE = 1.5;
const INTRO = 3.6; // 선생님 등장 연출 길이 (game.js 의 INTRO_S)
const INTRO_IN = 1.4; // 이때부터 선생님이 들어오고
const INTRO_LAND = 1.95; // 이때 쿵
const RED = '#e8475f';
const RANK_COLORS: Record<string, string> = { E: '#e8475f', D: '#ff9f1c', C: '#e0b400', B: '#3dbf6e', A: '#4c9bff' };
const PHASE_COLORS = ['#4c9bff', '#f59f2a', '#e8475f'];
const POSTIT = ['#fff07a', '#ff9ec0', '#8fe3f0', '#c5eb9a'];
const CONFETTI = ['#ff6b9a', '#ffd84d', '#4c9bff', '#3dbf6e', '#9b6bff', '#ff9f1c'];

const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const cssVar = (c: string) => ({ '--c': c }) as CSSProperties;
const easeBack = (x: number) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function PartyPage() {
  const { PartyId } = useParams<{ PartyId: string }>();
  const router = useRouter();
  // 제목 화면 말고 홈으로 (초대 링크로 바로 들어온 사람도)
  const goHome = useCallback(() => {
    sessionStorage.setItem('inLobby', '1');
    router.push('/');
  }, [router]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const stateRef = useRef<PartyState | null>(null);
  const teacherRef = useRef<Teacher | null>(null);
  const jobsRef = useRef<Job[]>([]);
  const configRef = useRef<Config | null>(null);
  const diffRef = useRef<Diff | null>(null);
  const specIdRef = useRef<string>('');
  const teachersRef = useRef<Teacher[]>([]);
  const skillsRef = useRef<BossSkill[]>([]);
  const isPvp = PartyId === 'pvp';
  // 빌더의 코드 창 (R 로 열고 Ctrl+X 로 닫는다)
  const [codeOpen, setCodeOpen] = useState(false);
  const [binds, setBinds] = useState(''); // 직접 만든 스킬 (휴대폰 버튼)
  const [codeJobs, setCodeJobs] = useState(0);
  const codeRef = useRef(false);
  const codeOut = useRef<CodeOut | null>(null);
  codeRef.current = codeOpen;
  const gameNo = useRef(0); // 몇 번째 판인지
  const [typing, setTyping] = useState(false); // 휴대폰: 글자를 쳐야 하는 특별 능력 중
  const [pvp, setPvp] = useState<PvpInfo | null>(null);

  const [status, setStatus] = useState<PartyState['status']>('waiting');
  const [hostId, setHostId] = useState('');
  const [myId, setMyId] = useState('');
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [diff, setDiff] = useState<Diff | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [players, setPlayers] = useState<{ id: string; name: string; dev?: boolean; color: string; job: string }[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [startErr, setStartErr] = useState('');

  useEffect(() => {
    const name = localStorage.getItem('playerName') || '익명';
    const jobId = localStorage.getItem('playerJob') || '';
    const socket = createSocket();
    socketRef.current = socket;

    // 새로고침해도 같은 자리로 돌아오게 하는 열쇠 (탭마다 하나)
    const seat = sessionStorage.getItem('seat') || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem('seat', seat);

    socket.on('connect', () => {
      socket.emit('joinParty', { partyId: PartyId, name, key: seat, job: jobId, perk: localStorage.getItem('kkPerk') || '' }, (res: JoinRes) => {
        if (res.error) {
          alert(res.error);
          goHome();
          return;
        }
        setMyId(socket.id || '');
        teacherRef.current = res.teacher || null;
        teachersRef.current = res.teachers || [];
        skillsRef.current = res.skills || [];
        jobsRef.current = res.jobs || [];
        configRef.current = res.config || null;
        diffRef.current = res.diff || null;
        setJobs(res.jobs || []);
        setTeacher(res.teacher || null);
        setDiff(res.diff || null);
        setConfig(res.config || null);
      });
    });

    const jobOf = (id: string | undefined) => jobsRef.current.find((j) => j.id === id);
    const introOn = () => (stateRef.current?.status === 'playing' && stateRef.current.boss?.intro || 0) > 0;

    // ---------- 클라이언트 상태 ----------
    const local = { x: MW / 2, y: MH - 200, moveT: 0, dashLeft: 0, dashDx: 0, dashDy: 0, vy: 0, init: false, dashFull: 0 };
    // 서버에 보낸 내 위치들 (번호로 서버 답과 맞춰 본다)
    const sent: { seq: number; x: number; y: number }[] = [];
    let sentSeq = 0;
    let reportAt = 0;
    let sentEp = -1;
    let rtt = 0;
    let wasPlaying = false;
    const skillReadyAt = { q: 0, e: 0 }; // 서버 답이 오기 전에도 쿨타임이 바로 돌게
    let newSnap = false;
    const rp = new Map<string, { x: number; y: number }>();
    const anim = new Map<string, { moving: number; lx: number; ly: number }>();
    const rboss = { x: MW / 2, y: 200, init: false };
    const rmin = new Map<number, { x: number; y: number }>();
    let lastBig = 0;
    const wheels = new Map<string, { k: number; at: number; right: boolean }>(); // 돌고 있는 발표 룰렛
    const WHEEL_SPIN = 380; // 룰렛이 도는 시간(ms)
    const rollShown = new Map<string, [number, number, Perk]>();
    // 룰렛이 도는 동안에는 뽑기 전 값을 보여준다
    const shownRoll = (id: string, roll: [number, number, Perk]) => {
      const old = rollShown.get(id) ?? roll;
      const spin = (k: string) => performance.now() - (wheels.get(`${id}:${k}`)?.at ?? -1e9) < WHEEL_SPIN;
      const v: [number, number, Perk] = [spin('perk') ? old[0] : roll[0], spin('rate') ? old[1] : roll[1], roll[2]];
      rollShown.set(id, v);
      return v;
    };
    const rollAt = new Map<string, number>(); // 룰렛이 멈춘 순간 (머리 위 글자가 톡 튀게)
    const rally = new Map<number, { x: number; y: number; born: number; walk: number; face: number }>();
    const ringV = new Map<number, { r: number; at: number; v: number }>();
    const ghosts = new Map<string, Ghost>();
    const fx = {
      particles: [] as Particle[],
      floaters: [] as Floater[],
      rings: [] as Ring[],
      booms: [] as Boom[],
      lasers: [] as Laser[],
      codes: [] as CodeFx[],
      myShots: [] as MyShot[],
      banners: [] as Banner[],
      big: [] as BigText[],
      callout: null as Callout | null,
      trails: [] as Trail[],
      shake: 0,
      hurt: 0,
      kick: 0, // 대시할 때 화면이 살짝 당겨짐
      flash: 0,
      flashColor: '255,255,255',
      bossHit: 0,
    };
    let stateAt = performance.now();
    let rankShown = 'E';
    let rankPop = 0;
    let resultShown = false;
    let lastHitSfx = 0;
    let lastBlk = 0;
    let rosterKey = '';
    let pvpKey = '';
    let aimSent = '';
    const bossVel = { vx: 0, vy: 0 };
    const amBoss = () => !!stateRef.current?.pvp && stateRef.current.status === 'playing' && stateRef.current.pvp.bossId === socket.id;
    let gazeFx: { x: number; y: number; walls: number[][]; life: number } | null = null; // 노려보기가 터진 순간

    // ---------- 소리 (lib/sound.ts) ----------
    // 직업마다 기본 공격 소리 높이가 다름
    const SHOT_PITCH: Record<string, number> = { model: 1, cram: 1.5, sports: 0.75, notes: 1.25, honor: 0.55, leader: 1.15, necro: 0.85, builder: 1.15, kk: 1.35 };
    // 멀리서 난 소리는 작게
    const near = (x: number, y: number) => (amBoss() ? 0.8 : clampN(1.15 - Math.hypot(x - local.x, y - local.y) / 1300, 0.35, 1));
    let ultReady = true;
    let lastStatus = '';
    let lastCount = 0;

    // ---------- 이펙트 도우미 ----------
    const burst = (x: number, y: number, n: number, color: string | string[], speed: number, size: number, life: number, g = 0) => {
      for (let i = 0; i < n && fx.particles.length < 700; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.3 + Math.random() * 0.7);
        const l = life * (0.6 + Math.random() * 0.4);
        const col = Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color;
        fx.particles.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - (g ? speed * 0.4 : 0),
          life: l,
          max: l,
          color: col,
          size,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 14,
          g,
          round: Math.random() < 0.4,
        });
      }
    };
    let stingN = 0; // 틱 데미지 숫자를 번갈아 놓는 순서
    const floater = (x: number, y: number, s: string, color: string, size: number, life = 0.85) => {
      if (fx.floaters.length < 70) fx.floaters.push({ x, y, text: s, color, size, life, max: life });
    };
    const ring = (x: number, y: number, r: number, color: string, life: number, grow = 0.3, w = 4) => {
      if (fx.rings.length < 50) fx.rings.push({ x, y, r, color, life, max: life, grow, w });
    };
    const boom = (x: number, y: number, r: number, word: string, color = '#ffd84d', life = 0.45) => {
      if (fx.booms.length < 24) fx.booms.push({ x, y, r, word, color, life, max: life, rot: Math.random() * 0.6 - 0.3 });
    };
    const bigText = (text: string, sub: string, color: string, life = 1.6) => {
      fx.big = [{ text, sub, color, life, max: life }];
    };
    const playerOf = (id: string) => stateRef.current?.players.find((p) => p.id === id);
    const colorOf = (id: string) => playerOf(id)?.color || '#ffffff';

    // 체력바 잔상: 맞으면 잠깐 하얗게 남았다가 주르륵 줄어듦
    let crackAt = -1e9; // 학생주임 체력이 한 번에 깎인 순간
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

    // ---------- 내 총알 (즉시 표시) ----------
    const hitFx = (x: number, y: number, job: Job | undefined, boss: boolean) => {
      burst(x, y, boss ? 5 : 3, [job?.color || '#4cc9f0', '#ffffff'], 170, 3, 0.35);
      if (job?.id === 'notes') burst(x, y, 2, POSTIT, 120, 5, 0.5, 300);
      if (!boss) return;
      fx.bossHit = 1;
      const nowT = performance.now();
      if (nowT - lastHitSfx > 45) {
        lastHitSfx = nowT;
        sfx('hit', job?.id === 'honor' ? 0.4 : 1);
      }
      if (job?.id === 'honor') {
        // 교과서는 묵직하게 쿵
        ring(x, y, 8, job.color, 0.25, 3, 4);
        fx.shake = Math.max(fx.shake, 4);
      }
    };
    // 화면에 보이는 과녁들 [x, y, r, 부하 id (보스는 -1)]
    const targets = () => {
      const s = stateRef.current;
      const out: [number, number, number, number][] = [];
      for (const m of s?.minions || []) {
        const r = rmin.get(m[5]);
        out.push([r?.x ?? m[0], r?.y ?? m[1], m[2], m[5]]);
      }
      if (s?.boss && s.boss.air <= 0) out.push([rboss.x, rboss.y, BOSS_HIT_R, -1]);
      return out;
    };
    // 실제 공격과 같은 숫자로 내 화면에 먼저 쏜다
    const fireLocal = (job: Job, spec: ShotSpec, ang: number, kind: number) => {
      const ji = jobsRef.current.indexOf(job);
      const c = spec.count || 1;
      const balling = (playerOf(socket.id || '')?.whirl || 0) > 0;
      for (let i = 0; i < c; i++) {
        const a = ang + (i - (c - 1) / 2) * (spec.spread || 0);
        const sp = spec.speed || 600;
        fx.myShots.push({ x: local.x, y: local.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: spec.r || 4, kind, ji, left: spec.range, ball: balling });
      }
    };
    const stepMyShots = (dt: number) => {
      const tg = targets();
      fx.myShots = fx.myShots.filter((s) => {
        const ox = s.x;
        const oy = s.y;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const l2 = (s.x - ox) ** 2 + (s.y - oy) ** 2 || 1;
        for (const [x, y, r, id] of tg) {
          if (s.hit?.has(id)) continue;
          const f = clampN(((x - ox) * (s.x - ox) + (y - oy) * (s.y - oy)) / l2, 0, 1);
          const px = ox + (s.x - ox) * f;
          const py = oy + (s.y - oy) * f;
          if (Math.hypot(px - x, py - y) >= r + s.r) continue;
          const a = Math.atan2(oy - y, ox - x);
          hitFx(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, jobsRef.current[s.ji], id === -1);
          if (id !== -1 && s.kind === 1) (s.hit = s.hit || new Set()).add(id); // 형광펜은 부하를 뚫고 지나감
          else if (s.ball) (s.hit = s.hit || new Set()).add(id); // 체육대회 공은 뚫고 갔다가 돌아와서 공전함
          else return false;
        }
        if (s.left != null) {
          s.left -= Math.sqrt(l2);
          if (s.left <= 0) {
            if (!s.ball) burst(s.x, s.y, 3, ['#e8dcc4', '#ffffff'], 80, 4, 0.25); // 사거리 끝: 힘이 빠지며 사라짐
            return false;
          }
        }
        return s.x > -30 && s.x < MW + 30 && s.y > -30 && s.y < MH + 30;
      });
    };

    // ---------- 이벤트 ----------
    const handleEvent = (e: GameEvent) => {
      const kind = String(e[0]);
      const n = (i: number) => Number(e[i]);
      switch (kind) {
        case 'roll': {
          const id = String(e[1]);
          const v = ROLL_VIEW[n(5)];
          const jack = !v.mul;
          const right = e[4] !== 'perk';
          const at = performance.now();
          wheels.set(`${id}:${e[4]}`, { k: n(5), at, right });
          if (id === socket.id) sfx('pop', 1.3, 0.4);
          setTimeout(() => {
            const q = playerOf(id);
            if (!q || q.state === 'out') return;
            rollAt.set(`${id}:${e[4]}`, performance.now());
            const x = id === socket.id ? local.x : q.x;
            const y = id === socket.id ? local.y : q.y;
            if (jack) {
              boom(x, y - 70, 80, '3승!!', '#ff4d6a', 0.9);
              burst(x, y, 40, ['#ff4d6a', '#ffd84d', '#ffffff'], 380, 7, 0.8);
              fx.shake = Math.max(fx.shake, 14);
              sfx('ult');
            } else if (id === socket.id) sfx(n(5) >= 2 ? 'good' : 'pop', 1, n(5) >= 2 ? 0.45 : 0.5);
          }, WHEEL_SPIN);
          break;
        }
        case 'sled':
          boom(n(1), n(2) - 60, 80, '쾅!', '#ffd84d', 0.5);
          burst(n(1), n(2), 24, ['#ffffff', '#ffd84d', '#e8475f'], 340, 6, 0.5);
          fx.shake = Math.max(fx.shake, 12);
          sfx('boom', 1.2, 0.8);
          break;
        case 'al':
          burst(n(1), n(2), n(3) ? 40 : 6, ['#8a63d2', '#c9b3ff', '#e8dcc4'], n(3) ? 320 : 110, n(3) ? 7 : 4, 0.45);
          if (n(3)) {
            ring(n(1), n(2), 40, '#8a63d2', 0.7, 3, 7);
            fx.shake = Math.max(fx.shake, 12);
            sfx('step');
          }
          break;
        case 'ak':
          burst(n(1), n(2), 10, ['#ff9f1c', '#ffd84d', '#ffffff'], 300, 6, 0.45);
          ring(n(1), n(2), 16, '#ff9f1c', 0.35, 2.2, 5);
          fx.shake = Math.max(fx.shake, 14);
          sfx('pop', 0.6, 0.6);
          break;
        case 'bh': {
          const x = n(1);
          const y = n(2);
          const dmg = n(3);
          const job = jobsRef.current[n(4) || 0];
          const col = job?.color || '#4cc9f0';
          // 큰 한 방 연출은 연달아 나오면 화면을 다 가려서 0.15초에 한 번만
          const big = dmg >= 40 && performance.now() - lastBig > 150;
          if (big) lastBig = performance.now();
          const mine = e[5] === socket.id; // 내 총알의 타격 이펙트는 이미 화면에서 보여줬음
          if (!mine || big) burst(x, y, big ? 16 : 4, [col, '#ffffff'], big ? 280 : 150, big ? 5 : 3, 0.45);
          if (!mine && job?.id === 'notes') burst(x, y, 2, POSTIT, 120, 5, 0.5, 300);
          floater(x + (Math.random() - 0.5) * 24, y - 14, dmg >= 1e5 ? bigNum(dmg) : String(dmg), big ? '#ffd84d' : '#ffffff', big ? 28 : 17);
          if (big) boom(x, y, 34, '퍽!', '#ffd84d', 0.35);
          fx.shake = Math.max(fx.shake, big ? 7 : 1.2);
          if (!mine || big) fx.bossHit = 1;
          const nowT = performance.now();
          if (big) sfx('big', 1, near(x, y));
          else if (!mine && nowT - lastHitSfx > 45) {
            lastHitSfx = nowT;
            sfx('hit', 1, 0.5);
          }
          break;
        }
        case 'blk': {
          const nowT = performance.now();
          burst(n(1), n(2), 3, '#b8c4d6', 140, 3, 0.25);
          if (nowT - lastBlk > 500) {
            lastBlk = nowT;
            floater(n(1), n(2) - 16, '무적!', '#8a9ab0', 15, 0.6);
          }
          break;
        }
        case 'ph': {
          const id = String(e[1]);
          const x = n(2);
          const y = n(3);
          burst(x, y, e[6] ? 1 : 12, [RED, '#ffffff'], 210, 4, 0.5);
          const sting = !!e[6]; // 학생주임: 아주 조금씩 계속
          if (sting) {
            // 틱마다 하나씩. 양옆에서 번갈아 튀어나와 위로 줄줄이 올라간다. 새 숫자가 앞 숫자들을 밀어 올려서 겹치지 않는다
            const side = stingN++ % 2 ? 1 : -1;
            const key = id + side;
            let top = y - 4;
            for (let i = fx.floaters.length - 1; i >= 0; i--) {
              const f = fx.floaters[i];
              if (f.key !== key) continue;
              f.y = Math.min(f.y, top - 15);
              top = f.y;
            }
            if (fx.floaters.length < 120) fx.floaters.push({ x: x + side * 38, y: y - 4, text: `-${n(4)}`, color: side > 0 ? '#ff8a9a' : RED, size: 15, life: 0.6, max: 0.6, vx: side * 30, vy: 240, key });
          } else floater(x, y - 20, `-${n(4)}`, RED, 24);
          if (sting) {
            if (id === socket.id) {
              fx.shake = Math.max(fx.shake, 3);
              fx.hurt = Math.max(fx.hurt, 0.35);
              sfx('sting', 1 + (stingN % 7) * 0.05);
            }
            break;
          }
          if (id === socket.id) {
            fx.shake = Math.max(fx.shake, 13);
            fx.hurt = 1;
            sfx('hurt');
          } else fx.shake = Math.max(fx.shake, 3);
          break;
        }
        case 'pdn': {
          const id = String(e[1]);
          burst(n(2), n(3), 20, [colorOf(id), INK], 220, 4, 0.7, 400);
          floater(n(2), n(3) - 30, '쓰러짐!', RED, 20, 1.1);
          if (id === socket.id) {
            fx.shake = Math.max(fx.shake, 20);
            sfx('die');
          }
          break;
        }
        case 'rv': {
          const id = String(e[1]);
          ring(n(2), n(3), 20, '#3dbf6e', 0.7, 2.5, 5);
          burst(n(2), n(3), 18, ['#3dbf6e', '#ffffff', '#ffd84d'], 200, 4, 0.7);
          floater(n(2), n(3) - 32, '부활!', '#3dbf6e', 24, 1.1);
          sfx('heal', id === socket.id ? 1 : 0.8);
          break;
        }
        case 'pd': {
          const id = String(e[1]);
          burst(n(2), n(3), 30, [colorOf(id), INK, '#ffffff'], 280, 4, 0.8, 300);
          ring(n(2), n(3), 20, colorOf(id), 0.6, 2.5);
          floater(n(2), n(3) - 30, '목숨 -1', INK, 18, 1);
          if (id === socket.id) {
            fx.shake = Math.max(fx.shake, 22);
            sfx('die');
          }
          break;
        }
        case 'fz':
          burst(n(1), n(2), 40, ['#bde6ff', '#ffffff'], 320, 4, 0.9);
          fx.flash = 1;
          fx.flashColor = '170,220,255';
          fx.shake = Math.max(fx.shake, 10);
          sfx('freeze');
          break;
        case 'dash':
          if (String(e[1]) !== socket.id) {
            burst(n(2), n(3), 6, '#ffffff', 120, 4, 0.3);
            ring(n(2), n(3), 10, 'rgba(43,34,51,0.5)', 0.25, 1.5, 2);
          }
          break;
        case 'bz': {
          // 빌더 bomb() 가 떨어진 자리
          const x = n(1);
          const y = n(2);
          fx.lasers.push({ x: x + 150, y: y - 420, ang: Math.atan2(420, -150), len: 446, color: '#ff8f3a', life: 0.2, w: 16 });
          boom(x, y, 90, 'bomb!', '#ffd84d', 0.4);
          ring(x, y, 60, '#ff5d4a', 0.4, 2.6, 6);
          burst(x, y, 16, ['#ffd84d', '#ff5d4a', '#4dff9a'], 340, 6, 0.5);
          fx.shake = Math.max(fx.shake, 6);
          sfx('boom', 1.2, 0.5);
          break;
        }
        case 'cs': {
          // 코드 창에서 부른 공격
          const id = String(e[2]);
          const x = n(3);
          const y = n(4);
          const ang = n(5);
          const own = String(e[1]) === socket.id;
          if (!id.endsWith('hit')) floater((own ? local.x : x) + (Math.random() - 0.5) * 60, (own ? local.y : y) - 72, `${id}()`, '#4dff9a', 18, 0.8);
          const long = n(6) || (id === 'lightning' ? 0.35 : id === 'slash' ? 0.3 : 0);
          if (long && fx.codes.length < 60) fx.codes.push({ id, pid: String(e[1]), x, y, ang, life: long, max: long, pts: e.slice(7).map(Number) });
          if (id === 'cross') for (let i = 0; i < 8; i++) fx.lasers.push({ x, y, ang: ang + (i * Math.PI) / 4, len: 2200, color: '#4dff9a', life: 0.32, w: 20 });
          if (id === 'cross' || id === 'beam') sfx('laser', 0.9, 0.5);
          if (id === 'nova' || id === 'missile') {
            ring(x, y, 24, '#4dff9a', 0.4, 2.4, 6);
            sfx('throw', 1.2, 0.6);
          }
          if (id === 'lightning') {
            fx.shake = Math.max(fx.shake, 6);
            for (let i = 7; i < e.length; i += 2) burst(n(i), n(i + 1), 6, ['#ffffff', '#ffe45c'], 240, 5, 0.35);
            sfx('brk', 1.3, 0.6);
          }
          if (id === 'slash') sfx('throw', 0.7, 0.8);
          if (id === 'sky' || id === 'blackhole') sfx('rise', 1.4, 0.4);
          if (id === 'skyhit') {
            fx.lasers.push({ x, y: y - 1400, ang: Math.PI / 2, len: 1400, color: '#7fd8ff', life: 0.45, w: 120 });
            boom(x, y, 90, '쾅!', '#7fd8ff', 0.5);
            fx.shake = Math.max(fx.shake, 14);
            sfx('boom', 0.8, 0.7);
          }
          if (id === 'holehit') {
            boom(x, y, 130, '펑!', '#a45bff', 0.55);
            ring(x, y, 70, '#a45bff', 0.5, 2, 9);
            burst(x, y, 30, ['#a45bff', '#ffffff', '#4dff9a'], 420, 6, 0.7);
            fx.shake = Math.max(fx.shake, 12);
            sfx('boom', 0.7, 0.7);
          }
          break;
        }
        case 'cx': {
          // 명령어 하나가 실행됨
          const p = playerOf(String(e[1]));
          const mine = String(e[1]) === socket.id;
          if (!p) break;
          const x = mine ? local.x : p.x;
          const y = mine ? local.y : p.y;
          const id = String(e[2]);
          if (id === 'laser' && mine) fx.lasers.push({ x, y, ang: aimAngle(), len: 2200, color: '#4dff9a', life: 0.3, w: 14 + Math.min(20, Math.log10(n(3) + 1) * 4) });
          if (id === 'fire' && mine) sfx('pop', 1.4, 0.4);
          if (id === 'laser' && mine) sfx('laser', 1.2, 0.4);
          const text = `${id}(${numText(n(3))})`;
          floater(x + (Math.random() - 0.5) * 90, y - 72 - Math.random() * 16, text, '#4dff9a', 18, 0.8);
          break;
        }
        case 'bug': {
          const mine = amBoss();
          const kd = KINDS[stateRef.current?.pvp?.kind || 'builder'];
          bigText(kd.big, mine ? `${n(4)}초 동안 ${kd.mine}. 도망가요!` : `${String(e[3])}의 기술! ${n(4)}초 동안 피해 3배, 지금 때려!`, '#a45bff', 2);
          boom(n(1), n(2), 110, kd.word, '#ff5d5d', 0.9);
          burst(n(1), n(2), 40, ['#ff5d5d', '#4dff9a', '#ffffff'], 380, 6, 0.9);
          fx.shake = Math.max(fx.shake, 18);
          sfx('phase');
          break;
        }
        case 'bugend': {
          const kd = KINDS[stateRef.current?.pvp?.kind || 'builder'];
          bigText(kd.end, amBoss() ? kd.endMine : kd.endAll, '#3dbf6e', 1.4);
          sfx('ult');
          break;
        }
        case 'bpow':
          boom(rboss.x, rboss.y - 70, 50, e[1] === 'q' ? '해골 강화!' : '대왕 해골!', '#b98cff', 0.7);
          ring(rboss.x, rboss.y, 50, '#8a63d2', 0.5, 3, 7);
          sfx('ult');
          break;
        case 'bspin': {
          const up = n(2) >= 1;
          floater(rboss.x + (e[1] === 'q' ? -50 : 50), rboss.y - 100, `${e[1] === 'q' ? '데미지' : '속도'} x${n(2)} → x${n(3)}`, up ? '#ffd84d' : '#ff8b8b', 24, 1.6);
          if (up) ring(rboss.x, rboss.y, 50, '#ffd84d', 0.4, 2, 6);
          sfx('pop', up ? 1.4 : 0.6);
          break;
        }
        case 'ctl': {
          const q = playerOf(String(e[1]));
          if (q) floater(q.x, q.y - 70, `move = "${String(e[2])}"`, '#4dff9a', 20, 1.6);
          if (String(e[1]) === socket.id) sfx('warn');
          break;
        }
        case 'bub':
          bubbles.set(`${e[1]}:${e[2]}`, { text: String(e[3]), at: performance.now() });
          sfx('pop', 1.3, 0.6);
          break;
        case 'drv':
          sfx('ult');
          if (String(e[1]) === socket.id) setCodeOpen(false); // 바로 움직일 수 있게 창을 닫는다
          break;
        case 'cast': {
          // 직접 만든 스킬을 눌렀다
          const p = playerOf(String(e[1]));
          const mine = String(e[1]) === socket.id;
          if (!p) break;
          const [x, y] = mine ? [local.x, local.y] : [p.x, p.y];
          floater(x, y - 78, `${e[2]}!`, '#4dff9a', 26, 1);
          ring(x, y, 26, '#4dff9a', 0.35, 2.4, 6);
          sfx('skill', 1.2, mine ? 1 : 0.4);
          break;
        }
        case 'cut': // slash(대상, 데미지)
          effects.cut(n(1), n(2), n(3), n(4));
          fx.shake = Math.max(fx.shake, 6);
          break;
        case 'fx': // 코드 창의 effect
          effects.add(String(e[1]), n(2), n(3), n(4), n(5));
          break;
        case 'cboom':
          ring(n(1), n(2), n(3) * 0.5, '#ff9f1c', 0.4, 2, 8);
          boom(n(1), n(2), Math.min(120, n(3) * 0.6), '펑!', '#ff9f1c', 0.4);
          burst(n(1), n(2), 18, ['#ffd84d', '#ff9f1c', '#4dff9a'], 340, 6, 0.5);
          fx.shake = Math.max(fx.shake, 5);
          sfx('boom', 1.1, 0.5);
          break;
        case 'ctitle':
          bigText(String(e[1]), '', '#4dff9a', 1.1);
          break;
        case 'warp':
          for (const [x, y] of [[n(1), n(2)], [n(3), n(4)]]) {
            burst(x, y, 26, ['#b388ff', '#4dff9a', '#ffffff'], 300, 6, 0.5);
            ring(x, y, 60, '#b388ff', 0.45, 2, 6);
          }
          sfx('dash', 0.7);
          break;
        case 'rew':
          fx.flash = Math.max(fx.flash, 0.5);
          floater(local.x, local.y - 90, '되감기!', '#4cc9f0', 30, 1.2);
          sfx('ult', 0.6);
          break;
        case 'cout':
          if (String(e[1]) !== socket.id) break;
          if (codeOut.current) codeOut.current(String(e[2]), !!n(3));
          else floater(local.x + (Math.random() - 0.5) * 60, local.y - 80, String(e[2]).slice(0, 40), n(3) ? '#ff8b8b' : '#ffffff', 16, 1.2);
          break;
        case 'sk':
          if (e[4] === 'empower') {
            ring(n(2), n(3), 60, '#ff7a3d', 0.7, 4, 8);
            floater(n(2), n(3) - 44, '해골 강화! 10배', '#ff7a3d', 24, 1.2);
            burst(n(2), n(3), 30, ['#ff7a3d', '#ffd84d', '#8a63d2'], 340, 6, 0.7);
          }
          if (String(e[1]) !== socket.id) burst(n(2), n(3), 8, colorOf(String(e[1])), 160, 4, 0.35);
          break;
        case 'lz': {
          const id = String(e[1]);
          if (id === socket.id) break; // 누른 순간 이미 그림
          fx.lasers.push({ x: n(2), y: n(3), ang: n(4), len: n(5), color: colorOf(id), life: 0.32, w: 22 });
          fx.shake = Math.max(fx.shake, 5);
          sfx('laser', 1, 0.5);
          break;
        }
        case 'br':
          if (String(e[1]) === socket.id) break;
          ring(n(2), n(3), n(4), '#b388ff', 0.45, 0.25, 5);
          burst(n(2), n(3), 22, ['#b388ff', '#ffffff'], 230, 4, 0.4);
          break;
        case 'gd':
          ring(n(2), n(3), 24, '#ffd84d', 0.5, 0.4, 5);
          break;
        case 'hs':
          ring(n(2), n(3), 20, '#56c2f5', 0.5, 1.2, 5);
          floater(n(2), n(3) - 34, '빨라졌다!', '#2e9fe0', 20, 1);
          if (String(e[1]) === socket.id) sfx('speed');
          break;
        case 'show':
          bigText(`${e[2]}!`, String(e[3]), teacherRef.current?.color || '#4c9bff', 2);
          sfx('ult');
          break;
        case 'showok':
          bigText('성공!', '선생님 기절! 지금 추가 피해', '#3dbf6e', 1.8);
          boom(n(1), n(2), 90, '빙글~', '#ffd84d', 0.7);
          fx.shake = Math.max(fx.shake, 12);
          sfx('good');
          break;
        case 'showno':
          bigText('실패…', '다음엔 꼭!', RED, 1.4);
          sfx('boom');
          break;
        case 'ans':
          if (n(3)) {
            burst(n(1), n(2), 20, ['#3dbf6e', '#ffffff', '#ffd84d'], 240, 6, 0.6);
            floater(n(1), n(2) - 24, '딩동댕!', '#3dbf6e', 26, 0.9);
            sfx('good');
          } else {
            floater(n(1), n(2) - 24, '땡!', RED, 28, 0.9);
            sfx('hurt');
          }
          break;
        case 'ty':
          if (String(e[1]) !== socket.id) break;
          if (n(2)) sfx('pop', 1.4);
          else {
            fx.shake = Math.max(fx.shake, 5);
            sfx('hit', 0.5);
          }
          break;
        case 'hl':
          floater(n(2), n(3) - 20, `+${Math.round(n(4) * 10) / 10}`, '#3dbf6e', 24);
          burst(n(2), n(3), 12, ['#3dbf6e', '#ffffff'], 120, 4, 0.6);
          if (String(e[1]) === socket.id) sfx('heal');
          break;
        case 'pot':
          ring(n(1), n(2), 14, '#ff6b81', 0.6, 3, 4);
          burst(n(1), n(2), 12, ['#ff6b81', '#ffffff'], 130, 4, 0.5);
          sfx('pop');
          break;
        case 'cv':
          ring(n(2), n(3), 40, '#c69cff', 0.7, 12, 6);
          fx.flash = 0.7;
          fx.flashColor = '210,170,255';
          floater(n(2), n(3) - 34, `요약! ${e[4]}개`, '#9b6bff', 24, 1.1);
          break;
        case 'ult': {
          const id = String(e[1]);
          const x = n(2);
          const y = n(3);
          const type = String(e[4]);
          const p = playerOf(id);
          const job = jobOf(p?.job);
          if (p?.roll && p.roll[1] >= Roll.MAX) {
            // 무제한으로 쏟아낼 때는 배너로 화면을 가리지 않는다
            if (id === socket.id) sfx('jingle', 1.2, 0.4);
            burst(x, y, 10, ['#e8475f', '#ffffff'], 240, 5, 0.4);
            break;
          }
          fx.banners = [{ title: `${job?.ult.name || '궁극기'}!`, sub: p?.name || '', job: p?.job || 'model', color: job?.color || '#ffd84d', life: BANNER_LIFE }];
          sfx('ult');
          fx.shake = Math.max(fx.shake, 8);
          burst(x, y, 30, [job?.color || '#fff', '#ffffff', '#ffd84d'], 300, 5, 0.6);
          if (SKILL_SFX[type]) sfx(SKILL_SFX[type], type === 'beam' ? 0.6 : 1);
          if (type === 'fortress') {
            ring(x, y, 30, '#ffd84d', 0.8, 10, 6);
            fx.flash = 0.6;
            fx.flashColor = '255,216,77';
          }
          if (type === 'rally') {
            ring(x, y, 30, '#3dbf6e', 0.8, 12, 6);
            fx.flash = 0.6;
            fx.flashColor = '120,230,160';
          }
          break;
        }
        case 'cast':
          if (e[2]) {
            fx.callout = { text: `${e[2]}!`, life: 1.6 };
            if (e[1] === 'santa') sfx('jingle');
            else sfx('warn', 0.8);
          }
          break;
        case 'vol': {
          // 탄을 쏘는 순간의 이펙트: 종류, x, y, 색, 방향
          const type = String(e[1]);
          const x = n(2);
          const y = n(3);
          const c = BULLET_COLORS[n(4)] || RED;
          if (type === 'rain') {
            for (let i = 0; i < 7; i++) burst(((i + 0.5) / 7) * MW, 6, 4, [c, INK], 170, 6, 0.6, 420);
            sfx('warn', 1.3);
          } else if (type === 'side') {
            const x0 = n(5) > 0 ? 8 : MW - 8;
            for (let i = 0; i < 7; i++) burst(x0, 140 + i * 110, 4, [c, '#ffffff'], 220, 5, 0.45);
            sfx('warn', 1.1);
          } else {
            const a = n(5);
            ring(x, y, 70, c, 0.35, 1.6, 6);
            burst(x + Math.cos(a) * 80, y + Math.sin(a) * 80, 14, [c, '#ffffff', '#ffd84d'], 260, 6, 0.4);
            fx.bossHit = Math.max(fx.bossHit, 0.7);
            sfx('pop', 0.6, near(x, y));
          }
          break;
        }
        case 'phase':
          bigText(`${n(1) + 1}페이즈`, String(e[2] || ''), PHASE_COLORS[Math.min(2, n(1))] || RED, 2.2);
          fx.shake = Math.max(fx.shake, 18);
          fx.flash = 0.9;
          fx.flashColor = '255,255,255';
          sfx('phase');
          break;
        case 'seal':
          setTimeout(() => bigText('선생님 무적!', e[2] ? `${Math.min(3, n(1))}명이 한 원에 모여야 풀려!` : `발판 ${e[1]}개를 동시에 밟아!`, '#4c9bff', 2.2), 1400);
          break;
        case 'brk':
          boom(n(1), n(2), 90, '쨍그랑!', '#bde0ff', 0.7);
          burst(n(1), n(2), 40, ['#bde0ff', '#4c9bff', '#ffffff'], 380, 5, 0.9, 300);
          bigText('방패 파괴!', '지금이야! 기절한 동안 추가 피해', '#4c9bff', 1.8);
          fx.shake = Math.max(fx.shake, 16);
          sfx('brk');
          break;
        case 'sfail':
          boom(n(1), n(2), 120, '콰광!', RED, 0.8);
          bigText('봉인 실패…', '모두 피해를 입었다', RED, 1.6);
          fx.shake = Math.max(fx.shake, 22);
          fx.flash = 0.8;
          fx.flashColor = '255,120,120';
          sfx('boom', 0.7);
          break;
        case 'mech':
          if (e[1] === 'share') bigText('모여!', '노란 원 안에 표시된 인원만큼', '#f59f2a', 1.1);
          else bigText('흩어져!', '보라 원끼리 겹치지 않게', '#9b6bff', 1.1);
          sfx('warn', 1.3);
          break;
        case 'boom': {
          const land = n(4) === 1;
          boom(n(1), n(2), n(3) * 1.05, land ? '쿵!' : '쾅!', land ? '#ffb84d' : '#ffd84d', 0.5);
          burst(n(1), n(2), 14, [INK, '#ffd84d', '#ff9f1c', '#ffffff'], n(3) * 4, 5, 0.5, 300);
          fx.shake = Math.max(fx.shake, land ? 12 : 6);
          sfx('boom', 1, near(n(1), n(2)));
          break;
        }
        case 'lzr':
          fx.shake = Math.max(fx.shake, 4);
          sfx('laser', 0.7, 0.7);
          break;
        case 'rush':
          burst(n(1), n(2), 10, ['#e8dcc4', '#c9b99a'], 160, 6, 0.5);
          sfx('dash', 0.5, near(n(1), n(2)));
          break;
        case 'gift': {
          const x = n(2);
          const y = n(3);
          const g = String(e[4]);
          if (g === '-') {
            floater(x, y - 26, `-${n(5)}점`, RED, 24, 1);
            burst(x, y, 10, [RED, '#ffffff'], 180, 4, 0.4);
            sfx('hurt', 1.5);
          } else if (g === '0') {
            bigText('0점!', `${playerOf(String(e[1]))?.name || ''}이(가) 0점 시험지를 받았다`, RED, 1.5);
            burst(x, y, 24, [RED, INK, '#fbf0d9'], 260, 5, 0.7);
            sfx('brk', 0.6);
          } else {
            const c = RANK_COLORS[g] || INK;
            bigText(`${g} 등급!`, `${playerOf(String(e[1]))?.name || ''}이(가) 성적표를 받았다`, c, 1.5);
            burst(x, y, 24, [c, '#fbf0d9', '#ffd84d'], 260, 5, 0.7);
            ring(x, y, 20, c, 0.6, 4, 5);
            sfx(g === 'C' ? 'heal' : 'brk', g === 'C' ? 1.3 : 0.7);
          }
          break;
        }
        case 'bombx':
          boom(n(1), n(2), 320, '펑!!!', RED, 0.8);
          fx.flash = 1;
          fx.flashColor = '232,71,95';
          fx.shake = Math.max(fx.shake, 26);
          bigText('시간 초과!', '전원 피해', RED, 1.4);
          sfx('boom', 0.6);
          break;
        case 'proof':
          bigText('증거 발견!', `${PROOF[n(3)].name}! 달려가서 주워!`, '#ffb800', 2.2);
          ring(n(1), n(2), 200, '#ffb800', 0.7, 0.2, 6);
          sfx('good', 0.8);
          break;
        case 'proofok': {
          const v = PROOF[n(3)];
          setTimeout(() => bigText('멘탈 치명상!!', v.hit, '#ff4d6a', 2.2), n(3) >= 2 ? 0 : 900);
          boom(n(1), n(2), 80, '팡!', '#ffd84d', 0.6);
          boom(n(4), n(5), 150, '으악!!', '#ff4d6a', 1.1);
          burst(n(1), n(2), 40, ['#ffd84d', '#ffffff', '#ff9f1c'], 380, 7, 0.8);
          burst(n(4), n(5), 60, ['#ff4d6a', '#ffd84d', '#ffffff'], 520, 8, 1);
          fx.shake = Math.max(fx.shake, 34);
          fx.flash = 1;
          fx.flashColor = '255,255,255';
          crackAt = performance.now();
          sfx('boom', 0.7);
          sfx('brk');
          break;
        }
        case 'bombok':
          boom(n(1), n(2), 80, '해결!', '#3dbf6e', 0.6);
          bigText('부쉈다!', '선생님이 기절했어요', '#3dbf6e', 1.3);
          sfx('brk');
          break;
        case 'bonk':
          boom(n(1), n(2), 90, '꽝!!', '#ffd84d', 0.7);
          burst(n(1), n(2), 34, ['#c98d4f', '#8a5a2f', '#ffd84d', '#ffffff'], 340, 7, 0.8, 500);
          bigText('박치기 성공!', '기절한 동안 추가 피해', '#ffd84d', 1.4);
          fx.shake = Math.max(fx.shake, 20);
          sfx('brk');
          sfx('boom', 0.7);
          break;
        case 'sum': {
          const c = n(3) ? '#3dbf6e' : '#ff4d6a';
          burst(n(1), n(2), 10, [c, '#ffffff', '#ffd84d'], 200, 5, 0.5);
          ring(n(1), n(2), n(4) + 10, c, 0.45, 1.8, 5);
          sfx('pop', 0.7, 0.5);
          break;
        }
        case 'del': {
          // 코드 창의 delete: 초록 픽셀로 흩어진다
          const big = !!n(4);
          if (big) deletedAt = Date.now();
          burst(n(1), n(2), big ? 90 : 14, ['#4dff9a', '#1e2a26', '#2fbf71', '#ffffff'], big ? 520 : 200, big ? 9 : 5, big ? 1.2 : 0.6);
          ring(n(1), n(2), big ? 70 : 16, '#4dff9a', 0.7, big ? 5 : 2, 7);
          floater(n(1), n(2) - (big ? 90 : 30), `${String(e[3])} 삭제됨`, '#4dff9a', big ? 34 : 18, big ? 2.2 : 1);
          if (big) fx.shake = Math.max(fx.shake, 20);
          sfx('boom', big ? 0.7 : 1.5);
          break;
        }
        case 'wbrk':
          burst(n(1), n(2), 20, ['#c98d4f', '#8a5a2f', '#e8475f', '#4c9bff'], 220, 6, 0.7, 500);
          sfx('pop', 0.6);
          break;
        case 'gaze': {
          const walls: number[][] = [];
          for (let i = 3; i + 3 < e.length; i += 4) walls.push([n(i), n(i + 1), n(i + 2), n(i + 3)]);
          gazeFx = { x: n(1), y: n(2), walls, life: 0.4 };
          fx.shake = Math.max(fx.shake, 14);
          sfx('laser', 0.5);
          sfx('boom', 1.5);
          break;
        }
        case 'nap':
          floater(n(2), n(3) - 76, '졸지 마!', RED, 26, 1.1);
          if (String(e[1]) === socket.id) sfx('warn');
          break;
        case 'thud':
          boom(n(1), n(2), 50, '쿵', '#ffb84d', 0.4);
          fx.shake = Math.max(fx.shake, 10);
          sfx('boom', 1.3, near(n(1), n(2)));
          break;
        case 'land':
          boom(n(1), n(2), n(3), '쿠웅!', '#ffb84d', 0.6);
          burst(n(1), n(2), 26, ['#e8dcc4', '#c9b99a', INK], 300, 6, 0.6, 400);
          fx.shake = Math.max(fx.shake, 16);
          sfx('boom', 0.8, near(n(1), n(2)));
          break;
        case 'tiles': {
          const c = TILE_COLOR[String(e[1])] || RED;
          fx.shake = Math.max(fx.shake, 12);
          for (let i = 0; i < 10; i++) burst(((i + 0.5) / 10) * MW, 230 + Math.random() * (MH - 330), 7, [c, '#ffd84d', '#ffffff'], 260, 5, 0.5, 200);
          sfx('boom', 1.1);
          break;
        }
        case 'share':
          if (n(5)) {
            ring(n(1), n(2), n(3), '#f59f2a', 0.6, 0.5, 6);
            burst(n(1), n(2), 18, ['#ffd84d', '#ffffff'], 200, 4, 0.6);
            floater(n(1), n(2) - n(3) - 8, '성공!', '#f59f2a', 26, 1.1);
          } else {
            boom(n(1), n(2), n(3) * 1.1, '쾅!', RED, 0.55);
            floater(n(1), n(2) - n(3) - 8, '인원 부족!', RED, 22, 1.1);
            fx.shake = Math.max(fx.shake, 12);
          }
          sfx(n(5) ? 'good' : 'boom');
          break;
        case 'spread':
          ring(n(1), n(2), n(3), '#9b6bff', 0.5, 0.4, 5);
          burst(n(1), n(2), 10, ['#9b6bff', '#ffffff'], 200, 4, 0.5);
          sfx('pop', 0.5, near(n(1), n(2)));
          break;
        case 'win':
          burst(n(1), n(2), 120, CONFETTI, 520, 7, 1.8, 500);
          if (stateRef.current?.pvp?.bossId === socket.id) bigText('졌다…', '도전자들이 이겼다', RED, 2.4);
          else if (Date.now() - deletedAt < 1000) bigText('삭제됨!', '선생님이 코드에서 지워졌다', '#3dbf6e', 2.4);
          else bigText('합격!', '선생님을 쓰러뜨렸다', '#3dbf6e', 2.4);
          break;
        case 'mh':
          if (e[4] === socket.id) break;
          burst(n(1), n(2), 3, jobsRef.current[n(3)]?.color || '#fff', 120, 3, 0.25);
          break;
        case 'mk':
          burst(n(1), n(2), 14, ['#ffffff', '#d8cfc0', INK], 200, 5, 0.45);
          boom(n(1), n(2), 22, '펑', '#ffffff', 0.3);
          sfx('pop');
          break;
        case 'mpop':
          burst(n(1), n(2), 10, ['#ffffff', '#d8cfc0'], 160, 4, 0.4);
          sfx('pop', 1.2, 0.4);
          break;
      }
    };

    socket.on('partyState', (s: PartyState) => {
      const nowT = performance.now();
      // 충격파 고리 속도 추정 (화면에서 부드럽게 퍼지도록)
      for (const h of s.hazards) {
        if (h.k !== 'ring' || h.rem > 0) continue;
        const prev = ringV.get(h.i);
        if (prev && nowT > prev.at) prev.v = ((h.r ?? 0) - prev.r) / ((nowT - prev.at) / 1000);
        ringV.set(h.i, { r: h.r ?? 0, at: nowT, v: prev?.v ?? 0 });
      }
      if (ringV.size > 30) for (const k of [...ringV.keys()]) if (!s.hazards.some((h) => h.i === k)) ringV.delete(k);
      stateRef.current = s;
      stateAt = nowT;
      newSnap = true;
      setStatus(s.status);
      setTyping(s.show?.k === 'type');
      if (s.status !== 'playing') setCodeOpen(false);
      else if (!wasPlaying) gameNo.current = Date.now();
      wasPlaying = s.status === 'playing';
      const bossMe = s.pvp?.bossId === socket.id;
      if (bossMe && s.pvp?.bug?.[0]) setCodeOpen(false); // 버그가 나면 창이 꺼진다
      setBinds(bossMe ? '' : bindText(s.players.find((p) => p.id === socket.id)?.binds));
      setCodeJobs((bossMe ? s.pvp?.jobs : s.players.find((p) => p.id === socket.id)?.jobs) || 0);
      setHostId(s.hostId);
      const key = s.players.map((p) => p.id + p.job + p.name).join('|');
      if (key !== rosterKey) {
        rosterKey = key;
        setPlayers(s.players.map((p) => ({ id: p.id, name: p.name, dev: p.dev, color: p.color, job: p.job })));
      }
      if (s.pvp) {
        const v = s.pvp;
        const pk = [v.bossId, v.bossName, v.look, v.picks.join(), v.kind, v.canKind].join('|');
        if (pk !== pvpKey) {
          pvpKey = pk;
          setPvp(v);
          const t = teachersRef.current.find((q) => q.id === v.look);
          if (t) {
            const tc = { ...t, ...(v.kind ? { id: v.kind, color: KINDS[v.kind].color } : {}), name: v.bossName ? `${v.bossName} (${v.kind ? KINDS[v.kind].name : `${t.subject} 선생님`})` : t.name, phases: ['1페이즈', '2페이즈', '3페이즈'] };
            teacherRef.current = tc;
            setTeacher(tc);
          }
        }
      }
      for (const e of s.ev || []) handleEvent(e);

      // 배경음악: 상황마다 다른 곡
      const bossSide = s.pvp?.bossId === socket.id;
      const iWon = (s.status === 'won') !== bossSide;
      const bs = s.boss;
      if (s.status === 'waiting') setMusic('wait');
      else if (s.status !== 'playing' || !bs) setMusic(iWon ? 'win' : 'lose', 0, 2.2);
      else if (bs.intro > 0) setMusic('');
      else if (s.show) setMusic('quiz');
      else if (s.seal || bs.shield) setMusic('seal', 1);
      else if (s.santa) setMusic('santa', 1);
      else if (bs.phase >= 2 || bs.hp < bs.maxHp * 0.2) setMusic('last', bs.phase);
      else setMusic(isPvp ? 'pvp' : teacherRef.current?.id || 'home', bs.phase);
      const meS = s.players.find((p) => p.id === socket.id);
      muffle(s.status === 'playing' && !!meS && meS.state !== 'alive');
      if (s.status !== lastStatus) {
        if (s.status === 'playing' && lastStatus === 'waiting') {
          sfx('bell');
          rewindMusic();
        }
        if (s.status === 'won' || s.status === 'lost') sfx(iWon ? 'win' : 'lose');
        lastStatus = s.status;
      }
      if (s.status === 'waiting' && lastCount && s.players.length > lastCount) sfx('join');
      lastCount = s.players.length;
      // 궁극기가 다 찬 순간 한 번 알려준다
      const full = s.status !== 'playing' || !meS || amBoss() || meS.ult >= meS.ultMax;
      if (full && !ultReady && s.status === 'playing') sfx('ready');
      ultReady = full;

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
            players: s.players.map((p) => ({ name: p.name, dev: p.dev, color: p.color, job: p.job, dealt: p.dealt, revives: p.revives || 0 })),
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
      if (stateRef.current?.tr?.flip) Object.assign(mouse, { x: W - mouse.x, y: H - mouse.y }); // 화면이 거꾸로일 때
    };
    const effects = createEffects();
    let tagsNow: Tags | undefined; // 머리 위 글상자
    const bubbles: Bubbles = new Map(); // say() 로 띄운 말풍선
    const bubble = (ctx: Ctx, key: string, x: number, y: number) => drawBubble(bubbles, ctx, key, x, y - drawTag(tagsNow, ctx, key, x, y));
    const slide = { x: 0, y: 0 }; // 빙판에서 미끄러지는 속도
    let night: HTMLCanvasElement | null = null;
    // 카메라: 내 캐릭터(또는 관전 중인 친구)를 가운데에 두고, 맵 밖은 보이지 않게
    let hudA = 1; // 선생님이 체력바 뒤에 있으면 흐려진다
    let lean = 0; // 선생님이 있는 쪽으로 화면을 기울인 정도
    const cam = { x: MW / 2, y: MH - H / 2, z: VIEW_Z, init: false };
    // 휴대폰: 저절로 겨눈다 (부숴야 하는 것 → 가까운 부하 → 선생님). 숫자를 골라 쏘는 문제는 화면을 눌러서 고른다
    const autoAim = () => {
      const s = stateRef.current;
      if (!s?.boss || s.status !== 'playing' || amBoss() || !isTouch() || (s.minions || []).some((m) => m[3] === 3)) return;
      let to = { x: rboss.x, y: rboss.y };
      let best = 260;
      for (const m of s.minions || []) {
        const d = m[3] === 2 ? 0 : Math.hypot(m[0] - local.x, m[1] - local.y);
        if (d < best) [best, to] = [d, { x: m[0], y: m[1] }];
      }
      mouse.x = (to.x - cam.x) * cam.z + W / 2;
      mouse.y = (to.y - cam.y) * cam.z + H / 2;
    };
    const aimAngle = () => Math.atan2((mouse.y - H / 2) / cam.z + cam.y - local.y, (mouse.x - W / 2) / cam.z + cam.x - local.x);
    // 문제를 읽거나 맵 전체를 써야 하는 순간에는 카메라가 뒤로 물러나 다 보여준다
    const wideView = (s: PartyState) =>
      (!!s.show && s.show.k !== 'type') || s.hazards.some((h) => (h.k === 'tiles' && h.rem > 0) || h.k === 'graph' || h.k === 'wave' || h.k === 'gaze');
    const meNow = () => stateRef.current?.players.find((p) => p.id === socket.id);

    const cycleSpec = (dir: number) => {
      const s = stateRef.current;
      if (!s) return;
      const t = s.players.filter((p) => p.state !== 'out' && p.id !== socket.id);
      if (!t.length) return;
      const i = t.findIndex((p) => p.id === specIdRef.current);
      specIdRef.current = t[(i + dir + t.length) % t.length].id;
    };

    // 대시 3칸이 다 찰 때까지 남은 시간. 서버 값과 내 화면 값 중 큰 쪽 (서버가 대시를 거부하면 뒤로 끌려감)
    let heldFxAt = 0;
    let dashCdWas = Movement.DASH_CD;
    const rollDash = (m?: PPlayer | null): [NonNullable<PPlayer['roll']>[2], number, number] | undefined => m?.roll && [m.roll[2], m.roll[0], m.roll[1]];
    const myDash = () => {
      const kk = meNow()?.kk;
      const q: [NonNullable<PPlayer['roll']>[2], number, number] | undefined = kk ? ['dash', kk[2], kk[1]] : rollDash(meNow());
      const d = q ? Roll.dash(q[0], q[1], q[2]) : { max: Movement.DASH_MAX, cd: Movement.DASH_CD, free: false };
      if (d.cd !== dashCdWas) {
        // 충전이 빨라지면 남은 시간도 같은 비율로 줄인다
        const now = Date.now();
        local.dashFull = now + (Math.max(0, local.dashFull - now) / dashCdWas) * d.cd;
        dashCdWas = d.cd;
      }
      return d;
    };
    const dashWait = (now: number) => Math.max(0, local.dashFull - now, (meNow()?.dash ?? 0) - (performance.now() - stateAt));
    const tryDash = () => {
      if (meNow()?.drv) return void socket.emit('dash'); // 조종하는 대상이 돌진한다
      if (meNow()?.ctl) return; // 조종당하는 중
      const now = Date.now();
      const d = myDash();
      if (local.dashLeft > 0 || (!d.free && dashWait(now) > (d.max - 1) * d.cd)) return;
      const fromX = local.x;
      const fromY = local.y;
      if (!Movement.startDash(local, keys)) return;
      const combo = d.free ? 0 : Math.min(6, Math.floor(dashWait(now) / d.cd + 0.01)); // 이어서 쓸수록 소리가 높아진다
      local.dashFull = now + dashWait(now) + d.cd;
      fx.kick = 1;
      burst(fromX, fromY, 8, '#ffffff', 140, 4, 0.3);
      // 뒤로 날리는 바람
      for (let i = 0; i < 9 && fx.particles.length < 700; i++) {
        const side = (Math.random() - 0.5) * 36;
        const v = 180 + Math.random() * 260;
        fx.particles.push({ x: fromX - local.dashDy * side, y: fromY + local.dashDx * side, vx: -local.dashDx * v, vy: -local.dashDy * v, life: 0.28, max: 0.28, color: i % 2 ? '#ffffff' : '#bfe0ff', size: 5, rot: Math.random() * 6, vr: 10, g: 0, round: false });
      }
      ring(fromX, fromY, 10, 'rgba(43,34,51,0.5)', 0.25, 1.5, 2);
      sfx('dash', 1 + combo * 0.15);
      socket.emit('dash');
    };

    // 보스 조종: 마우스가 가리키는 맵 위치를 서버에 알려준다
    const sendAim = () => {
      const x = Math.round((mouse.x - W / 2) / cam.z + cam.x);
      const y = Math.round((mouse.y - H / 2) / cam.z + cam.y);
      if (aimSent === `${x},${y}`) return;
      aimSent = `${x},${y}`;
      socket.emit('bossAim', x, y);
    };

    // 마우스로 찍어서 쓰는 스킬: 번호를 누르면 조준, 클릭(또는 같은 번호)하면 그 자리에 쓴다
    let aimSlot = -1;
    const castBoss = (i: number) => {
      const x = Math.round((mouse.x - W / 2) / cam.z + cam.x);
      const y = Math.round((mouse.y - H / 2) / cam.z + cam.y);
      aimSlot = -1;
      sendAim();
      socket.emit('bossSkill', i, x, y);
      if (skillsRef.current.find((k) => k.id === stateRef.current?.pvp?.picks[i])?.aim) {
        ring(clampN(x, 0, MW), clampN(y, 0, MH), 40, RED, 0.3, 0.2, 5);
        sfx('warn');
      }
    };

    let typedAt = 0;
    let deletedAt = 0; // 코드 창에서 delete 로 이긴 시각
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const s = stateRef.current;
      const me = meNow();

      // 코드 창이 열려 있으면 Ctrl+X 만 받고 나머지는 전부 창에 글자로 들어간다
      if (codeRef.current) {
        const area = document.querySelector<HTMLTextAreaElement>('.codepane textarea');
        if (e.ctrlKey && code === 'KeyX') {
          e.preventDefault();
          setCodeOpen(false);
        } else if (area && document.activeElement !== area && !e.ctrlKey && !e.metaKey) area.focus();
        return;
      }
      if ((me?.bd || (amBoss() && s?.pvp?.code)) && code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (e.repeat || introOn() || s?.status !== 'playing' || s.show?.k === 'type') return;
        if (amBoss()) {
          if (s.pvp?.bug?.[0]) return sfx('warn');
          aimSlot = -1;
        } else if (s.pvp) {
          if (local) floater(local.x, local.y - 80, 'PVP에서는 코드 창을 못 열어요', '#ff8b8b', 16, 1.2);
          return;
        }
        onBlur(); // 누르고 있던 이동 키를 놓은 것으로
        sfx('ult');
        setCodeOpen(true);
        return;
      }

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

      if (me?.state === 'respawning' && !e.repeat) {
        if (code === 'ArrowLeft') cycleSpec(-1);
        if (code === 'ArrowRight') cycleSpec(1);
      }

      // Spelling Bee: 이동·스킬 키 대신 글자를 친다
      if (s?.show?.k === 'type' && s.status === 'playing' && me?.state === 'alive' && !e.ctrlKey && !e.metaKey) {
        if (/^Key[A-Z]$/.test(code)) {
          e.preventDefault();
          typedAt = Date.now();
          typed();
          if (!e.repeat) socket.emit('type', code[3]);
          return;
        }
        if (code === 'Space' || moveMap[code]) {
          e.preventDefault();
          return;
        }
      }

      // 단어를 다 치고 남은 글자가 스킬로 나가지 않게
      if (skillMap[code] && Date.now() - typedAt < 700) return;

      if (code === 'Space') {
        e.preventDefault();
        if (e.repeat || !me || me.state !== 'alive' || s?.status !== 'playing') return;
        tryDash();
        return;
      }

      // PVP: 코드 보스에게 버그발생
      if (code === 'KeyF' && s?.pvp?.kind && s.status === 'playing' && !amBoss() && me?.state === 'alive' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat) socket.emit('bug');
        return;
      }

      if (amBoss()) {
        const d = /^(?:Digit|Numpad)([1-6])$/.exec(code);
        if (d) {
          e.preventDefault();
          if (e.repeat || introOn()) return;
          const i = Number(d[1]) - 1;
          const k = skillsRef.current.find((q) => q.id === s?.pvp?.picks[i]);
          if (k?.aim && aimSlot !== i && (s?.boss?.phase ?? 0) + 1 >= SLOT_STAR[i]) aimSlot = i;
          else castBoss(i);
          return;
        }
        if (code === 'Escape') aimSlot = -1;
        if (s?.pvp?.pw && (code === 'KeyQ' || code === 'KeyE') && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          if (!e.repeat && !introOn()) socket.emit('bossPower', code[3].toLowerCase());
          return;
        }
      }

      // 직접 만든 스킬 (Q, E 에 넣었으면 원래 스킬 대신 나간다)
      const own = keyChar(code);
      if (own && !e.ctrlKey && !e.metaKey && !e.altKey && me?.binds?.some((q) => q[0] === own) && !(me.drv && own === 'Q')) {
        e.preventDefault();
        if (!e.repeat && !introOn() && me.state === 'alive' && s?.status === 'playing') socket.emit('codeKey', own);
        return;
      }

      const sk = skillMap[code];
      if (sk) {
        if (introOn() || s?.still) return;
        if (!me || me.state !== 'alive' || !s || s.status !== 'playing') return;
        const job = jobOf(me.job);
        if (me.drv && sk === 'q') return void socket.emit('skill', { key: 'q', angle: 0 }); // 직접 조종 끝내기
        // 무제한 궁극기와 쿨타임이 거의 없어진 해골 소환은 누르고 있어도 나간다
        if (e.repeat && !(sk === 'r' ? me.roll && me.roll[1] >= Roll.MAX : cdOf(me, job?.[sk as 'q' | 'e']) < 500)) return;
        if (sk === 'q' && job?.q.always && (me.pets || 0) >= job.q.always) return; // 해골 강화가 항상 켜져 있음
        if (sk !== 'r' && autoOn(me, job?.[sk as 'q' | 'e'])) return; // 서버가 자동으로 소환 중
        if (me.roll && sk !== 'r' && me.roll[sk === 'q' ? 0 : 1] >= Roll.MAX) return; // 이미 만랩
        if (sk === 'q' && (me.cdQ > 0 || Date.now() < skillReadyAt.q)) return;
        if (sk === 'e' && (me.cdE > 0 || Date.now() < skillReadyAt.e)) return;
        if (sk === 'r') {
          if (me.ult < me.ultMax || me.beam > 0 || me.whirl > 0) return;
          if (job?.ult.type === 'timeStop' && (s.wave || s.freeze > 0)) return;
        }
        const ang = aimAngle();
        socket.emit('skill', { key: sk, angle: ang });
        if (sk !== 'r') {
          const spec = sk === 'q' ? job?.q : job?.e;
          const type = spec?.type;
          skillReadyAt[sk as 'q' | 'e'] = Date.now() + (me.roll ? 300 : cdOf(me, spec)); // kk킬러는 쿨타임이 빨라지기도 해서 서버 값을 따른다
          // 서버를 기다리지 않고 바로 보여주기
          if (job && spec) {
            if (type === 'spread') fireLocal(job, spec, ang, 4);
            else if (type === 'breaker') fireLocal(job, spec, ang, 1);
            else if (type === 'big') fireLocal(job, spec, ang, 2);
            else if (type === 'laser') fx.lasers.push({ x: local.x, y: local.y, ang, len: 2200, color: job.color, life: 0.32, w: 22 });
            else if (type === 'barrier') ring(local.x, local.y, spec.radius || 100, '#b388ff', 0.45, 0.25, 5);
          }
          if (e.repeat && performance.now() - heldFxAt < 150) return; // 누르고 있을 때는 소리와 이펙트를 뜸하게
          heldFxAt = performance.now();
          sfx(SKILL_SFX[type || ''] || 'skill');
          fx.shake = Math.max(fx.shake, 2);
          burst(local.x + Math.cos(ang) * 14, local.y + Math.sin(ang) * 14, 10, [job?.color || '#4cc9f0', '#ffffff'], 180, 4, 0.35);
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

    // 코드 창의 mouse, clicked() 가 쓰는 맵 위치. 빌더일 때만 보낸다
    let held = false;
    let mouseSent = '';
    const sendMouse = (click: boolean) => {
      if (!meNow()?.bd) return;
      const x = Math.round((mouse.x - W / 2) / cam.z + cam.x);
      const y = Math.round((mouse.y - H / 2) / cam.z + cam.y);
      if (!click && mouseSent === `${x},${y},${held}`) return;
      mouseSent = `${x},${y},${held}`;
      socket.emit('codeMouse', x, y, held, click);
      if (click) ring(x, y, 12, '#ffffff', 0.25, 1.8, 4);
    };
    const mouseTimer = setInterval(() => sendMouse(false), 60);
    const mu = () => {
      held = false;
      sendMouse(false);
    };
    window.addEventListener('mouseup', mu);
    const md = (e: MouseEvent) => {
      if (e.button !== 0) return;
      toCanvas(e);
      held = true;
      sendMouse(true);
      if (aimSlot >= 0 && amBoss()) return castBoss(aimSlot);
      const me = meNow();
      if (me && (me.state === 'out' || me.state === 'respawning')) cycleSpec(1);
    };
    const mm = (e: MouseEvent) => toCanvas(e);
    const onMenu = (e: MouseEvent) => {
      e.preventDefault();
      aimSlot = -1;
    };
    const mEnter = () => {
      mouse.inside = true;
    };
    const mLeave = () => {
      mouse.inside = false;
    };
    const canvas = canvasRef.current;
    canvas?.addEventListener('mousedown', md);
    canvas?.addEventListener('contextmenu', onMenu);
    canvas?.addEventListener('mouseenter', mEnter);
    canvas?.addEventListener('mouseleave', mLeave);
    window.addEventListener('mousemove', mm);

    // 왕복 지연(RTT) 측정: 1초마다. 서버에도 알려줘서 피격을 내 화면 기준으로 판정하게 한다
    const measure = () => {
      const t0 = performance.now();
      socket.emit('png', Math.round(rtt), () => {
        const sample = performance.now() - t0;
        rtt = rtt ? rtt * 0.8 + sample * 0.2 : sample;
      });
    };
    measure();
    const pingTimer = setInterval(measure, 1000);

    // 기본 공격: 살아있는 동안 항상 마우스 방향으로 자동 연사 (클릭 필요 없음).
    // 각도가 바뀔 때만 다시 보내고, 죽거나 전투가 끝나면 반드시 stopShoot.
    let shootingSent = false;
    let sentAngle = 0;
    let sentAt = 0;
    let lastShotFx = 0;
    const shootTimer = setInterval(() => {
      autoAim();
      const s = stateRef.current;
      if (amBoss()) {
        sendAim();
        return;
      }
      const me = meNow();
      const can = !!s && s.status === 'playing' && !!me && me.state === 'alive' && !introOn();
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
      const basic = job && me.roll ? Roll.shot(job.basic, me.roll[1]) : job && me.kk ? Roll.shot(Gun.shot(job.basic, me.gun), me.kk[1]) : job && Gun.shot(job.basic, me.gun);
      const cd = (basic?.cd ?? 250) / (me.rapid > 0 ? 1.6 : 1);
      if (!basic?.off && !s?.still && now - lastShotFx >= cd) {
        // 서버와 같은 연사 속도가 되도록 쿨타임 단위로 누적
        lastShotFx = now - lastShotFx < cd * 2 ? lastShotFx + cd : now;
        if (job && basic) fireLocal(job, basic, ang, 0);
        sfx('shot', SHOT_PITCH[me.job] ?? 1);
        burst(local.x + Math.cos(ang) * 30, local.y + Math.sin(ang) * 30, 2, ['#ffd84d', '#ffffff'], 130, 4, 0.12);
      }
    }, 30);

    // ======================= 그리기 도우미 =======================
    type Ctx = CanvasRenderingContext2D;

    const dashed = (ctx: Ctx, on: boolean, t = 0, seg = 8) => {
      ctx.setLineDash(on ? [seg, seg * 0.7] : []);
      ctx.lineDashOffset = on ? -t * 24 : 0;
    };
    const circlePath = (ctx: Ctx, x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    };
    // (x1,y1) → (x2,y2) 폭 w 띠
    const bandPath = (ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number) => {
      const a = Math.atan2(y2 - y1, x2 - x1);
      const nx = Math.cos(a + Math.PI / 2) * (w / 2);
      const ny = Math.sin(a + Math.PI / 2) * (w / 2);
      ctx.beginPath();
      ctx.moveTo(x1 + nx, y1 + ny);
      ctx.lineTo(x2 + nx, y2 + ny);
      ctx.lineTo(x2 - nx, y2 - ny);
      ctx.lineTo(x1 - nx, y1 - ny);
      ctx.closePath();
    };
    // 만화 레이저 (잉크 테두리 + 색 + 하얀 심)
    const beam = (ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, color: string, t: number) => {
      const wob = 1 + Math.sin(t * 50) * 0.08;
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK;
      ctx.lineWidth = w * wob + 6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w * wob;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = Math.max(2, w * 0.38 * wob);
      ctx.stroke();
      ctx.lineCap = 'butt';
    };
    const exclaim = (ctx: Ctx, x: number, y: number, s: number, t: number) => {
      const pulse = 1 + Math.sin(t * 14) * 0.08;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.9, s * 0.65);
      ctx.lineTo(-s * 0.9, s * 0.65);
      ctx.closePath();
      ctx.fillStyle = '#ffd84d';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.stroke();
      txt(ctx, '!', 0, s * 0.5, s * 1.1, INK, 'center');
      ctx.restore();
    };
    // 남은 시간 고리
    const timerArc = (ctx: Ctx, x: number, y: number, r: number, f: number, color: string) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.lineCap = 'butt';
    };
    const heart = (ctx: Ctx, x: number, y: number, s: number, fill: string) => {
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.85);
      ctx.bezierCurveTo(x - s * 1.2, y + s * 0.1, x - s * 0.7, y - s * 0.9, x, y - s * 0.3);
      ctx.bezierCurveTo(x + s * 0.7, y - s * 0.9, x + s * 1.2, y + s * 0.1, x, y + s * 0.85);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = INK;
      ctx.stroke();
    };

    // ---------- 바닥 경고 / 광역기 ----------
    const drawGroundHazards = (ctx: Ctx, s: PartyState, t: number, eb: number, posOf: (p: PPlayer) => { x: number; y: number }) => {
      for (const h of s.hazards) {
        const x = h.f ? rboss.x : h.x ?? 0;
        const y = h.f ? rboss.y : h.y ?? 0;
        const x2 = (h.x2 ?? x) + (h.f ? x - (h.x ?? 0) : 0);
        const y2 = (h.y2 ?? y) + (h.f ? y - (h.y ?? 0) : 0);
        const r = h.r ?? 0;
        const prog = h.tot > 0 ? clampN(1 - h.rem / h.tot, 0, 1) : 1;
        switch (h.k) {
          case 'circle':
          case 'land': {
            if (h.rem <= 0) break;
            circlePath(ctx, x, y, r);
            ctx.fillStyle = 'rgba(232,71,95,0.10)';
            ctx.fill();
            circlePath(ctx, x, y, r * prog);
            ctx.fillStyle = `rgba(232,71,95,${0.18 + prog * 0.2})`;
            ctx.fill();
            circlePath(ctx, x, y, r);
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = RED;
            dashed(ctx, true, t);
            ctx.stroke();
            dashed(ctx, false);
            if (h.k === 'land') exclaim(ctx, x, y - 4, 14, t);
            break;
          }
          case 'pool': {
            if (h.rem > 0) {
              circlePath(ctx, x, y, r * prog);
              ctx.fillStyle = 'rgba(214,51,108,0.16)';
              ctx.fill();
              circlePath(ctx, x, y, r);
              ctx.lineWidth = 2.5;
              ctx.strokeStyle = '#d6336c';
              dashed(ctx, true, t, 6);
              ctx.stroke();
              dashed(ctx, false);
              break;
            }
            const fade = clampN((h.end ?? 1) / 0.6, 0, 1);
            const grow = clampN(-h.rem / 0.2, 0, 1);
            ctx.globalAlpha = fade;
            ctx.beginPath();
            for (let i = 0; i <= 28; i++) {
              const a = (i / 28) * Math.PI * 2;
              const rr = r * grow * (1 + 0.07 * Math.sin(a * 5 + h.i) + 0.03 * Math.sin(t * 3 + a * 3));
              ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.82);
            }
            ctx.closePath();
            ctx.fillStyle = 'rgba(214,51,108,0.55)';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = INK;
            ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(x - r * 0.3, y - r * 0.25, r * 0.25, r * 0.1, -0.4, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.fill();
            ctx.globalAlpha = 1;
            break;
          }
          case 'line': {
            if (h.rem <= 0) break;
            const w = h.w ?? 20;
            bandPath(ctx, x, y, x2, y2, w);
            ctx.fillStyle = `rgba(232,71,95,${0.08 + prog * 0.18})`;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = RED;
            dashed(ctx, true, t, 10);
            ctx.stroke();
            dashed(ctx, false);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(h.x2 ?? x, h.y2 ?? y);
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = `rgba(232,71,95,${0.4 + prog * 0.5})`;
            ctx.stroke();
            break;
          }
          case 'dash': {
            const w = h.w ?? 60;
            const x2 = h.x2 ?? x;
            const y2 = h.y2 ?? y;
            const a = Math.atan2(y2 - y, x2 - x);
            const len = Math.hypot(x2 - x, y2 - y);
            bandPath(ctx, x, y, x2, y2, w);
            ctx.fillStyle = 'rgba(232,71,95,0.10)';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(232,71,95,0.6)';
            ctx.stroke();
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(a);
            ctx.beginPath();
            ctx.rect(0, -w / 2, len, w);
            ctx.clip();
            const off = (t * 160) % 46;
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let d = off - 46; d < len; d += 46) {
              ctx.strokeStyle = `rgba(232,71,95,${0.45 + 0.4 * prog})`;
              ctx.beginPath();
              ctx.moveTo(d, -w * 0.3);
              ctx.lineTo(d + 16, 0);
              ctx.lineTo(d, w * 0.3);
              ctx.stroke();
            }
            ctx.restore();
            break;
          }
          case 'sweep': {
            if (h.rem <= 0) break;
            const n = h.n ?? 2;
            const w = h.w ?? 20;
            for (let k = 0; k < n; k++) {
              const ang = (h.a ?? 0) + (k / n) * Math.PI * 2;
              bandPath(ctx, x, y, x + Math.cos(ang) * 2200, y + Math.sin(ang) * 2200, w);
              ctx.fillStyle = `rgba(155,107,255,${0.08 + prog * 0.16})`;
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = '#9b6bff';
              dashed(ctx, true, t, 10);
              ctx.stroke();
              dashed(ctx, false);
            }
            // 회전 방향 화살표
            const dir = (h.rot ?? 1) > 0 ? 1 : -1;
            ctx.lineWidth = 4;
            ctx.strokeStyle = '#9b6bff';
            ctx.beginPath();
            ctx.arc(x, y, 110, -Math.PI / 2, -Math.PI / 2 + dir * 1.6, dir < 0);
            ctx.stroke();
            const ea = -Math.PI / 2 + dir * 1.6;
            const ex = x + Math.cos(ea) * 110;
            const ey = y + Math.sin(ea) * 110;
            ctx.beginPath();
            ctx.moveTo(ex + Math.cos(ea) * 9, ey + Math.sin(ea) * 9);
            ctx.lineTo(ex - Math.cos(ea) * 9, ey - Math.sin(ea) * 9);
            ctx.lineTo(ex + Math.cos(ea + dir * Math.PI / 2) * 12, ey + Math.sin(ea + dir * Math.PI / 2) * 12);
            ctx.closePath();
            ctx.fillStyle = '#9b6bff';
            ctx.fill();
            break;
          }
          case 'ring':
            if (h.rem > 0) {
              const pr = 85 + prog * 30;
              circlePath(ctx, x, y, pr);
              ctx.fillStyle = 'rgba(255,159,28,0.12)';
              ctx.fill();
              ctx.lineWidth = 3;
              ctx.strokeStyle = '#ff9f1c';
              dashed(ctx, true, t, 7);
              ctx.stroke();
              dashed(ctx, false);
            }
            break;
          case 'share':
          case 'spread': {
            const tp = h.t ? s.players.find((p) => p.id === h.t) : undefined;
            const c = tp && tp.state === 'alive' ? posOf(tp) : { x, y };
            const share = h.k === 'share';
            const col = share ? '#f59f2a' : '#9b6bff';
            circlePath(ctx, c.x, c.y, r);
            ctx.fillStyle = share ? 'rgba(255,216,77,0.22)' : 'rgba(155,107,255,0.14)';
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = col;
            dashed(ctx, !share, t, 9);
            ctx.stroke();
            dashed(ctx, false);
            timerArc(ctx, c.x, c.y, r + 7, 1 - prog, col);
            if (share) {
              // 안쪽으로 모이는 화살표
              for (let k = 0; k < 4; k++) {
                const a = (k / 4) * Math.PI * 2 + t * 0.8;
                const d = r - 14 - ((t * 30) % 14);
                ctx.save();
                ctx.translate(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d);
                ctx.rotate(a + Math.PI);
                ctx.beginPath();
                ctx.moveTo(6, 0);
                ctx.lineTo(-4, -6);
                ctx.lineTo(-4, 6);
                ctx.closePath();
                ctx.fillStyle = col;
                ctx.fill();
                ctx.restore();
              }
              let inside = 0;
              for (const p of s.players) if (p.state === 'alive' && Math.hypot(posOf(p).x - c.x, posOf(p).y - c.y) < r) inside++;
              const need = h.n ?? 2;
              txt(ctx, `모여! ${Math.min(inside, need)}/${need}`, c.x, c.y - r - 14, 17, inside >= need ? '#3dbf6e' : col, 'center', '#fff', 'title', 5);
            } else {
              txt(ctx, '흩어져!', c.x, c.y - r - 14, 15, col, 'center', '#fff', 'title', 5);
            }
            break;
          }
        }
      }
    };

    // ---------- 위에 덮는 광역기 (실제로 아픈 것들) ----------
    const drawActiveHazards = (ctx: Ctx, s: PartyState, t: number, eb: number) => {
      for (const h of s.hazards) {
        const x = h.f ? rboss.x : h.x ?? 0;
        const y = h.f ? rboss.y : h.y ?? 0;
        const x2 = (h.x2 ?? x) + (h.f ? x - (h.x ?? 0) : 0);
        const y2 = (h.y2 ?? y) + (h.f ? y - (h.y ?? 0) : 0);
        switch (h.k) {
          case 'line':
            if (h.rem <= 0 && (h.end ?? 0) > 0) beam(ctx, x, y, x2, y2, h.w ?? 20, '#ff5a6e', t);
            break;
          case 'sweep':
            if (h.rem <= 0) {
              const n = h.n ?? 2;
              const base = (h.a ?? 0) + (h.rot ?? 0) * eb;
              for (let k = 0; k < n; k++) {
                const ang = base + (k / n) * Math.PI * 2;
                beam(ctx, x, y, x + Math.cos(ang) * 2200, y + Math.sin(ang) * 2200, h.w ?? 20, '#b388ff', t);
              }
            }
            break;
          case 'ring':
            if (h.rem <= 0) {
              const v = ringV.get(h.i)?.v ?? 0;
              const rr = (h.r ?? 0) + v * eb;
              const th = h.th ?? 14;
              const gw = h.gw ?? 0.7;
              const gaps = [...(h.g ?? [])].map((g) => ((g % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b);
              const segs: [number, number][] = [];
              if (!gaps.length) segs.push([0, Math.PI * 2]);
              else
                for (let i = 0; i < gaps.length; i++) {
                  const a0 = gaps[i] + gw / 2;
                  let a1 = (gaps[(i + 1) % gaps.length] ?? gaps[0]) - gw / 2;
                  if (i === gaps.length - 1) a1 += Math.PI * 2;
                  if (a1 > a0) segs.push([a0, a1]);
                }
              ctx.lineCap = 'round';
              for (const [lw, col] of [
                [th + 6, INK],
                [th, '#ff9f1c'],
                [Math.max(2, th * 0.35), '#fff3c4'],
              ] as const) {
                ctx.lineWidth = lw;
                ctx.strokeStyle = col;
                for (const [a0, a1] of segs) {
                  ctx.beginPath();
                  ctx.arc(x, y, Math.max(1, rr), a0, a1);
                  ctx.stroke();
                }
              }
              ctx.lineCap = 'butt';
            }
            break;
          case 'circle':
            // 하늘에서 떨어지는 물건
            if (h.obj && h.rem > 0) {
              const f = clampN(h.rem / Math.max(0.2, h.tot * 0.75), 0, 1);
              if (f < 1) {
                const r = h.r ?? 40;
                drawDrop(ctx, h.obj, x, y - f * f * 520, Math.max(12, r * 0.42), t * 4 + h.i);
              }
            }
            break;
        }
      }
    };

    // 선생님 전용 전범위 패턴: 화면을 칸으로 나누고 안전한 칸만 초록색
    const TILE_COLOR: Record<string, string> = { korean: '#e8475f', math: '#4c9bff', science: '#9b6bff', english: '#9b6bff' };
    // 대륙 모양 (칸 번호 순서: 북아메리카 유럽 아시아 / 남아메리카 아프리카 오세아니아)
    const LAND: [number, number][][] = [
      [[40, 90], [95, 70], [170, 78], [232, 105], [205, 150], [172, 172], [160, 215], [135, 250], [118, 215], [80, 180], [66, 135]],
      [[325, 175], [345, 120], [395, 82], [450, 95], [500, 110], [498, 180], [450, 205], [430, 235], [405, 205], [360, 225], [330, 215]],
      [[552, 120], [620, 78], [710, 84], [772, 118], [750, 165], [712, 205], [680, 262], [650, 215], [622, 262], [590, 210], [555, 190]],
      [[98, 330], [150, 335], [212, 395], [196, 450], [158, 505], [138, 570], [118, 560], [108, 470], [80, 400]],
      [[325, 350], [385, 328], [452, 340], [498, 405], [462, 440], [448, 510], [412, 565], [388, 510], [376, 440], [322, 412]],
      [[572, 440], [620, 402], [662, 410], [688, 392], [742, 455], [728, 510], [680, 528], [630, 505], [582, 512]],
    ];
    const landPath = (ctx: Ctx, i: number) => {
      const p = LAND[i].map(([x, y]) => [(x * MW) / 800, (y * MH) / 600]);
      ctx.beginPath();
      for (let k = 0; k <= p.length; k++) {
        const a = p[k % p.length];
        const b = p[(k + 1) % p.length];
        const mx = (a[0] + b[0]) / 2;
        const my = (a[1] + b[1]) / 2;
        if (!k) ctx.moveTo(mx, my);
        else ctx.quadraticCurveTo(a[0], a[1], mx, my);
      }
      ctx.closePath();
    };

    // 수학: y = ax 그래프. 쉬지 않고 도는 직선 + 도는 방향 화살표
    // a 가 계속 바뀌므로 기울기는 0.1 단위로. 거의 세로일 때는 극한으로 표시
    const big = (...a: Parameters<typeof txt>) => {
      // 카메라가 물러난 만큼 글씨를 키움
      a[4] *= 2;
      if (a[9]) a[9] *= 2;
      txt(...a);
    };
    const eq = (ang: number) => {
      const v = Math.round(Math.tan(ang) * 10) / 10;
      return Math.abs(v) > 20 ? `lim n→${v < 0 ? '-' : ''}∞  y = nx` : `y = ${v.toFixed(1)}x`;
    };
    const drawGraph = (ctx: Ctx, s: PartyState, t: number) => {
      const h = s.hazards.find((q) => q.k === 'graph');
      if (!h) return;
      const gx = h.f ? rboss.x : h.x ?? MW / 2; // 원점
      const gy = h.f ? rboss.y : h.y ?? MH / 2;
      const live = h.rem <= 0;
      const prog = clampN(1 - h.rem / h.tot, 0, 1);
      ctx.fillStyle = 'rgba(76,155,255,0.07)';
      ctx.fillRect(0, 0, MW, MH);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(76,155,255,0.35)';
      ctx.beginPath();
      for (let x = 0; x <= MW; x += 50) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, MH);
      }
      for (let y = 0; y <= MH; y += 50) {
        ctx.moveTo(0, y);
        ctx.lineTo(MW, y);
      }
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(MW, gy);
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, MH);
      ctx.stroke();
      big(ctx, 'x', MW - 16, gy - 12, 22, INK, 'center', '#fff', 'title', 5);
      big(ctx, 'y', gx + 26, 190, 22, INK, 'center', '#fff', 'title', 5);
      big(ctx, 'O', gx - 16, gy + 24, 18, INK, 'center', '#fff', 'title', 4);
      // 스냅샷 사이에도 부드럽게 돌도록 각도를 이어서 계산
      const ang = (h.a ?? 0) + (live ? (h.rot ?? 0) * Math.min(0.15, (performance.now() - stateAt) / 1000) : 0);
      const lines = h.n === 2 ? [ang, ang + Math.PI / 2] : [ang];
      const along = (ang: number, w: number) => {
        const dx = Math.cos(ang) * 2200;
        const dy = -Math.sin(ang) * 2200;
        bandPath(ctx, gx - dx, gy - dy, gx + dx, gy + dy, w);
      };
      for (const g of lines) {
        along(g, h.w ?? 20);
        if (live) {
          ctx.fillStyle = Math.sin(t * 40) > 0 ? RED : '#ff6b81';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = INK;
          ctx.stroke();
          along(g, 5);
          ctx.fillStyle = '#fff';
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(232,71,95,${0.1 + prog * 0.25})`;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = RED;
          dashed(ctx, true, t, 10);
          ctx.stroke();
          dashed(ctx, false);
        }
      }
      // 도는 방향 화살표
      const dir = (h.rot ?? 1) > 0 ? -1 : 1; // 화면은 y 가 아래로 커서 반대
      for (const g of h.n === 2 ? [0, 1, 2, 3] : [0, 2]) {
        const st = -ang + (g * Math.PI) / 2 + dir * 0.12;
        const en = st + dir * 0.4;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#4c9bff';
        ctx.beginPath();
        ctx.arc(gx, gy, 285, st, en, dir < 0);
        ctx.stroke();
        const ex = gx + Math.cos(en) * 285;
        const ey = gy + Math.sin(en) * 285;
        const tx = en + (dir * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(ex - Math.cos(tx - 0.6) * 16, ey - Math.sin(tx - 0.6) * 16);
        ctx.lineTo(ex, ey);
        ctx.lineTo(ex - Math.cos(tx + 0.6) * 16, ey - Math.sin(tx + 0.6) * 16);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
    };

    // 제한 시간 안에 부숴야 하는 것 (숙제 더미, 화산, 알람 등)
    const drawBomb = (ctx: Ctx, look: string, x: number, y: number, r: number, t: number, hp: number, left: number) => {
      const hot = left < 4;
      const k = 1 + Math.sin(t * (hot ? 22 : 7)) * (hot ? 0.06 : 0.025);
      circlePath(ctx, x, y, r + 16 + ((t * 30) % 14));
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(232,71,95,${0.7 - ((t * 30) % 14) / 22})`;
      ctx.stroke();
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      if (look === '화산') {
        ctx.beginPath();
        ctx.moveTo(-r * 1.2, r * 0.9);
        ctx.lineTo(-r * 0.4, -r * 0.8);
        ctx.lineTo(r * 0.4, -r * 0.8);
        ctx.lineTo(r * 1.2, r * 0.9);
        ctx.closePath();
        ctx.fillStyle = '#a8714a';
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.8, r * 0.42, r * 0.2, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ff7a3d';
        ctx.fill();
        ctx.stroke();
      } else if (look === '알람' || look === '실험') {
        circlePath(ctx, 0, 0, r);
        ctx.fillStyle = look === '알람' ? '#c9b3ff' : '#9be3ae';
        ctx.fill();
        ctx.stroke();
        for (const g of look === '알람' ? [-1, 1] : [0]) {
          ctx.beginPath();
          ctx.roundRect(g * r * 0.65 - 9, -r * 1.3, 18, 15, 5);
          ctx.fillStyle = '#ffd84d';
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // 종이 더미
        for (let i = 3; i >= 0; i--) {
          ctx.save();
          ctx.rotate((i % 2 ? 1 : -1) * i * 0.07);
          ctx.beginPath();
          ctx.rect(-r, -r * 0.8 - i * 3, r * 2, r * 1.7);
          ctx.fillStyle = i ? '#eadfc6' : '#fffdf7';
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
      txt(ctx, look, x, y + 9, 23, INK, 'center', '#fff', 'title', 5);
      txt(ctx, left.toFixed(1), x, y - r - 22, 30, hot ? RED : INK, 'center', '#fff', 'title', 6);
      gauge(ctx, x - 42, y + r + 12, 84, 11, hp, hp, RED);
    };

    const drawTiles = (ctx: Ctx, s: PartyState, t: number) => {
      const q = s.hazards.find((h) => h.k === 'tiles' && h.rem > 0);
      if (!q || !q.sf || !q.c || !q.n) return;
      const prog = clampN(1 - q.rem / q.tot, 0, 1);
      const shown = prog >= (q.rv || 0);
      const cw = MW / q.c;
      const ch = MH / q.n;
      const main = TILE_COLOR[q.st || ''] || RED;
      ctx.save();
      for (let i = 0; i < q.c * q.n; i++) {
        const x = (i % q.c) * cw;
        const y = Math.floor(i / q.c) * ch;
        const mx = x + cw / 2;
        const my = y + ch / 2;
        const ok = q.sf.includes(i);
        if (!shown) ctx.fillStyle = 'rgba(255,216,77,0.16)';
        else if (ok) ctx.fillStyle = 'rgba(61,191,110,0.24)';
        else ctx.fillStyle = `rgba(232,71,95,${0.12 + prog * 0.24 + (prog > 0.75 ? Math.sin(t * 30) * 0.06 : 0)})`;
        ctx.fillRect(x, y, cw, ch);
        const lc = !shown ? INK : ok ? '#2b8a4f' : '#b8324a';
        if (q.st === 'korean') {
          // 원고지 칸 (붉은 겹선)
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(232,71,95,0.55)';
          ctx.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
          big(ctx, (ok ? q.lb?.[0] : q.lb?.[1]) || '', mx, my + 10, 28, lc, 'center', '#fff', 'title', 5);
        } else if (q.st === 'map') {
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(43,34,51,0.25)';
          dashed(ctx, true, 0, 10);
          ctx.strokeRect(x, y, cw, ch);
          dashed(ctx, false);
          landPath(ctx, i);
          ctx.fillStyle = !shown ? '#f4e3b2' : ok ? '#a8dfb4' : '#f3c3b8';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = INK;
          ctx.stroke();
          big(ctx, q.lb?.[i] || '', mx, my + 14, 25, lc, 'center', '#fff', 'title', 5);
        } else if (q.st === 'compass') {
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(43,34,51,0.3)';
          ctx.strokeRect(x, y, cw, ch);
          // 이름은 북쪽만 알려주고, 나머지는 정답이 보일 때 같이
          if (i === 1 || (shown && i !== 4)) big(ctx, q.lb?.[i] || '', mx, my + (i < 3 ? 34 : 14), 34, lc, 'center', '#fff', 'title', 6);
        } else if (q.st === 'english') {
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(43,34,51,0.35)';
          dashed(ctx, true, 0, 10);
          ctx.strokeRect(x, y, cw, ch);
          dashed(ctx, false);
          big(ctx, 'ABCD'[i], mx, MH * 0.48, 74, lc, 'center', '#fff', 'title', 9);
          big(ctx, q.lb?.[i] || '', mx, MH * 0.57, 28, lc, 'center', '#fff', 'title', 5);
        } else if (q.st === 'science' && !ok) {
          // 터질 칸은 부글부글
          for (let k = 0; k < 5; k++) {
            const f = (t * 0.9 + k * 0.23 + i * 0.37) % 1;
            circlePath(ctx, x + cw * (0.15 + ((k * 0.37 + i * 0.13) % 0.7)), y + ch * (0.95 - f * 0.8), 4 + k * 2 * prog + 2);
            ctx.lineWidth = 2;
            ctx.strokeStyle = `rgba(155,107,255,${0.8 * (1 - f)})`;
            ctx.stroke();
          }
        }
        if (shown && ok) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#3dbf6e';
          dashed(ctx, true, t, 10);
          ctx.strokeRect(x + 5, y + 5, cw - 10, ch - 10);
          dashed(ctx, false);
        }
      }
      if (q.st === 'compass') {
        // 가운데 나침반
        const cx = MW / 2;
        const cy = MH / 2;
        circlePath(ctx, cx, cy, 93);
        ctx.fillStyle = 'rgba(255,253,247,0.9)';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.stroke();
        for (const [dir, c] of [[-1, RED], [1, '#4c9bff']] as const) {
          ctx.beginPath();
          ctx.moveTo(cx, cy + dir * 75);
          ctx.lineTo(cx - 20, cy);
          ctx.lineTo(cx + 20, cy);
          ctx.closePath();
          ctx.fillStyle = c;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      if (q.st === 'math') {
        // 좌표축
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.beginPath();
        ctx.moveTo(0, MH / 2);
        ctx.lineTo(MW, MH / 2);
        ctx.moveTo(MW / 2, 0);
        ctx.lineTo(MW / 2, MH);
        for (let i = 1; i * 75 < MW; i++) {
          ctx.moveTo(i * 75, MH / 2 - 6);
          ctx.lineTo(i * 75, MH / 2 + 6);
          if (i * 75 < MH) {
            ctx.moveTo(MW / 2 - 6, i * 75);
            ctx.lineTo(MW / 2 + 6, i * 75);
          }
        }
        ctx.stroke();
        big(ctx, 'x', MW - 16, MH / 2 - 12, 24, main, 'center', '#fff', 'title', 5);
        big(ctx, 'y', MW / 2 + 26, 190, 24, main, 'center', '#fff', 'title', 5);
        big(ctx, 'O', MW / 2 - 16, MH / 2 + 24, 18, INK, 'center', '#fff', 'title', 4);
        ['제2사분면', '제1사분면', '제3사분면', '제4사분면'].forEach((n, i) =>
          big(ctx, n, MW * (i % 2 ? 0.75 : 0.25), MH * (i > 1 ? 0.7 : 0.4), 22, 'rgba(43,34,51,0.5)', 'center', '#fff', 'title', 4)
        );
      }
      ctx.restore();
    };

    // 벽 뒤 그림자 (시선이 닿지 않는 곳). q: [x, y, 폭, 높이]
    const shadowPath = (ctx: Ctx, ox: number, oy: number, q: number[]) => {
      const mid = Math.atan2(q[1] - oy, q[0] - ox);
      let lo: [number, number, number] = [9, 0, 0];
      let hi: [number, number, number] = [-9, 0, 0];
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cx = q[0] + (sx * q[2]) / 2;
        const cy = q[1] + (sy * q[3]) / 2;
        const d = Math.atan2(cy - oy, cx - ox) - mid;
        const a = Math.atan2(Math.sin(d), Math.cos(d));
        if (a < lo[0]) lo = [a, cx, cy];
        if (a > hi[0]) hi = [a, cx, cy];
      }
      const far = 2400;
      ctx.beginPath();
      ctx.moveTo(lo[1], lo[2]);
      ctx.lineTo(ox + Math.cos(mid + lo[0]) * far, oy + Math.sin(mid + lo[0]) * far);
      ctx.lineTo(ox + Math.cos(mid) * far * 1.5, oy + Math.sin(mid) * far * 1.5);
      ctx.lineTo(ox + Math.cos(mid + hi[0]) * far, oy + Math.sin(mid + hi[0]) * far);
      ctx.lineTo(hi[1], hi[2]);
      ctx.closePath();
    };
    const drawGaze = (ctx: Ctx, s: PartyState, dt: number) => {
      const h = s.hazards.find((q) => q.k === 'gaze' && q.rem > 0);
      if (h) {
        const prog = clampN(1 - h.rem / h.tot, 0, 1);
        ctx.fillStyle = `rgba(232,71,95,${0.06 + prog * 0.2})`;
        ctx.fillRect(0, 0, MW, MH);
        // 기말고사는 절반쯤 지나면 그림자 표시가 사라짐 → 외워두기
        const a = s.diff === 'final' ? clampN(1.6 - prog * 2.6, 0, 1) : 1;
        if (a > 0) {
          ctx.globalAlpha = a;
          for (const q of s.walls) {
            shadowPath(ctx, h.x ?? 0, h.y ?? 0, q.slice(1));
            ctx.fillStyle = '#d8f3dc';
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      if (gazeFx) {
        gazeFx.life -= dt;
        if (gazeFx.life <= 0) {
          gazeFx = null;
          return;
        }
        ctx.globalAlpha = (gazeFx.life / 0.4) * 0.6;
        ctx.fillStyle = '#ffd84d';
        ctx.fillRect(0, 0, MW, MH);
        for (const q of gazeFx.walls) {
          shadowPath(ctx, gazeFx.x, gazeFx.y, q);
          ctx.fillStyle = '#4a4358';
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    };
    // 책장 모양의 벽
    const BOOKS = ['#e8475f', '#4c9bff', '#ffd84d', '#3dbf6e', '#9b6bff', '#f59f2a'];
    const wallUp = new Map<number, number>();
    const drawWalls = (ctx: Ctx, s: PartyState, dt: number) => {
      const list = s.walls || [];
      for (const id of [...wallUp.keys()]) if (!list.some((q) => q[0] === id)) wallUp.delete(id);
      for (const [id, x, y, w, h, on] of list) {
        const up = on ? 1 : Math.min(1, (wallUp.get(id) ?? 0) + dt / 0.6);
        wallUp.set(id, up);
        const l = x - w / 2;
        const top = y - h / 2;
        ctx.lineWidth = 2;
        ctx.strokeStyle = INK;
        if (up < 1) {
          dashed(ctx, true);
          ctx.strokeRect(l, top, w, h);
          dashed(ctx, false);
        }
        ctx.save();
        ctx.translate(x, y + h / 2);
        ctx.scale(1, up);
        ctx.translate(-x, -y - h / 2);
        ctx.fillStyle = 'rgba(43,34,51,0.18)';
        ctx.fillRect(l + 5, top + 6, w, h);
        ctx.beginPath();
        ctx.roundRect(l, top, w, h, 5);
        ctx.fillStyle = '#c98d4f';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.stroke();
        for (let row = 0; row < 2; row++) {
          const ry = top + 5 + row * (h / 2 - 1);
          const rh = h / 2 - 8;
          ctx.fillStyle = '#8a5a2f';
          ctx.fillRect(l + 5, ry, w - 10, rh);
          let bx = l + 6;
          for (let i = 0; bx < l + w - 14; i++) {
            const bw = 7 + ((id + i * 3 + row) % 3) * 2;
            const bh = rh - ((id + i + row) % 3) * 3;
            ctx.fillStyle = BOOKS[(id + i * 2 + row * 3) % BOOKS.length];
            ctx.fillRect(bx, ry + rh - bh, bw, bh);
            ctx.lineWidth = 1.2;
            ctx.strokeRect(bx, ry + rh - bh, bw, bh);
            bx += bw + 1;
          }
        }
        ctx.restore();
      }
    };
    // 머리 쓰는 패턴의 안내말. 무궁화는 한 글자씩 세다가 돌아보면 "멈춰!"
    const hintOf = (s: PartyState): { text: string; rem: number; hot?: boolean } | null => {
      const g = s.hazards.find((h) => h.k === 'gaze' && h.rem > 0);
      if (g) return { text: '벽 뒤에 숨어!', rem: g.rem };
      const m = s.hazards.find((h) => h.k === 'mugung');
      if (m) {
        const en = teacherRef.current?.id === 'english';
        if (m.rem <= 0) return { text: en ? 'Red Light!!' : '멈춰!!', rem: m.end ?? 0, hot: true };
        const full = en ? 'Green Light ~ ♪ ~ ♬' : '무궁화 꽃이 피었습니다';
        return { text: full.slice(0, Math.ceil(full.length * clampN(1 - m.rem / m.tot, 0.02, 1))), rem: m.rem };
      }
      const gr = s.hazards.find((h) => h.k === 'graph');
      if (gr) {
        return { text: eq(gr.a ?? 0), rem: gr.rem > 0 ? gr.rem : gr.end ?? 0 };
      }
      const bm = (s.minions || []).find((m) => m[3] === 2);
      if (bm) return { text: '시간 안에 부숴!', rem: bm[7], hot: bm[7] < 4 };
      const d = s.hazards.find((h) => h.k === 'dash');
      if (d && s.walls?.length) return { text: '벽에 박치기 시켜!', rem: d.rem };
      if (s.santa) return { text: '산타 선생님이다! 성적표 조심!', rem: Math.max(0, (s.santa[0] + 130) / -s.santa[2]) };
      return null;
    };

    // 전용 패턴의 문제 + 남은 시간 (맨 위에 그림)
    const drawQuestion = (ctx: Ctx, s: PartyState) => {
      if (s.show) return;
      const q = s.hazards.find((h) => h.k === 'tiles' && h.rem > 0);
      const w = q ? null : s.hazards.find((h) => h.k === 'wave' && h.rem > 0);
      const hint = q || w ? null : hintOf(s);
      const h = q || w || hint;
      if (!h) return;
      const text = hint ? hint.text : q ? q.q || '' : '섬이 있는 줄로!';
      const hot = !!hint?.hot;
      ctx.font = font(24, 'title');
      const tw = Math.max(200, ctx.measureText(text).width + 84);
      card(ctx, W / 2 - tw / 2, 76, tw, 44, hot ? RED : '#fff7d6', 12);
      txt(ctx, text, W / 2 - 18, 106, 24, hot ? '#ffffff' : INK, 'center');
      const cx = W / 2 + tw / 2 - 26;
      circlePath(ctx, cx, 98, 15);
      ctx.fillStyle = h.rem < 1 ? RED : INK;
      ctx.fill();
      txt(ctx, String(Math.ceil(h.rem)), cx, 105, 19, '#fff', 'center');
    };

    // ---------- 넓은 맵용 안내: 화면 밖 화살표, 미니맵, 딜량 ----------
    const drawPointers = (ctx: Ctx, s: PartyState, posOf: (p: PPlayer) => { x: number; y: number }, t: number) => {
      const point = (wx: number, wy: number, r: number, col: string, label: string) => {
        const x = (wx - cam.x) * cam.z + W / 2;
        const y = (wy - cam.y) * cam.z + H / 2;
        // 위쪽은 체력바 뒤에 숨은 것도 '안 보임'으로 친다
        if (x > -r * 0.4 && x < W + r * 0.4 && y > 70 - r * 0.5 && y < H + r * 0.4) return;
        const px = clampN(x, 215, W - 215);
        const py = clampN(y, 150, H - 130);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(y - py, x - px));
        ctx.translate(Math.sin(t * 7) * 4, 0);
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(-10, -14);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-10, 14);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.restore();
        txt(ctx, label, px, py + 32, 14, INK, 'center', '#fff', 'title', 5);
      };
      if (amBoss()) return;
      if (s.boss) point(rboss.x, rboss.y, BOSS_HIT_R, RED, teacherRef.current?.dummy ? '허수아비' : s.pvp?.kind ? KINDS[s.pvp.kind].name : '선생님');
      if (s.boss?.proof) point(s.boss.proof[0], s.boss.proof[1], 40, '#ffb800', '증거!');
      if (s.btn) point(s.btn[0], s.btn[1], s.btn[2], '#e8475f', '부수기 버튼');
      for (const m of s.minions || []) if (m[3] === 2) point(m[0], m[1], m[2], '#ff9f1c', '부숴!');
      for (const [x, y, on] of s.seal?.pads || []) if (!on) point(x, y, 40, '#4c9bff', s.seal?.r ? '모여!' : '발판');
      for (const h of s.hazards) if (h.k === 'share' && h.rem > 0) point(h.x ?? 0, h.y ?? 0, h.r ?? 60, '#ffd84d', '같이 맞기');
      for (const p of s.players) if (p.id !== socket.id && p.state === 'down') point(posOf(p).x, posOf(p).y, 20, '#3dbf6e', `${p.name} 도와줘!`);
    };
    const drawMinimap = (ctx: Ctx, s: PartyState, posOf: (p: PPlayer) => { x: number; y: number }) => {
      const w = 144;
      const k = w / MW;
      const h = MH * k;
      const x0 = s.btn ? 10 : W - w - 10; // 부수기 버튼을 가리지 않게 왼쪽으로
      const y0 = H - h - 10;
      card(ctx, x0 - 3, y0 - 3, w + 6, h + 6, '#eef6dc', 8, 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, w, h);
      ctx.clip();
      ctx.translate(x0, y0);
      ctx.scale(k, k);
      const dot = (x: number, y: number, r: number, c: string) => {
        circlePath(ctx, x, y, r);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.lineWidth = 10;
        ctx.strokeStyle = INK;
        ctx.stroke();
      };
      for (const z of s.hazards)
        if ((z.k === 'circle' || z.k === 'land' || z.k === 'pool') && z.r) {
          circlePath(ctx, z.x ?? 0, z.y ?? 0, z.r);
          ctx.fillStyle = 'rgba(232,71,95,0.35)';
          ctx.fill();
        }
      ctx.fillStyle = '#c98d4f';
      for (const [, x, y, ww, hh] of s.walls || []) ctx.fillRect(x - ww / 2, y - hh / 2, ww, hh);
      for (const [x, y, on] of s.seal?.pads || []) dot(x, y, 45, on ? '#3dbf6e' : '#8cc4ff');
      for (const m of s.minions || []) dot(m[0], m[1], m[3] === 2 ? 45 : 22, '#ff9f1c');
      if (s.boss?.proof) dot(s.boss.proof[0], s.boss.proof[1], 60, '#ffb800');
      if (s.btn) dot(s.btn[0], s.btn[1], 60, '#ff2d3f');
      for (const [x, y] of s.potions || []) dot(x, y, 24, '#ff9db0');
      if (s.boss) dot(rboss.x, rboss.y, BOSS_HIT_R, RED);
      for (const p of s.players) {
        if (p.state !== 'alive' && p.state !== 'down') continue;
        const q = posOf(p);
        dot(q.x, q.y, p.id === socket.id ? 34 : 26, p.color);
      }
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(43,34,51,0.55)';
      ctx.strokeRect(cam.x - W / 2 / cam.z, cam.y - H / 2 / cam.z, W / cam.z, H / cam.z);
      ctx.restore();
    };
    const drawDamage = (ctx: Ctx, s: PartyState, y0: number) => {
      const list = [...s.players].sort((a, b) => b.dealt - a.dealt);
      const sum = Math.max(1, list.reduce((n, p) => n + p.dealt, 0));
      const top = Math.max(1, list[0]?.dealt ?? 1);
      card(ctx, 622, y0, 170, 28 + list.length * 27, '#fffdf7', 10, 2);
      txt(ctx, '딜량', 632, y0 + 19, 14, INK, 'left');
      txt(ctx, `초당 ${bigNum(Math.round(sum > 1 ? sum / Math.max(1, s.time) : 0))}`, 782, y0 + 19, 12, 'rgba(43,34,51,0.6)', 'right');
      list.forEach((p, i) => {
        const y = y0 + 27 + i * 27;
        ctx.beginPath();
        ctx.roundRect(630, y, 154, 21, 6);
        ctx.fillStyle = '#eee6d6';
        ctx.fill();
        if (p.dealt > 0) {
          ctx.beginPath();
          ctx.roundRect(630, y, Math.max(12, (154 * p.dealt) / top), 21, 6);
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        const amount = list.length > 1 ? `${bigNum(p.dealt)} (${Math.round((p.dealt / sum) * 100)}%)` : bigNum(p.dealt);
        txt(ctx, amount, 780, y + 15, 12, INK, 'right');
        // 이름은 남는 자리에 맞춰 글자를 줄인다 (잘라내지 않는다)
        ctx.font = font(12);
        const room = 780 - ctx.measureText(amount).width - 8 - 636;
        const label = `${i + 1}. ${p.name}`;
        const size = Math.max(8, Math.min(12, (12 * room) / ctx.measureText(label).width));
        txt(ctx, label, 636, y + 15, size, p.id === socket.id ? RED : INK, 'left');
      });
    };

    // 사회 전용: 화면을 가로지르는 파도 (섬이 있는 줄만 안전)
    const drawWaves = (ctx: Ctx, s: PartyState, t: number, eb: number) => {
      for (const h of s.hazards) {
        if (h.k !== 'wave') continue;
        const { x: wx = 0, y = 0, r = 60, w = 60, a: dir = 1, rot: sp = 0 } = h;
        const come = h.rem > 0;
        // 안전한 줄
        ctx.fillStyle = 'rgba(61,191,110,0.2)';
        ctx.fillRect(0, y - r, MW, r * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#3dbf6e';
        dashed(ctx, true, t, 10);
        ctx.beginPath();
        ctx.moveTo(0, y - r);
        ctx.lineTo(MW, y - r);
        ctx.moveTo(0, y + r);
        ctx.lineTo(MW, y + r);
        ctx.stroke();
        dashed(ctx, false);
        if (come) {
          // 오는 방향 화살표
          const ex = dir > 0 ? 34 : MW - 34;
          for (let k = 0; k < 3; k++) {
            const px = ex + dir * (k * 22 + Math.sin(t * 8) * 5);
            ctx.beginPath();
            ctx.moveTo(px, y - 13);
            ctx.lineTo(px + dir * 13, y);
            ctx.lineTo(px, y + 13);
            ctx.lineWidth = 6;
            ctx.strokeStyle = '#4c9bff';
            ctx.stroke();
          }
          continue;
        }
        const x = wx + dir * sp * eb;
        const wall = (y0: number, y1: number) => {
          if (y1 <= y0) return;
          const f = x + (dir * w) / 2;
          const bk = x - (dir * w) / 2;
          ctx.beginPath();
          ctx.moveTo(bk, y0);
          for (let yy = y0; yy < y1; yy += 12) ctx.lineTo(f + dir * Math.sin(yy * 0.09 + t * 9) * 6, yy);
          ctx.lineTo(f, y1);
          ctx.lineTo(bk, y1);
          ctx.closePath();
          ctx.fillStyle = '#5ab8ff';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = INK;
          ctx.stroke();
          // 물거품
          ctx.beginPath();
          for (let yy = y0 + 4; yy < y1; yy += 12) ctx.lineTo(f - dir * 13 + dir * Math.sin(yy * 0.09 + t * 9) * 6, yy);
          ctx.lineWidth = 6;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        };
        wall(-6, y - r);
        wall(y + r, MH + 6);
      }
    };

    // 봉인 발판
    const drawSeal = (ctx: Ctx, s: PartyState, t: number) => {
      if (!s.seal) return;
      if (s.seal.r) {
        // 한곳에 모이기
        const [gx, gy, ok] = s.seal.pads[0];
        const gr = s.seal.r;
        circlePath(ctx, gx, gy, gr);
        ctx.fillStyle = ok ? 'rgba(61,191,110,0.4)' : 'rgba(76,155,255,0.22)';
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = ok ? '#3dbf6e' : '#4c9bff';
        dashed(ctx, !ok, t, 12);
        ctx.stroke();
        dashed(ctx, false);
        circlePath(ctx, gx, gy, gr + 12 - ((t * 24) % 12));
        ctx.lineWidth = 2;
        ctx.stroke();
        txt(ctx, `${s.seal.cnt}/${s.seal.need}`, gx, gy + 12, 34, '#fff', 'center', INK, 'title', 6);
        txt(ctx, '여기로 모여!', gx, gy - gr - 12, 20, INK, 'center', '#fff', 'title', 5);
        return;
      }
      const R = configRef.current?.PAD_R ?? 40;
      s.seal.pads.forEach(([x, y, on], i) => {
        ctx.beginPath();
        ctx.ellipse(x, y + 4, R, R * 0.8, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(43,34,51,0.18)';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x, y, R, R * 0.8, 0, 0, Math.PI * 2);
        ctx.fillStyle = on ? '#8cc4ff' : '#eef4ff';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x, y, R * 0.68, R * 0.52, 0, 0, Math.PI * 2);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = on ? '#ffffff' : '#4c9bff';
        dashed(ctx, !on, t, 6);
        ctx.stroke();
        dashed(ctx, false);
        if (on) {
          const pulse = (t * 1.6 + i * 0.3) % 1;
          ctx.globalAlpha = 1 - pulse;
          ctx.beginPath();
          ctx.ellipse(x, y, R * (1 + pulse * 0.5), R * 0.8 * (1 + pulse * 0.5), 0, 0, Math.PI * 2);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#4c9bff';
          ctx.stroke();
          ctx.globalAlpha = 1;
          txt(ctx, '✓', x, y + 9, 26, '#fff', 'center', INK, 'title', 5);
        } else {
          txt(ctx, String(i + 1), x, y + 8, 22, '#4c9bff', 'center', '#fff', 'title', 5);
        }
      });
    };

    // ---------- 산타 선생님 (public/santa/ 의 그림) ----------
    // SVG를 매 프레임 그리면 느려서, 불러올 때 한 번 캔버스에 그려둔다
    const santaArt = new Map<string, HTMLCanvasElement>();
    for (const name of teacherRef.current?.id === 'english' || teacherRef.current?.id === 'nightmare' || !teacherRef.current ? SANTA_FILES : ['boss_english_sled_kkkk', 'boss_english_sled_kkkk_left']) {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d')?.drawImage(img, 0, 0);
        santaArt.set(name, c);
      };
      img.src = `/santa/${name}.svg`;
    }
    // 우리 편 산타 (kk킬러 궁극기). 날아가는 쪽을 보고 돌진
    const drawSleds = (ctx: Ctx, s: PartyState, t: number, ahead: number) => {
      for (const [sx, sy, vx, vy] of s.sleds || []) {
        const x = sx + vx * ahead;
        const y = sy + vy * ahead;
        const img = santaArt.get(vx < 0 ? 'boss_english_sled_kkkk_left' : 'boss_english_sled_kkkk');
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,216,77,0.45)';
        ctx.lineWidth = 9;
        for (const k of [-34, 0, 34]) {
          ctx.beginPath();
          ctx.moveTo(x - vx * 0.08, y - vy * 0.08 + k);
          ctx.lineTo(x - vx * 0.24, y - vy * 0.24 + k);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
        burst(x - vx * 0.08, y - vy * 0.08, 1, ['#ffffff', '#ffd84d', '#e8475f'], 120, 5, 0.5);
        if (!img) continue;
        const w = 270;
        const h = (w * img.height) / img.width;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(clampN(Math.atan2(vy, Math.abs(vx)), -0.6, 0.6) * (vx < 0 ? -1 : 1) + Math.sin(t * 20) * 0.03);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    };
    const drawSanta = (ctx: Ctx, s: PartyState, t: number, ahead: number) => {
      if (!s.santa) return;
      const x = s.santa[0] + s.santa[2] * ahead;
      const y = s.santa[1];
      const w = 320;
      const h = (w * 320) / 620;
      // 땅에 비친 그림자를 멀리 떨어뜨려서 하늘에 떠 있는 느낌
      ctx.beginPath();
      ctx.ellipse(x, y + 145, 110, 18, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(43,34,51,0.14)';
      ctx.fill();
      // 왼쪽으로 날아가므로 뒤집어 그린다. 말풍선 그림은 글자가 뒤집히지 않게 따로 만든 왼쪽용
      const talk = santaArt.get('boss_english_sled_kkkk_left');
      const img = talk && t % 2 < 1.2 ? talk : santaArt.get('boss_english_sled');
      if (!img) return;
      ctx.save();
      ctx.translate(x, y + Math.sin(t * 6) * 5);
      if (img !== talk) ctx.scale(-1, 1);
      ctx.rotate(Math.sin(t * 4) * 0.05);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
      if (Math.random() < 0.5) burst(x + 130, y + 60, 1, ['#ffffff', '#ffd84d', '#bde6ff'], 60, 4, 0.7);
    };
    // 회복 물약: 하트가 그려진 둥근 병
    const drawPotions = (ctx: Ctx, s: PartyState, t: number) => {
      for (const [x, y, id] of s.potions || []) {
        const by = y + Math.sin(t * 3 + id) * 4;
        ctx.fillStyle = 'rgba(43,34,51,0.18)';
        ctx.beginPath();
        ctx.ellipse(x, y + 24, 15, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        circlePath(ctx, x, by, 27 + Math.sin(t * 4 + id) * 2);
        ctx.fillStyle = 'rgba(255,107,129,0.2)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = INK;
        ctx.beginPath();
        ctx.roundRect(x - 6, by - 21, 12, 13, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(x - 8, by - 26, 16, 7, 3);
        ctx.fillStyle = '#c98d4f';
        ctx.fill();
        ctx.stroke();
        circlePath(ctx, x, by + 4, 15);
        ctx.fillStyle = '#ff6b81';
        ctx.fill();
        ctx.stroke();
        heart(ctx, x, by + 5, 7, '#ffffff');
      }
    };
    const drawGifts = (ctx: Ctx, s: PartyState, t: number, ahead: number) => {
      for (const [x, y, vx, vy, g, id] of s.gifts || []) {
        const img = santaArt.get(g === '-' ? 'proj_minus100' : `proj_card_${g}`);
        if (!img) continue;
        const h = g === '-' ? 52 : 78;
        const w = (h * img.width) / img.height;
        ctx.save();
        ctx.translate(x + vx * ahead, y + vy * ahead);
        ctx.rotate(Math.sin(t * 5 + id) * 0.25);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    };

    // ---------- 빙글빙글 쏘기 ----------
    let spinAhead = 0;
    const drawSpin = (ctx: Ctx, sp: [number, number, number, number, number], t: number, ahead: number) => {
      const [a0, v, arms, ci, wait] = sp;
      const col = BULLET_COLORS[ci] || RED;
      const dir = Math.sign(v) || 1;
      ctx.save();
      ctx.translate(rboss.x, rboss.y);
      ctx.scale(BIG, BIG);
      ctx.lineCap = 'round';
      // 탄이 나가는 방향과 같이 도는 바람개비 날개
      ctx.save();
      ctx.rotate(a0 + v * ahead);
      const len = wait ? 95 + Math.sin(t * 20) * 8 : 125;
      for (let k = 0; k < arms; k++) {
        ctx.save();
        ctx.rotate((k / arms) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(36, 0);
        ctx.quadraticCurveTo(len * 0.6, -dir * 6, len, 0);
        ctx.quadraticCurveTo(len * 0.72, -dir * 40, 30, -dir * 30);
        ctx.closePath();
        ctx.globalAlpha = wait ? 0.28 : 0.5;
        ctx.fillStyle = col;
        ctx.fill();
        ctx.globalAlpha = wait ? 0.5 : 0.9;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      // 소용돌이 바람 줄
      for (let i = 0; i < 6; i++) {
        const r = 58 + (i % 3) * 17;
        const a = dir * t * (wait ? 5 : 11 - (i % 3) * 1.5) + i * 1.05;
        ctx.beginPath();
        ctx.arc(0, 0, r, a, a + 0.75);
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = i % 2 ? '#ffffff' : col;
        ctx.stroke();
      }
      ctx.restore();
      if (Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2;
        burst(rboss.x + Math.cos(a) * 70 * BIG, rboss.y + Math.sin(a) * 70 * BIG * BIG, 1, [col, '#ffffff'], 140, 5, 0.4);
      }
    };

    // ---------- 선생님 ----------
    // ---------- 선생님 등장 연출 ----------
    // it: 시작하고 지난 시간. 0~1.4 발소리와 소품이 모임 → 1.4~1.95 선생님이 저마다 다르게 들어옴 → 쿵! 이름표
    let introCue = 0;
    const introSounds = (it: number) => {
      const id = teacherRef.current?.id || 'math';
      const cues: [number, () => void][] = [
        ...[0.35, 0.7, 1.05].map((at, i) => [at, () => {
          sfx('step', 1, 0.5 + i * 0.25);
          fx.shake = Math.max(fx.shake, 3 + i * 3);
        }] as [number, () => void]),
        [0.4, () => sfx('rise')],
        [INTRO_LAND, () => {
          sfx('boom', 0.8);
          boom(rboss.x + 170, rboss.y - 50, 62, '쿵!', '#ffb84d', 0.7);
          burst(rboss.x, rboss.y + 60, 50, [teacherRef.current?.color || RED, '#e8dcc4', '#ffffff', '#ffd84d'], 460, 7, 0.9, 300);
          ring(rboss.x, rboss.y, 60, teacherRef.current?.color || RED, 0.7, 5, 8);
          fx.shake = Math.max(fx.shake, 20);
        }],
        [INTRO_LAND + 0.2, () => sfx('in_' + id)],
      ];
      if (it < 0.2) introCue = 0;
      while (introCue < cues.length) {
        const sorted = cues.sort((a, b) => a[0] - b[0]);
        if (it < sorted[introCue][0]) break;
        if (it < sorted[introCue][0] + 0.4) sorted[introCue][1](); // 중간에 들어온 사람에게 밀린 소리를 한꺼번에 내지 않게
        introCue++;
      }
    };
    // 선생님마다 다른 입장: 위치·기울기·크기
    const introPose = (id: string, k: number) => {
      const e = 1 - Math.pow(1 - k, 3);
      if (id === 'nightmare') return { dx: 0, dy: 0, rot: Math.sin(k * 60) * 0.12 * (1 - k), sc: 4 - 3 * e }; // 화면을 덮치듯 확 다가옴
      if (id === 'prefect') return { dx: 620 * (1 - e), dy: Math.sin(k * 30) * 7 * (1 - k), rot: -0.35 * (1 - k), sc: 1 }; // 복도를 전력 질주
      if (id === 'scare') return { dx: 0, dy: 160 * (1 - e), rot: Math.sin(k * 14) * 0.25 * (1 - k), sc: Math.max(0.05, e) }; // 땅에서 쑥
      if (id === 'korean') return { dx: 0, dy: -620 * (1 - k * k), rot: 0, sc: 1 }; // 하늘에서 뚝
      if (id === 'math') return { dx: 0, dy: 0, rot: (1 - e) * Math.PI * 6, sc: 0.05 + 0.95 * e }; // 빙글빙글 돌며 커짐
      if (id === 'social') return { dx: -760 * (1 - e), dy: 0, rot: (1 - e) * -Math.PI * 4, sc: 1 }; // 지구본처럼 굴러옴
      if (id === 'science') return { dx: Math.sin(k * 40) * 8 * (1 - k), dy: 0, rot: 0, sc: Math.max(0.05, easeBack(k)) }; // 연기 속에서 펑
      return { dx: 760 * (1 - k), dy: -Math.abs(Math.sin(k * Math.PI * 3)) * 150 * (1 - k * 0.6), rot: Math.sin(k * 12) * 0.2, sc: 1 }; // 통통 튀어서
    };
    const drawIntroBoss = (ctx: Ctx, it: number, t: number) => {
      const tc = teacherRef.current;
      if (!tc) return;
      const { x, y } = rboss;
      const feet = y + 46 * BIG;
      // 바닥 그림자가 점점 커진다
      const g = clampN(it / INTRO_LAND, 0, 1);
      ctx.beginPath();
      ctx.ellipse(x, feet, 95 * g, 25 * g, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(43,34,51,${0.08 + 0.16 * g})`;
      ctx.fill();
      // 과목 소품이 빙글빙글 모여든다
      if (it < INTRO_LAND) {
        const k = clampN(it / INTRO_LAND, 0, 1);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + t * 0.6 + k * k * 7;
          const d = 60 + 380 * (1 - k * k);
          const px = x + Math.cos(a) * d;
          const py = y + Math.sin(a) * d * 0.75;
          ctx.globalAlpha = clampN(it / 0.35, 0, 1);
          if (tc.id === 'korean') drawDrop(ctx, 'book', px, py, 17, a);
          else if (tc.id === 'social') drawDrop(ctx, 'globe', px, py, 17, a * 2);
          else if (tc.id === 'scare') drawArt(ctx, iconArt('star'), px, py, 12, 12, { scale: 1.6, rot: a });
          else drawMinion(ctx, tc.id === 'prefect' ? ['num', 'flask', 'abc', 'note'][i % 4] : tc.id === 'nightmare' ? 'gift' : tc.id === 'math' ? 'num' : tc.id === 'science' ? 'flask' : 'abc', px, py, 18, t, i, 1);
        }
        ctx.globalAlpha = 1;
      }
      if (it < INTRO_IN) return;
      const p = introPose(tc.id, clampN((it - INTRO_IN) / (INTRO_LAND - INTRO_IN), 0, 1));
      if (tc.id === 'science' && it < INTRO_LAND + 0.1) burst(x, y + 40, 3, ['#dff3e4', '#ffffff', '#6fdc8c'], 260, 12, 0.6);
      if (tc.id === 'social' && it < INTRO_LAND) burst(x + p.dx, feet, 2, ['#e8dcc4', '#c9b99a'], 120, 7, 0.4);
      drawArt(ctx, bossArt(tc.id, tc.color, 1), x + p.dx, y + p.dy, BOSS_BOX.cx, BOSS_BOX.cy, { scale: 0.92 * BIG * p.sc, rot: p.rot, shadow: true });
    };
    // 위아래 검은 띠와 이름표
    const drawIntroCard = (ctx: Ctx, it: number) => {
      const tc = teacherRef.current;
      const k = Math.min(clampN(it / 0.3, 0, 1), clampN((INTRO - it) / 0.35, 0, 1));
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, W, 58 * k);
      ctx.fillRect(0, H - 58 * k, W, 58 * k);
      if (it < INTRO_LAND) {
        ctx.globalAlpha = k * (0.6 + 0.4 * Math.sin(it * 14));
        txt(ctx, tc?.id === 'nightmare' ? '썰매 소리가 들린다…' : tc && tc.id in KINDS ? `${KINDS[tc.id as Kind].name} 등장 준비 중…!` : '선생님이 오신다…!', W / 2, H - 92, 26, INK, 'center', '#ffffff', 'title', 7);
        ctx.globalAlpha = 1;
        return;
      }
      if (!tc) return;
      const a = clampN((it - INTRO_LAND) / 0.28, 0, 1);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate((1 - (1 - Math.pow(1 - a, 3))) * -W, H - 150);
      ctx.beginPath();
      ctx.moveTo(-20, -44);
      ctx.lineTo(W + 20, -58);
      ctx.lineTo(W + 20, 36);
      ctx.lineTo(-20, 50);
      ctx.closePath();
      ctx.fillStyle = tc.color;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      txt(ctx, `${tc.name} 등장!`, W / 2, 6, 44, '#ffffff', 'center', INK, 'title', 9);
      txt(ctx, isPvp ? '한 팀이 되어 보스를 잡아라!' : tc.phases[0] || '', W / 2, 32, 17, '#ffffff', 'center', INK, 'title', 5);
      ctx.restore();
    };

    // summon 으로 부른 것. 아군은 초록, 적은 빨강 고리
    const SUMMON_R = (look: string) => (look[0] === 't' || look === 'm:skelking' || look === 'm:titan' ? 40 : 18);
    const drawBoss = (ctx: Ctx, s: PartyState, t: number, frozen: boolean) => {
      const b = s.boss;
      const tc = teacherRef.current;
      if (!b || !tc) return;
      const mood = b.stun > 0 ? 3 : b.trans > 0 ? 2 : Math.min(2, b.phase);
      const lift = b.air * 150;
      const [actType, stage] = b.act.split(':');
      const running = actType === 'charge' && stage === 'run';
      const aiming = actType === 'charge' && stage === 'aim';
      const crouch = actType === 'jump' && stage === 'up' && b.air < 0.3;
      const x = rboss.x + (aiming ? Math.sin(t * 60) * 2.5 : 0) + (b.trans > 0 ? Math.sin(t * 70) * 2 : 0);
      const feet = rboss.y + 46 * BIG;

      // 그림자
      const sh = 1 - b.air * 0.55;
      ctx.beginPath();
      ctx.ellipse(rboss.x, feet, 46 * BIG * sh, 12 * BIG * sh, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(43,34,51,${0.2 - b.air * 0.08})`;
      ctx.fill();

      // 변신(페이즈 전환): 뒤에서 뻗는 집중선
      if (b.trans > 0) {
        ctx.save();
        ctx.translate(rboss.x, rboss.y);
        ctx.scale(BIG, BIG);
        ctx.rotate(t * 0.6);
        for (let i = 0; i < 18; i++) {
          ctx.rotate((Math.PI * 2) / 18);
          ctx.beginPath();
          ctx.moveTo(60, -5);
          ctx.lineTo(160 + Math.sin(t * 20 + i) * 20, 0);
          ctx.lineTo(60, 5);
          ctx.closePath();
          ctx.fillStyle = i % 2 ? 'rgba(232,71,95,0.35)' : 'rgba(255,216,77,0.4)';
          ctx.fill();
        }
        ctx.restore();
      }

      const spinning = !!b.spin && b.stun <= 0 && b.trans <= 0;
      if (b.spin && spinning) {
        drawSpin(ctx, b.spin, t, frozen ? 0 : spinAhead);
        // 몸통도 같이 팽이처럼 돈다
        const dir = Math.sign(b.spin[1]) || 1;
        drawArt(ctx, bossArt(tc.id, tc.color, mood), rboss.x, rboss.y, BOSS_BOX.cx, BOSS_BOX.cy, { scale: (0.92 + Math.sin(t * 18) * 0.03) * BIG, rot: frozen ? 0 : dir * t * (b.spin[4] ? 6 : 13), flash: fx.bossHit * 0.4, shadow: true });
      }
      const bob = running || b.air > 0 ? 0 : Math.sin(t * 3) * 3;
      const rot = running ? clampN(b.vx / 500, -0.28, 0.28) : Math.sin(t * 1.4) * 0.03;
      const roar = b.trans > 0 ? 1.06 + Math.sin(t * 30) * 0.03 : 1;
      const squash = crouch ? 1.15 : 1 + fx.bossHit * 0.06;
      if (!spinning)
        drawArt(ctx, bossArt(tc.id, tc.color, mood), x, feet - lift + bob, BOSS_BOX.cx, BOSS_BOX.h, {
        scale: 0.92 * BIG * roar,
        sx: squash,
        sy: 1 / squash,
        rot,
        flash: frozen ? 0 : fx.bossHit * 0.4,
        shadow: true,
      });
      if (running && Math.random() < 0.5) burst(rboss.x, feet, 1, ['#e8dcc4', '#c9b99a'], 80, 7, 0.4);

      const headY = rboss.y - 50 * BIG - lift;
      // 기절: 머리 위로 빙빙 도는 별
      if (b.stun > 0) {
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + (i * Math.PI * 2) / 3;
          ctx.save();
          ctx.translate(rboss.x + Math.cos(a) * 62, headY - 4 + Math.sin(a) * 15);
          ctx.rotate(t * 4);
          drawArt(ctx, iconArt('star'), 0, 0, 12, 12, { scale: 1.2 });
          ctx.restore();
        }
      }
      if (aiming) exclaim(ctx, rboss.x, headY - 24, 24, t);

      // 방패 (봉인)
      if (b.shield) {
        const pr = 66 * BIG + Math.sin(t * 4) * 3;
        circlePath(ctx, rboss.x, rboss.y - lift, pr);
        ctx.fillStyle = 'rgba(140,196,255,0.22)';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#4c9bff';
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(rboss.x, rboss.y - lift, pr - 8, Math.PI * 1.1, Math.PI * 1.45);
        ctx.stroke();
        ctx.save();
        ctx.beginPath();
        ctx.arc(rboss.x, rboss.y - lift, pr, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = 'rgba(76,155,255,0.25)';
        ctx.lineWidth = 1.5;
        for (let i = -6; i <= 6; i++) {
          ctx.beginPath();
          ctx.moveTo(rboss.x + i * 26 - 150, rboss.y - 150);
          ctx.lineTo(rboss.x + i * 26 + 150, rboss.y + 150);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 시간 정지: 얼음 막
      if (frozen) {
        circlePath(ctx, rboss.x, rboss.y - lift, 60 * BIG);
        ctx.fillStyle = 'rgba(189,230,255,0.4)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#56c2f5';
        ctx.stroke();
        drawArt(ctx, iconArt('timeStop'), rboss.x + 80, headY, 12, 12, { scale: 1.6 });
      }

      // 말풍선: 기술 이름
      const co = fx.callout;
      if (co && co.life > 0) {
        const a = Math.min(1, co.life / 0.25);
        const pop = co.life > 1.45 ? easeBack(clampN((1.6 - co.life) / 0.15, 0, 1)) : 1;
        ctx.save();
        ctx.globalAlpha = a;
        const bx = clampN(rboss.x + 100, 100, MW - 100);
        const by = clampN(headY + 10, 40, MH - 40);
        ctx.translate(bx, by);
        ctx.scale(pop, pop);
        ctx.font = `20px ${getComputedStyle(document.documentElement).getPropertyValue('--font-title')}`;
        const tw = Math.max(70, ctx.measureText(co.text).width + 26);
        ctx.beginPath();
        ctx.roundRect(-tw / 2, -20, tw, 38, 14);
        ctx.moveTo(-tw / 2 + 18, 16);
        ctx.lineTo(-tw / 2 + 4, 30);
        ctx.lineTo(-tw / 2 + 32, 17);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-tw / 2 + 16, 13, 18, 5);
        txt(ctx, co.text, 0, 7, 20, mood >= 2 ? RED : INK, 'center');
        ctx.restore();
      }
    };

    // ---------- 플레이어 탄 (직업별) ----------
    const drawShot = (ctx: Ctx, x: number, y: number, r: number, kind: number, vx: number, vy: number, ji: number, t: number) => {
      const job = jobsRef.current[ji];
      const id = job?.id || 'model';
      const col = job?.color || '#4cc9f0';
      const ang = Math.atan2(vy, vx);
      ctx.save();
      ctx.translate(x, y);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = INK;
      // 속도 꼬리
      ctx.save();
      ctx.rotate(ang);
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = col;
      ctx.beginPath();
      const tail = Math.max(r * 4.5, Math.hypot(vx, vy) * 0.035); // 빠를수록 길게
      ctx.roundRect(-tail, -r * 0.55, tail, r * 1.1, r * 0.55);
      ctx.fill();
      ctx.restore();
      if (id === 'builder') {
        ctx.rotate(Math.sin(t * 12 + x * 0.02) * 0.25);
        const word = Math.round(vx * 3 + vy) % 2 ? '1' : '0';
        txt(ctx, word, 0, kind === 3 ? 8 : 6, kind === 3 ? 26 : 18, kind === 3 ? '#ffd84d' : '#4dff9a', 'center', INK, 'title', 5);
        ctx.restore();
        return;
      }
      if (kind === 1) {
        // 형광펜 획
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.roundRect(-26, -r * 0.85, 40, r * 1.7, r * 0.85);
        ctx.fillStyle = 'rgba(255,111,168,0.6)';
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(4, -r * 0.5, 14, r, r * 0.5);
        ctx.fillStyle = '#ffd1e3';
        ctx.fill();
        ctx.stroke();
      } else if (id === 'sports') {
        ctx.rotate(t * 12);
        ball(ctx, 0, 0, kind === 4 ? r * 1.15 : r);
      } else if (kind === 2) {
        // 백과사전
        ctx.rotate(t * 7 + x * 0.01);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-r, -r * 0.75, r * 2, r * 1.5, 4);
        ctx.fillStyle = '#e5484d';
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffdf7';
        ctx.fillRect(-r + 3, r * 0.75 - 6, r * 2 - 6, 3.5);
        ctx.fillStyle = '#ffd84d';
        ctx.fillRect(-r * 0.4, -r * 0.35, r, 4);
      } else if (kind === 3) {
        // 유도 별
        ctx.rotate(t * 10);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rr = i % 2 === 0 ? r * 1.7 : r * 0.65;
          const a = (i / 8) * Math.PI * 2;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fillStyle = '#c69cff';
        ctx.fill();
        ctx.stroke();
      } else {
        const big = kind === 4 ? 1.35 : 1;
        ctx.scale(big, big);
        if (id === 'model') {
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.rect(-8, -2.8, 13, 5.6);
          ctx.fillStyle = '#ffd84d';
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.rect(-12, -2.8, 4, 5.6);
          ctx.fillStyle = '#ff8fa3';
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(5, -2.8);
          ctx.lineTo(11, 0);
          ctx.lineTo(5, 2.8);
          ctx.closePath();
          ctx.fillStyle = '#ffe2bd';
          ctx.fill();
          ctx.stroke();
        } else if (id === 'cram') {
          ctx.rotate(ang);
          ctx.lineCap = 'round';
          for (const [lw, c] of [
            [5, INK],
            [3, '#ffb03a'],
            [1.2, '#ffffff'],
          ] as const) {
            ctx.lineWidth = lw;
            ctx.strokeStyle = c;
            ctx.beginPath();
            ctx.moveTo(-14, 0);
            ctx.lineTo(5, 0);
            ctx.stroke();
          }
        } else if (id === 'notes') {
          ctx.rotate(t * 9 + (x + y) * 0.05);
          const s9 = 9;
          ctx.beginPath();
          ctx.rect(-s9 / 2, -s9 / 2, s9, s9);
          ctx.fillStyle = POSTIT[Math.abs(Math.round(x * 0.13 + y * 0.07)) % POSTIT.length];
          ctx.fill();
          ctx.stroke();
        } else if (id === 'kk') {
          ctx.rotate(Math.sin(t * 14 + x * 0.02) * 0.35);
          kkMark(ctx, 0, 0, r / 6, r > 15 ? '#ff4d6a' : r > 11 ? '#ff9f1c' : '#ffd84d');
        } else if (id === 'necro') {
          ctx.rotate(t * 13 + x * 0.02);
          bone(ctx, 0, 0, 0.85);
        } else if (id === 'honor') {
          ctx.rotate(t * 5 + x * 0.02);
          ctx.beginPath();
          ctx.roundRect(-7.5, -5.5, 15, 11, 2);
          ctx.fillStyle = '#4caf62';
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fffdf7';
          ctx.fillRect(-5.5, 2.5, 11, 1.8);
        } else {
          ctx.rotate(ang);
          ctx.scale(1.35, 1.35);
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(-7, -6);
          ctx.lineTo(-3, 0);
          ctx.lineTo(-7, 6);
          ctx.closePath();
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    // ---------- 스킬 칸 ----------
    const drawSlot = (ctx: Ctx, x: number, y: number, size: number, key: string, icon: string, label: string, left: number, max: number, color: string, active = false) => {
      const ready = left <= 0;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 3, size, size, 12);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, 12);
      ctx.fillStyle = active ? '#fff3b0' : ready ? '#ffffff' : '#ece5d6';
      ctx.fill();
      drawArt(ctx, iconArt(icon), x + size / 2, y + size / 2, 12, 12, { scale: size / 30, alpha: ready || active ? 1 : 0.55 });
      if (!ready && max > 0) {
        const f = clampN(left / max, 0, 1);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 12);
        ctx.clip();
        ctx.fillStyle = 'rgba(43,34,51,0.5)';
        ctx.beginPath();
        ctx.moveTo(x + size / 2, y + size / 2);
        ctx.arc(x + size / 2, y + size / 2, size, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        txt(ctx, (left / 1000).toFixed(1), x + size / 2, y + size / 2 + 7, 19, '#fff', 'center', INK, 'title', 4);
      }
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, 12);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = active ? color : INK;
      ctx.stroke();
      // 키캡
      const kw = Math.max(20, key.length * 8 + 10);
      ctx.beginPath();
      ctx.roundRect(x - 6, y - 8, kw, 19, 5);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - 6, y - 10, kw, 18, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.stroke();
      txt(ctx, key, x - 6 + kw / 2, y + 4, 12, INK, 'center');
      txt(ctx, label, x + size / 2, y + size + 16, 12, ready || active ? INK : 'rgba(43,34,51,0.5)', 'center', '#fff', 'title', 4);
    };

    // ======================= 렌더 루프 =======================
    let raf = 0;
    let lastT = performance.now();
    let cursorStyle = '';
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const draw = (tNow: number) => {
      const dt = Math.min(0.05, (tNow - lastT) / 1000);
      lastT = tNow;
      const t = tNow / 1000;
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      const s = stateRef.current;
      tagsNow = s?.tags;

      if (c && ctx) {
        if (c.width !== W * dpr) {
          c.width = W * dpr;
          c.height = H * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineJoin = 'round';
        const tint = s?.boss ? Math.min(2, s.boss.phase) : 0;
        if (!s) ctx.drawImage(paper(W, H, tint), 0, 0);
        else {
          ctx.fillStyle = '#8cc878';
          ctx.fillRect(0, 0, W, H);
        }

        if (s) {
          const nowMs = Date.now();
          const k = 1 - Math.exp(-dt * 20);
          const myS = s.players.find((p) => p.id === socket.id);
          const myJob = jobOf(myS?.job);
          const frozen = s.freeze > 0;
          const playing = s.status === 'playing';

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

          // 내 캐릭터 이동: 내 화면에서 움직인 위치를 서버에 보내고, 서버는 그대로 따라온다.
          // 서버가 받아들인 위치가 보낸 것과 다를 때만(벽, 순간 이동 방지 등) 그 차이를 더한다
          const reconcile = (o: { x: number; y: number }, seq: number, x: number, y: number) => {
            if (!newSnap) return;
            newSnap = false;
            while (sent.length && sent[0].seq < seq) sent.shift();
            if (!sent.length || sent[0].seq !== seq) return;
            const ex = x - sent[0].x;
            const ey = y - sent[0].y;
            if (Math.hypot(ex, ey) < 1) return;
            o.x += ex;
            o.y += ey;
            for (const e of sent) {
              e.x += ex;
              e.y += ey;
            }
          };
          const report = (o: { x: number; y: number }, ep: number) => {
            const pt = performance.now();
            if (pt - reportAt < 28) return;
            reportAt = pt;
            const x = Math.round(o.x * 10) / 10;
            const y = Math.round(o.y * 10) / 10;
            sent.push({ seq: ++sentSeq, x, y });
            if (sent.length > 120) sent.shift();
            socket.emit('at', sentSeq, ep, x, y);
          };
          if (myS) {
            if (myS.ctl && local.init && playing) {
              // 코드 보스가 조종하는 중: 서버가 움직이는 대로 따라간다
              const far = Math.hypot(myS.x - local.x, myS.y - local.y) > 160;
              local.x += (myS.x - local.x) * (far ? 1 : k);
              local.y += (myS.y - local.y) * (far ? 1 : k);
              local.moveT = local.dashLeft = 0;
              sent.length = 0;
              sentEp = -1;
            } else if (!local.init || myS.state !== 'alive' || !playing || myS.ep !== sentEp) {
              local.x = myS.x;
              local.y = myS.y;
              local.moveT = 0;
              local.dashLeft = 0;
              local.init = true;
              sent.length = 0;
              sentEp = myS.ep;
            } else {
              reconcile(local, myS.seq, myS.x, myS.y);
              const [ox, oy, dashed0] = [local.x, local.y, local.dashLeft > 0];
              Movement.step(
                local,
                s.show?.k === 'type' ? null : keys,
                dt,
                myS.mul ?? myJob?.move ?? 1,
                (s.walls || []).filter((q) => q[5]).map((q) => ({ x: q[1], y: q[2], w: q[3], h: q[4] })),
                s.show?.k === 'gravity' ? { floor: s.show.floor ?? 470 } : null
              );
              if (s.tr?.ice && !s.show && dt > 0) {
                const g = dashed0 ? 0.25 : 1 - Math.exp(-dt * 1.9);
                slide.x += (clampN((local.x - ox) / dt, -800, 800) - slide.x) * g;
                slide.y += (clampN((local.y - oy) / dt, -800, 800) - slide.y) * g;
                if (!dashed0) {
                  local.x = clampN(ox + slide.x * dt, Movement.PLAYER_R, MW - Movement.PLAYER_R);
                  local.y = clampN(oy + slide.y * dt, Movement.PLAYER_R, MH - Movement.PLAYER_R);
                }
              } else slide.x = slide.y = 0;
              if (s.show?.k !== 'type') report(local, myS.ep);
            }
          }

          // 보스 (내가 보스면 내 캐릭터처럼 바로 움직인다)
          const iAmBoss = amBoss();
          if (s.boss && iAmBoss && rboss.init && s.pvp && s.pvp.spd > 0) {
            if (sentEp !== s.pvp.ep) {
              sentEp = s.pvp.ep;
              sent.length = 0;
              // 코드로 순간 이동
              if (Math.hypot(s.boss.x - rboss.x, s.boss.y - rboss.y) > 160) Object.assign(rboss, { x: s.boss.x, y: s.boss.y });
            }
            reconcile(rboss, s.pvp.seq, s.boss.x, s.boss.y);
            const m = { x: rboss.x, y: rboss.y, vx: bossVel.vx, vy: bossVel.vy };
            Movement.bossStep(m, keys, dt, s.pvp.spd, BOSS_HIT_R + 8);
            Object.assign(rboss, { x: m.x, y: m.y });
            Object.assign(bossVel, { vx: m.vx, vy: m.vy });
            report(rboss, s.pvp.ep);
          } else if (s.boss) {
            if (iAmBoss) {
              sent.length = 0;
              bossVel.vx = bossVel.vy = 0;
            }
            if (!rboss.init || Math.hypot(s.boss.x - rboss.x, s.boss.y - rboss.y) > 160) {
              rboss.x = s.boss.x;
              rboss.y = s.boss.y;
              rboss.init = true;
            } else {
              rboss.x += (s.boss.x - rboss.x) * k;
              rboss.y += (s.boss.y - rboss.y) * k;
            }
          }
          // 부하 보간
          const seen = new Set<number>();
          for (const m of s.minions || []) {
            seen.add(m[5]);
            const r = rmin.get(m[5]);
            if (!r || Math.hypot(m[0] - r.x, m[1] - r.y) > 100) rmin.set(m[5], { x: m[0], y: m[1] });
            else {
              r.x += (m[0] - r.x) * k;
              r.y += (m[1] - r.y) * k;
            }
          }
          for (const id of [...rmin.keys()]) if (!seen.has(id)) rmin.delete(id);
          // 해골 부하 보간
          const live = new Set<number>();
          for (const a of s.allies || []) {
            live.add(a[5]);
            const q = rally.get(a[5]);
            if (!q) rally.set(a[5], { x: a[0], y: a[1], born: t, walk: a[5] * 7, face: 1 });
            else {
              const dx = (a[0] - q.x) * k;
              const dy = (a[1] - q.y) * k;
              q.x += dx;
              q.y += dy;
              q.walk += Math.hypot(dx, dy); // 실제로 움직인 거리만큼 발을 뗀다
              if (Math.abs(a[2]) > 25) q.face = a[2] < 0 ? -1 : 1;
            }
          }
          for (const id of [...rally.keys()]) if (!live.has(id)) rally.delete(id);

          const posOf = (p: PPlayer): { x: number; y: number } => (p.id === socket.id && p.state === 'alive' ? local : (rp.get(p.id) ?? p));
          const aimOf = (p: PPlayer) => (p.id === socket.id ? aimAngle() : p.aim);

          // 걷기 애니메이션 상태
          for (const p of s.players) {
            const pos = posOf(p);
            let an = anim.get(p.id);
            if (!an) {
              an = { moving: 0, lx: pos.x, ly: pos.y };
              anim.set(p.id, an);
            }
            const sp = Math.hypot(pos.x - an.lx, pos.y - an.ly) / Math.max(0.001, dt);
            an.moving = sp > 25 ? 0.12 : Math.max(0, an.moving - dt);
            an.lx = pos.x;
            an.ly = pos.y;
          }

          // 이펙트 업데이트
          fx.shake *= Math.exp(-dt * 9);
          if (fx.shake < 0.1) fx.shake = 0;
          fx.kick = Math.max(0, fx.kick - dt * 5);
          fx.hurt = Math.max(0, fx.hurt - dt * 2.2);
          fx.flash = Math.max(0, fx.flash - dt * 1.8);
          fx.bossHit = Math.max(0, fx.bossHit - dt * 14);
          rankPop = Math.max(0, rankPop - dt * 3);
          for (const p of fx.particles) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += p.g * dt;
            const damp = Math.exp(-dt * (p.g ? 1.2 : 3));
            p.vx *= damp;
            p.vy *= p.g ? 1 : damp;
            p.rot += p.vr * dt;
            p.life -= dt;
          }
          fx.particles = fx.particles.filter((p) => p.life > 0);
          for (const f of fx.floaters) {
            f.y -= (f.vy ?? 40) * dt;
            f.x += (f.vx ?? 0) * dt;
            f.life -= dt;
          }
          fx.floaters = fx.floaters.filter((f) => f.life > 0);
          for (const l of fx.lasers) l.life -= dt;
          fx.lasers = fx.lasers.filter((l) => l.life > 0);
          for (const r of fx.rings) r.life -= dt;
          fx.rings = fx.rings.filter((r) => r.life > 0);
          for (const b of fx.booms) b.life -= dt;
          fx.booms = fx.booms.filter((b) => b.life > 0);
          for (const b of fx.banners) b.life -= dt;
          fx.banners = fx.banners.filter((b) => b.life > 0);
          for (const b of fx.big) b.life -= dt;
          fx.big = fx.big.filter((b) => b.life > 0);
          if (fx.callout) {
            fx.callout.life -= dt;
            if (fx.callout.life <= 0) fx.callout = null;
          }
          for (const tr of fx.trails) tr.life -= dt;
          fx.trails = fx.trails.filter((tr) => tr.life > 0);
          for (const p of s.players) {
            const dashing = p.id === socket.id ? local.dashLeft > 0 : p.dashing;
            if (p.state === 'alive' && dashing && fx.trails.length < 60) {
              const pos = posOf(p);
              fx.trails.push({ x: pos.x, y: pos.y, job: p.job, color: p.color, ang: aimOf(p), life: 0.25 });
            }
          }

          // 선생님 등장 연출
          const intro = playing && (s.boss?.intro ?? 0) > 0;
          const it = INTRO - (s.boss?.intro ?? 0) + Math.min(0.1, (performance.now() - stateAt) / 1000);
          if (intro) introSounds(it);
          const look = intro && it < INTRO - 0.6; // 카메라가 선생님을 비추다가 끝나기 전에 내게 돌아온다

          // 관전 대상 + 카메라
          const spectating = !!myS && (myS.state === 'out' || myS.state === 'respawning') && playing;
          let target: PPlayer | undefined;
          if (spectating) {
            const tl = s.players.filter((p) => p.state !== 'out' && p.state !== 'respawning' && p.id !== socket.id);
            target = tl.find((p) => p.id === specIdRef.current) || tl.find((p) => p.state === 'alive') || tl[0];
            if (target) specIdRef.current = target.id;
          }

          // ================= 월드 =================
          ctx.save();
          if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * 2 * fx.shake, (Math.random() - 0.5) * 2 * fx.shake);
          {
            const who = target || myS;
            // 직접 조종하는 중에는 그 대상을 따라간다
            const d = myS?.drv;
            const dp = d?.[0] === 'p' ? s.players.find((p) => p.id === d[1]) : undefined;
            const drv = !d ? undefined : d[0] === 'b' ? rboss : dp ? posOf(dp) : (d[3] ? rmin : rally).get(Number(d[1]));
            const at = drv ? drv : iAmBoss || look ? rboss : who ? posOf(who) : { x: MW / 2, y: MH / 2 };
            const wide = wideView(s);
            const f = cam.init ? 1 - Math.exp(-dt * 5) : 1;
            cam.z += ((wide ? Math.min(W / MW, H / MH) : iAmBoss ? 0.72 : VIEW_Z * (s.tr?.zoom ?? 1) * (1 + fx.kick * 0.05)) - cam.z) * f; // 보스는 덩치가 커서 조금 더 넓게 본다
            const hw = W / 2 / cam.z;
            const hh = H / 2 / cam.z;
            const m = cam.init ? 1 - Math.exp(-dt * (intro ? 5 : spectating ? 7 : 14)) : 1;
            cam.x = clampN(cam.x + (at.x - cam.x) * m, Math.min(hw, MW / 2), Math.max(MW - hw, MW / 2));
            // 맵 끝에서는 점수판·스킬바에 가리지 않게 위아래로 조금 더 보여줌
            const pad = wide ? 0 : 75;
            // 위쪽 선생님이 체력바에 가리지 않게, 선생님 쪽으로 조금 더 보여준다
            const up = s.boss && playing && !wide && !iAmBoss && !look && !intro ? clampN((rboss.y - at.y) * 0.32, -125, 60) : 0;
            lean += (up - lean) * (1 - Math.exp(-dt * 4));
            cam.y = clampN(cam.y + (at.y + lean - cam.y) * m, Math.min(hh - pad, MH / 2), Math.max(MH - hh + pad, MH / 2));
            cam.init = true;
            ctx.translate(W / 2, H / 2);
            ctx.scale(cam.z, cam.z);
            ctx.translate(-cam.x, -cam.y);
            ctx.drawImage(arena(MW, MH, tint), 0, 0);
          }

          const sinceState = Math.min(0.06, (performance.now() - stateAt) / 1000);
          const eb = frozen ? 0 : sinceState * (s.tr?.speed ?? 1);

          if (s.show) drawShow(ctx, s.show, t, eb);
          drawSeal(ctx, s, t);
          drawGroundHazards(ctx, s, t, eb, posOf);

          // 시간정지 파동
          if (s.wave) {
            const [wx, wy, wr] = s.wave;
            circlePath(ctx, wx, wy, wr);
            ctx.fillStyle = 'rgba(120,200,255,0.10)';
            ctx.fill();
            ctx.lineWidth = 5;
            ctx.strokeStyle = '#56c2f5';
            ctx.stroke();
            ctx.lineWidth = 2;
            ctx.strokeStyle = INK;
            circlePath(ctx, wx, wy, wr + 3);
            ctx.stroke();
          }

          drawGraph(ctx, s, t);
          drawTiles(ctx, s, t);
          drawWaves(ctx, s, t, eb);
          drawGaze(ctx, s, dt);
          drawWalls(ctx, s, dt);
          if (s.hazards.some((h) => h.k === 'mugung' && h.rem <= 0)) {
            ctx.lineWidth = 14;
            ctx.strokeStyle = RED;
            ctx.strokeRect(0, 0, MW, MH);
          }

          // 부하
          for (const m of s.minions || []) {
            const r = rmin.get(m[5]) ?? { x: m[0], y: m[1] };
            const red = s.tints?.[`u:m${m[5]}`];
            if (m[3] === 2) {
              tinted(red, () => drawBomb(ctx, m[6], m[0], m[1], m[2], t, m[4] / 100, m[7]));
              continue;
            }
            if (m[3] === 3) {
              drawNumber(ctx, r.x, r.y, m[2], m[6], m[4] / 100, t);
              continue;
            }
            if (m[3] === 4) {
              tinted(red, () => drawSummon(ctx, m[6], r.x, r.y, m[2], t, m[5], m[4] / 100, false));
              bubble(ctx, `u:m${m[5]}`, r.x, r.y - m[2] - 18);
              continue;
            }
            if (m[6] === 'robot') {
              // 빌더 보스의 로봇
              ctx.beginPath();
              ctx.ellipse(r.x, r.y + m[2] + 5, m[2], m[2] * 0.3, 0, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(43,34,51,0.18)';
              ctx.fill();
              tinted(red, () => drawArt(ctx, robotArt(Math.floor(t * 11 + m[5]) % 8), r.x, r.y, 26, 28, { scale: 0.95 }));
              continue;
            }
            if (m[6] === 'skel' || m[6] === 'skelking') {
              // 네크로맨서 보스의 해골
              const king = m[6] === 'skelking';
              const hot = !!s.pvp?.pw?.[2];
              ctx.save();
              ctx.translate(r.x, r.y);
              ctx.beginPath();
              ctx.ellipse(0, m[2] + 4, m[2] * 0.9, m[2] * 0.3, 0, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(43,34,51,0.18)';
              ctx.fill();
              const near = s.players.reduce((q, p) => (p.state === 'alive' && Math.abs(p.x - r.x) < Math.abs(q - r.x) ? p.x : q), 1e6);
              if (near < r.x) ctx.scale(-1, 1);
              drawArt(ctx, skeletonArt(Math.floor(t * (hot ? 18 : 11) + m[5]) % 8, king, hot), 0, 0, 20, 20, { scale: king ? 2.1 : 0.95, rot: 0.06 });
              ctx.restore();
              if (m[4] < 100) {
                ctx.fillStyle = INK;
                ctx.fillRect(r.x - m[2] - 1, r.y - m[2] - 13, m[2] * 2 + 2, 6);
                ctx.fillStyle = '#b98cff';
                ctx.fillRect(r.x - m[2], r.y - m[2] - 12, (m[2] * 2 * m[4]) / 100, 4);
              }
              continue;
            }
            tinted(red, () => drawMinion(ctx, m[6] || (m[3] ? 'ball' : 'note'), r.x, r.y, m[2], t, m[5], m[4] / 100));
          }

          drawPotions(ctx, s, t);
          if (s.boss?.proof) {
            const [x, y, k] = s.boss.proof;
            drawProof(ctx, k, x, y, t);
            txt(ctx, PROOF[k].name, x, y + 66, 17, INK, 'center', '#ffffff', 'title', 6);
          }
          if (s.btn) {
            // 부수기 버튼: 노란 판 위의 커다란 빨간 단추
            const [x, y, r] = s.btn;
            const up = 9 + Math.sin(t * 4) * 2;
            ctx.beginPath();
            ctx.roundRect(x - r * 1.25, y - r * 0.8, r * 2.5, r * 1.9, 12);
            ctx.fillStyle = '#ffd84d';
            ctx.fill();
            ctx.lineWidth = 4;
            ctx.strokeStyle = INK;
            ctx.stroke();
            for (const [dy, c] of [[0, '#a81f33'], [-up, '#ff4d6a']] as const) {
              ctx.beginPath();
              ctx.ellipse(x, y + 8 + dy, r * 0.95, r * 0.62, 0, 0, Math.PI * 2);
              ctx.fillStyle = c;
              ctx.fill();
              ctx.stroke();
            }
            txt(ctx, '부수기', x, y + 15 - up, 24, '#ffffff', 'center', INK, 'title', 6);
          }

          // 해골 부하 (네크로맨서). 땅에서 쑥 올라온다
          // 선생님보다 아래쪽에 있으면 선생님 앞에 그린다
          const drawAllies = (front: boolean) => {
          for (const a of [...(s.allies || [])].sort((m, n) => m[1] - n[1])) {
            const q = rally.get(a[5]);
            if (!q || q.y > rboss.y !== front) continue;
            const up = clampN((t - q.born) / 0.3, 0.05, 1);
            if (a[11]) {
              // summon 으로 부른 아군
              tinted(s.tints?.[`u:a${a[5]}`], () => drawSummon(ctx, String(a[11]), q.x, q.y, (a[12] || SUMMON_R(String(a[11]))) * up, t, a[5], 1, true, Math.min(1.4, 1 + ((a[7] || 1) - 1) * 0.02)));
              bubble(ctx, `u:a${a[5]}`, q.x, q.y - (a[12] || 40) - 14);
              continue;
            }
            const sc = (a[4] ? 2.6 : 0.95) * up * Math.min(1.5, 1 + ((a[7] || 1) - 1) * 0.04); // 합쳐진 해골은 조금 더 크게
            if (a[6]) burst(q.x, q.y, 1, ['#ff9f1c', '#ffd84d'], 60, 4, 0.25);
            ctx.beginPath();
            ctx.ellipse(q.x, q.y + 23 * sc, 11 * sc, 3.5 * sc, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(43,34,51,0.16)';
            ctx.fill();
            // 때리는 중: 내려치며 앞으로 확 덤볐다가 물러난다
            const u = a[6] ? 0 : Math.abs(a[9] || 0) / 100;
            const lunge = u ? (u < 0.25 ? 1 - u * 4 : u > 0.75 ? -(u - 0.75) * 2.4 : 0) : 0;
            if (u) q.face = Math.sign(a[9]);
            const step = u ? 10 + Math.min(7, Math.floor(u * 8)) : Math.hypot(a[2], a[3]) > 25 ? Math.floor(q.walk / (a[4] ? 11 : 5.5)) % 8 : -1;
            const hop = u ? Math.max(0, -lunge) * 10 * sc : step < 0 ? 0 : Math.abs(Math.sin((step / 8) * Math.PI * 2)) * 2 * sc;
            ctx.save();
            ctx.translate(q.x + q.face * lunge * 7 * sc, q.y - hop);
            ctx.scale(q.face, 1);
            drawArt(ctx, a[10] ? robotArt(step) : skeletonArt(step, !!a[4], !!a[8]), 0, 0, a[10] ? 26 : u ? 24 : 20, a[10] ? 28 : u ? 26 : 20, { scale: sc, rot: u ? lunge * 0.3 : step < 0 ? 0 : a[6] ? 0.22 : 0.06 });
            ctx.restore();
          }
          };
          drawAllies(false);

          // 쓰러진 플레이어 (바닥)
          const R_REV = configRef.current?.REVIVE_R ?? 44;
          for (const p of s.players) {
            if (p.state !== 'down') continue;
            const pos = posOf(p);
            circlePath(ctx, pos.x, pos.y, R_REV);
            ctx.fillStyle = 'rgba(61,191,110,0.10)';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#3dbf6e';
            dashed(ctx, true, t, 7);
            ctx.stroke();
            dashed(ctx, false);
            if (p.rev > 0) timerArc(ctx, pos.x, pos.y, R_REV, p.rev, '#3dbf6e');
            drawArt(ctx, playerArt(p.job, p.color, 0), pos.x, pos.y, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: PS, rot: Math.PI / 2 + Math.sin(t * 5) * 0.15, alpha: 0.55 });
            txt(ctx, p.rev > 0 ? '일으키는 중…' : '도와줘!', pos.x, pos.y - 26, 14, '#2b8a4f', 'center', '#fff', 'title', 5);
          }

          // 선생님
          spinAhead = sinceState;
          tinted(s.tints?.['b:0'], () => {
          if (intro) drawIntroBoss(ctx, it, t);
          else if (s.boss && (s.tr?.look || s.tr?.dance || s.tr?.size !== undefined && s.tr.size !== 1)) {
            // 크기, 변신, 춤: 선생님 자리를 기준으로 통째로 바꿔 그린다
            const z = s.tr?.size ?? 1;
            const rot = s.tr?.dance ? Math.sin(t * 9) * 0.35 : 0;
            ctx.save();
            ctx.translate(rboss.x, rboss.y - (s.tr?.dance ? Math.abs(Math.sin(t * 9)) * 26 : 0));
            ctx.scale(z, z);
            ctx.rotate(rot);
            if (s.tr?.look) drawLook(ctx, s.tr.look, 0, 0, 75, t, 0);
            else {
              ctx.translate(-rboss.x, -rboss.y);
              drawBoss(ctx, s, t, frozen);
            }
            ctx.restore();
          } else drawBoss(ctx, s, t, frozen);
          });
          bubble(ctx, 'b:0', rboss.x, rboss.y - 84 * (s.tr?.size ?? 1) - 14);
          drawAllies(true);
          drawSanta(ctx, s, t, sinceState);
          drawSleds(ctx, s, t, sinceState);
          drawGifts(ctx, s, t, sinceState);

          // 플레이어 탄
          // 내 총알은 아래 myShots 로 이미 그리므로 서버 것은 건너뜀 (유도탄은 서버 것)
          for (const [x, y, r, kind, vx, vy, ji, oi] of s.shots) {
            if (kind !== 3 && kind !== 5 && oi != null && s.players[oi]?.id === socket.id) continue;
            drawShot(ctx, x + vx * sinceState, y + vy * sinceState, r, kind, vx, vy, ji, t);
          }
          if (playing) stepMyShots(s.still ? 0 : dt * (s.tr?.speed ?? 1));
          else {
            fx.myShots.length = 0;
            skillReadyAt.q = skillReadyAt.e = 0;
          }
          for (const m of fx.myShots) drawShot(ctx, m.x, m.y, m.r, m.kind, m.vx, m.vy, m.ji, t);

          // 대시 잔상
          for (const tr of fx.trails) {
            drawArt(ctx, playerArt(tr.job, tr.color, 1), tr.x, tr.y, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: PS, rot: tr.ang, alpha: (tr.life / 0.25) * 0.35 });
          }

          // 플레이어
          const alive = s.players.filter((p) => p.state === 'alive').sort((a, b) => posOf(a).y - posOf(b).y);
          for (const p of alive) {
            const pos = posOf(p);
            const isMe = p.id === socket.id;
            const ang = aimOf(p);
            const an = anim.get(p.id);
            const walking = (an?.moving ?? 0) > 0;
            const dashing = isMe ? local.dashLeft > 0 : p.dashing;
            // 오라
            if (p.rapid > 0) {
              ctx.save();
              ctx.translate(pos.x, pos.y);
              ctx.rotate(-t * 4);
              ctx.lineWidth = 3;
              ctx.strokeStyle = '#ff9f1c';
              dashed(ctx, true, 0, 6);
              circlePath(ctx, 0, 0, 19);
              ctx.stroke();
              dashed(ctx, false);
              ctx.restore();
            }
            if (p.haste > 0) {
              // 속도 버프: 발밑 바람줄
              ctx.lineWidth = 3;
              ctx.strokeStyle = '#56c2f5';
              for (let i = 0; i < 3; i++) {
                const a = -t * 9 + (i / 3) * Math.PI * 2;
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, 18, a, a + 1.2);
                ctx.stroke();
              }
            }
            if (p.buff > 0) {
              ctx.save();
              ctx.translate(pos.x, pos.y);
              ctx.rotate(t * 3);
              ctx.lineWidth = 3.5;
              ctx.strokeStyle = '#ffd84d';
              dashed(ctx, true, 0, 7);
              circlePath(ctx, 0, 0, 22);
              ctx.stroke();
              dashed(ctx, false);
              ctx.restore();
            }
            if (p.dinv && !p.inv) {
              circlePath(ctx, pos.x, pos.y, 19);
              ctx.fillStyle = 'rgba(255,255,255,0.45)';
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = 'rgba(43,34,51,0.35)';
              ctx.stroke();
            }
            const blink = p.inv && !p.drv && p.ctl !== 'drive' && Math.floor(nowMs / 90) % 2 === 0;
            if (!blink) {
              const frame = walking ? 1 + (Math.floor(t * 8) % 2) : 0;
              const breathe = walking ? 1 : 1 + Math.sin(t * 3 + pos.x) * 0.015;
              const st = dashing ? 1.15 : 1;
              const size = p.sz ?? 1;
              const spin = s.tr?.dance ? t * 7 : 0;
              tinted(s.tints?.[`p:${p.id}`], () => {
              if (p.look) drawLook(ctx, p.look, pos.x, pos.y, 20 * size, t, spin ? Math.sin(t * 9) * 0.4 : Math.sin(t * 5) * 0.05);
              else drawArt(ctx, playerArt(p.job, p.color, frame), pos.x, pos.y, PLAYER_BOX.cx, PLAYER_BOX.cy, {
                scale: PS * breathe * size,
                sx: st,
                sy: 1 / st,
                rot: spin + ang + (walking ? Math.sin(t * 12.5) * 0.06 : 0),
                shadow: true,
              });
              });
              // 조준 화살표
              const ax = pos.x + Math.cos(ang) * (14 + 18 * size);
              const ay = pos.y + Math.sin(ang) * (14 + 18 * size);
              ctx.save();
              ctx.translate(ax, ay);
              ctx.rotate(ang);
              ctx.beginPath();
              ctx.moveTo(6, 0);
              ctx.lineTo(-4, -5);
              ctx.lineTo(-4, 5);
              ctx.closePath();
              ctx.fillStyle = isMe ? p.color : 'rgba(255,255,255,0.8)';
              ctx.fill();
              ctx.lineWidth = 1.8;
              ctx.strokeStyle = INK;
              ctx.stroke();
              ctx.restore();
              // 실제 피격 판정 점
              circlePath(ctx, pos.x, pos.y, 3.2 * size);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
              ctx.lineWidth = 1.8;
              ctx.strokeStyle = RED;
              ctx.stroke();
            }
            // 머리 위 체력바 + 이름
            const up = 22 * Math.max(0, (p.sz ?? 1) - 1); // 커지면 이름표도 위로
            const gv = ghostOf('h:' + p.id, p.hp, p.maxHp, dt);
            gauge(ctx, pos.x - 17, pos.y - 37 - up, 34, 7, p.hp / p.maxHp, gv / p.maxHp, p.hp <= 3 ? RED : '#3dbf6e');
            // kk킬러: 고른 능력과 속도 배수, 그 위에서 도는 발표 룰렛
            const rv = p.roll && shownRoll(p.id, p.roll);
            if (rv)
              (['perk', 'rate'] as const).forEach((k, i) => {
                const m = Number(rv[i]);
                const pop = Math.max(0, 1 - (performance.now() - (rollAt.get(`${p.id}:${k}`) ?? -1e9)) / 250);
                const c = m < 1 ? '#c3c8d4' : m < 2 ? '#ffffff' : m < 100 ? '#ffd84d' : m < Roll.MAX ? '#ff9f1c' : '#ff6b81';
                txt(ctx, `${i ? '속도' : Roll.PERK_NAME[rv[2]]} ${!i && rv[2] === 'dmg' ? 'x' + dmgText(m, !!s.pvp) : mulText(m)}`, pos.x + (i ? 5 : -5), pos.y - 61 - pop * 6, 17 + pop * 6, c, i ? 'left' : 'right', INK, 'title', 4);
                const q = wheels.get(`${p.id}:${k}`);
                const age = q ? performance.now() - q.at : 1e9;
                if (q && age < 950) {
                  ctx.globalAlpha = age > 750 ? (950 - age) / 200 : 1;
                  wheel(ctx, pos.x + (q.right ? 48 : -48), pos.y - 114, 30 * Math.min(1, 0.6 + age / 200), wheelRot(q.k, age / WHEEL_SPIN), true);
                  ctx.globalAlpha = 1;
                }
              });
            if (p.kk) {
              // 코드로 돌린 룰렛
              txt(ctx, `데미지 x${dmgText(p.kk[0], false)}`, pos.x - 5, pos.y - 82, 15, '#ffd84d', 'right', INK, 'title', 4);
              txt(ctx, `연사 ${mulText(p.kk[1])}`, pos.x + 5, pos.y - 82, 15, '#ffd84d', 'left', INK, 'title', 4);
              for (const k of ['perk', 'rate']) {
                const q = wheels.get(`${p.id}:${k}`);
                const age = q ? performance.now() - q.at : 1e9;
                if (!q || age >= 950) continue;
                ctx.globalAlpha = age > 750 ? (950 - age) / 200 : 1;
                wheel(ctx, pos.x + (q.right ? 48 : -48), pos.y - 130, 30 * Math.min(1, 0.6 + age / 200), wheelRot(q.k, age / WHEEL_SPIN), true);
                ctx.globalAlpha = 1;
              }
            }
            if (p.dev) devTag(ctx, pos.x, pos.y - 44 - up, 13, t);
            else txt(ctx, p.name, pos.x, pos.y - 42 - up, 13, isMe ? RED : INK, 'center', '#fff', 'title', 4);
            if (p.ctl === 'drive' && !p.drv) txt(ctx, '조종당하는 중', pos.x, pos.y + 36 + up, 13, '#4dff9a', 'center', INK, 'title', 4);
            bubble(ctx, `p:${p.id}`, pos.x, pos.y - 60 - up);
          }

          // 중거리 직업: 내 사거리 표시
          {
            const mine = s.players.find((p) => p.id === socket.id);
            const range = mine?.state === 'alive' ? jobOf(mine.job)?.basic.range : 0;
            if (range) {
              circlePath(ctx, local.x, local.y, range);
              ctx.lineWidth = 2;
              ctx.strokeStyle = 'rgba(255,122,61,0.4)';
              ctx.setLineDash([6, 10]);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }

          // 보스 탄 (속도로 외삽해서 부드럽게)
          ctx.globalAlpha = frozen ? 0.6 : 1;
          for (const [x, y, r, vx, vy, , sh, co] of s.bullets) {
            if (sh === 5) {
              drawDrop(ctx, 'globe', x + vx * eb, y + vy * eb, r, (x + vx * eb) / r);
              continue;
            }
            // 속도 꼬리
            const vv = Math.hypot(vx, vy) || 1;
            ctx.globalAlpha = frozen ? 0.15 : 0.3;
            ctx.lineCap = 'round';
            ctx.lineWidth = r * 1.3;
            ctx.strokeStyle = BULLET_COLORS[co || 0] || RED;
            ctx.beginPath();
            ctx.moveTo(x + vx * eb, y + vy * eb);
            ctx.lineTo(x + vx * eb - (vx / vv) * r * 4, y + vy * eb - (vy / vv) * r * 4);
            ctx.stroke();
            ctx.globalAlpha = frozen ? 0.6 : 1;
            const art = bulletArt(sh || 0, co || 0, r);
            const cxy = (art.w - art.ox * 2) / 2;
            const rot = sh === 1 || sh === 4 ? Math.atan2(vy, vx) : sh === 2 ? t * 4 + x * 0.05 : 0;
            drawArt(ctx, art, x + vx * eb, y + vy * eb, cxy, cxy, { rot });
          }
          ctx.globalAlpha = 1;

          drawActiveHazards(ctx, s, t, eb);

          // 보스: 찍을 곳 미리보기
          if (!iAmBoss) aimSlot = -1;
          const aimK = aimSlot >= 0 ? skillsRef.current.find((k) => k.id === s.pvp?.picks[aimSlot]) : undefined;
          if (aimK) {
            const ax = clampN((mouse.x - W / 2) / cam.z + cam.x, 0, MW);
            const ay = clampN((mouse.y - H / 2) / cam.z + cam.y, 0, MH);
            const pr = aimK.aim === 'move' ? Math.max(BOSS_HIT_R, aimK.r) : aimK.r || 60;
            if (aimK.aim !== 'spot') {
              const an = Math.atan2(ay - rboss.y, ax - rboss.x);
              const far = aimK.aim === 'dir' ? 2200 : Math.hypot(ax - rboss.x, ay - rboss.y);
              bandPath(ctx, rboss.x, rboss.y, rboss.x + Math.cos(an) * far, rboss.y + Math.sin(an) * far, aimK.aim === 'dir' ? 38 : 60);
              ctx.fillStyle = 'rgba(232,71,95,0.16)';
              ctx.fill();
            }
            if (aimK.aim !== 'dir') {
              circlePath(ctx, ax, ay, pr);
              ctx.fillStyle = 'rgba(232,71,95,0.16)';
              ctx.fill();
              ctx.lineWidth = 4;
              ctx.strokeStyle = RED;
              dashed(ctx, true, t);
              ctx.stroke();
              dashed(ctx, false);
            }
            txt(ctx, aimK.name, ax, ay - (aimK.aim === 'dir' ? 54 : pr + 34), 22, RED, 'center', '#fff', 'title', 6);
            txt(ctx, '클릭해서 쓰기 · 우클릭 취소', ax, ay - (aimK.aim === 'dir' ? 32 : pr + 12), 16, INK, 'center', '#fff', 'title', 5);
          }

          // 벼락치기 궁극기 빔 (지속형)
          for (const p of s.players) {
            if (p.state === 'alive' && p.whirl > 0) {
              // 체육대회 중: 몸 주변에 도는 불꽃 줄 + 남은 시간
              const pos = posOf(p);
              const left = clampN(p.whirl / 20000, 0, 1);
              // 공이 도는 궤도 3개 (game.js 의 ORBITS 와 같은 크기)
              ctx.save();
              ctx.lineWidth = 2;
              ctx.setLineDash([6, 8]);
              ctx.strokeStyle = 'rgba(255,122,107,0.45)';
              for (const or of [80, 130, 180]) {
                ctx.lineDashOffset = (or === 130 ? 1 : -1) * t * 60;
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, or, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.restore();
              for (let i = 0; i < 3; i++) {
                const a = t * 7 + (i / 3) * Math.PI * 2;
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, 26, a, a + 1.1);
                ctx.lineWidth = 5;
                ctx.strokeStyle = 'rgba(255,140,60,0.75)';
                ctx.stroke();
              }
              ctx.beginPath();
              ctx.arc(pos.x, pos.y, 33, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
              ctx.lineWidth = 3;
              ctx.strokeStyle = INK;
              ctx.stroke();
            }
            if (p.state !== 'alive' || p.beam <= 0) continue;
            const pos = posOf(p);
            const ang = aimOf(p);
            beam(ctx, pos.x, pos.y, pos.x + Math.cos(ang) * 2200, pos.y + Math.sin(ang) * 2200, 26, '#ff9f1c', t);
            if (Math.random() < 0.6) burst(pos.x + Math.cos(ang) * 16, pos.y + Math.sin(ang) * 16, 1, ['#ffd84d', '#ffffff'], 200, 4, 0.25);
          }
          // 코드 창 공격 (회오리, 블랙홀, 드론…)
          for (const c of fx.codes) {
            c.life -= dt;
            const who = s.players.find((p) => p.id === c.pid);
            const at = who && posOf(who);
            const age = c.max - c.life;
            const fade = clampN(c.life / 0.25, 0, 1);
            ctx.save();
            if (c.id === 'beam' && who && at && who.state === 'alive') {
              const a = aimOf(who);
              beam(ctx, at.x, at.y, at.x + Math.cos(a) * 2200, at.y + Math.sin(a) * 2200, 40 * fade + 4, '#4dff9a', t);
            } else if (c.id === 'sky') {
              ctx.globalAlpha = 0.25 + 0.3 * (age / c.max);
              ctx.fillStyle = '#7fd8ff';
              const w = 160 * (1 - (age / c.max) * 0.7);
              ctx.fillRect(c.x - w / 2, c.y - 1400, w, 1400);
              ctx.globalAlpha = 1;
              circlePath(ctx, c.x, c.y, 90);
              ctx.lineWidth = 4;
              ctx.strokeStyle = '#2b8fd0';
              dashed(ctx, true, t, 10);
              ctx.stroke();
              dashed(ctx, false);
            } else if (c.id === 'lightning') {
              ctx.globalAlpha = fade;
              ctx.lineJoin = 'round';
              ctx.beginPath();
              let px = at ? at.x : c.x;
              let py = at ? at.y : c.y;
              ctx.moveTo(px, py);
              for (let i = 0; i < c.pts.length; i += 2) {
                const [qx, qy] = [c.pts[i], c.pts[i + 1]];
                for (let k = 1; k < 7; k++) ctx.lineTo(px + ((qx - px) * k) / 7 + (Math.random() - 0.5) * 44, py + ((qy - py) * k) / 7 + (Math.random() - 0.5) * 44);
                ctx.lineTo(qx, qy);
                px = qx;
                py = qy;
              }
              for (const [w, col] of [[13, INK], [8, '#ffe45c'], [3, '#ffffff']] as const) {
                ctx.lineWidth = w;
                ctx.strokeStyle = col;
                ctx.stroke();
              }
            } else if (c.id === 'slash') {
              const k = clampN(age / 0.16, 0, 1);
              ctx.globalAlpha = fade;
              ctx.translate(c.x, c.y);
              ctx.rotate(c.ang);
              ctx.beginPath();
              ctx.arc(0, 0, 270, -1.1, -1.1 + 2.2 * k);
              ctx.arc(-50, 0, 225, -1.1 + 2.2 * k, -1.1, true);
              ctx.closePath();
              ctx.fillStyle = '#d8ffe8';
              ctx.fill();
              ctx.lineWidth = 5;
              ctx.strokeStyle = INK;
              ctx.stroke();
            } else if (c.id === 'tornado') {
              ctx.globalAlpha = fade;
              ctx.translate(c.x + Math.cos(c.ang) * 260 * age, c.y + Math.sin(c.ang) * 260 * age);
              for (let i = 0; i < 6; i++) {
                const w = 26 + i * 13;
                ctx.beginPath();
                ctx.ellipse(Math.sin(t * 9 + i) * 8, 60 - i * 24, w, w * 0.32, 0, 0, Math.PI * 2);
                ctx.fillStyle = i % 2 ? '#c9f5e0' : '#ffffff';
                ctx.fill();
                ctx.lineWidth = 4;
                ctx.strokeStyle = INK;
                ctx.stroke();
              }
            } else if (c.id === 'blackhole') {
              ctx.translate(c.x, c.y);
              const k = Math.min(1, age / 0.3);
              ctx.globalAlpha = 0.16;
              circlePath(ctx, 0, 0, 260 * k);
              ctx.fillStyle = '#6a35c9';
              ctx.fill();
              ctx.globalAlpha = 1;
              ctx.lineWidth = 6;
              ctx.strokeStyle = '#a45bff';
              for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                for (let j = 0; j <= 14; j++) {
                  const a = -t * 6 + (i * Math.PI * 2) / 3 + j * 0.2;
                  ctx.lineTo(Math.cos(a) * (40 + j * 7) * k, Math.sin(a) * (40 + j * 7) * k);
                }
                ctx.stroke();
              }
              circlePath(ctx, 0, 0, (44 + Math.sin(t * 20) * 3) * k);
              ctx.fillStyle = '#1b1024';
              ctx.fill();
              ctx.lineWidth = 4;
              ctx.strokeStyle = '#ffffff';
              ctx.stroke();
            }
            ctx.restore();
          }
          fx.codes = fx.codes.filter((c) => c.life > 0);
          // 드론: 몇 대든 48대까지 그리고 수를 적는다
          for (const p of s.players) {
            const total = p.bd?.[0] || 0;
            if (!total || p.state !== 'alive') continue;
            const at = posOf(p);
            const show = Math.min(48, total);
            for (let i = 0; i < show; i++) {
              const row = Math.floor(i / 12);
              const inRow = Math.min(12, show - row * 12);
              const a = t * 2 * (row % 2 ? -1 : 1) + ((i % 12) / inRow) * Math.PI * 2;
              ctx.save();
              ctx.translate(at.x + Math.cos(a) * (52 + row * 27), at.y + Math.sin(a) * (52 + row * 27));
              ctx.lineWidth = 3;
              ctx.strokeStyle = INK;
              ctx.beginPath();
              ctx.moveTo(-15, -9);
              ctx.lineTo(15, -9);
              ctx.stroke();
              for (const k of [-15, 15]) {
                ctx.beginPath();
                ctx.ellipse(k, -11, 9 * Math.abs(Math.sin(t * 40)) + 2, 2.5, 0, 0, Math.PI * 2);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
                ctx.stroke();
              }
              circlePath(ctx, 0, 0, 10);
              ctx.fillStyle = '#3dbf6e';
              ctx.fill();
              ctx.stroke();
              circlePath(ctx, 0, 1, 4);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
              ctx.restore();
            }
            if (total > 4) txt(ctx, `드론 ${numText(total)}대`, at.x, at.y + 62 + Math.floor((show - 1) / 12) * 27 + 16, 16, '#4dff9a', 'center', INK, 'title', 4);
          }
          // 플레이어 레이저 스킬
          for (const l of fx.lasers) {
            const a = l.life / 0.32;
            ctx.globalAlpha = Math.min(1, a * 1.5);
            beam(ctx, l.x, l.y, l.x + Math.cos(l.ang) * l.len, l.y + Math.sin(l.ang) * l.len, l.w * a + 4, l.color, t);
          }
          ctx.globalAlpha = 1;

          // 원형 이펙트
          for (const r of fx.rings) {
            const a = r.life / r.max;
            ctx.globalAlpha = a;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = r.w;
            circlePath(ctx, r.x, r.y, r.r * (1 + (1 - a) * r.grow));
            ctx.stroke();
          }
          ctx.globalAlpha = 1;

          // 만화 폭발 "쾅!"
          for (const b of fx.booms) {
            const age = b.max - b.life;
            const g = clampN(age / 0.12, 0, 1);
            const sc = 0.5 + 0.6 * easeBack(g);
            ctx.globalAlpha = clampN(b.life / (b.max * 0.5), 0, 1);
            spiky(ctx, b.x, b.y, b.r * sc, 12, b.color, b.rot, 3);
            spiky(ctx, b.x, b.y, b.r * sc * 0.6, 10, '#ffffff', -b.rot, 2.2);
            if (b.word) txt(ctx, b.word, b.x, b.y + b.r * 0.16, Math.max(14, b.r * 0.42), RED, 'center', INK, 'title', 5);
          }
          ctx.globalAlpha = 1;

          // 파티클 (종이 조각)
          effects.draw(ctx);
          for (const p of fx.particles) {
            ctx.globalAlpha = Math.max(0, Math.min(1, (p.life / p.max) * 1.6));
            ctx.fillStyle = p.color;
            if (p.round) {
              circlePath(ctx, p.x, p.y, p.size / 2);
              ctx.fill();
            } else {
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rot);
              ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
              ctx.restore();
            }
          }
          ctx.globalAlpha = 1;

          // 데미지 숫자
          for (const f of fx.floaters) {
            const age = f.max - f.life;
            const sc = age < 0.12 ? 0.6 + easeBack(age / 0.12) * 0.4 : 1;
            ctx.globalAlpha = Math.min(1, f.life / 0.35);
            ctx.save();
            ctx.translate(f.x, f.y);
            ctx.scale(sc, sc);
            txt(ctx, f.text, 0, 0, f.size, f.color, 'center', INK, 'title', Math.max(4, f.size / 4.5));
            ctx.restore();
          }
          ctx.globalAlpha = 1;

          if (frozen) {
            ctx.fillStyle = 'rgba(150,210,255,0.12)';
            ctx.fillRect(0, 0, MW, MH);
          }
          ctx.restore();
          c.style.transform = s.tr?.flip && playing ? 'rotate(180deg)' : '';
          if (s.tr?.dark && playing) {
            // 불 끄기: 사람, 선생님, 탄 둘레만 밝다
            if (!night) {
              night = document.createElement('canvas');
              night.width = W;
              night.height = H;
            }
            const q = night.getContext('2d');
            if (q) {
              q.globalCompositeOperation = 'source-over';
              q.clearRect(0, 0, W, H);
              q.fillStyle = 'rgba(16,12,32,0.95)';
              q.fillRect(0, 0, W, H);
              q.globalCompositeOperation = 'destination-out';
              const hole = (wx: number, wy: number, r: number) => {
                const [x, y] = [(wx - cam.x) * cam.z + W / 2, (wy - cam.y) * cam.z + H / 2];
                if (x < -r || y < -r || x > W + r || y > H + r) return;
                const g = q.createRadialGradient(x, y, r * 0.25, x, y, r);
                g.addColorStop(0, 'rgba(0,0,0,1)');
                g.addColorStop(1, 'rgba(0,0,0,0)');
                q.fillStyle = g;
                q.fillRect(x - r, y - r, r * 2, r * 2);
              };
              for (const p of s.players) if (p.state === 'alive') hole(posOf(p).x, posOf(p).y, 170);
              hole(rboss.x, rboss.y, 90);
              for (const b of s.bullets.slice(0, 120)) hole(b[0] + b[3] * eb, b[1] + b[4] * eb, 24);
              ctx.drawImage(night, 0, 0);
            }
          }
          // ================= 월드 끝 (여기부터 화면 좌표) =================
          if (playing) drawPointers(ctx, s, posOf, t);
          drawQuestion(ctx, s);
          if (s.show) drawShowPanel(ctx, s.show, s.players, socket.id || '', t);

          // ================= 화면 전체 효과 =================
          if (fx.flash > 0) {
            ctx.fillStyle = `rgba(${fx.flashColor},${fx.flash * 0.4})`;
            ctx.fillRect(0, 0, W, H);
          }
          const lowPulse = myS && myS.state === 'alive' && myS.hp <= 3 && playing ? 0.1 + 0.05 * Math.sin(nowMs / 150) : 0;
          const vig = Math.max(fx.hurt * 0.32, lowPulse);
          if (vig > 0) {
            const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
            g.addColorStop(0, 'rgba(232,71,95,0)');
            g.addColorStop(1, `rgba(232,71,95,${vig})`);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
          }

          // 궁극기 컷인
          for (const b of fx.banners) {
            const age = BANNER_LIFE - b.life;
            const ease = 1 - Math.pow(1 - clampN(age / 0.22, 0, 1), 3);
            const out = clampN(b.life / 0.3, 0, 1);
            const y = H * 0.52;
            const off = (1 - ease) * -W + (1 - out) * W * 0.3;
            ctx.globalAlpha = out;
            ctx.save();
            ctx.translate(off, 0);
            ctx.beginPath();
            ctx.moveTo(-20, y - 36);
            ctx.lineTo(W + 20, y - 52);
            ctx.lineTo(W + 20, y + 30);
            ctx.lineTo(-20, y + 46);
            ctx.closePath();
            ctx.fillStyle = INK;
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-20, y - 30);
            ctx.lineTo(W + 20, y - 46);
            ctx.lineTo(W + 20, y + 24);
            ctx.lineTo(-20, y + 40);
            ctx.closePath();
            ctx.fillStyle = b.color;
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            for (let i = 0; i < 12; i++) ctx.fillRect(((i * 97 + age * 900) % (W + 100)) - 50, y - 26 + (i % 5) * 12, 60, 3);
            drawArt(ctx, playerArt(b.job, b.color, 0), W / 2 - 200 + (1 - ease) * 60, y - 2, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: 2, rot: -0.25 });
            txt(ctx, b.title, W / 2 + 40, y + 10, 42, '#ffffff', 'center', INK, 'title', 8);
            txt(ctx, b.sub, W / 2 + 40, y + 34, 15, '#ffffff', 'center', INK, 'title', 4);
            ctx.restore();
            ctx.globalAlpha = 1;
          }

          // 큰 글씨 (페이즈 / 기믹)
          for (const b of fx.big) {
            const age = b.max - b.life;
            const sc = age < 0.25 ? 0.3 + 0.7 * easeBack(age / 0.25) : 1 + (age - 0.25) * 0.03;
            // 처음엔 또렷하게, 조금 지나면 반투명해져서 화면을 가리지 않음
            ctx.globalAlpha = clampN(b.life / 0.35, 0, 1) * (age < 0.7 ? 1 : 0.55);
            ctx.save();
            ctx.translate(W / 2, H * 0.3);
            ctx.rotate(-0.04);
            ctx.scale(sc, sc);
            txt(ctx, b.text, 0, 0, 54, b.color, 'center', INK, 'title', 11);
            txt(ctx, b.text, 0, -2, 54, b.color, 'center', '#ffffff', 'title', 3.5);
            if (b.sub) txt(ctx, b.sub, 0, 30, 17, INK, 'center', '#ffffff', 'title', 5);
            ctx.restore();
            ctx.globalAlpha = 1;
          }

          // ================= HUD =================
          if (intro) drawIntroCard(ctx, it);
          else if (s.status !== 'waiting') {
            // 등급 도장 + 점수
            const rc = RANK_COLORS[s.rank] || INK;
            if (s.rank !== rankShown) {
              rankShown = s.rank;
              rankPop = 1;
            }
            card(ctx, 8, 8, 170, 56, '#fffdf7', 12);
            ctx.save();
            ctx.translate(38, 36);
            ctx.rotate(-0.18);
            const sc = 1 + rankPop * 0.5;
            ctx.scale(sc, sc);
            circlePath(ctx, 0, 0, 21);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = rc;
            ctx.stroke();
            circlePath(ctx, 0, 0, 16.5);
            ctx.lineWidth = 1.5;
            ctx.stroke();
            txt(ctx, s.rank, 0, 9, 26, rc, 'center');
            ctx.restore();
            txt(ctx, 'SCORE', 68, 28, 12, 'rgba(43,34,51,0.55)', 'left');
            txt(ctx, s.score.toLocaleString(), 68, 52, 23, INK, 'left');

            // 선생님 체력
            const b = s.boss;
            const tc = teacherRef.current;
            const bx = (rboss.x - cam.x) * cam.z + W / 2;
            const by = (rboss.y - cam.y) * cam.z + H / 2;
            const under = !!b && playing && Math.abs(bx - W / 2) < 208 + BOSS_HIT_R * cam.z && by - BOSS_HIT_R * cam.z < 66 && by > -40;
            hudA += ((under ? 0.38 : 1) - hudA) * (1 - Math.exp(-dt * 9));
            ctx.save();
            ctx.globalAlpha = hudA;
            ctx.translate((W - 800) / 2, 0);
            if (b && tc) {
              card(ctx, 192, 8, 416, 58, '#fffdf7', 12);
              ctx.save();
              circlePath(ctx, 220, 37, 20);
              ctx.fillStyle = tc.color;
              ctx.globalAlpha = 0.25 * hudA;
              ctx.fill();
              ctx.globalAlpha = hudA;
              ctx.clip();
              drawArt(ctx, bossArt(tc.id, tc.color, b.stun > 0 ? 3 : Math.min(2, b.phase)), 220, 37, BOSS_BOX.cx, BOSS_BOX.cy, { scale: 0.42 });
              ctx.restore();
              circlePath(ctx, 220, 37, 20);
              ctx.lineWidth = 2.5;
              ctx.strokeStyle = INK;
              ctx.stroke();
              txt(ctx, tc.name, 248, 30, 17, INK, 'left');
              const phName = tc.phases[b.phase] || '';
              const pc = PHASE_COLORS[Math.min(2, b.phase)];
              // 페이즈 동그라미
              for (let i = 0; i < (teacherRef.current?.dummy ? 0 : b.phases); i++) {
                circlePath(ctx, 590 - (b.phases - 1 - i) * 16, 24, 6);
                ctx.fillStyle = i <= b.phase ? PHASE_COLORS[Math.min(2, i)] : '#ffffff';
                ctx.fill();
                ctx.lineWidth = 2;
                ctx.strokeStyle = INK;
                ctx.stroke();
              }
              const pct = Math.max(0, Math.ceil((b.hp / b.maxHp) * 100));
              txt(ctx, teacherRef.current?.dummy ? b.endless || b.hp >= Script.INF ? '체력 ∞' : `체력 ${Math.ceil(b.hp).toLocaleString()}` : b.left != null ? (b.proof ? '증거를 주워!' : `${phName} · ${b.left}초`) : `${phName} · ${pct}%`, 590 - b.phases * 16, 30, 13, pc, 'right');
              const gv = ghostOf('boss', b.hp, b.maxHp, dt);
              const barCol = b.shield ? '#9cc3ff' : frozen ? '#8fd3ff' : b.stun > 0 ? '#ffd84d' : RED;
              gauge(ctx, 248, 38, 346, 16, b.hp / b.maxHp, gv / b.maxHp, barCol);
              // 한 페이즈가 통째로 날아간 자리: 하얗게 번쩍였다가 떨어진다
              const ck = (performance.now() - crackAt) / 900;
              if (ck < 1) {
                const cx = 248 + 346 * Math.max(0, b.hp / b.maxHp);
                ctx.save();
                ctx.globalAlpha = (1 - ck) * hudA;
                ctx.translate(0, ck * ck * 46);
                ctx.fillStyle = ck < 0.2 ? '#ffffff' : '#ffd84d';
                ctx.beginPath();
                ctx.roundRect(cx, 38, 346 / 3, 16, 4);
                ctx.fill();
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = INK;
                ctx.stroke();
                txt(ctx, '-1/3', cx + 346 / 6, 84, 30 - ck * 8, RED, 'center', '#ffffff', 'title', 6);
                ctx.restore();
              }
              for (const th of teacherRef.current?.dummy ? [] : b.th || []) {
                const tx = 248 + 346 * th;
                ctx.beginPath();
                ctx.moveTo(tx, 36);
                ctx.lineTo(tx, 56);
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = INK;
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(tx - 5, 33);
                ctx.lineTo(tx + 5, 33);
                ctx.lineTo(tx, 39);
                ctx.closePath();
                ctx.fillStyle = INK;
                ctx.fill();
              }
              if (s.show) txt(ctx, '무적! 특별 능력을 이겨내면 기절', 421, 51, 12, INK, 'center', '#fff', 'title', 3);
              else if (b.shield) txt(ctx, s.seal?.r ? '무적: 한 원에 모여서 풀어!' : '방패 — 발판을 밟아 깨뜨려!', 421, 51, 12, '#1d5fb8', 'center', '#fff', 'title', 3);
              else if (b.stun > 0) txt(ctx, `기절! 추가 피해 ${b.stun.toFixed(1)}`, 421, 51, 12, INK, 'center', '#fff', 'title', 3);
            }

            ctx.restore();

            // 난이도 + 시간
            ctx.save();
            ctx.translate(W - 800, 0);
            const d = diffRef.current;
            if (d) {
              const dc = DIFF_COLOR[d.id] || INK;
              card(ctx, 622, 8, 170, 34, '#fffdf7', 10);
              ctx.beginPath();
              ctx.roundRect(630, 15, 74, 20, 10);
              ctx.fillStyle = dc;
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = INK;
              ctx.stroke();
              txt(ctx, s.pvp ? '남은 시간' : d.name, 667, 30, 13, '#ffffff', 'center', INK, 'title', 3);
              txt(ctx, mmss(s.pvp ? s.pvp.left : s.time), 782, 32, 17, INK, 'right');
            }

            // 봉인 진행
            if (s.seal) {
              const on = s.seal.pads.filter((p) => p[2]).length;
              // 선생님이 위쪽 가운데에 서 있으므로 오른쪽에 표시
              card(ctx, 622, 50, 170, 62, '#eef5ff', 12);
              txt(ctx, '봉인 해제', 632, 72, 16, '#1d5fb8', 'left');
              txt(ctx, `${s.seal.left.toFixed(0)}초`, 782, 72, 16, s.seal.left < 6 ? RED : INK, 'right');
              gauge(ctx, 632, 79, 150, 11, s.seal.prog, s.seal.prog, '#4c9bff');
              txt(ctx, s.seal.r ? `한곳에 모이기 ${s.seal.cnt}/${s.seal.need}` : `발판 ${on}/${s.seal.pads.length} 동시에 밟기`, 632, 104, 12, INK, 'left');
            } else if (frozen) {
              card(ctx, 622, 50, 170, 32, '#eaf7ff', 12);
              txt(ctx, `시간 정지 ${(s.freeze / 1000).toFixed(1)}`, 707, 72, 15, '#1d7fb8', 'center');
            }

            drawDamage(ctx, s, 50 + (s.seal ? 70 : frozen ? 40 : 0));
            ctx.restore();
            if (playing) drawMinimap(ctx, s, posOf);
            {
              const me = s.players.find((p) => p.id === socket.id);
            }

            // 파티원
            s.players.forEach((p, i) => {
              const y = 74 + i * 46;
              const isMe = p.id === socket.id;
              ctx.globalAlpha = p.state === 'out' ? 0.45 : 1;
              card(ctx, 8, y, 170, 40, isMe ? '#fff7d6' : '#fffdf7', 10, 2);
              ctx.save();
              ctx.beginPath();
              ctx.roundRect(8, y, 40, 40, 10);
              ctx.clip();
              drawArt(ctx, playerArt(p.job, p.color, 0, true), 28, y + 21, PLAYER_BOX.cx, PLAYER_BOX.cy, { scale: 0.72 });
              ctx.restore();
              if (p.dev) devTag(ctx, 84, y + 15, 11, t);
              else txt(ctx, p.name, 50, y + 16, 13, isMe ? RED : INK, 'left');
              if (p.state === 'out') txt(ctx, '탈락', 170, y + 16, 12, INK, 'right');
              else for (let h = 0; h < p.lives; h++) heart(ctx, 166 - h * 12, y + 11, 4.5, '#ff6b81');
              const gv = ghostOf('p:' + p.id, p.hp, p.maxHp, dt);
              gauge(ctx, 50, y + 21, 118, 8, p.state === 'alive' ? p.hp / p.maxHp : 0, gv / p.maxHp, p.hp <= 3 ? RED : '#3dbf6e');
              const uf = clampN(p.ult / (p.ultMax || 200), 0, 1);
              ctx.fillStyle = '#e8e0d0';
              ctx.fillRect(50, y + 32, 118, 3);
              ctx.fillStyle = uf >= 1 ? '#ffb800' : '#ffd84d';
              ctx.fillRect(50, y + 32, 118 * uf, 3);
              if (p.state === 'down') txt(ctx, '쓰러짐', 109, y + 30, 12, RED, 'center', '#fff', 'title', 4);
              if (p.state === 'respawning') txt(ctx, `${Math.ceil(p.respawn / 1000)}초 뒤 복귀`, 109, y + 30, 12, INK, 'center', '#fff', 'title', 4);
              ctx.globalAlpha = 1;
            });

            // 보스 스킬바 (1~6)
            if (iAmBoss && s.pvp) {
              const v = s.pvp;
              const near = (rboss.y - cam.y) * cam.z + H / 2 > H - 150 && Math.abs((rboss.x - cam.x) * cam.z) < 280;
              ctx.globalAlpha = near ? 0.35 : 1;
              const S = 56;
              const gap = 20;
              const wide = 22; // 별 등급이 바뀌는 곳은 더 벌린다
              let x = W / 2 - 48 - (S * 6 + gap * 5 + wide * 2) / 2; // 오른쪽 미니맵을 피해 왼쪽으로
              const ph = s.boss?.phase ?? 0;
              v.picks.forEach((id, i) => {
                const star = SLOT_STAR[i];
                if (i && star !== SLOT_STAR[i - 1]) x += wide;
                const k = skillsRef.current.find((q) => q.id === id);
                if (k) {
                  const lock = ph + 1 < star;
                  const left = Math.max(0, (v.cds[i] || 0) * 1000 - (performance.now() - stateAt));
                  if (star !== SLOT_STAR[i - 1]) {
                    const n = SLOT_STAR.filter((q) => q === star).length;
                    const w = n * S + (n - 1) * gap;
                    ctx.beginPath();
                    ctx.roundRect(x - 11, H - 108, w + 22, 104, 14);
                    ctx.fillStyle = 'rgba(255,253,247,0.88)';
                    ctx.fill();
                    ctx.lineWidth = 2.5;
                    ctx.strokeStyle = lock ? '#b9ad9a' : STAR_COLOR[star];
                    ctx.stroke();
                    txt(ctx, '★'.repeat(star), x + w / 2, H - 91, 13, lock ? '#b9ad9a' : STAR_COLOR[star], 'center', '#fff', 'title', 3);
                  }
                  drawSlot(ctx, x, H - 80, S, String(i + 1), k.icon, k.name, lock ? 1 : left, lock ? 0 : k.cd * 1000, STAR_COLOR[star]);
                  if (aimSlot === i) {
                    ctx.beginPath();
                    ctx.roundRect(x - 5, H - 85, S + 10, S + 10, 14);
                    ctx.lineWidth = 4;
                    ctx.strokeStyle = RED;
                    ctx.stroke();
                  }
                  if (lock) txt(ctx, `${star}페이즈`, x + S / 2, H - 80 + S / 2 + 5, 13, '#fff', 'center', INK, 'title', 4);
                }
                x += S + gap;
              });
              if (v.code) {
                const off = v.bug?.[0] || 0;
                drawSlot(ctx, x + 6, H - 80, S, 'R', 'build', off ? '버그!' : v.jobs ? `${v.jobs}개 실행 중` : '코드 창', off * 1000, 8000, '#ffb800', !off && (!!v.jobs || codeRef.current));
              }
              if (v.pw && v.kind) {
                const off = (v.bug?.[0] || 0) * 1000;
                const kk = v.kind === 'kk';
                ([['Q', kk ? 'crown' : 'necro:q', kk ? `데미지 x${v.pw[3]}` : v.pw[2] ? `강화 ${v.pw[2].toFixed(1)}` : '해골 강화', v.pw[0], kk ? 2500 : 18000], ['E', kk ? 'dash' : 'necro:e', kk ? `속도 x${v.pw[4]}` : '대왕 해골', v.pw[1], kk ? 2500 : 9000]] as const).forEach(([key, icon, label, cd, max], i) => {
                  const job = jobsRef.current.find((q) => q.id === v.kind);
                  drawSlot(ctx, x + 4 + i * (S + 14), H - 80, S, key, job ? slotIcon(job.id, i ? job.e : job.q) : icon, off ? '막힘!' : label, off || cd * 1000, off ? 8000 : max, KINDS[v.kind!].color, !i && v.pw![2] > 0);
                });
              }
              ctx.globalAlpha = 1;
            }
            // PVP 특수 보스를 막는 기술 (도전자 팀이 같이 쓴다)
            if (s.pvp?.bug && playing) {
              const [on, wait] = s.pvp.bug;
              if (on && on < 6) txt(ctx, `${KINDS[s.pvp.kind || 'builder'].skill} 중! ${on.toFixed(1)}초${iAmBoss ? '' : ' · 피해 3배'}`, W / 2 - 60, 112, 22, '#ff5d5d', 'center', '#fff', 'title', 6);
              if (!iAmBoss && myS && myS.state === 'alive') {
                const B = 62;
                const bx = W - 96;
                const by = H - 226; // 미니맵 위
                if (!on && wait <= 0) spiky(ctx, bx + B / 2, by + B / 2, B * 0.78 * (1 + Math.sin(performance.now() / 140) * 0.05), 14, '#d59bff', performance.now() / 1000, 2.5);
                drawSlot(ctx, bx, by, B, 'F', 'skull', on ? '지금 때려!' : KINDS[s.pvp.kind || 'builder'].skill, on ? 0 : wait * 1000, 28000, '#a45bff', on > 0);
              }
              if (myS?.ctl) txt(ctx, '보스가 내 움직임을 바꿨어요!', W / 2, H / 2 - 110, 20, '#3dbf6e', 'center', '#fff', 'title', 6);
            }

            if (myS?.drv) txt(ctx, `${myS.drv[2]} 조종 중 · SPACE 돌진 · Q 끝내기`, W / 2, H - 150, 22, '#4dff9a', 'center', INK, 'title', 7);
            else if (myS?.ctl === 'stop' && !s.pvp && !(s.still && myS.bd)) txt(ctx, '얼어붙었다!', W / 2, H / 2 - 110, 24, '#7fd8ff', 'center', INK, 'title', 7);
            else if (myS?.ctl === 'drive') txt(ctx, '빌더가 나를 조종하는 중!', W / 2, H / 2 - 110, 22, '#4dff9a', 'center', INK, 'title', 7);

            // 내 스킬바 (관전 중에는 관전 안내가 그 자리에 나온다)
            if (myS && myS.state !== 'out' && myS.state !== 'down' && playing && myJob && !(spectating && target)) {
              const near = myS.state === 'alive' && (local.y - cam.y) * cam.z + H / 2 > H - 110 && Math.abs((local.x - cam.x) * cam.z) < 210;
              ctx.globalAlpha = near ? 0.28 : 1;
              const S = 50;
              const R = 60;
              const gap = 14;
              const total = S * 4 + R + gap * 4;
              let x = W / 2 - total / 2;
              const yS = H - 84;
              const rollText = (i: number) => (myS.roll ? rollView(shownRoll(myS.id, myS.roll), i, !!s.pvp) : '');
              drawSlot(ctx, x, yS + (R - S), S, '자동', BASIC_ICON[myJob.id] || 'star', myS.rapid > 0 ? `밤샘 ${(myS.rapid / 1000).toFixed(1)}` : myS.pets ? `${myS.bd ? '로봇' : '해골'} ${myS.bd ? numText(myS.pets) : myS.pets.toLocaleString()}${!myJob.build && Roll.horde(myS.pets) > 1 ? ` x${Roll.horde(myS.pets)}` : ''}` : myJob.basic.name, 0, 0, myJob.color, myS.rapid > 0);
              x += S + gap;
              drawSlot(ctx, x, yS + (R - S), S, 'Q', slotIcon(myJob.id, myJob.q), rollText(0) || myJob.q.name, (myS.pets || 0) >= (myJob.q.always || Infinity) ? 0 : Math.max(myS.cdQ, skillReadyAt.q - nowMs), cdOf(myS, myJob.q), myJob.color);
              x += S + gap;
              drawSlot(ctx, x, yS + (R - S), S, 'E', slotIcon(myJob.id, myJob.e), rollText(1) || myJob.e.name, autoOn(myS, myJob.e) ? 0 : Math.max(myS.cdE, skillReadyAt.e - nowMs), cdOf(myS, myJob.e), myJob.color);
              // 네크로맨서: 쿨타임이 0.1초 밑이면 자동 소환 중
              ([[myJob.e, x - (S + gap) * 2, '0.1초!'], [myJob.q, x - S - gap, ''], [myJob.e, x, '자동 소환!']] as const).forEach(([spec, sx, label]) => {
                const emp = spec.type === 'empower' && !!myS.emp;
                const always = emp && (myS.pets || 0) >= (spec.always || Infinity);
                if (!emp && !autoOn(myS, spec)) return;
                const c = emp ? '#ff7a3d' : '#b98cff';
                const cy = yS + (R - S);
                ctx.save();
                ctx.lineWidth = 4;
                ctx.setLineDash([9, 7]);
                ctx.lineDashOffset = -t * 45;
                ctx.strokeStyle = c;
                ctx.beginPath();
                ctx.roundRect(sx - 4, cy - 4, S + 8, S + 8, 13);
                ctx.stroke();
                ctx.restore();
                txt(ctx, emp ? (always ? '상시 10배!' : `10배 ${((myS.emp || 0) / 1000).toFixed(1)}`) : label, sx + S / 2, cy - 16 - Math.abs(Math.sin(t * 5)) * 3, 14, c, 'center', INK, 'title', 4);
              });
              x += S + gap;
              if (myS.bd) {
                // 빌더: 궁극기 대신 언제나 열 수 있는 코드 창
                drawSlot(ctx, x, yS, R, 'R', 'build', s.pvp ? 'PVP 잠김' : myS.jobs ? `${myS.jobs}개 실행 중` : '코드 창', s.pvp ? 1 : 0, 0, '#ffb800', !!myS.jobs || codeRef.current);
                if (!s.pvp) txt(ctx, '언제나!', x + R / 2, yS - 14, 14, '#e09a00', 'center', INK, 'title', 4);
                x += R + gap;
              } else {
              const uf = myS.roll && myS.roll[1] >= Roll.MAX ? 1 : clampN(myS.ult / (myS.ultMax || 200), 0, 1);
              const ready = uf >= 1 && myS.beam <= 0 && myS.whirl <= 0;
              if (ready) {
                const pulse = 1 + Math.sin(nowMs / 140) * 0.05;
                ctx.save();
                ctx.translate(x + R / 2, yS + R / 2);
                ctx.scale(pulse, pulse);
                spiky(ctx, 0, 0, R * 0.78, 14, '#ffd84d', t, 2.5);
                ctx.restore();
              }
              const freeR = !!myS.roll && myS.roll[1] >= Roll.MAX;
              drawSlot(ctx, x, yS, R, 'R', myJob.ult.type, myJob.ult.name, ready ? 0 : 1, 0, '#ffb800', myS.beam > 0 || myS.whirl > 0);
              if (!ready) {
                ctx.fillStyle = 'rgba(255,253,247,0.6)';
                ctx.beginPath();
                ctx.roundRect(x, yS, R, R, 12);
                ctx.fill();
                timerArc(ctx, x + R / 2, yS + R / 2, R / 2 - 8, uf, '#ffd84d');
                txt(ctx, myS.cdR ? String(Math.ceil(myS.cdR / 1000)) : `${Math.floor(uf * 100)}%`, x + R / 2, yS + R / 2 + 7, 17, INK, 'center', '#fff', 'title', 4);
              } else txt(ctx, freeR ? '무제한!' : 'READY!', x + R / 2, yS - 14, 14, '#e09a00', 'center', INK, 'title', 4);
              x += R + gap;
              }
              (myS.binds || []).forEach(([key, label, left, max], i) => drawHomeSlot(ctx, W - 218 + (i % 4) * 54, H - 184 - Math.floor(i / 4) * 68, key, 'build', label, left, max));
              const dk = myDash();
              drawSlot(ctx, x, yS + (R - S), S, 'SPACE', 'dash', '대시', dk.free ? 0 : Math.max(0, dashWait(nowMs) - (dk.max - 1) * dk.cd), dk.cd, '#4c9bff');
              if (dk.free || dk.max > 4) txt(ctx, dk.free ? '무제한!' : `${Math.max(0, dk.max - Math.ceil(dashWait(nowMs) / dk.cd))} / ${dk.max}`, x + S / 2, yS + (R - S) - 14, 14, '#4c9bff', 'center', INK, 'title', 4);
              else dashPips(ctx, x + S / 2, yS + (R - S) - 22, dashWait(nowMs) / dk.cd, dk.max);
              ctx.globalAlpha = 1;
            }

            // 내 상태 안내
            if (myS && playing) {
              if (myS.state === 'respawning' && !target) {
                card(ctx, W / 2 - 150, H / 2 - 36, 300, 72, '#fffdf7', 16);
                txt(ctx, `${Math.ceil(myS.respawn / 1000)}초 뒤 다시 등장`, W / 2, H / 2 + 10, 28, INK);
              } else if (myS.state === 'down') {
                card(ctx, W / 2 - 200, H - 100, 400, 60, '#fff0f2', 14);
                txt(ctx, '쓰러졌다!', W / 2, H - 73, 22, RED);
                txt(ctx, '동료가 옆에 1.5초 서 있으면 목숨 1개를 쓰고 일어나', W / 2, H - 52, 14, INK);
              }
            }
            if (spectating) {
              const back = myS?.state === 'respawning' ? `${Math.ceil(myS.respawn / 1000)}초 뒤 등장 · ` : '';
              if (target) card(ctx, W / 2 - 225, H - 56, 450, 40, '#fffdf7', 20);
              if (target) txt(ctx, `${back}관전 중: ${target.name}  (클릭 / ← → 로 바꾸기)`, W / 2, H - 30, 15, INK);
            }
          }

          // 조준점
          const aiming = iAmBoss || (!!myS && myS.state === 'alive' && playing);
          if (aiming && mouse.inside) {
            const col = iAmBoss ? RED : myJob?.color || '#4cc9f0';
            ctx.lineCap = 'round';
            for (const [lw, cc] of [
              [5, INK],
              [2.5, col],
            ] as const) {
              ctx.lineWidth = lw;
              ctx.strokeStyle = cc;
              ctx.beginPath();
              ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2);
              ctx.moveTo(mouse.x - 17, mouse.y);
              ctx.lineTo(mouse.x - 13, mouse.y);
              ctx.moveTo(mouse.x + 13, mouse.y);
              ctx.lineTo(mouse.x + 17, mouse.y);
              ctx.moveTo(mouse.x, mouse.y - 17);
              ctx.lineTo(mouse.x, mouse.y - 13);
              ctx.moveTo(mouse.x, mouse.y + 13);
              ctx.lineTo(mouse.x, mouse.y + 17);
              ctx.stroke();
            }
            ctx.lineCap = 'butt';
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
      clearInterval(mouseTimer);
      window.removeEventListener('mouseup', mu);
      clearInterval(pingTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', mm);
      canvas?.removeEventListener('mousedown', md);
      canvas?.removeEventListener('contextmenu', onMenu);
      canvas?.removeEventListener('mouseenter', mEnter);
      canvas?.removeEventListener('mouseleave', mLeave);
      socket.emit('leaveParty'); // 뒤로 가기 등으로 나감 (새로고침은 여기를 안 거친다)
      socket.disconnect();
    };
  }, [PartyId, goHome]);

  const isHost = myId !== '' && myId === hostId;
  const isBoss = isPvp && !!pvp && pvp.bossId === myId;
  const startNote = !isPvp ? '' : !pvp?.bossId ? '보스를 할 사람이 필요해' : players.length < 2 ? '도전자가 1명 이상 필요해' : pvp.picks.some((q) => !q) ? `보스가 스킬을 고르는 중 (${pvp.picks.filter(Boolean).length}/6)` : '';
  const setBoss = (o: { look?: string; picks?: string[]; kind?: Kind }) => socketRef.current?.emit('pvpSet', o);
  const togglePick = (id: string) => {
    if (!pvp) return;
    const star = skillsRef.current.find((k) => k.id === id)?.star;
    const next = pvp.picks.slice();
    const at = next.indexOf(id);
    if (at >= 0) next[at] = '';
    else {
      // 같은 별 등급의 빈 칸에 넣고, 빈 칸이 없으면 그 등급의 마지막 칸과 바꾼다
      const free = SLOT_STAR.findIndex((q, i) => q === star && !next[i]);
      next[free >= 0 ? free : SLOT_STAR.lastIndexOf(star ?? 1)] = id;
    }
    setBoss({ picks: next });
  };
  const jobOf = (id: string) => jobs.find((j) => j.id === id);
  const maxDealt = Math.max(1, ...(result?.players.map((p) => p.dealt) ?? [1]));
  const maxP = config?.MAX_PLAYERS ?? 6;
  const dc = diff ? DIFF_COLOR[diff.id] || '#2b2233' : '#2b2233';
  const needMore = diff ? Math.max(0, diff.minPlayers - players.length) : 0;

  const start = () => {
    setStartErr('');
    socketRef.current?.emit('startParty', (res?: { error?: string }) => {
      if (res?.error) setStartErr(res.error);
    });
  };

  return (
    <main className={`battle${status === 'playing' ? ' playing' : ''}`}>
      <header className="battle-top">
        <div className="ttl">
          {!isPvp && teacher && <BossSprite id={teacher.id} color={teacher.color} scale={0.38} />}
          <span>{isPvp ? 'PVP서버' : teacher ? teacher.name : '…'}</span>
          {diff && !isPvp && (
            <span className="tag" style={cssVar(dc)}>
              {diff.name}
            </span>
          )}
        </div>
        <div className="row">
          <SoundControl />
          <button
            className="btn"
            onClick={() => {
              navigator.clipboard.writeText(location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? '복사됨!' : '초대 링크 복사'}
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              socketRef.current?.emit('leaveParty');
              goHome();
            }}
          >
            나가기
          </button>
        </div>
      </header>

      <div className="stage">
        <canvas ref={canvasRef} width={W} height={H} />
        {codeOpen && status === 'playing' && socketRef.current && <CodePane socket={socketRef.current} outRef={codeOut} jobs={codeJobs} game={gameNo.current} boss={isBoss} onClose={() => setCodeOpen(false)} />}

        {status !== 'playing' && (
          <div className="overlay">
            {status === 'waiting' && isPvp && (
              <div className="ov-card card tape pvp-card">
                <h2>PVP서버</h2>
                <div className="ov-sub">한 명이 보스, 나머지는 한 팀. 보스를 잡으면 도전자 승리, 전멸하거나 8분이 지나면 보스 승리!</div>
                <div className={`pvp-vs${isBoss ? ' compact' : ''}`}>
                  <div className={`pvp-boss${pvp?.bossId ? '' : ' none'}`} style={cssVar(teacher?.color || '#e8475f')}>
                    <b>보스</b>
                    {pvp?.bossId && teacher ? <BossSprite id={teacher.id} color={teacher.color} scale={0.62} /> : <span className="q">?</span>}
                    <span className="nm">{pvp?.bossName || '아직 없음'}</span>
                    {isBoss ? (
                      <button className="btn" onClick={() => socketRef.current?.emit('pvpBoss', false)}>
                        보스 그만하기
                      </button>
                    ) : (
                      !pvp?.bossId && (
                        <button className="btn btn-pink" onClick={() => socketRef.current?.emit('pvpBoss', true)}>
                          내가 보스 하기
                        </button>
                      )
                    )}
                  </div>
                  <div className="slots pvp-team">
                    {Array.from({ length: 6 }, (_, i) => {
                      const p = players.filter((q) => q.id !== pvp?.bossId)[i];
                      if (!p)
                        return (
                          <div key={'e' + i} className="slot empty-slot">
                            도전자 자리
                          </div>
                        );
                      return (
                        <div key={p.id} className="slot" style={cssVar(p.color)}>
                          <PlayerSprite job={p.job} color={p.color} scale={0.7} />
                          <span>
                            <span className={p.dev ? 'dev-tag' : ''} style={{ color: p.id === myId && !p.dev ? '#e8475f' : undefined }}>{p.name}</span>
                            <small>{jobOf(p.job)?.name}</small>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {pvp?.kind && (
                  <div className="pvp-code">
                    <b>{KINDS[pvp.kind].name} 보스</b> {isBoss ? `${KINDS[pvp.kind].boss} 평소에는 단단하지만, 도전자가 F 로 ${KINDS[pvp.kind].skill} 기술을 쓰면 8초 동안 막히고 3배로 아파요.` : `${KINDS[pvp.kind].foe} F 로 ${KINDS[pvp.kind].skill} 기술을 쓰면 8초 동안 막히고 3배로 아파요. 그때 때려요.`}
                  </div>
                )}
                {isBoss && pvp && (
                  <>
                    <div className="pvp-looks">
                      {teachersRef.current.filter((q) => !q.hidden && !q.dummy && !q.survive).map((q) => (
                        <button key={q.id} className={`pvp-look${pvp.look === q.id && !pvp.kind ? ' on' : ''}`} style={cssVar(q.color)} onClick={() => setBoss({ look: q.id })}>
                          {q.subject}
                        </button>
                      ))}
                      {pvp.canKind && (
                        <button className={`pvp-look code${pvp.kind ? ' on' : ''}`} style={cssVar(KINDS[pvp.canKind].color)} onClick={() => setBoss({ kind: pvp.canKind })}>
                          ★ {KINDS[pvp.canKind].name}
                        </button>
                      )}
                    </div>
                    <div className="pvp-slots">
                      {[1, 2, 3].map((star) => (
                        <div key={star} className="grp" style={cssVar(STAR_COLOR[star])}>
                          <h4>
                            {'★'.repeat(star)} <small>{star}페이즈부터</small>
                          </h4>
                          <div>
                            {pvp.picks.map((id, i) => {
                              if (SLOT_STAR[i] !== star) return null;
                              const k = skillsRef.current.find((q) => q.id === id);
                              return (
                                <button key={i} className={k ? 'on' : ''} title={k ? '누르면 빼기' : ''} onClick={() => k && togglePick(k.id)}>
                                  <i>{i + 1}</i>
                                  {k ? <Icon name={k.icon} scale={1.1} /> : <span className="plus">+</span>}
                                  <b>{k ? k.name : '빈 칸'}</b>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="pvp-skills">
                      {[1, 2, 3].map((star) => (
                        <Fragment key={star}>
                          <h4 style={cssVar(STAR_COLOR[star])}>
                            {'★'.repeat(star)} {star}성 스킬 <small>{['', '3개', '2개', '1개 (보스 무적)'][star]}</small>
                          </h4>
                          {skillsRef.current
                            .filter((k) => k.star === star)
                            .map((k) => {
                              const at = pvp.picks.indexOf(k.id);
                              return (
                                <button key={k.id} className={`pvp-skill${at >= 0 ? ' on' : ''}`} onClick={() => togglePick(k.id)}>
                                  {at >= 0 && <i>{at + 1}</i>}
                                  <b>{k.name}</b>
                                  <small>{k.desc}</small>
                                  <em>{k.cd}초</em>
                                </button>
                              );
                            })}
                        </Fragment>
                      ))}
                    </div>
                  </>
                )}
                <div className="controls">
                  {isBoss ? (
                    <>
                      <span className="key sm">WASD</span> 이동 <span className="key sm">마우스</span> 노릴 곳 <span className="key sm">1</span>~<span className="key sm">6</span> 스킬 (찍는 스킬은 번호 → 클릭)
                    </>
                  ) : (
                    <>
                      <span className="key sm">WASD</span> 이동 <span className="key sm">마우스</span> 조준 <span className="key sm">SPACE</span> 대시 <span className="key sm">Q</span>
                      <span className="key sm">E</span> 스킬 <span className="key sm">R</span> 궁극기
                    </>
                  )}
                </div>
                <div className="pvp-go">
                  {isHost ? (
                    <button className="btn btn-pink btn-lg" disabled={!!startNote} onClick={start}>
                      {startNote || '전투 시작 →'}
                    </button>
                  ) : (
                    <div className="muted">{startNote || '방장이 시작하길 기다리는 중…'}</div>
                  )}
                  {startErr && <div className="err">{startErr}</div>}
                </div>
              </div>
            )}

            {status === 'waiting' && !isPvp && (
              <div className="ov-card card tape">
                <h2>파티원 모으는 중</h2>
                <div className="ov-sub">
                  {teacher?.name} · <span style={{ color: dc, fontFamily: 'var(--title)' }}>{diff?.name}</span> · {teacher?.survive ? `3페이즈 · 모두 ${teacher.survive * 3}초 버티기` : teacher?.minPhases ? diff?.desc.replace(/^\d페이즈/, `${teacher.minPhases}페이즈`) : diff?.desc}
                </div>
                <div className="slots">
                  {Array.from({ length: maxP }, (_, i) => {
                    const p = players[i];
                    if (!p)
                      return (
                        <div key={'e' + i} className="slot empty-slot">
                          빈 자리
                        </div>
                      );
                    const j = jobOf(p.job);
                    return (
                      <div key={p.id} className="slot" style={cssVar(p.color)}>
                        {p.id === hostId && (
                          <span className="crown">
                            <Icon name="crown" scale={0.8} />
                          </span>
                        )}
                        <PlayerSprite job={p.job} color={p.color} scale={0.8} />
                        <span>
                          <span className={p.dev ? 'dev-tag' : ''} style={{ color: p.id === myId && !p.dev ? '#e8475f' : undefined }}>{p.name}</span>
                          <small>
                            {j?.name} · {j?.role}
                          </small>
                        </span>
                      </div>
                    );
                  })}
                </div>
                {diff?.coop && players.length >= 2 && (
                  <div className="coop-mini">
                    <div className="mech" style={cssVar('#f59f2a')}>
                      <h4>모여!</h4>노란 원에 표시된 인원만큼
                    </div>
                    <div className="mech" style={cssVar('#9b6bff')}>
                      <h4>흩어져!</h4>보라 원끼리 겹치지 않게
                    </div>
                    <div className="mech" style={cssVar('#4c9bff')}>
                      <h4>봉인 해제</h4>발판을 전부 동시에 밟기
                    </div>
                    <div className="mech" style={cssVar('#3dbf6e')}>
                      <h4>부활</h4>쓰러진 동료 옆에 1.5초
                    </div>
                  </div>
                )}
                <div className="controls">
                  <span className="key sm">WASD</span> 이동 <span className="key sm">마우스</span> 조준(자동 공격) <span className="key sm">SPACE</span> 대시{' '}
                  <span className="key sm">Q</span>
                  <span className="key sm">E</span> 스킬 <span className="key sm">R</span> {jobs.find((j) => j.id === players.find((p) => p.id === myId)?.job)?.build ? '코드 창' : '궁극기'}
                </div>
                <div style={{ marginTop: 14, textAlign: 'center' }}>
                  {isHost ? (
                    <button className="btn btn-pink btn-lg" disabled={needMore > 0} onClick={start}>
                      {needMore > 0 ? `${needMore}명 더 필요해` : '전투 시작 →'}
                    </button>
                  ) : (
                    <div className="muted">파티장이 시작하길 기다리는 중…</div>
                  )}
                  {startErr && <div className="err">{startErr}</div>}
                  {needMore > 0 && <div className="help-line">{diff?.name}은(는) {diff?.minPlayers}명 이상이어야 시작할 수 있어. 위의 초대 링크를 친구에게 보내줘!</div>}
                </div>
              </div>
            )}

            {(status === 'won' || status === 'lost') && (
              <div className="ov-card card tape pink">
                {result && (
                  <>
                    <div className="result-head">
                      <div>
                        <h2>
                          {isPvp
                            ? result.won
                              ? isBoss ? '졌다… 도전자들이 이겼어' : '이겼다! 보스를 잡았어'
                              : isBoss ? '이겼다! 도전자들을 막아냈어' : '졌다… 보스가 이겼어'
                            : result.won ? (teacherRef.current?.survive ? '합격! 3분을 버텼다' : '합격! 선생님을 잡았다') : '불합격… 전멸했다'}
                        </h2>
                        <div className="muted" style={{ fontSize: 13 }}>
                          {teacher?.name}{isPvp ? '' : ` · ${diff?.name}`} · {result.time.toFixed(1)}초
                        </div>
                        <div className="score-big" style={{ marginTop: 8 }}>
                          {result.score.toLocaleString()}
                          <small>점</small>
                        </div>
                        <div className="muted" style={{ fontSize: 13 }}>
                          {result.won ? `남은 체력 보너스 +${result.bonus}` : `선생님 남은 체력 ${result.bossLeft}%`}
                        </div>
                      </div>
                      {!isPvp && (
                        <div className="rank-stamp" style={cssVar(RANK_COLORS[result.rank] || '#e8475f')}>
                          {result.rank}
                        </div>
                      )}
                    </div>
                    <div className="stat-rows">
                      {result.players.map((p, i) => {
                        const j = jobOf(p.job);
                        return (
                          <div key={i} className="stat-line" style={{ ...cssVar(p.color), animationDelay: `${0.2 + i * 0.08}s` }}>
                            <PlayerSprite job={p.job} color={p.color} scale={0.72} />
                            <span className="nm">
                              <span className={p.dev ? 'dev-tag' : ''}>{p.name}</span>
                              <br />
                              <small className="muted">{j?.name}</small>
                            </span>
                            <div className="bar">
                              <i style={{ width: `${(p.dealt / maxDealt) * 100}%` }} />
                            </div>
                            <span className="num">
                              {bigNum(p.dealt)}
                              {p.revives > 0 && (
                                <>
                                  <br />
                                  <small style={{ color: '#3dbf6e' }}>부활 {p.revives}회</small>
                                </>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
                <div className="controls" style={{ marginTop: 16 }}>
                  {isHost ? (
                    <button className="btn btn-primary btn-lg" onClick={() => socketRef.current?.emit('restartParty')}>
                      대기실로 돌아가기
                    </button>
                  ) : (
                    <div className="muted">{isPvp ? '잠시 뒤 대기실로 돌아가' : '파티장이 다시 시작하길 기다리는 중…'}</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {status === 'playing' && (
        <>
          <div className="rotate-tip">휴대폰을 가로로 눕히면 더 크게 보여요. 공격은 저절로 나가요.</div>
          <Touch
            letters={typing && !isBoss}
            keys={
              isBoss
                ? [...[1, 2, 3, 4, 5, 6].map((n) => ({ code: `Digit${n}`, label: String(n) })), ...(pvp?.kind ? [{ code: 'KeyQ', label: 'Q' }, { code: 'KeyE', label: 'E' }] : [])]
                : [{ code: 'Space', label: '대시', big: true }, { code: 'KeyQ', label: 'Q' }, { code: 'KeyE', label: 'E' }, { code: 'KeyR', label: 'R' }, ...(pvp?.kind ? [{ code: 'KeyF', label: '막기' }] : []), ...bindKeys(binds)]
            }
          />
        </>
      )}
    </main>
  );
}
