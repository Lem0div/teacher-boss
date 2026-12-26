// 배경음악과 효과음. 소리 파일 없이 브라우저(WebAudio)가 그 자리에서 만든다. 곡도 전부 직접 만든 것.
// 기준: 게임을 방해하지 않게. 배경음악은 작고 부드럽게, 큰 효과음이 날 때는 잠깐 더 작아지고, 같은 소리는 겹치지 않게 막는다.

type Wave = OscillatorType | 'noise';
// w 파형, f [시작, 끝] 높이, d 길이(초), v 크기, at 늦게 시작(초), lp 이 높이 위를 깎아서 부드럽게
type Layer = { w: Wave; f: [number, number]; d: number; v: number; at?: number; lp?: number };

const notes = (w: Wave, fs: number[], gap: number, d: number, v: number, lp?: number): Layer[] => fs.map((f, i) => ({ w, f: [f, f], d, v, at: i * gap, lp }));

export const SFX: Record<string, Layer[]> = {
  // 계속 나는 소리일수록 작게
  shot: [{ w: 'triangle', f: [820, 520], d: 0.045, v: 0.022, lp: 2200 }],
  hit: [{ w: 'triangle', f: [520, 260], d: 0.05, v: 0.035, lp: 1800 }],
  pop: [{ w: 'sine', f: [620, 260], d: 0.08, v: 0.06 }],
  click: [{ w: 'sine', f: [760, 560], d: 0.045, v: 0.06 }],
  // 내 행동
  dash: [{ w: 'noise', f: [600, 2600], d: 0.14, v: 0.09 }],
  skill: [{ w: 'triangle', f: [380, 820], d: 0.13, v: 0.08, lp: 2400 }],
  throw: [{ w: 'noise', f: [1400, 500], d: 0.16, v: 0.07 }, { w: 'triangle', f: [300, 150], d: 0.16, v: 0.09 }],
  shield: notes('sine', [523, 784], 0.06, 0.3, 0.07),
  speed: notes('triangle', [523, 659, 784], 0.05, 0.12, 0.06, 2500),
  heal: notes('sine', [659, 880, 1047], 0.07, 0.22, 0.06),
  laser: [{ w: 'sawtooth', f: [900, 180], d: 0.28, v: 0.05, lp: 1600 }, { w: 'noise', f: [2400, 500], d: 0.22, v: 0.03 }],
  ult: [{ w: 'triangle', f: [160, 640], d: 0.4, v: 0.1, lp: 2000 }, ...notes('triangle', [523, 659, 784, 1047], 0.07, 0.3, 0.05, 2800)],
  ready: notes('sine', [784, 1175], 0.09, 0.28, 0.07),
  // 꼭 들려야 하는 소리
  sting: [{ w: 'square', f: [520, 300], d: 0.045, v: 0.045, lp: 1800 }],
  hurt: [{ w: 'triangle', f: [240, 80], d: 0.24, v: 0.2, lp: 900 }, { w: 'noise', f: [900, 300], d: 0.1, v: 0.07 }],
  die: [{ w: 'triangle', f: [330, 60], d: 0.6, v: 0.18, lp: 900 }],
  warn: notes('triangle', [660, 660], 0.12, 0.09, 0.075, 2200),
  // 선생님
  big: [{ w: 'triangle', f: [260, 80], d: 0.18, v: 0.12, lp: 1000 }],
  boom: [{ w: 'sine', f: [130, 38], d: 0.32, v: 0.17 }, { w: 'noise', f: [700, 150], d: 0.22, v: 0.08 }],
  raise: [{ w: 'triangle', f: [140, 420], d: 0.3, v: 0.09, lp: 1200 }, ...notes('triangle', [294, 349, 415], 0.06, 0.12, 0.05, 1600)],
  freeze: [{ w: 'sine', f: [900, 220], d: 0.6, v: 0.08 }, ...notes('sine', [1319, 1760, 2093], 0.06, 0.3, 0.025)],
  phase: [{ w: 'triangle', f: [90, 360], d: 0.7, v: 0.13, lp: 1200 }, { w: 'noise', f: [300, 1800], d: 0.6, v: 0.04 }],
  brk: [{ w: 'noise', f: [3000, 900], d: 0.25, v: 0.07 }, ...notes('triangle', [988, 740, 523], 0.05, 0.16, 0.06, 2600)],
  // 상황
  join: notes('sine', [523, 698], 0.08, 0.18, 0.06),
  bell: notes('sine', [659, 523, 587, 392], 0.22, 0.6, 0.075), // 수업 종
  jingle: [0, 0.16, 0.32, 0.64, 0.8, 0.96].flatMap((at) => [{ w: 'sine', f: [2093, 2093], d: 0.14, v: 0.028, at }, { w: 'triangle', f: [659, 659], d: 0.14, v: 0.05, at }] as Layer[]),
  good: notes('triangle', [523, 659, 784, 1047], 0.08, 0.26, 0.07, 2800),
  // 선생님 등장: 발소리 → 두근두근 올라가는 소리 → 선생님마다 다른 등장음
  step: [{ w: 'sine', f: [95, 40], d: 0.22, v: 0.2 }, { w: 'noise', f: [400, 150], d: 0.1, v: 0.06 }],
  rise: [{ w: 'triangle', f: [110, 520], d: 1.2, v: 0.06, lp: 1200 }, { w: 'noise', f: [300, 2600], d: 1.2, v: 0.03 }],
  in_korean: notes('triangle', [440, 587, 659, 880], 0.13, 0.5, 0.085, 1800),
  in_math: notes('square', [330, 494, 659, 988], 0.08, 0.22, 0.045, 1600),
  in_social: notes('triangle', [392, 392, 523, 659], 0.11, 0.4, 0.09, 2200),
  in_science: notes('sine', [494, 740, 587, 1175], 0.09, 0.3, 0.09),
  in_english: notes('triangle', [349, 440, 523, 698], 0.12, 0.35, 0.09, 2600),
  in_nightmare: [...notes('triangle', [392, 370, 311, 233], 0.2, 0.7, 0.1, 1500), { w: 'sine', f: [2093, 2093], d: 0.5, v: 0.03 }],
  in_prefect: [{ w: 'square', f: [2300, 2500], d: 0.5, v: 0.03 }, ...notes('square', [196, 196, 233], 0.16, 0.35, 0.05, 1200)],
  in_scare: notes('triangle', [262, 330, 262], 0.12, 0.3, 0.08, 1800),
  win: [...notes('triangle', [523, 523, 659, 784, 659, 784, 1047], 0.15, 0.4, 0.09, 2600), ...notes('sine', [262, 262, 330, 392, 330, 392, 523], 0.15, 0.4, 0.07)],
  lose: [...notes('triangle', [440, 392, 349, 294], 0.26, 0.5, 0.085, 1600), ...notes('sine', [220, 196, 175, 147], 0.26, 0.55, 0.07)],
};
const GAP: Record<string, number> = { sting: 0.05, hit: 0.06, boom: 0.09, laser: 0.09, pop: 0.06, heal: 0.12, warn: 0.15, brk: 0.12 }; // 같은 소리 사이 최소 간격
const DUCK = new Set(['hurt', 'die', 'warn', 'phase', 'ult', 'boom', 'brk', 'bell', 'good', 'step']); // 날 때 배경음악이 잠깐 비켜 주는 소리

let noiseBuf: AudioBuffer | null = null;
function noise(c: BaseAudioContext) {
  if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = c.createBufferSource();
  n.buffer = noiseBuf;
  n.loop = true;
  return n;
}

function tone(c: BaseAudioContext, out: AudioNode, t: number, l: Layer, pitch = 1, vol = 1, attack = 0.005) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(l.v * vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(l.d, attack + 0.02));
  g.connect(out);
  const end = t + l.d + 0.03;
  const f0 = l.f[0] * pitch;
  const f1 = Math.max(20, l.f[1] * pitch);
  let src: AudioScheduledSourceNode;
  let flt: BiquadFilterNode | null = null;
  if (l.w === 'noise') {
    src = noise(c);
    flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 0.8;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(f1, t + l.d);
  } else {
    const o = c.createOscillator();
    o.type = l.w;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + l.d);
    src = o;
    if (l.lp) {
      flt = c.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = l.lp;
    }
  }
  if (flt) {
    src.connect(flt);
    flt.connect(g);
  } else src.connect(g);
  src.onended = () => g.disconnect();
  src.start(t);
  src.stop(end);
}

export function playSfx(c: BaseAudioContext, out: AudioNode, t: number, kind: string, pitch = 1, vol = 1) {
  for (const l of SFX[kind] || []) tone(c, out, t + (l.at || 0), l, pitch, vol);
}

// ===== 배경음악 =====
// 화음(prog)은 음계의 몇 번째 음에서 시작하는지, 가락(mel)은 한 마디 8칸이고 숫자는 화음 첫 음에서 몇 칸 위인지(. 은 쉼).
// 그래서 숫자를 아무렇게나 바꿔도 음이 크게 어긋나지 않는다.
type Track = { root: number; minor?: boolean; bpm: number; prog: number[]; mel: string[]; lead: Wave; swing?: number; calm?: boolean; tick?: boolean; bells?: boolean };
export const TRACKS: Record<string, Track> = {
  // 홈: 느긋한 쉬는 시간
  home: { root: 60, bpm: 88, prog: [0, 5, 3, 4, 0, 2, 3, 4], mel: ['4..2..4.', '2...4...', '4..5..4.', '2.1.....', '4..2..4.', '7...4...', '5..4..2.', '1.......'], lead: 'sine', calm: true },
  // 국어: 옛이야기처럼 차분하게
  korean: { root: 57, minor: true, bpm: 104, prog: [0, 5, 6, 0, 3, 5, 4, 0], mel: ['4...7.4.', '2...4...', '4.2.1...', '0.......', '4...5.4.', '2..4....', '2.1.2...', '0.......'], lead: 'sine' },
  // 수학: 딱딱 맞아떨어지는
  math: { root: 52, minor: true, bpm: 118, prog: [0, 0, 5, 6, 0, 0, 3, 4], mel: ['7.4.2.4.', '7.4.2...', '7.4.2.4.', '4.2.1...', '7.4.2.4.', '9.7.4...', '4.2.4.7.', '4.......'], lead: 'triangle' },
  // 사회: 여행을 떠나는 행진
  social: { root: 55, bpm: 112, prog: [0, 3, 0, 4, 5, 3, 4, 0], mel: ['4.44..2.', '4...2...', '4.44..7.', '4.......', '4.44..2.', '5...4...', '2.4.2.1.', '0.......'], lead: 'triangle' },
  // 과학: 보글보글 신기한
  science: { root: 59, minor: true, bpm: 110, prog: [0, 6, 5, 6, 0, 2, 5, 4], mel: ['0.2.4.7.', '..4.2...', '0.2.4.7.', '........', '0.2.4.9.', '..7.4...', '4..2..4.', '2.......'], lead: 'sine' },
  // 영어: 통통 튀는 스윙
  english: { root: 53, bpm: 116, prog: [0, 5, 1, 4, 0, 5, 3, 4], mel: ['4..24...', '.4.2....', '4..25...', '.4......', '4..27...', '.4.2....', '4.2.4...', '2.......'], lead: 'triangle', swing: 0.28 },
  // 악몽 kk산타: 단조로 비튼 징글벨 (원곡은 1857년 곡)
  nightmare: { root: 53, minor: true, bpm: 138, prog: [0, 0, 5, 0, 3, 0, 1, 4], mel: ['2.2.2...', '2.2.2...', '2.4.0.1.', '2.......', '3.3.3.3.', '3.2.2.2.', '2.1.1.2.', '1...4...'], lead: 'triangle', bells: true },
  // 학생주임: 쫓기는 복도
  prefect: { root: 50, minor: true, bpm: 144, prog: [0, 0, 5, 6, 0, 3, 4, 4], mel: ['7.77.4.2', '4...2.4.', '7.77.9.7', '4.......', '7.77.4.2', '4...5.4.', '2.4.6.4.', '7.......'], lead: 'square', tick: true },
  // 허수아비: 한가한 들판
  scare: { root: 60, bpm: 92, prog: [0, 3, 0, 4, 0, 3, 4, 0], mel: ['4.2.0...', '3.5.....', '4.2.0...', '1.4.....', '4.2.0...', '3.5.7...', '4.2.1...', '0.......'], lead: 'sine', calm: true },
  // ----- 상황별 -----
  // 제목 화면: 등교하는 아침
  title: { root: 65, bpm: 96, prog: [0, 4, 5, 3, 0, 4, 3, 4], mel: ['2.4.7...', '4.2.....', '2.4.5...', '4.......', '2.4.7.9.', '7.4.....', '4.2.1.2.', '1.......'], lead: 'triangle', calm: true },
  // 대기실: 시험 보기 전 두근두근
  wait: { root: 57, bpm: 100, prog: [0, 0, 3, 3, 1, 1, 4, 4], mel: ['4.4.2...', '4.4.2...', '5.5.4...', '2.......', '4.4.2...', '4.5.4...', '2.1.2...', '4.......'], lead: 'sine', calm: true, tick: true },
  // 특별 능력 문제 푸는 시간: 째깍째깍, 가락은 거의 없음
  quiz: { root: 60, minor: true, bpm: 100, prog: [0, 0, 5, 5, 3, 3, 4, 4], mel: ['0...2...', '........', '0...2...', '........', '2...4...', '........', '2...1...', '........'], lead: 'sine', calm: true, tick: true },
  // 선생님 무적(봉인): 빨리 풀어야 할 것 같은
  seal: { root: 53, minor: true, bpm: 124, prog: [0, 0, 1, 1, 0, 0, 4, 4], mel: ['0.0.0.2.', '........', '0.0.0.2.', '........', '4.4.4.2.', '........', '2.1.0.1.', '........'], lead: 'triangle', tick: true },
  // 산타: 징글벨 (1857년 곡이라 저작권 없음)
  santa: { root: 60, bpm: 126, prog: [0, 0, 0, 0, 3, 0, 1, 4], mel: ['2.2.2...', '2.2.2...', '2.4.0.1.', '2.......', '0.0.0.0.', '3.2.2.2.', '1.0.0.1.', '7...3...'], lead: 'sine', bells: true },
  // 3페이즈이거나 선생님 체력이 얼마 안 남았을 때
  last: { root: 52, minor: true, bpm: 130, prog: [0, 5, 6, 0, 0, 5, 3, 4], mel: ['7.7.4.7.', '4.2.4...', '4.4.2.4.', '2.......', '7.7.4.7.', '9...7...', '4.7.4.2.', '4.......'], lead: 'triangle' },
  // 결과 화면
  win: { root: 62, bpm: 100, prog: [0, 3, 4, 0, 5, 3, 4, 0], mel: ['4.4.5.4.', '2...4...', '4.4.7.4.', '2.......', '4.4.5.4.', '7...4...', '4.2.1.2.', '0.......'], lead: 'triangle', calm: true },
  lose: { root: 57, minor: true, bpm: 72, prog: [0, 5, 3, 4, 0, 5, 4, 0], mel: ['4...2...', '2.......', '4...2...', '1.......', '4...2...', '4.......', '2...1...', '0.......'], lead: 'sine', calm: true },
  // PVP: 조금 더 긴장감 있게
  pvp: { root: 50, minor: true, bpm: 122, prog: [0, 0, 5, 5, 3, 3, 4, 4], mel: ['0..0..2.', '4...2...', '0..0..4.', '2.......', '0..0..2.', '4...7...', '4.2.1.2.', '1.......'], lead: 'triangle' },
};
const MAJ = [0, 2, 4, 5, 7, 9, 11];
const MIN = [0, 2, 3, 5, 7, 8, 10];
export const stepDur = (tr: Track, level: number) => 60 / (tr.bpm * [1, 1.04, 1.08][level]) / 4;

// 16분음표 한 칸을 예약한다. level 0~2: 페이즈가 오를수록 악기가 늘어난다
export function playStep(c: BaseAudioContext, out: AudioNode, tr: Track, step: number, t0: number, level: number) {
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const sd = stepDur(tr, level);
  const t = t0 + (tr.swing && s % 4 === 2 ? sd * tr.swing : 0);
  const deg = tr.prog[bar % 8];
  const freq = (d: number, oct = 0) => {
    const sc = tr.minor ? MIN : MAJ;
    return 440 * Math.pow(2, (tr.root - 69 + sc[((d % 7) + 7) % 7]) / 12 + Math.floor(d / 7) + oct);
  };
  const n = (w: Wave, d: number, oct: number, dur: number, v: number, lp?: number, attack?: number) => {
    const f = freq(d, oct);
    tone(c, out, t, { w, f: [f, f], d: dur, v, lp }, 1, 1, attack);
  };
  // 가락은 8마디 나오고 8마디 쉰다 (계속 나오면 금방 질린다)
  const singing = bar % 16 < 8;
  if (singing && s % 2 === 0) {
    const ch = tr.mel[bar % 8][s / 2];
    if (ch !== '.') n(tr.lead, deg + Number(ch), 0, tr.calm ? 0.7 : 0.38, tr.calm ? 0.05 : 0.045, 1800, 0.015);
  }
  // 깔리는 화음
  if (s === 0) for (const k of [0, 2, 4]) n('sine', deg + k, 0, sd * 15, 0.016, undefined, 0.15);
  // 베이스
  if (tr.calm ? s === 0 || s === 8 : s % 8 === 0 || s === 6 || (level > 0 && s === 14)) n('triangle', deg + (s === 8 || s === 14 ? 4 : 0), -1, tr.calm ? 0.6 : 0.26, 0.07, 700, 0.012);
  // 잔잔한 아르페지오
  if (tr.calm ? !singing && s % 4 === 0 : level > 0 && s % (level > 1 ? 2 : 4) === 2 % (level > 1 ? 2 : 4)) n('sine', deg + [0, 2, 4, 7][(s >> 1) % 4], 1, 0.18, 0.015);
  if (tr.tick && s % 4 === 0) tone(c, out, t, { w: 'sine', f: [s % 8 ? 1500 : 1900, 1200], d: 0.03, v: 0.022 }); // 시계 소리
  if (tr.bells && s % 4 === 0) tone(c, out, t, { w: 'noise', f: [7000, 7000], d: 0.07, v: 0.022 }); // 썰매 방울
  if (tr.calm) return;
  // 북과 하이햇 (작게)
  if (s === 0 || s === 8 || (level > 1 && s === 10)) tone(c, out, t, { w: 'sine', f: [110, 45], d: 0.14, v: 0.09 });
  if (s === 4 || s === 12) tone(c, out, t, { w: 'noise', f: [1500, 900], d: 0.08, v: 0.028 });
  if (level > 0 && s % 4 === 2) tone(c, out, t, { w: 'noise', f: [6000, 6000], d: 0.03, v: 0.012 });
}

// ===== 재생기 (화면을 옮겨 다녀도 하나만 있다) =====
export type SoundSet = { bgm: number; sfx: number; mute: boolean };
export const settings: SoundSet = { bgm: 0.5, sfx: 0.6, mute: false };
const KEY = 'soundSet';
const BGM_BASE = 3.6;
const SFX_BASE = 3;
const curve = (v: number) => v * v; // 귀에는 이렇게 해야 고르게 커진다

let ctx: AudioContext | null = null;
let master: GainNode;
let bgmBus: GainNode;
let duckBus: GainNode;
let muffler: BiquadFilterNode;
let muffled = false;
let sfxBus: GainNode;
let scene: { name: string; level: number; delay: number } = { name: '', level: 0, delay: 0 };
const resume: Record<string, number> = {}; // 잠깐 다른 곡이 나왔다 돌아오면 끊긴 마디부터 이어서
let playing: { name: string; gain: GainNode; step: number; at: number } | null = null;
let voices = 0;
let typedAt = 0;
let started = false;
const lastAt: Record<string, number> = {};

function apply() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(settings.mute ? 0 : 1, t, 0.03);
  bgmBus.gain.setTargetAtTime(curve(settings.bgm) * BGM_BASE, t, 0.05);
  sfxBus.gain.setTargetAtTime(curve(settings.sfx) * SFX_BASE, t, 0.03);
}

export function setSound(p: Partial<SoundSet>) {
  Object.assign(settings, p);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* 저장이 막혀 있어도 소리는 난다 */
  }
  apply();
}

// 브라우저는 사람이 한 번 누르기 전에는 소리를 막으므로, 첫 클릭이나 키 입력 때 켠다
function unlock() {
  try {
    if (!ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctx();
      master = ctx.createGain();
      bgmBus = ctx.createGain();
      duckBus = ctx.createGain();
      sfxBus = ctx.createGain();
      const comp = ctx.createDynamicsCompressor(); // 소리가 한꺼번에 몰려도 귀 아프지 않게
      comp.threshold.value = -20;
      comp.ratio.value = 6;
      muffler = ctx.createBiquadFilter();
      muffler.type = 'lowpass';
      muffler.frequency.value = muffled ? 500 : 16000;
      bgmBus.connect(muffler);
      muffler.connect(duckBus);
      duckBus.connect(master);
      sfxBus.connect(master);
      master.connect(comp);
      comp.connect(ctx.destination);
      master.gain.value = bgmBus.gain.value = sfxBus.gain.value = 0;
      apply();
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
  } catch {
    /* 소리를 못 내는 기기에서도 게임은 되게 */
  }
}

function tick() {
  if (!ctx || ctx.state !== 'running') return;
  if (playing && playing.name !== scene.name) {
    const g = playing.gain;
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setTimeout(() => g.disconnect(), 1800);
    resume[playing.name] = Math.floor(playing.step / 16) * 16;
    playing = null;
  }
  if (!playing) {
    if (!TRACKS[scene.name]) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime + 0.1 + scene.delay, 0.35);
    gain.connect(bgmBus);
    playing = { name: scene.name, gain, step: resume[scene.name] || 0, at: ctx.currentTime + 0.2 + scene.delay };
  }
  const tr = TRACKS[playing.name];
  if (playing.at < ctx.currentTime) playing.at = ctx.currentTime + 0.05; // 화면이 멈췄다 돌아와도 밀린 음을 한꺼번에 내지 않게
  while (playing.at < ctx.currentTime + 0.3) {
    if (!settings.mute && settings.bgm > 0) playStep(ctx, playing.gain, tr, playing.step, playing.at, scene.level);
    playing.step++;
    playing.at += stepDur(tr, scene.level);
  }
}

export function initSound() {
  if (started) return;
  started = true;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k of ['bgm', 'sfx'] as const) if (typeof v[k] === 'number' && v[k] >= 0 && v[k] <= 1) settings[k] = v[k];
    settings.mute = v.mute === true;
  } catch {
    /* 기본값 사용 */
  }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  // 다른 탭을 보는 동안에는 조용히
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  });
  setInterval(tick, 80);
}

// 배경음악 고르기: TRACKS 이름, '' 이면 끔. delay 초 뒤에 시작 (승패 효과음이 끝난 뒤 등)
export function setMusic(name: string, level = 0, delay = 0) {
  scene = { name, level: Math.max(0, Math.min(2, level)), delay };
}
// 새 판이 시작되면 곡을 처음부터
export function rewindMusic() {
  for (const k of Object.keys(resume)) delete resume[k];
}
// 쓰러져 있거나 관전 중일 때는 음악이 먹먹하게 들린다
export function muffle(on: boolean) {
  if (muffled === on) return;
  muffled = on;
  if (ctx) muffler.frequency.setTargetAtTime(on ? 500 : 16000, ctx.currentTime, 0.2);
}

export function sfx(kind: string, pitch = 1, vol = 1) {
  if (!ctx || ctx.state !== 'running' || settings.mute || settings.sfx <= 0 || !SFX[kind]) return;
  const t = ctx.currentTime;
  if (t - (lastAt[kind] ?? -1) < (GAP[kind] ?? 0.03) || voices > 14) return;
  lastAt[kind] = t;
  voices++;
  setTimeout(() => voices--, 300);
  const jitter = kind === 'shot' || kind === 'hit' ? 0.95 + Math.random() * 0.1 : 1; // 똑같은 소리가 반복되면 거슬려서 조금씩 다르게
  playSfx(ctx, sfxBus, t, kind, pitch * jitter, vol);
  if (DUCK.has(kind) && vol > 0.6) {
    duckBus.gain.cancelScheduledValues(t);
    duckBus.gain.setTargetAtTime(0.5, t, 0.03);
    duckBus.gain.setTargetAtTime(1, t + 0.35, 0.35);
  }
}

// 영어 받아쓰기로 M 을 칠 때 음소거가 되지 않게
export const typed = () => (typedAt = Date.now());
export const justTyped = () => Date.now() - typedAt < 1000;

// 스킬 종류마다 어울리는 소리
export const SKILL_SFX: Record<string, string> = { laser: 'laser', beam: 'laser', barrier: 'shield', guard: 'shield', fortress: 'shield', heal: 'heal', rally: 'heal', haste: 'speed', rapid: 'speed', big: 'throw', breaker: 'throw', whirl: 'throw', raise: 'raise', swarm: 'throw', build: 'jingle', empower: 'phase', corpse: 'boom', giant: 'raise', roll: 'pop', sled: 'jingle', timeStop: 'freeze', convert: 'good' };
