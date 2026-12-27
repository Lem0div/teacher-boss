// 게임 로직 전부. server.js(실제 게임)와 sim.js(봇 시뮬레이터)가 같이 사용한다.
// 시간은 Date.now()를 직접 쓰지 않고 항상 now(ms) 인자로 받는다.
// 보스 쪽 시간은 party.bt(초)로 따로 센다. 시간 정지 중에는 bt가 멈춰서 보스·탄·광역기가 전부 멈춘다.
const Seat = require('./seat');
const Roll = require('./shared/roll');
const M = require('./shared/movement');
const TRICK = require('./trick');
const Gun = require('./shared/gun');
const SHOW = require('./shows');
// 넓은 맵에 맞게 플레이어 총알의 속도와 사거리를 여기서 한 번에 키운다 (jobs.js 숫자 x SHOT_FAST)
const SHOT_FAST = 1.3;
const faster = (k) => ({ ...k, ...(k.speed ? { speed: Math.round(k.speed * SHOT_FAST) } : {}), ...(k.range ? { range: Math.round(k.range * SHOT_FAST) } : {}) });
const JOBS = require('./jobs').map((j) => ({ ...j, basic: faster(j.basic), q: faster(j.q), e: faster(j.e) }));
const RAW_TEACHERS = require('./teachers');
// teachers.js 의 숫자는 예전 맵(800x600) 기준이라, 넓은 맵에 맞게 여기서 한 번에 키운다
const BIG = {
  slam: { r: 1.5 }, pool: { r: 1.5 }, jump: { r: 1.6 },
  line: { width: 1.6 }, sweep: { width: 1.6 }, graph: { width: 1.5 },
  shockwave: { speed: 1.3, thick: 1.4 }, charge: { speed: 1.35 }, wave: { speed: 1.3, w: 1.5, gap: 1.5, shift: 1.3 },
  tiles: { warn: 1.15, next: 1.15 }, hide: { warn: 1.1, next: 1.1 }, rain: { n: 1.2 },
};
const enlarge = (a) => {
  const o = { ...a };
  for (const [k, v] of Object.entries(BIG[a.type] || {})) if (typeof a[k] === 'number') o[k] = k === 'n' ? Math.round(a[k] * v) : a[k] * v;
  return o;
};
const TEACHERS = RAW_TEACHERS.map((t) => ({ ...t, phases: t.phases.map((p) => ({ ...p, actions: p.actions.map(enlarge) })) }));
const DIFFS = require('./difficulty');

const C = {
  W: M.W,
  H: M.H,
  PLAYER_R: M.PLAYER_R,
  HIT_R: 5, // 피격 판정은 몸통(10px)보다 작게
  MAX_LIVES: 3,
  RESPAWN_MS: 3000,
  HIT_INV_MS: 1200, // 맞은 뒤 무적 (연속으로 맞지 않게)
  // 회복 물약: 자연 회복은 없고, 맵에 일정 시간마다 하나씩 생긴다
  POTION_FIRST_S: 15,
  POTION_EVERY_S: 25, // 혼자일 때. 인원이 늘면 1명당 25%씩 더 자주
  POTION_HEAL: 3,
  POTION_MAX: 3, // 맵에 동시에 있을 수 있는 수
  POTION_R: 34, // 이 거리 안에 닿으면 마심
  RESPAWN_INV_MS: 2000,
  MAX_PLAYERS: 6,

  // R 궁극기 (직업마다 다름, 게이지 최대치는 jobs.js 의 ult.max)
  ULT_GAIN: 0.22, // 보스에게 준 데미지 x 0.22 만큼 충전
  ULT_INV_MS: 600, // 궁극기 쓰는 순간 잠깐 무적
  WAVE_SPEED: 750, // 시간정지 파동
  WAVE_MAX: 2000,
  HOMING_SPEED: 520, // 요약 정리 유도탄

  // 보스
  BOSS_R: 75, // 아주 크게
  BULLET_BIG: 1.6, // 보스 탄 크기 배율
  BULLET_FAST: 1.2, // 맵이 넓어진 만큼 탄 속도도
  BOSS_HP_UNIT: 12,
  BOSS_HP_PER_EXTRA: 0.55, // 인원 1명 늘 때마다 체력 +55%
  BOSS_RATE_PER_EXTRA: 0.08, // 인원 1명 늘 때마다 행동 빈도 +8%
  BOSS_RATE_MAX: 1.75,
  BOSS_SPEED: 265, // 기본 이동 속도 (선생님 speed 가 곱해짐)
  CONTACT_DMG: 1, // 보스 몸에 닿으면
  TRANS_S: 2.2, // 페이즈 전환 연출 (무적)
  STUN_S: 3.5, // 봉인을 풀면 보스 그로기
  STUN_DMG_MUL: 1.6, // 그로기 중 받는 피해 배율
  BONK_S: 3, // 벽에 박치기하면 기절하는 시간
  BONK_DMG: 0.025, // 박치기 자체 피해 (보스 최대 체력의 비율, 기절 배율도 곱해짐)
  WALL_W: 125, // 벽(책장)
  WALL_H: 86,
  WALL_RISE: 0.6, // 벽이 다 올라오는 시간

  // 협동 (2명 이상)
  REVIVE_MS: 1500, // 옆에 서 있으면 이 시간 만에 부활
  REVIVE_R: 100,
  REVIVE_HP: 0.4,
  PAD_R: 52, // 봉인 발판
  GATHER_R: 80, // 다 같이 모이는 원
  SCORE_MUL: 2, // 얻는 점수 배율
  SPIN_WARN_S: 0.7, // 빙글빙글 쏘기 전에 도는 시간
  SANTA_GAP_S: 30, // 산타 사이 최소 간격
  SANTA_MINUS: 100, // 감점 선물
  BOMB_GAP_S: 28, // 부수기 패턴 사이 최소 간격
  BOMB_STUN_S: 2.5, // 제한 시간 안에 부수면 선생님 기절
  SEAL_S: 2.2, // 발판을 동시에 밟고 있어야 하는 시간
  SEAL_LIMIT: 20, // 이 시간 안에 못 풀면 폭발
  SEAL_FAIL_DMG: 2,
  SHARE_R: 90, // 모여!
  SPREAD_R: 90, // 흩어져!
  MECH_WARN: 3.2,
  RING_GAP: 1.0, // 충격파 빈틈 크기(라디안)
  MINION_MAX: 24, // 부하 최대 수
  MINION_HP_PER_EXTRA: 0.4, // 인원 1명당 부하 체력 +40%

  EMPTY_PARTY_MS: 60000, // 아무도 안 들어온 파티는 60초 뒤 삭제
};

const COLORS = ['#4cc9f0', '#ff9f1c', '#b388ff', '#7cff6b', '#ff6bd6', '#ffe14d'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const jobOf = (id) => JOBS.find((j) => j.id === id) || JOBS[0];
const teacherOf = (id) => TEACHERS.find((t) => t.id === id);
// 허수아비는 난이도 대신 단계 (teachers.js 의 dummy.levels)
const levelOf = (teacher, id) => {
  const l = teacher.dummy.levels.find((q) => q.id === id) || teacher.dummy.levels[0];
  return { ...DIFFS[0], coop: false, id: l.id, name: l.name, tag: l.tag, desc: l.desc, dummyHp: l.hp, endless: !!l.endless };
};
const diffOf = (id) => DIFFS.find((d) => d.id === id) || DIFFS[0];

const publicTeacher = (t) => ({
  id: t.id,
  name: t.name,
  subject: t.subject,
  color: t.color,
  hp: t.hp,
  speed: t.speed,
  desc: t.desc,
  hidden: t.hidden,
  dummy: !!t.dummy || undefined,
  levels: t.dummy && t.dummy.levels.map(({ id, name, tag, desc }) => ({ id, name, tag, desc })),
  survive: t.survive,
  minPhases: t.hard && t.hard.phases,
  phases: t.phases.map((p) => p.name),
});
const publicJob = (j) => ({
  id: j.id,
  name: j.name,
  role: j.role,
  level: j.level,
  hidden: j.hidden,
  build: j.build,
  color: j.color,
  hp: j.hp,
  move: j.move,
  desc: j.desc,
  basic: { name: j.basic.name, off: j.basic.off, cd: j.basic.cd, dmg: j.basic.dmg, count: j.basic.count || 1, speed: j.basic.speed, r: j.basic.r, spread: j.basic.spread || 0, range: j.basic.range },
  q: j.q,
  e: j.e,
  ult: { name: j.ult.name, desc: j.ult.desc, type: j.ult.type, max: j.ult.max, cd: j.ult.cd },
});
const publicDiff = (d) => ({
  id: d.id,
  name: d.name,
  tag: d.tag,
  desc: d.desc,
  phases: d.phases,
  coop: d.coop,
  minPlayers: d.minPlayers,
});

// 플레이어 탄 종류 (클라이언트가 모양을 다르게 그림)
const SHOT = { basic: 0, breaker: 1, big: 2, homing: 3, skill: 4, ball: 5 };
// 히든 직업은 정해진 이름(jobs.js 의 hidden)인 사람만
const nameKey = (name) => String(name || '').normalize('NFC').trim().toLowerCase();
const isDev = (name) => JOBS.some((j) => j.hidden === nameKey(name));
const shownName = (name) => (isDev(name) ? '개발자' : name); // 히든 이름은 남에게 안 보이게 "개발자" 로
const jobFor = (id, name) => {
  const j = jobOf(id);
  return j.hidden && j.hidden !== nameKey(name) ? JOBS[0] : j;
};
// 히든 선생님은 히든 이름인 사람만 고를 수 있다 (만든 파티에 들어오는 건 누구나)
const canPick = (teacherId, name) => {
  const t = teacherOf(teacherId);
  return !!t && (!t.hidden || isDev(name));
};
// 선생님이 따로 더 어려우면 고른 난이도에 곱한다
const hardDiff = (d, h) => (h ? { ...d, dmg: d.dmg * h.dmg, cd: d.cd * h.cd, warn: d.warn * h.warn, bullet: d.bullet * h.bullet, phases: h.phases, dens: d.dens * (h.dens || 1), overlap: true } : d);
// 허수아비를 끝내는 부수기 버튼 (맵 오른쪽 맨 아래)
const BREAK_BTN = { x: C.W - 85, y: C.H - 85, r: 50 };
const jobIndex = (job) => Math.max(0, JOBS.indexOf(job));

const clientConfig = () => ({
  W: C.W,
  H: C.H,
  PLAYER_R: C.PLAYER_R,
  HIT_R: C.HIT_R,
  MAX_LIVES: C.MAX_LIVES,
  MAX_PLAYERS: C.MAX_PLAYERS,
  DASH_CD: M.DASH_CD,
  BOSS_R: C.BOSS_R,
  REVIVE_R: C.REVIVE_R,
  PAD_R: C.PAD_R,
  SEAL_LIMIT: C.SEAL_LIMIT,
});

const bossMaxHp = (teacher, n, diff) =>
  Math.round(teacher.hp * C.BOSS_HP_UNIT * diff.hp * (1 + (diff.extra ?? C.BOSS_HP_PER_EXTRA) * (Math.max(1, n) - 1)));
const fireRate = (n) => Math.min(C.BOSS_RATE_MAX, 1 + C.BOSS_RATE_PER_EXTRA * (Math.max(1, n) - 1));
const thresholds = (party) => (party.diff.phases >= 3 ? [2 / 3, 1 / 3] : [0.5]);

// ---------- 파티 전체 남은 체력 비율 (목숨 포함) ----------
function healthRatio(party) {
  const ps = [...party.players.values()];
  if (!ps.length) return 0;
  let pool = 0;
  let total = 0;
  for (const p of ps) {
    total += C.MAX_LIVES * p.maxHp;
    if (p.state === 'out') continue;
    const hp = p.state === 'respawning' ? p.maxHp : p.state === 'down' ? 0 : p.hp;
    pool += (p.lives - 1) * p.maxHp + hp;
  }
  return Math.max(0, pool / total);
}

// 등급 점수: "지금처럼 이기면 받을 점수" x 보스를 깎은 진행도. 전투 시작 E → 보스를 깎을수록 A 쪽으로 올라가고,
// 맞을수록 올라갈 수 있는 최대 등급이 낮아진다. 이기면 B 이상, 지면 최대 C.
// 보스를 얼마나 깎았나 0~1 (버티기는 버틴 시간)
function progress(party) {
  const b = party.boss;
  const hp = surviving(party) && b.hp > 0 ? (2 - b.phase) * party.teacher.survive + (b.left ?? party.teacher.survive) : b.hp;
  return clamp(1 - hp / b.maxHp, 0, 1);
}
function rankValue(party) {
  const b = party.boss;
  if (!b) return 0;
  // 이기면 B 이상(남은 체력 많으면 A), 지면 진행도에 따라 최대 C
  const prog = progress(party);
  const best = 0.6 + 0.27 * healthRatio(party);
  let v = prog * best;
  // 성적표를 주우면 그 순간 그 성적이 되고, 거기서부터 다시 보스를 깎은 만큼 올라간다
  const g = party.grade;
  if (g) v = g.v + (best - g.v) * clamp((prog - g.at) / Math.max(0.001, 1 - g.at), 0, 1);
  if (party.status === 'won') v = best;
  if (party.status === 'lost') v = Math.min(v, 0.58);
  return Math.min(v, party.diff.maxRank ?? 1);
}

const rankOf = (r) => (r >= 0.8 ? 'A' : r >= 0.6 ? 'B' : r >= 0.4 ? 'C' : r >= 0.2 ? 'D' : 'E');

const emptyInput = () => ({ up: false, down: false, left: false, right: false });
const sanitizeInput = (i) => ({
  up: !!(i && i.up),
  down: !!(i && i.down),
  left: !!(i && i.left),
  right: !!(i && i.right),
});
// 아래쪽 스킬바(HUD)에 가리지 않도록 조금 위에서 시작
const initialSpawn = (i, n) => ({ x: clamp(C.W / 2 + (i - (n - 1) / 2) * 70, 40, C.W - 40), y: C.H - 200 });
const respawnPoint = () => ({ x: C.W / 2 + (Math.random() - 0.5) * 160, y: C.H - 200 });

// ---------- 파티 ----------
function createParty(id, teacherId, diffId, now) {
  const teacher = teacherOf(teacherId);
  if (!teacher) return null;
  const party = {
    id,
    teacher,
    diff: teacher.dummy ? levelOf(teacher, diffId) : hardDiff(diffOf(diffId), teacher.hard),
    status: 'waiting',
    hostId: null,
    players: new Map(),
    createdAt: now,
  };
  resetToWaiting(party);
  return party;
}

function resetPlayer(p, i, n) {
  const s = initialSpawn(i, n);
  p.x = s.x;
  p.y = s.y;
  p.moveT = 0;
  p.ep = (p.ep || 0) + 1; // 서버가 자리를 옮길 때마다 +1 (옮기기 전에 보낸 옛 위치를 구별)
  p.seq = 0;
  p.autoAt = 0;
  p.bud = 0;
  p.dashLeft = 0;
  p.dashDx = 0;
  p.dashDy = 0;
  p.maxHp = p.job.hp;
  p.hp = p.maxHp;
  p.lives = C.MAX_LIVES;
  p.state = 'alive';
  p.respawnAt = 0;
  p.revive = 0;
  p.invUntil = 0; // 피격/부활/스킬 무적 (깜빡임)
  p.dinvUntil = 0; // 대시 무적 (깜빡임 없음)
  p.shooting = false;
  p.shootAngle = -Math.PI / 2;
  p.lastShot = 0;
  p.qAt = 0;
  p.eAt = 0;
  p.dashFull = 0; // 대시 3칸이 다 차는 시각
  p.rapidUntil = 0;
  p.hasteUntil = 0;
  p.beamUntil = 0;
  p.whirlUntil = 0;
  p.beamAcc = 0;
  p.buffUntil = 0;
  p.ult = 0;
  p.ultLeft = p.job.ult.cd || 0; // 쿨타임형 궁극기가 다시 차기까지 남은 ms
  p.dealt = 0;
  p.summonIn = 0.5;
  p.empUntil = 0; // 해골 강화가 끝나는 시각
  p.pets = 0; // 지금까지 모은 해골 수
  BUILD.reset(p);
  DEV.reset(p);
  p.kk = null; // 빌더가 코드로 돌린 룰렛
  p.roll = { perk: 1, rate: 1 }; // kk킬러: 지금까지 쌓인 배수
  p.revives = 0;
  p.idle = 0; // 한자리에 서 있은 시간(초)과 그 자리
  p.idleAt = null;
  p.lag = p.lag || 0; // 왕복 지연(초). 클라이언트가 1초마다 알려줌
}

function resetToWaiting(party) {
  DEV.resetParty(party);
  party.status = 'waiting';
  party.boss = null;
  party.bullets = [];
  party.shots = [];
  party.hazards = [];
  party.late = [];
  party.gifts = [];
  party.potions = [];
  party.potionAt = C.POTION_FIRST_S;
  party.santa = null;
  party.walls = [];
  party.trail = [];
  party.minions = [];
  party.allies = []; // 네크로맨서의 해골
  party.aid = 0;
  party.sleds = []; // 우리 편 산타
  party.seal = null;
  party.show = null;
  party.hid = 0;
  party.bt = 0;
  party.wave = null;
  party.freezeUntil = 0;
  party.score = 0;
  party.bonus = 0;
  party.grade = null;
  party.events = [];
  party.startedAt = 0;
  party.endedAt = 0;
  let i = 0;
  const n = party.players.size;
  for (const p of party.players.values()) resetPlayer(p, i++, n);
}

// 같은 이름이 이미 있으면 뒤에 숫자를 붙인다 (히든 이름은 그대로)
function freeName(name, list) {
  const base = String(name || '익명').trim().slice(0, 12) || '익명';
  if (isDev(base)) return base;
  let s = base;
  for (let i = 2; list.includes(s); i++) s = base.slice(0, 12 - String(i).length) + i;
  return s;
}
function addPlayer(party, id, name, jobId, perk, key, now = Date.now()) {
  key = typeof key === 'string' && key.length >= 8 ? key.slice(0, 64) : '';
  const back = Seat.rejoin(party, key, id, now);
  if (back) return { player: back };
  if (party.pvp && !party.players.has(id) && PVP.size(party) >= PVP.P.MAX) return { error: `PVP서버가 꽉 찼어 (최대 ${PVP.P.MAX}명)` };
  if (!party.pvp && !party.players.has(id)) {
    if (party.status !== 'waiting') return { error: '이미 시작된 파티야' };
    if (party.players.size >= C.MAX_PLAYERS) return { error: `파티가 꽉 찼어 (최대 ${C.MAX_PLAYERS}명)` };
  }
  const used = new Set([...party.players.values()].filter((p) => p.id !== id).map((p) => p.color));
  const job = jobFor(jobId, name);
  const color = used.has(job.color) ? COLORS.find((c) => !used.has(c)) || job.color : job.color;
  const player = {
    id,
    key,
    name: freeName(name, [...party.players.values(), ...(party.bossP ? [party.bossP] : [])].map((p) => p.name)),
    color,
    job,
    perk: Roll.PERKS.includes(perk) ? perk : Roll.PERKS[0], // kk킬러가 로비에서 고른 능력
    input: emptyInput(),
  };
  party.players.set(id, player);
  party.hadPlayers = true;
  party.emptyAt = 0;
  if (!party.hostId) party.hostId = id;
  // 인원이 바뀌면 시작 위치를 다시 고르게 배치
  if (party.status === 'waiting') {
    let i = 0;
    for (const p of party.players.values()) resetPlayer(p, i++, party.players.size);
  } else if (party.pvp) {
    // PVP: 싸우는 중에 들어오면 다음 판까지 구경
    resetPlayer(player, 0, 1);
    player.state = 'out';
    player.lives = 0;
  }
  return { player };
}

// drop: 나가기를 누른 게 아니라 연결이 끊긴 것
function removePlayer(party, id, drop, now = Date.now()) {
  if (drop && Seat.drop(party, id, now)) return;
  if (drop && !party.pvp && party.players.size === 1 && party.players.has(id)) party.emptyAt = now;
  if (party.pvp) return PVP.leave(party, id);
  party.players.delete(id);
  if (party.hostId === id) {
    party.hostId = party.players.size ? party.players.keys().next().value : null;
  }
}

// 아무도 없는 파티: 한 번이라도 누가 들어왔다 다 나갔으면 바로, 아무도 안 들어왔으면 60초 뒤 삭제
function shouldDelete(party, now) {
  if (party.pvp) return false; // PVP서버는 항상 열려 있다
  if (party.players.size > 0) return false;
  if (party.hadPlayers) return !party.emptyAt || now - party.emptyAt > Seat.EMPTY_MS;
  return now - party.createdAt > C.EMPTY_PARTY_MS;
}

// 선생님 등장 연출 길이(초). 화면 쪽(page.tsx)의 INTRO 와 같은 값
const INTRO_S = 3.6;
const inIntro = (party) => !!party.boss && party.boss.intro > 0;

function start(party, now) {
  if (party.pvp) {
    const error = PVP.prepare(party);
    if (error) return { error };
  }
  const n = party.players.size;
  party.coop = party.diff.coop && n >= 2; // 협동 기믹은 2명 이상일 때만
  if (n < party.diff.minPlayers) return { error: `${party.diff.name}은(는) ${party.diff.minPlayers}명 이상부터 시작할 수 있어` };
  resetToWaiting(party);
  const maxHp = party.pvp ? PVP.maxHp(n) : party.teacher.dummy ? party.diff.dummyHp : party.teacher.survive ? party.teacher.survive * 3 : bossMaxHp(party.teacher, n, party.diff);
  party.status = 'playing';
  party.startedAt = now;
  party.boss = {
    x: C.W / 2,
    y: party.teacher.dummy ? 480 : 200,
    vx: 0,
    vy: 0,
    hp: maxHp,
    maxHp,
    phase: 0,
    tx: C.W / 2,
    ty: 200,
    retarget: 1.5,
    hold: 0,
    sigUntil: 0,
    cd: 2,
    bag: [],
    last: -1,
    act: null,
    streams: [],
    trans: 0,
    sealPending: false,
    stun: 0,
    shield: false,
    air: 0,
    intro: INTRO_S, // 등장 연출이 남은 시간. 이 동안은 서로 공격 못 함
    mechAt: party.coop && !party.pvp ? rand(party.diff.mech[0], party.diff.mech[1]) * 0.6 : Infinity,
    mechIdx: 0,
    santaAt: 8, // 이 시각 전에는 산타가 안 나옴
    bombAt: 0, // 이 시각 전에는 부수기 패턴이 다시 안 나옴
  };
  return { ok: true };
}

function restart(party) {
  if (party.status !== 'won' && party.status !== 'lost') return;
  if (party.pvp) return PVP.back(party);
  for (const p of [...party.players.values()]) if (p.away) removePlayer(party, p.id);
  resetToWaiting(party);
}

// ---------- 입력 ----------
const getP = (party, id) => party && party.players.get(id);
const canAct = (party, p) => !!party && !!p && party.status === 'playing' && p.state === 'alive';

function setInput(party, id, input) {
  if (party && party.bossP && party.bossP.id === id) party.bossP.input = sanitizeInput(input);
  const p = getP(party, id);
  if (!p) return;
  const up = p.input.up;
  p.input = sanitizeInput(input);
  if (p.input.up && !up) p.tapUp = true; // 틱 사이에 눌렀다 떼도 점프가 되게
}

// 내 화면의 위치를 서버가 그대로 따라간다. 서버가 따로 계산하면 지연이 흔들릴 때마다 화면이 뒤로 끌려간다.
// 대신 갈 수 있는 거리(bud)를 넘으면 그만큼만 움직여 순간 이동을 막는다.
const AUTO_MS = 400;
const DASH_SLACK = 150; // 지연이 흔들려 조금 일찍 도착한 대시도 받아 준다 (거절하면 화면이 뒤로 끌려감)
function follow(o, p, x, y, pad) {
  x = clamp(x, pad, C.W - pad);
  y = clamp(y, pad, C.H - pad);
  const d = Math.hypot(x - o.x, y - o.y);
  const k = d > p.bud ? p.bud / d : 1;
  p.bud -= d * k;
  o.x += (x - o.x) * k;
  o.y += (y - o.y) * k;
}
function moveTo(party, id, seq, ep, x, y, now) {
  if (!party || ![seq, ep, x, y].every(Number.isFinite)) return;
  if (party.bossP && party.bossP.id === id) return PVP.moveTo(party, id, seq, ep, x, y, now);
  const p = getP(party, id);
  if (!canAct(party, p) || p.ctl || ep !== p.ep || SHOW.is(party, 'type')) return;
  follow(p, p, x, y, M.PLAYER_R);
  if (now >= p.dinvUntil && !SHOW.is(party, 'gravity')) M.pushOut(p, solidWalls(party));
  p.seq = seq;
  p.autoAt = now;
}

// 기본 공격: 누르고 있는 동안 서버가 자동 연사. 각도가 바뀌면 shoot을 다시 보내면 된다.
function shoot(party, id, angle) {
  const p = getP(party, id);
  if (!p || typeof angle !== 'number' || !isFinite(angle)) return;
  p.shooting = true;
  p.shootAngle = angle;
}

function stopShoot(party, id) {
  const p = getP(party, id);
  if (p) p.shooting = false;
}

const dashOf = (p) => (p.kk ? Roll.dash('dash', p.kk.dash, p.kk.rate) : Roll.dash(p.perk, p.roll.perk, p.roll.rate));
function dash(party, id, now) {
  const p = getP(party, id);
  if (p && p.drive) return TRICK.lunge(party, p, now);
  if (!canAct(party, p) || p.ctl || SHOW.is(party, 'type') || p.dashFull - now > (dashOf(p).max - 1) * dashOf(p).cd + DASH_SLACK) return false;
  if (p.dashLeft > 0 && now - p.autoAt >= AUTO_MS) return false;
  if (!M.startDash(p, p.input)) return false;
  p.dashFull = Math.max(p.dashFull, now) + dashOf(p).cd;
  p.bud += M.DASH_DIST + 30;
  p.dinvUntil = Math.max(p.dinvUntil, now + M.DASH_INV);
  party.events.push(['dash', p.id, Math.round(p.x), Math.round(p.y)]);
  return true;
}

// less: 해골 less 마리마다 쿨타임 1초 감소, 최소 0.01초 (네크로맨서)
const AUTO_CD = 100; // 소환 쿨타임(ms)이 이만큼 줄면 자동 소환
const cdOf = (p, spec) => (spec.less ? Math.max(spec.min || 10, spec.cd - Math.floor(p.pets / spec.less) * 1000) : spec.cd);

// key: 'q' | 'e' | 'r'
// 쿨타임이 다 줄어서 저절로 나오는 스킬인지
const isAuto = (p, spec) => !!spec.less && cdOf(p, spec) <= AUTO_CD;
function skill(party, id, key, angle, now) {
  const p = getP(party, id);
  if (p && p.drive && key === 'q') {
    TRICK.release(party, p); // 직접 조종 끝내기
    return false;
  }
  if (!canAct(party, p) || inIntro(party) || SHOW.is(party, 'type') || now < party.trick.still) return false;
  if (typeof angle !== 'number' || !isFinite(angle)) angle = -Math.PI / 2;

  if (p.job.build && (key === 'r' || !party.boss)) return false; // 빌더의 R 은 코드 창

  if (key === 'q' || key === 'e') {
    const at = key === 'q' ? 'qAt' : 'eAt';
    if (now < p[at]) return false;
    const spec = p.job[key];
    if (spec.always && p.pets >= spec.always) return false; // 이미 항상 켜져 있음
    if (spec.type === 'roll' && p.roll[spec.stat] >= Roll.MAX) return false; // 이미 만랩
    p[at] = now + cdOf(p, spec);
    useSkill(party, p, spec, angle, now);
    return true;
  }

  if (key === 'r') {
    const u = p.job.ult;
    if (p.ult < u.max || !party.boss) return false;
    if (u.type === 'timeStop' && (party.wave || now < party.freezeUntil)) return false;
    if ((u.type === 'beam' || u.type === 'whirl') && now < Math.max(p.beamUntil, p.whirlUntil)) return false;
    p.ult = 0;
    p.ultLeft = u.cd || 0;
    // 무제한으로 쓰는 동안에는 궁극기 무적이 없다 (계속 무적이 되니까)
    if (!ultFree(p)) p.invUntil = Math.max(p.invUntil, now + C.ULT_INV_MS);
    party.events.push(['ult', p.id, Math.round(p.x), Math.round(p.y), u.type]);
    useUlt(party, p, u, angle, now);
    return true;
  }
  return false;
}

// 체육대회 공: 한 번 날아갔다가 던진 사람에게 돌아와, 궤도 3개 중 하나에 붙어서 돈다 (기본 공격과 스킬 공 모두)
// r 반지름, max 붙는 개수, w 뽑힐 확률, dir 도는 방향. 도는 공은 보스 탄을 막는다
const ORBITS = [
  { r: 80, max: 4, w: 0.4, dir: 1 },
  { r: 130, max: 6, w: 0.35, dir: -1 },
  { r: 180, max: 8, w: 0.25, dir: 1 },
];
const ORBIT_SPEED = 460;
function joinOrbit(party, s, p) {
  const mine = party.shots.filter((q) => q.owner === p.id && q.orb && !q.dead);
  const on = (i) => mine.filter((q) => q.orb.k === i);
  let k = 0;
  for (let x = Math.random(); k < ORBITS.length - 1 && x >= ORBITS[k].w; k++) x -= ORBITS[k].w;
  const list = on(k);
  // 꽉 찼으면 그 궤도에서 제일 약한 공 중 오래된 것과 바꾼다 (스킬 공이 오래 남게)
  if (list.length >= ORBITS[k].max) list.reduce((a, q) => (q.dmg < a.dmg ? q : a)).dead = true;
  s.dmg = p.job.ult.dmg[s.kind] ?? p.job.ult.dmg[SHOT.basic];
  s.kind = SHOT.ball;
  s.hit = null;
  s.left = 0;
  s.orb = { k, a: Math.atan2(s.y - p.y, s.x - p.x), r: Math.hypot(s.x - p.x, s.y - p.y) };
}
// 같은 궤도의 공끼리 간격이 고르게 벌어지도록 돌린다
function stepOrbits(party, dt) {
  for (const p of party.players.values()) {
    if (!p.balling) continue;
    ORBITS.forEach((O, k) => {
      const list = party.shots.filter((q) => q.owner === p.id && q.orb && q.orb.k === k && !q.dead).sort((a, b) => a.orb.a - b.orb.a);
      const spin = (O.dir * ORBIT_SPEED) / O.r;
      list.forEach((s, i) => {
        const o = s.orb;
        const n = list.length;
        const next = list[(i + 1) % n].orb.a + (i === n - 1 ? Math.PI * 2 : 0);
        const prev = list[(i + n - 1) % n].orb.a - (i === 0 ? Math.PI * 2 : 0);
        o.to = o.a + (spin + (n > 1 ? ((next + prev) / 2 - o.a) * 2.5 : 0)) * dt;
      });
      for (const s of list) {
        const o = s.orb;
        o.a = o.to;
        o.r += (O.r - o.r) * Math.min(1, dt * 4);
        s.vx = (p.x + Math.cos(o.a) * o.r - s.x) / dt;
        s.vy = (p.y + Math.sin(o.a) * o.r - s.y) / dt;
        // 같은 상대는 0.5초에 한 번만
        if (party.bt >= (s.again || 0)) {
          s.again = party.bt + 0.5;
          s.hit = null;
        }
      }
      // 각도를 0~2π 로 맞춰야 다음 틱에도 순서가 맞다
      for (const s of list) s.orb.a = ((s.orb.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    });
  }
}

function addShot(party, p, angle, spec, kind) {
  party.shots.push({
    ball: !!p.balling,
    x: p.x,
    y: p.y,
    vx: Math.cos(angle) * spec.speed,
    vy: Math.sin(angle) * spec.speed,
    dmg: spec.dmg,
    r: spec.r,
    kind,
    breaker: kind === SHOT.breaker,
    homing: false,
    left: spec.range || 0, // 남은 사거리 (0이면 끝까지)
    ji: jobIndex(p.job),
    owner: p.id,
    oi: [...party.players.keys()].indexOf(p.id),
  });
}

function fan(party, p, angle, spec, kind) {
  const c = spec.count || 1;
  const sp = spec.spread || 0;
  for (let i = 0; i < c; i++) addShot(party, p, angle + (i - (c - 1) / 2) * sp, spec, kind);
}

const alivePlayers = (party) => [...party.players.values()].filter((p) => p.state === 'alive');
const inGame = (party) => [...party.players.values()].filter((p) => p.state !== 'out');

// ---------- kk킬러 ----------
// 뽑을 확률과 배수. 뽑은 배수는 계속 곱해져서 쌓인다 (shared/roll.js)
const ROLL = [
  { p: 0.15, mul: 0.5 },
  { p: 0.15, mul: 1 },
  { p: 0.4, mul: 2 },
  { p: 0.27, mul: 3 },
  { p: 0.03, cube: true },
];
function rollDice() {
  let v = Math.random();
  for (let k = 0; k < ROLL.length; k++) if ((v -= ROLL[k].p) < 0) return k;
  return 1;
}
const ULT_GAP = 250; // 무제한일 때 궁극기 사이 최소 간격(ms)
const ultFree = (p) => p.job.q.type === 'roll' && p.roll.rate >= Roll.MAX;
// 룰렛 결과를 쌓고, 바뀐 최대 체력과 대시 칸을 맞춘다
function applyRoll(p, stat, r, now, pvp) {
  const old = dashOf(p);
  p.roll[stat] = Roll.stack(p.roll[stat], r);
  p.dashFull = now + (Math.max(0, p.dashFull - now) / old.cd) * dashOf(p).cd;
  const hp = Roll.hp(p.perk, p.roll.perk, p.job.hp, pvp);
  if (hp > p.maxHp) p.hp += hp - p.maxHp;
  p.maxHp = hp;
  p.hp = Math.min(p.hp, hp);
}
// 빌더가 코드로 돌리는 kk킬러의 룰렛. 고른 능력 하나가 아니라 다섯 가지를 따로 쌓는다 (p.kk). 규칙은 kk킬러와 같다
const KK = {
  names: { damage: '데미지', rate: '연사 속도', move: '이동 속도', hp: '체력', dash: '대시' },
  spin(party, p, stat, times, now) {
    if (!p.kk) p.kk = { damage: 1, rate: 1, move: 1, hp: 1, dash: 1 };
    const old = dashOf(p);
    const was = p.kk[stat];
    let k = 1;
    for (let i = 0; i < times && p.kk[stat] < Roll.MAX; i++) p.kk[stat] = Roll.stack(p.kk[stat], ROLL[(k = rollDice())]);
    p.dashFull = now + (Math.max(0, p.dashFull - now) / old.cd) * dashOf(p).cd;
    if (stat === 'hp' && p.maxHp < ENDLESS) {
      const max = Math.max(1, Math.round((p.maxHp * p.kk.hp) / was));
      p.hp = Math.min(max, p.hp + Math.max(0, max - p.maxHp));
      p.maxHp = max;
    }
    if (now - (p.wheelAt || 0) > 300) {
      p.wheelAt = now;
      party.events.push(['roll', p.id, Math.round(p.x), Math.round(p.y), stat === 'rate' ? 'rate' : 'perk', k]);
    }
    return [was, p.kk[stat], k];
  },
  santa: (party, p, dmg) => party.sleds.length < 30 && callSled(party, p, { dmg, passes: 3 }),
  dice: ROLL,
  MAX: Roll.MAX,
};
function updateRollers(party, dt) {
  for (const p of party.players.values()) {
    if (p.job.q.type !== 'roll' || p.state !== 'alive') continue;
    const f = Roll.skillRate(p.roll.rate);
    // 쿨타임이 f 배로 돈다
    p.qAt -= (f - 1) * dt * 1000;
    p.eAt -= (f - 1) * dt * 1000;
    const u = p.job.ult;
    p.ultLeft = Math.max(0, (ultFree(p) ? Math.min(ULT_GAP, p.ultLeft) : p.ultLeft) - (ultFree(p) ? 1 : f) * dt * 1000);
    p.ult = u.max * (1 - p.ultLeft / u.cd);
  }
}
const SLED = { speed: 1350, r: 95, back: 650, over: 480 };
function aimSled(s, b) {
  const a = Math.atan2(b.y - s.y, b.x - s.x);
  s.vx = Math.cos(a) * s.speed;
  s.vy = Math.sin(a) * s.speed;
  s.left = Math.hypot(b.x - s.x, b.y - s.y) + SLED.over;
  s.hit = new Set();
}
function callSled(party, p, u) {
  const b = party.boss;
  // 내 뒤쪽 화면 밖에서 나타나 나를 지나 보스에게
  const a = Math.atan2(b.y - p.y, b.x - p.x);
  const s = { id: ++party.aid, owner: p.id, x: p.x - Math.cos(a) * SLED.back, y: p.y - Math.sin(a) * SLED.back, dmg: u.dmg, passes: u.passes, speed: SLED.speed * Math.min(2, Roll.skillRate(p.roll.rate)) };
  aimSled(s, b);
  party.sleds.push(s);
}
function updateSleds(party, dt, now) {
  const b = party.boss;
  for (const s of party.sleds) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.left -= s.speed * dt;
    const owner = party.players.get(s.owner);
    party.bullets = party.bullets.filter((bl) => Math.hypot(bl.x - s.x, bl.y - s.y) > SLED.r + bl.r);
    // kind 3 은 문제의 보기라서 건드리지 않는다
    for (const m of party.minions)
      if (m.kind !== 3 && !m.dead && !s.hit.has(m.id) && Math.hypot(m.x - s.x, m.y - s.y) < SLED.r + m.r) {
        s.hit.add(m.id);
        hitMinion(party, m, s.dmg, owner, now);
      }
    if (b.air <= 0 && !s.hit.has('boss') && Math.hypot(b.x - s.x, b.y - s.y) < SLED.r + C.BOSS_R * 0.5) {
      s.hit.add('boss');
      dealDamage(party, owner, s.dmg, b.x, b.y, now);
      party.events.push(['sled', Math.round(b.x), Math.round(b.y)]);
    }
    if (s.left <= 0 && --s.passes > 0) aimSled(s, b);
  }
  party.sleds = party.sleds.filter((s) => s.passes > 0);
}

function useSkill(party, p, spec, angle, now) {
  const ev = (kind, ...rest) => party.events.push([kind, p.id, Math.round(p.x), Math.round(p.y), ...rest]);
  switch (spec.type) {
    case 'spread':
      fan(party, p, angle, spec, SHOT.skill);
      ev('sk', 'spread');
      break;
    case 'breaker':
      addShot(party, p, angle, spec, SHOT.breaker);
      ev('sk', 'breaker');
      break;
    case 'big':
      addShot(party, p, angle, spec, SHOT.big);
      ev('sk', 'big');
      break;
    case 'roll': {
      const k = rollDice();
      applyRoll(p, spec.stat, ROLL[k], now, party.pvp);
      ev('roll', spec.stat, k);
      break;
    }
    case 'empower':
      p.empUntil = now + spec.dur;
      ev('sk', 'empower');
      break;
    case 'robot':
    case 'titan':
      NECRO.robots(party, p, 1, spec.type === 'titan', now);
      ev('sk', spec.type);
      break;
    case 'giant':
      NECRO.summon(party, p, 1, spec.dmg);
      ev('sk', 'giant');
      break;
    case 'rapid':
      p.rapidUntil = now + spec.dur;
      ev('sk', 'rapid');
      break;
    case 'laser': {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const b = party.boss;
      ev('lz', Number(angle.toFixed(3)), 2200);
      for (const m of party.minions) {
        const mx = m.x - p.x;
        const my = m.y - p.y;
        if (mx * dx + my * dy > 0 && Math.abs(mx * dy - my * dx) < m.r + spec.width) hitMinion(party, m, spec.dmg, p, now);
      }
      if (b && b.air <= 0) {
        const bx = b.x - p.x;
        const by = b.y - p.y;
        const proj = bx * dx + by * dy;
        const perp = Math.abs(bx * dy - by * dx);
        if (proj > 0 && perp < C.BOSS_R + spec.width) {
          dealDamage(party, p, spec.dmg, p.x + dx * (proj - C.BOSS_R * 0.6), p.y + dy * (proj - C.BOSS_R * 0.6), now);
        }
      }
      break;
    }
    case 'barrier': {
      const rr = spec.radius;
      party.bullets = party.bullets.filter((bl) => Math.hypot(bl.x - p.x, bl.y - p.y) > rr + bl.r);
      ev('br', rr);
      break;
    }
    case 'guard':
      p.invUntil = Math.max(p.invUntil, now + spec.dur);
      ev('gd', spec.dur);
      break;
    case 'heal':
      for (const t of alivePlayers(party)) {
        if (t.hp < t.maxHp) {
          t.hp = Math.min(t.maxHp, t.hp + spec.amount);
          party.events.push(['hl', t.id, Math.round(t.x), Math.round(t.y), spec.amount]);
        }
      }
      ev('sk', 'heal');
      break;
    case 'shield':
      for (const t of alivePlayers(party)) {
        t.invUntil = Math.max(t.invUntil, now + spec.dur);
        party.events.push(['gd', t.id, Math.round(t.x), Math.round(t.y), spec.dur]);
      }
      break;
    case 'haste':
      for (const t of alivePlayers(party)) {
        t.hasteUntil = now + spec.dur;
        t.haste = spec.move;
        t.invUntil = Math.max(t.invUntil, now + spec.inv);
        party.events.push(['hs', t.id, Math.round(t.x), Math.round(t.y)]);
      }
      break;
  }
}

// ---------- 궁극기 ----------
function reviveNow(party, t, now, extraHp) {
  t.state = 'alive';
  t.lives--; // 살아나는 순간 목숨을 하나 쓴다
  t.hp = Math.min(t.maxHp, Math.ceil(t.maxHp * C.REVIVE_HP) + (extraHp || 0));
  t.revive = 0;
  t.invUntil = Math.max(t.invUntil, now + 1500);
  t.moveT = 0;
  party.events.push(['rv', t.id, Math.round(t.x), Math.round(t.y)]);
}

function useUlt(party, p, u, angle, now) {
  switch (u.type) {
    case 'timeStop':
      party.wave = { x: p.x, y: p.y, r: 0, owner: p.id, dur: u.dur };
      break;
    case 'beam':
      p.beamUntil = now + u.dur;
      p.beamAcc = 0;
      p.shootAngle = angle;
      break;
    case 'sled':
      callSled(party, p, u);
      break;
    case 'corpse':
      NECRO.burst(party, p, u, now);
      break;
    case 'whirl':
      p.whirlUntil = now + u.dur;
      p.balling = true;
      break;
    case 'convert': {
      const list = party.bullets;
      party.bullets = [];
      const n = Math.min(list.length, u.maxShots);
      // 멀리 있는 탄보다 가까운 탄부터 (내 주변이 먼저 깨끗해지는 느낌)
      list.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      for (let i = 0; i < n; i++) {
        const bl = list[i];
        const a = Math.random() * Math.PI * 2;
        party.shots.push({
          x: bl.x,
          y: bl.y,
          vx: Math.cos(a) * 160,
          vy: Math.sin(a) * 160,
          dmg: u.dmgPer,
          r: 4,
          kind: SHOT.homing,
          breaker: false,
          homing: true,
          ji: jobIndex(p.job),
          owner: p.id,
        });
      }
      party.events.push(['cv', p.id, Math.round(p.x), Math.round(p.y), list.length]);
      break;
    }
    case 'fortress':
      for (const t of alivePlayers(party)) {
        t.invUntil = Math.max(t.invUntil, now + u.invDur);
        party.events.push(['gd', t.id, Math.round(t.x), Math.round(t.y), u.invDur]);
      }
      p.buffUntil = now + u.buffDur;
      break;
    case 'rally':
      for (const t of party.players.values()) {
        if (t.state === 'alive') {
          if (t.hp < t.maxHp) {
            const h = Math.min(u.heal, t.maxHp - t.hp);
            t.hp += h;
            party.events.push(['hl', t.id, Math.round(t.x), Math.round(t.y), h]);
          }
          t.invUntil = Math.max(t.invUntil, now + u.invDur);
        } else if (t.state === 'down') {
          reviveNow(party, t, now, u.heal);
          p.revives++;
        } else if (t.state === 'respawning') {
          t.respawnAt = now; // 다음 틱에 즉시 부활
          party.events.push(['rv', t.id, Math.round(t.x), Math.round(t.y)]);
        }
      }
      break;
  }
}

// 보스가 지금 맞을 수 있는지 (페이즈 전환 중, 봉인 중, 점프로 공중에 있을 때는 안 맞음)
const bossVulnerable = (party) => {
  const b = party.boss;
  return !!b && !b.shield && !party.show && party.bt >= b.trans && b.air <= 0;
};

// 때려서 차는 게이지 (쿨타임형 궁극기는 시간으로만 참)
function gainUlt(p, v) {
  if (!p.job.ult.cd) p.ult = Math.min(p.job.ult.max, p.ult + v);
}

// kk킬러가 데미지를 골랐을 때 커지는 배수
const dmgMul = (p, pvp) => (p && p.job.q.type === 'roll' ? Roll.dmg(p.perk, p.roll.perk, pvp) : p && p.job.build ? (pvp ? 0.5 : p.job.build * p.mod.damage * (p.kk ? Roll.dmg('dmg', p.kk.damage) : 1)) : 1);
const ENDLESS = 1e15; // 코드 창에서 체력을 inf 로 바꾸면 안 깎인다
function dealDamage(party, owner, baseDmg, x, y, now) {
  const b = party.boss;
  if (!b || b.hp <= 0 || party.status !== 'playing') return;
  if (!party.mod.guard && b.hp < ENDLESS && baseDmg * dmgMul(owner, !!party.pvp) >= ENDLESS) {
    // 코드 창에서 보호를 끄고 inf 로 때림: 버티기든 페이즈 전환이든 한 방
    if (owner) owner.dealt += b.hp;
    b.hp = 0;
    party.events.push(['bh', Math.round(x), Math.round(y), ENDLESS, owner ? jobIndex(owner.job) : 0, owner ? owner.id : '']);
    return;
  }
  if (!bossVulnerable(party)) {
    if (!party.show) party.events.push(['blk', Math.round(x), Math.round(y)]);
    return;
  }
  let dmg = baseDmg * dmgMul(owner, !!party.pvp);
  if (owner && now < owner.buffUntil) dmg *= owner.job.ult.dmgMul;
  if (party.bt < b.stun) dmg *= C.STUN_DMG_MUL;
  dmg *= DEV.wound(party); // PVP 코드 보스: 평소에는 단단하고 버그가 나면 약하다
  dmg = Math.max(1, Math.round(dmg));
  if (party.teacher.dummy && !party.pvp) {
    // 허수아비: 화면에 뜬 숫자만큼 그대로 깎인다
    if (!party.diff.endless && b.hp < ENDLESS) b.hp = Math.max(0, b.hp - dmg);
    if (owner) {
      owner.dealt += dmg;
      if (now >= owner.beamUntil && now >= owner.whirlUntil) gainUlt(owner, dmg * C.ULT_GAIN);
    }
    party.events.push(['bh', Math.round(x), Math.round(y), dmg, owner ? jobIndex(owner.job) : 0, owner ? owner.id : '']);
    return;
  }
  if (surviving(party)) {
    // 버티기: 보스는 안 깎이고 궁극기 게이지만 찬다
    if (owner && now >= owner.beamUntil && now >= owner.whirlUntil) gainUlt(owner, dmg * C.ULT_GAIN);
    party.events.push(['blk', Math.round(x), Math.round(y)]);
    return;
  }
  const guard = !party.pvp && party.mod.guard && party.teacher.guard;
  if (guard) {
    // 1초에 깎을 수 있는 만큼만 (room 은 시간이 지나면 다시 찬다)
    const cap = b.maxHp * guard;
    b.room = Math.min(cap, (b.room ?? cap) + (party.bt - (b.roomAt ?? party.bt)) * cap);
    b.roomAt = party.bt;
    if (b.room < 1) return;
    dmg = Math.min(dmg, Math.floor(b.room));
    b.room -= dmg;
  }
  const real = Math.min(dmg, b.hp); // 점수와 딜량은 실제로 깎은 만큼만
  if (b.hp < ENDLESS) b.hp -= dmg;
  party.score += Math.round(real * party.diff.score * C.SCORE_MUL);
  if (owner) {
    owner.dealt += real;
    // 궁극기 쓰는 중(레이저)에는 게이지가 안 참
    if (now >= owner.beamUntil && now >= owner.whirlUntil) gainUlt(owner, dmg * C.ULT_GAIN);
  }
  party.events.push(['bh', Math.round(x), Math.round(y), dmg, owner ? jobIndex(owner.job) : 0, owner ? owner.id : '']);
  checkPhase(party);
}

// ---------- 페이즈 ----------
function checkPhase(party) {
  const b = party.boss;
  const th = thresholds(party);
  if (b.phase < th.length && b.hp <= b.maxHp * th[b.phase]) {
    b.hp = Math.ceil(b.maxHp * th[b.phase]);
    enterPhase(party);
  }
}

// ---------- 버티기 (학생주임) ----------
// 보스 체력 = 남은 시간(초). 페이즈마다 survive 초를 버티면 증거가 떨어지고, 주워야 다음으로 넘어간다
const surviving = (party) => !party.pvp && !!party.teacher.survive;
const PROOF_R = 72; // 그림의 빛살보다 조금 넓게
function dropProof(party) {
  const b = party.boss;
  let q = null;
  for (let i = 0; i < 40; i++) {
    q = { x: Math.round(rand(160, C.W - 160)), y: Math.round(rand(260, C.H - 220)), k: b.phase };
    if (Math.hypot(q.x - b.x, q.y - b.y) > 260 && alivePlayers(party).every((p) => Math.hypot(p.x - q.x, p.y - q.y) > 220) && !party.walls.some((w) => Math.abs(w.x - q.x) < w.w / 2 + 50 && Math.abs(w.y - q.y) < w.h / 2 + 50)) break;
  }
  b.proof = q;
  party.events.push(['proof', q.x, q.y, q.k]);
}
function updateSurvive(party, dt) {
  const b = party.boss;
  const each = party.teacher.survive;
  b.left = b.left ?? each;
  if (b.proof) {
    const q = b.proof;
    if (!alivePlayers(party).some((p) => Math.hypot(p.x - q.x, p.y - q.y) < PROOF_R)) return;
    party.events.push(['proofok', q.x, q.y, q.k, Math.round(b.x), Math.round(b.y)]);
    b.proof = null;
    b.left = each;
    if (b.phase >= 2) b.hp = 0;
    else enterPhase(party);
  } else if (party.bt >= b.trans) {
    const was = Math.ceil(b.left);
    b.left = Math.max(0, b.left - dt);
    if (Math.ceil(b.left) < was) party.score += Math.round(20 * party.diff.score * C.SCORE_MUL);
    if (b.left <= 0) dropProof(party);
  }
  // 체력은 그대로 있다가 증거를 주운 순간에만 한 번에 깎인다
  if (b.hp > 0) b.hp = (3 - b.phase) * each;
}
// 두 번째 공격 줄: 탄막만 따로 계속 (움직이면 안 되는 동안에는 쉰다)
function alsoFire(party, dt) {
  const b = party.boss;
  const ph = party.teacher.phases[Math.min(b.phase, party.teacher.phases.length - 1)];
  const also = ph.also;
  if (!also || party.bt < b.trans + 0.5 || party.bt < b.stun || hasHazard(party, ['mugung'])) return;
  b.cd2 = (b.cd2 ?? 1) - dt;
  if (b.cd2 > 0) return;
  const a = thin(party, also[Math.floor(Math.random() * also.length)]);
  doAction(party, a.name && !ph.loud ? { ...a, name: '' } : a);
  b.cd2 = (a.cd * party.diff.cd * (ph.alsoCd || party.teacher.alsoCd || 1.5)) / (party.diff.id === 'final' ? 1.8 : 1); // 기말고사는 더 자주
}
// 난이도별 탄 개수 줄이기
function thin(party, a) {
  const k = party.diff.dens ?? 1;
  if (k === 1) return a;
  const t = { ...a };
  for (const f of ['n', 'count', 'rings']) if (typeof t[f] === 'number' && !AOE.has(a.type) && a.type !== 'homing') t[f] = Math.max(f === 'rings' ? 1 : 3, Math.round(t[f] * k));
  return t;
}

function enterPhase(party) {
  const b = party.boss;
  b.phase++;
  party.bullets = [];
  party.hazards = [];
  party.late = [];
  party.walls = [];
  party.minions = party.minions.filter((m) => m.kind === 4); // summon 으로 부른 적은 남는다
  b.streams = [];
  b.act = null;
  b.air = 0;
  b.stun = 0;
  b.trans = party.bt + C.TRANS_S;
  b.sealPending = party.coop && !party.pvp && !surviving(party);
  b.showPending = !party.pvp;
  SHOW.clear(party);
  b.bag = [];
  b.cd = C.TRANS_S + 0.6;
  b.mechAt = Math.max(b.mechAt, party.bt + C.TRANS_S + 9);
  const ph = party.teacher.phases[Math.min(b.phase, party.teacher.phases.length - 1)];
  party.events.push(['phase', b.phase, ph ? ph.name : '']);
}

// 봉인: 보스가 무적이 되고, 바닥에 발판이 생긴다. 발판을 전부 동시에 밟고 있어야 풀린다.
function createSeal(party) {
  const b = party.boss;
  const n = clamp(alivePlayers(party).length, 1, 4);
  const pads = [];
  if (b.phase % 2 === 1) {
    // 한곳에 모이기: 한 원 안에 최대 3명이 같이 있어야 무적이 풀림
    pads.push({ x: Math.round(rand(200, C.W - 200)), y: Math.round(rand(640, 920)), on: false });
    party.seal = { pads, prog: 0, until: party.bt + C.SEAL_LIMIT, gather: true, cnt: 0 };
    b.shield = true;
    party.events.push(['seal', n, 'gather']);
    return;
  }
  // 화면 아래쪽에 가로로 넓게 (보스는 위에서 봉인 주문을 외움)
  for (let i = 0; i < n; i++) {
    pads.push({
      x: Math.round((C.W * (i + 1)) / (n + 1) + rand(-30, 30)),
      y: Math.round((n > 1 && i % 2 ? 640 : 920) + rand(-30, 30)),
      on: false,
    });
  }
  party.seal = { pads, prog: 0, until: party.bt + C.SEAL_LIMIT };
  b.shield = true;
  party.events.push(['seal', n]);
}

function updateSeal(party, dt, now) {
  const s = party.seal;
  if (!s) return;
  const b = party.boss;
  const alive = alivePlayers(party);
  let on = 0;
  for (const pad of s.pads) {
    pad.on = alive.some((p) => Math.hypot(p.x - pad.x, p.y - pad.y) < C.PAD_R);
    if (pad.on) on++;
  }
  let need = Math.min(s.pads.length, Math.max(1, alivePlayers(party).length));
  if (s.gather) {
    need = Math.min(3, Math.max(1, alivePlayers(party).length));
    on = s.cnt = alive.filter((p) => Math.hypot(p.x - s.pads[0].x, p.y - s.pads[0].y) < C.GATHER_R).length;
    s.pads[0].on = on >= need;
  }
  if (on >= need) s.prog += dt;
  else s.prog = Math.max(0, s.prog - dt * 0.25);
  if (s.prog >= C.SEAL_S) {
    // 성공: 보스 그로기
    party.seal = null;
    b.shield = false;
    b.stun = party.bt + C.STUN_S;
    b.streams = [];
    b.act = null;
    party.bullets = [];
    party.hazards = [];
    party.late = [];
    party.walls = [];
    party.minions = party.minions.filter((m) => m.kind === 4);
    party.events.push(['brk', Math.round(b.x), Math.round(b.y)]);
  } else if (party.bt >= s.until) {
    // 실패: 봉인이 폭발하며 전원 피해, 보스는 그냥 다시 싸움
    party.seal = null;
    b.shield = false;
    party.events.push(['sfail', Math.round(b.x), Math.round(b.y)]);
    for (const p of alivePlayers(party)) hurt(party, p, C.SEAL_FAIL_DMG, now, 'seal');
  }
}

// ---------- 보스 탄 ----------
function pushBullet(party, x, y, ang, sp, a, extra) {
  const bl = {
    x,
    y,
    vx: Math.cos(ang) * sp * C.BULLET_FAST * party.mod.bulletSpeed,
    vy: Math.sin(ang) * sp * C.BULLET_FAST * party.mod.bulletSpeed,
    r: Math.max(1, Math.round((a.r || 6) * C.BULLET_BIG * party.mod.bulletSize)),
    dmg: a.dmg || 1,
    sh: a.shape || 0,
    co: a.color || 0,
    born: party.bt,
  };
  if (extra) Object.assign(bl, extra);
  party.bullets.push(bl);
}

const pickAlive = (party) => {
  if (party.bossP) return party.bossP.aim; // PVP: 보스의 마우스 위치를 노림
  const a = alivePlayers(party);
  return a.length ? a[Math.floor(Math.random() * a.length)] : null;
};
const aimAt = (b, t) => (t ? Math.atan2(t.y - b.y, t.x - b.x) : Math.PI / 2);

function firePattern(party, a) {
  const b = party.boss;
  const sp = (a.speed || 150) * party.diff.bullet;
  // 발사 이펙트용: 종류, 위치, 색
  const volley = (...rest) => party.events.push(['vol', a.type, Math.round(b.x), Math.round(b.y), a.color || 0, ...rest]);
  switch (a.type) {
    case 'ring': {
      const off = Math.random() * Math.PI * 2;
      for (let i = 0; i < a.n; i++) pushBullet(party, b.x, b.y, off + (i / a.n) * Math.PI * 2, sp, a);
      break;
    }
    case 'flower': {
      const off = Math.random() * Math.PI * 2;
      for (let i = 0; i < a.n; i++)
        pushBullet(party, b.x, b.y, off + (i / a.n) * Math.PI * 2, a.speeds[i % 2] * party.diff.bullet, a);
      break;
    }
    case 'aim': {
      const base = aimAt(b, pickAlive(party));
      for (let i = 0; i < a.count; i++) pushBullet(party, b.x, b.y, base + (i - (a.count - 1) / 2) * a.spread, sp, a);
      break;
    }
    case 'fan': {
      const base = aimAt(b, pickAlive(party));
      for (let i = 0; i < a.n; i++) pushBullet(party, b.x, b.y, base + (i - (a.n - 1) / 2) * a.spread, sp, a);
      volley(r2(base));
      break;
    }
    case 'rain':
      volley();
      for (let i = 0; i < a.n; i++)
        pushBullet(party, Math.random() * C.W, -10, Math.PI / 2 + (Math.random() - 0.5) * 0.25, sp * rand(0.85, 1.15), a);
      break;
    case 'side': {
      // 옆에서 줄지어 날아옴 (한쪽 → 반대쪽)
      const dir = Math.random() < 0.5 ? 1 : -1;
      volley(dir);
      const y0 = 120 + Math.random() * 60;
      const gapY = (C.H - 60 - y0) / a.n;
      for (let i = 0; i < a.n; i++)
        pushBullet(party, dir > 0 ? -20 - (i % 2) * 70 : C.W + 20 + (i % 2) * 70, y0 + (i + 0.5) * gapY, dir > 0 ? 0 : Math.PI, sp, a);
      break;
    }
    case 'homing': {
      const base = aimAt(b, pickAlive(party));
      for (let i = 0; i < a.count; i++)
        pushBullet(party, b.x, b.y, base + (i - (a.count - 1) / 2) * 0.4, sp, a, {
          hom: { turn: a.turn, until: party.bt + a.life },
        });
      volley(r2(base));
      break;
    }
    case 'spiral':
      b.streams.push({ ...a, left: a.count, timer: C.SPIN_WARN_S, spin: 1, ang: Math.random() * Math.PI * 2, sp });
      break;
    case 'burst':
      b.streams.push({ ...a, left: a.rings, timer: 0, ang: Math.random() * Math.PI * 2, sp });
      break;
    case 'cross':
      b.streams.push({ ...a, left: Math.max(4, Math.round((a.dur * (party.diff.dens ?? 1)) / a.interval)), timer: C.SPIN_WARN_S, spin: 1, ang: Math.random() * Math.PI * 2, sp });
      break;
    case 'wall':
      b.streams.push({ ...a, left: a.rows, timer: 0, interval: 0.6, sp });
      break;
  }
}

function streamFire(party, s) {
  const b = party.boss;
  switch (s.type) {
    case 'spiral':
      for (let k = 0; k < (s.arms || 2); k++) pushBullet(party, b.x, b.y, s.ang + (k / (s.arms || 2)) * Math.PI * 2, s.sp, s);
      s.ang += s.step;
      break;
    case 'burst':
      for (let i = 0; i < s.n; i++) pushBullet(party, b.x, b.y, s.ang + (i / s.n) * Math.PI * 2, s.sp, s);
      s.ang += s.rot;
      break;
    case 'cross':
      for (let k = 0; k < s.arms; k++) pushBullet(party, b.x, b.y, s.ang + (k / s.arms) * Math.PI * 2, s.sp, s);
      s.ang += s.rotSpeed * s.interval;
      break;
    case 'wall': {
      const slots = 27;
      const gs = Math.floor(Math.random() * (slots - s.gap));
      for (let i = 0; i < slots; i++) {
        if (i >= gs && i < gs + s.gap) continue;
        pushBullet(party, (i + 0.5) * (C.W / slots), -10, Math.PI / 2, s.sp, s);
      }
      break;
    }
  }
}

// ---------- 광역기 ----------
const AOE = new Set(['graph', 'bomb', 'hide', 'mugung', 'slam', 'line', 'shockwave', 'tiles', 'wave', 'charge', 'jump', 'sweep', 'pool', 'summon']);

// 선생님 전용 전범위 패턴
const SIG = new Set(['tiles', 'wave', 'graph']);
// 수학: y = ax 그래프. 원점을 지나는 직선이 멈추지 않고 한 번에 쫙 돈다 (a 가 계속 바뀜)
function castGraph(party, a) {
  const W = party.diff.warn;
  const t1 = party.bt + a.warn * W;
  const rot = a.rot * 0.8 * party.diff.bullet * (Math.random() < 0.5 ? 1 : -1);
  // 시작할 때 아무도 선 위에 있지 않은 기울기로
  const alive = alivePlayers(party);
  // 원점: 보통은 맵 가운데, PVP에서는 보스 (보스를 따라다닌다)
  const fol = !!party.bossP;
  const ox = fol ? party.boss.x : C.W / 2;
  const oy = fol ? party.boss.y : C.H / 2;
  let a0 = 0.5;
  let best = -1;
  for (let i = 0; i < 16; i++) {
    const ang = rand(0, Math.PI);
    const near = Math.min(999, ...alive.map((p) => graphDist({ a0: ang, rot: 0, t1: 0, two: a.two, x: ox, y: oy }, 0, p.x, p.y)));
    if (near > best) {
      best = near;
      a0 = ang;
    }
  }
  addHz(party, { k: 'graph', x: ox, y: oy, fol, a0, rot, two: !!a.two, w: a.width, t1, tot: a.warn * W, t2: t1 + (a.turns * Math.PI) / Math.abs(rot), dmg: a.dmg || 2 });
}
// at 시각의 직선 각도 (수학 좌표 기준)
const graphAng = (h, at) => h.a0 + h.rot * Math.max(0, at - h.t1);
// 직선까지의 거리 (원점은 화면 가운데, y 는 위쪽이 +). two 면 수직인 직선 하나 더
function graphDist(h, at, x, y) {
  const ang = graphAng(h, at);
  const X = x - h.x;
  const Y = h.y - y;
  const d = Math.abs(X * Math.sin(ang) - Y * Math.cos(ang));
  return h.two ? Math.min(d, Math.abs(X * Math.cos(ang) + Y * Math.sin(ang))) : d;
}

// 제한 시간 안에 부숴야 하는 것. 못 부수면 전원 피해, 부수면 선생님이 잠깐 기절
function castBomb(party, a) {
  const alive = alivePlayers(party);
  let pos = { x: C.W / 2, y: C.H / 2 };
  for (let i = 0; i < 40; i++) {
    pos = { x: rand(120, C.W - 120), y: rand(260, C.H - 230) };
    if (alive.every((p) => Math.hypot(p.x - pos.x, p.y - pos.y) > 190) && Math.hypot(party.boss.x - pos.x, party.boss.y - pos.y) > 210) break;
  }
  if (party.bossP) pos = { x: clamp(party.bossP.aim.x, 70, C.W - 70), y: clamp(party.bossP.aim.y, 110, C.H - 70) };
  const n = Math.max(1, inGame(party).length);
  const hp = Math.round(a.hp * party.diff.hp * (1 + 0.75 * (n - 1)));
  const life = a.life;
  party.boss.bombAt = party.bt + C.BOMB_GAP_S;
  party.minions.push({ id: ++party.hid, ...pos, vx: 0, vy: 0, sp: 0, hp, maxHp: hp, r: 52, kind: 2, look: a.look, until: party.bt + life, dmg: a.dmg });
}
const waveX = (h, bt) => {
  const d = Math.max(0, bt - h.t1) * h.speed - h.w;
  return h.dir > 0 ? d : C.W - d;
};
const tileAt = (h, x, y) =>
  clamp(Math.floor((y / C.H) * h.rows), 0, h.rows - 1) * h.cols + clamp(Math.floor((x / C.W) * h.cols), 0, h.cols - 1);
const tileSafe = (h, x, y) => h.safe.includes(tileAt(h, x, y));
// (x, y)에서 가장 가까운 안전한 칸까지 거리와 그 칸 안쪽 지점
function nearestSafe(h, x, y) {
  let best = null;
  const w = C.W / h.cols;
  const hh = C.H / h.rows;
  for (const i of h.safe) {
    const cx = (i % h.cols) * w;
    const cy = Math.floor(i / h.cols) * hh;
    const m = 34;
    const px = clamp(x, cx + m, cx + w - m);
    const py = clamp(y, cy + m, cy + hh - m);
    const d = Math.hypot(px - x, py - y);
    if (!best || d < best.d) best = { x: px, y: py, d };
  }
  return best;
}

// 화면을 칸으로 나누고 안전한 칸만 빼고 전부 터진다. style 에 따라 문제와 칸 모양이 다르다.
//   korean  원고지: 맞춤법이 맞는 칸   math 좌표평면: 조건에 맞는 사분면
//   science 산·염기: 바둑판이 번갈아 터짐   english 객관식: 정답 세로줄
const SPELL = [
  ['며칠', '몇일'], ['설거지', '설겆이'], ['됐다', '됬다'], ['왠지', '웬지'], ['금세', '금새'], ['깨끗이', '깨끗히'], ['베개', '배게'],
];
const WORDS = [
  ['사과', 'apple'], ['학교', 'school'], ['친구', 'friend'], ['책', 'book'], ['물', 'water'], ['고양이', 'cat'], ['선생님', 'teacher'], ['의자', 'chair'],
];
const QUAD = ['x < 0,  y > 0', 'x > 0,  y > 0', 'x < 0,  y < 0', 'x > 0,  y < 0']; // 왼위, 오위, 왼아래, 오아래
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// 세계지도 (위: 북아메리카 유럽 아시아 / 아래: 남아메리카 아프리카 오세아니아)
const LANDS = ['북아메리카', '유럽', '아시아', '남아메리카', '아프리카', '오세아니아'];
const GEO = [
  ['미국', 0], ['캐나다', 0], ['멕시코', 0], ['프랑스', 1], ['영국', 1], ['이탈리아', 1], ['독일', 1], ['대한민국', 2], ['일본', 2], ['중국', 2], ['인도', 2],
  ['브라질', 3], ['아르헨티나', 3], ['아마존강', 3], ['이집트', 4], ['케냐', 4], ['사하라 사막', 4], ['오스트레일리아', 5], ['뉴질랜드', 5],
];
const COMPASS = ['북서', '북', '북동', '서', '', '동', '남서', '남', '남동'];

function castTiles(party, a) {
  const b = party.boss;
  const W = party.diff.warn;
  const warn = a.warn * W * 1.15; // 맵이 넓어서 뛰어갈 시간을 조금 더
  const next = (a.next || a.warn) * W * 1.15;
  const alive = alivePlayers(party);
  // 다음 칸까지 갈 수 있는 거리만 고른다
  let from = alive.map((p) => ({ x: p.x, y: p.y }));
  let prev = -1;
  const parity = Math.random() < 0.5 ? 0 : 1;
  for (let step = 0; step < (a.steps || 1); step++) {
    const h = { k: 'tiles', style: a.style, dmg: a.dmg || 1, q: '', labels: [], reveal: 0 };
    let make;
    if (a.style === 'math') {
      h.cols = h.rows = 2;
      make = () => [pick([0, 1, 2, 3].filter((i) => i !== prev && i !== 3 - prev))];
    } else if (a.style === 'science') {
      h.cols = 4;
      h.rows = 3;
      make = () => Array.from({ length: 12 }, (_, i) => i).filter((i) => ((i % 4) + Math.floor(i / 4) + step + parity) % 2 === 0);
    } else if (a.style === 'map') {
      h.cols = 3;
      h.rows = 2;
      make = () => [pick([0, 1, 2, 3, 4, 5].filter((i) => i !== prev))];
    } else if (a.style === 'compass') {
      h.cols = h.rows = 3;
      make = () => [pick([0, 1, 2, 3, 5, 6, 7, 8].filter((i) => i !== prev))];
    } else if (a.style === 'english') {
      h.cols = 4;
      h.rows = 1;
      make = () => [pick([0, 1, 2, 3].filter((i) => i !== prev))];
    } else {
      h.cols = 5;
      h.rows = 4;
      // 맨 윗줄은 점수판에 가려서 정답으로 쓰지 않음
      make = () => Array.from({ length: 15 }, (_, i) => i + 5).sort(() => Math.random() - 0.5).slice(0, a.safe || 1);
    }
    let best = null;
    for (let t = 0; t < 24; t++) {
      h.safe = make();
      const d = Math.max(0, ...from.map((p) => nearestSafe(h, p.x, p.y).d));
      if (!best || d < best.d) best = { d, safe: h.safe };
      if (d < 480) break;
    }
    h.safe = best.safe;
    prev = h.safe[0];
    from = from.map((p) => nearestSafe(h, p.x, p.y));

    if (a.style === 'math') {
      h.q = QUAD[prev];
    } else if (a.style === 'science') {
      h.q = step ? '이번엔 반대쪽 칸!' : '초록 칸으로!';
    } else if (a.style === 'map') {
      const w = pick(GEO.filter((g) => g[1] === prev));
      h.labels = LANDS;
      h.q = `${w[0]}, 어느 대륙?`;
      h.reveal = party.diff.reveal ?? 0;
    } else if (a.style === 'compass') {
      h.labels = COMPASS;
      h.q = `${COMPASS[prev]}쪽으로 가!`;
      h.reveal = party.diff.reveal ?? 0;
    } else if (a.style === 'english') {
      const w = pick(WORDS);
      const wrong = WORDS.filter((x) => x !== w).sort(() => Math.random() - 0.5);
      h.labels = [0, 1, 2, 3].map((i) => (i === prev ? w[1] : wrong[i][1]));
      h.q = `'${w[0]}'은(는) 영어로?`;
      h.reveal = party.diff.reveal ?? 0;
    } else {
      const w = pick(SPELL);
      h.labels = w;
      h.q = '맞춤법이 맞는 칸은?';
      h.reveal = party.diff.reveal ?? 0;
    }
    h.tot = step ? next : warn;
    h.t1 = party.bt + warn + step * next;
    addHz(party, h);
    b.sigUntil = h.t1;
  }
}

function addHz(party, h) {
  h.id = ++party.hid;
  party.hazards.push(h);
  return h;
}
const hasHazard = (party, kinds) => party.hazards.some((h) => kinds.includes(h.k));

// (x, y)에서 ang 방향으로 화면 끝(inset 만큼 안쪽)까지
function rayEnd(x, y, ang, inset) {
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  let t = 3000;
  if (dx > 1e-6) t = Math.min(t, (C.W - inset - x) / dx);
  if (dx < -1e-6) t = Math.min(t, (inset - x) / dx);
  if (dy > 1e-6) t = Math.min(t, (C.H - inset - y) / dy);
  if (dy < -1e-6) t = Math.min(t, (inset - y) / dy);
  t = Math.max(0, t);
  return { x: x + dx * t, y: y + dy * t };
}

// 충격파 고리의 빈틈 안에 있는지
function inGap(h, x, y) {
  if (!h.gaps || !h.gaps.length) return false;
  const a = Math.atan2(y - h.y, x - h.x);
  return h.gaps.some((g) => {
    let d = a - g;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d) < h.gw / 2;
  });
}

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

// ---------- 벽 (책장) ----------
// 보스 탄과 시선을 막고, 돌진하는 보스가 부딪히면 기절한다. 플레이어 공격은 통과. on 이후부터 단단함
const solidWalls = (party) => party.walls.filter((q) => party.bt >= q.on);
function spawnWalls(party, n, avoid) {
  const put = [];
  for (let i = 0; i < 400 && put.length < n; i++) {
    const x = rand(120, C.W - 120);
    const y = rand(410, C.H - 260);
    const near = i > 250 ? 0.7 : 1; // 자리가 없으면 조금 좁게
    if (put.some((q) => Math.hypot(q.x - x, q.y - y) < 330 * near)) continue;
    if (avoid.some((q) => Math.hypot(q.x - x, q.y - y) < 230 * near)) continue;
    put.push({ id: ++party.hid, x: Math.round(x), y: Math.round(y), w: C.WALL_W, h: C.WALL_H, on: party.bt + C.WALL_RISE });
  }
  party.walls = put;
}
function breakWall(party, q) {
  party.walls = party.walls.filter((o) => o !== q);
  party.events.push(['wbrk', q.x, q.y]);
}
const inRect = (q, x, y, pad) => Math.abs(x - q.x) < q.w / 2 + pad && Math.abs(y - q.y) < q.h / 2 + pad;
// (x1,y1) → (x2,y2) 를 가로막는 벽
function wallBetween(walls, x1, y1, x2, y2, pad) {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
  for (let i = 1; i <= n; i++) {
    const x = x1 + ((x2 - x1) * i) / n;
    const y = y1 + ((y2 - y1) * i) / n;
    for (const q of walls) if (inRect(q, x, y, pad)) return { q, x, y };
  }
  return null;
}
// 시선에서 숨었나 (살짝 후하게)
const sheltered = (walls, h, p) => wallBetween(walls, h.x, h.y, p.x, p.y, 3);

// ---------- 산타 선생님 (영어) ----------
// 선생님과 따로 움직인다. 오른쪽 위에서 나타나 왼쪽 위로 날아가며 선물 15개를 던지고 사라진다.
const SANTA = { time: 7, y: 230, out: 130, n: 15 };
const GRADE_V = { B: 0.65, C: 0.45, D: 0.25, E: 0.05 };
// 지금 등급보다 낮은 성적표만 2장씩 (E면 0점 카드), 나머지는 감점
const SANTA_CARDS = { A: ['B', 'C', 'D'], B: ['C', 'D', 'E'], C: ['D', 'E'], D: ['E'], E: ['0'] };
function castSanta(party) {
  const cards = SANTA_CARDS[rankOf(rankValue(party))];
  const bag = [...cards, ...cards];
  while (bag.length < SANTA.n) bag.push('-');
  bag.sort(() => Math.random() - 0.5);
  party.boss.santaAt = party.bt + C.SANTA_GAP_S;
  party.santa = { x: C.W + SANTA.out, y: SANTA.y, vx: -(C.W + SANTA.out * 2) / SANTA.time, bag };
  party.events.push(['cast', 'santa', 'Merry Christmas']);
}
function updateSanta(party, dt) {
  const s = party.santa;
  if (!s) return;
  s.x += s.vx * dt;
  // 화면 안에 있는 동안 고르게 던진다
  const k = (C.W - 40 - s.x) / (C.W - 80);
  while (s.bag.length && SANTA.n - s.bag.length < k * SANTA.n) throwGift(party, s, s.bag.pop());
  if (s.x < -SANTA.out) party.santa = null;
}
function throwGift(party, s, g) {
  const t = pickAlive(party) || { x: C.W / 2, y: C.H - 120 };
  const ang = aimAt(s, t) + rand(-0.8, 0.8);
  const sp = rand(120, 180) * party.diff.bullet;
  party.gifts.push({ id: ++party.hid, x: s.x, y: s.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g, r: g === '-' ? 20 : 24, born: party.bt });
}
function updateGifts(party, dt) {
  for (const q of party.gifts) {
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    for (const p of alivePlayers(party)) {
      const age = party.bt - q.born;
      if (age < p.lag || Math.hypot(q.x - q.vx * p.lag - p.x, q.y - q.vy * p.lag - p.y) > q.r + C.HIT_R) continue;
      q.dead = true;
      if (q.g === '-') party.score = Math.max(0, party.score - C.SANTA_MINUS);
      else if (q.g === '0') party.score = 0;
      else party.grade = { v: GRADE_V[q.g], at: clamp(1 - party.boss.hp / party.boss.maxHp, 0, 1) };
      party.events.push(['gift', p.id, Math.round(p.x), Math.round(p.y), q.g, C.SANTA_MINUS]);
      break;
    }
  }
  party.gifts = party.gifts.filter((q) => !q.dead && q.x > -60 && q.x < C.W + 60 && q.y > -60 && q.y < C.H + 60);
}

function hideMove(party, act) {
  const b = party.boss;
  const spots = [
    { x: C.W / 2, y: 140 },
    { x: 110, y: 640 },
    { x: C.W - 110, y: 640 },
    { x: 360, y: 140 },
    { x: C.W - 360, y: 140 },
  ].filter((q) => Math.hypot(q.x - b.x, q.y - b.y) > 220 || act.first);
  const to = act.first ? { x: act.x0, y: 140 } : spots[Math.floor(Math.random() * spots.length)];
  act.first = false;
  Object.assign(act, { stage: 'move', sx: b.x, sy: b.y, lx: to.x, ly: to.y, t0: party.bt, t: party.bt + 0.6 });
}

// PVP: 찍은 곳 둘레의 자리
function nearSpot(t, i, n) {
  const ang = (i / Math.max(1, n)) * Math.PI * 2 + rand(-0.4, 0.4);
  const d = rand(150, 210);
  return { x: clamp(t.x + Math.cos(ang) * d, 40, C.W - 40), y: clamp(t.y + Math.sin(ang) * d, 40, C.H - 40) };
}

function doAction(party, a) {
  const b = party.boss;
  const bt = party.bt;
  const W = party.diff.warn;
  const alive = party.bossP ? [party.bossP.aim] : alivePlayers(party);
  if (a.name) party.events.push(['cast', a.type, a.name]);

  switch (a.type) {
    case 'slam': {
      const pts = alive.map((p) => ({ x: p.x, y: p.y }));
      for (let i = 0; i < (a.extra || 0); i++) pts.push(party.bossP ? nearSpot(alive[0], i, a.extra) : { x: rand(60, C.W - 60), y: rand(120, C.H - 50) });
      pts.forEach((pt, i) =>
        addHz(party, { k: 'circle', x: pt.x, y: pt.y, r: a.r, t1: bt + a.warn * W + i * 0.07, tot: a.warn * W, dmg: a.dmg || 2, obj: a.obj || '' })
      );
      break;
    }
    case 'line': {
      const n = a.count;
      for (let i = 0; i < n; i++) {
        const t1 = bt + a.warn * W + i * (a.mode === 'grid' ? 0.1 : 0.16);
        let h;
        if (a.mode === 'grid') {
          let t = alive.length ? alive[Math.floor(i / 2) % alive.length] : null;
          // PVP: 찍은 곳을 가운데로 촘촘한 격자
          const mid = party.bossP && t;
          if (mid) t = { x: t.x + [0, 190, -190][Math.floor(i / 2) % 3], y: t.y + [0, 190, -190][Math.floor(i / 2) % 3] };
          if (i % 2 === 0) {
            const y = t && (mid || i < alive.length * 2) ? t.y + rand(-12, 12) : rand(140, C.H - 40);
            h = { x: 0, y, x2: C.W, y2: y };
          } else {
            const x = t && (mid || i < alive.length * 2) ? t.x + rand(-12, 12) : rand(40, C.W - 40);
            h = { x, y: 0, x2: x, y2: C.H };
          }
        } else {
          const t = alive.length ? alive[i % alive.length] : null;
          const ang = aimAt(b, t) + (i >= alive.length ? rand(-0.6, 0.6) : 0);
          const e = rayEnd(b.x, b.y, ang, -40);
          h = { fol: true, ang, x: b.x, y: b.y, x2: e.x, y2: e.y };
        }
        addHz(party, { k: 'line', ...h, w: a.width, t1, tot: a.warn * W, t2: t1 + a.active, dmg: a.dmg || 2, hit: new Set() });
      }
      if (a.mode !== 'grid') b.hold = bt + a.warn * W + n * 0.16 + a.active;
      break;
    }
    case 'shockwave':
      for (let i = 0; i < a.count; i++)
        addHz(party, {
          k: 'ring',
          fol: true,
          x: b.x,
          y: b.y,
          // 고리에 빈틈이 있어서 그쪽으로 빠져나가거나, 대시 무적으로 통과
          gaps: Array.from({ length: a.gaps == null ? 1 : a.gaps }, () => Math.random() * Math.PI * 2),
          gw: C.RING_GAP,
          t1: bt + a.warn * W + i * a.gap,
          tot: a.warn * W,
          speed: a.speed * party.diff.bullet,
          thick: a.thick,
          dmg: a.dmg || 2,
          hit: new Set(),
        });
      b.hold = bt + a.warn * W + (a.count - 1) * a.gap + 0.2;
      break;
    case 'sweep': {
      // 보스에서 뻗은 레이저 여러 줄이 빙글 돌면서 쓸고 지나감
      const arms = a.arms || 2;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const a0 = aimAt(b, pickAlive(party)) + Math.PI / arms / 2;
      const t1 = bt + a.warn * W;
      addHz(party, { k: 'sweep', fol: true, x: b.x, y: b.y, arms, a0, rot: a.rot * dir, len: 2200, w: a.width, t1, tot: a.warn * W, t2: t1 + a.dur, dmg: a.dmg || 2 });
      b.hold = t1 + a.dur;
      break;
    }
    case 'pool': {
      // 한동안 남아있는 잉크 웅덩이 (밟고 있으면 계속 아픔)
      const pts = alive.map((p) => ({ x: p.x, y: p.y }));
      while (pts.length < a.count) pts.push(party.bossP ? nearSpot(alive[0], pts.length, a.count - 1) : { x: rand(80, C.W - 80), y: rand(160, C.H - 60) });
      pts.slice(0, Math.max(a.count, alive.length)).forEach((pt) => {
        const t1 = bt + a.warn * W;
        addHz(party, { k: 'pool', x: pt.x, y: pt.y, r: a.r, t1, tot: a.warn * W, t2: t1 + a.life, dmg: a.dmg || 1 });
      });
      break;
    }
    case 'summon':
      spawnMinions(party, a);
      break;
    case 'tiles':
      castTiles(party, a);
      break;
    case 'graph':
      castGraph(party, a);
      break;
    case 'bomb':
      castBomb(party, a);
      break;
    case 'wave': {
      // 화면을 가로지르는 파도. 한 칸(섬)만 안전. 다음 파도는 반대쪽에서 온다
      let dir = Math.random() < 0.5 ? 1 : -1;
      const sp = a.speed * party.diff.bullet;
      const cross = (C.W + a.w * 2) / sp;
      let y = clamp((pickAlive(party) || { y: C.H / 2 }).y, 190, C.H - 110);
      for (let i = 0; i < a.count; i++) {
        // 섬은 이전 섬에서 너무 멀지 않게
        const lo = Math.max(180, y - a.shift);
        const hi = Math.min(C.H - 100, y + a.shift);
        y = rand(lo, hi);
        const tot = a.warn * W;
        const t1 = bt + tot + i * (cross * 0.75);
        addHz(party, { k: 'wave', dir, y: Math.round(y), gap: a.gap, w: a.w, speed: sp, t1, tot, t2: t1 + cross, dmg: a.dmg || 1, hit: new Set() });
        dir = -dir;
        b.sigUntil = t1 + cross * 0.8;
      }
      break;
    }
    case 'charge':
      b.act = { type: 'charge', a, left: a.count, stage: 'aim', t: bt + a.warn * W };
      if (a.walls) {
        // 벽을 세우고, 잠깐 동안은 조준선이 사람을 따라다닌다 → 벽 뒤로 유인할 시간
        spawnWalls(party, a.walls, [b, ...alive]);
        b.act.track = C.WALL_RISE + a.track * W;
        b.act.t += b.act.track;
      }
      chargeAim(party, b.act);
      break;
    case 'hide': {
      const x0 = rand(490, C.W - 490);
      b.act = { type: 'hide', a, left: a.steps, x0, first: true };
      spawnWalls(party, Math.max(3, a.steps + 1), [{ x: x0, y: 140 }, { x: 110, y: 640 }, { x: C.W - 110, y: 640 }]);
      hideMove(party, b.act);
      break;
    }
    case 'mugung': {
      // 무궁화 꽃이 피었습니다: 돌아본 동안(t1~t2) 움직이면 걸림. 세는 빠르기는 매번 다르다
      let at = bt;
      for (let i = 0; i < a.steps; i++) {
        const tot = rand(1.5, 3.0) * W;
        const t1 = at + tot;
        addHz(party, { k: 'mugung', x: b.x, y: b.y, t1, tot, t2: t1 + a.stop, dmg: a.dmg || 2, hit: new Set(), n: a.n || 0, speed: a.speed || 130 });
        at = t1 + a.stop + 0.3;
      }
      b.hold = b.sigUntil = at;
      break;
    }
    case 'jump':
      b.act = { type: 'jump', a, left: a.count, stage: 'up', t: bt + 0.4 };
      break;
    default:
      firePattern(party, a);
  }
}

function chargeAim(party, act) {
  const b = party.boss;
  act.target = pickAlive(party);
  act.lockAt = party.bt + (act.track || 0);
  act.stage = 'aim';
  act.hz = addHz(party, { k: 'dash', x: b.x, y: b.y, x2: b.x, y2: b.y, w: C.BOSS_R * 1.6, t1: act.t, tot: act.t - party.bt, dmg: 0 });
  chargeLine(party, act);
}

// 돌진 경로: 화면 끝까지, 벽이 있으면 벽까지만
function chargeLine(party, act) {
  const b = party.boss;
  const t = (act.target && act.target.state === 'alive' && act.target) || pickAlive(party) || { x: C.W / 2, y: C.H - 100 };
  let e = rayEnd(b.x, b.y, aimAt(b, t), C.BOSS_R + 6);
  // PVP: 찍은 곳에서 멈춘다
  const far = Math.hypot(t.x - b.x, t.y - b.y);
  if (party.bossP && far > 60 && far < Math.hypot(e.x - b.x, e.y - b.y)) e = { x: t.x, y: t.y };
  const w = wallBetween(party.walls, b.x, b.y, e.x, e.y, C.BOSS_R * 0.75);
  act.wall = w ? w.q : null;
  if (w) e = w;
  act.ex = act.hz.x2 = e.x;
  act.ey = act.hz.y2 = e.y;
}

// 돌진 / 점프 같은 "몸으로 하는" 공격 진행
function actStep(party, dt) {
  const b = party.boss;
  const act = b.act;
  const a = act.a;
  const bt = party.bt;
  b.vx = 0;
  b.vy = 0;
  if (act.type === 'charge') {
    if (act.stage === 'aim') {
      if (bt < act.lockAt) chargeLine(party, act);
      if (bt >= act.t) {
        act.stage = 'run';
        party.hazards = party.hazards.filter((h) => h.k !== 'dash');
        party.events.push(['rush', Math.round(b.x), Math.round(b.y)]);
      }
      return;
    }
    const sp = a.speed * party.diff.bullet;
    const dx = act.ex - b.x;
    const dy = act.ey - b.y;
    const d = Math.hypot(dx, dy);
    const step = sp * dt;
    if (d <= step) {
      b.x = act.ex;
      b.y = act.ey;
      if (act.wall) {
        // 박치기! 기절
        party.events.push(['bonk', Math.round(b.x), Math.round(b.y)]);
        breakWall(party, act.wall);
        party.walls = [];
        b.act = null;
        b.stun = bt + C.BONK_S;
        b.cd = Math.max(b.cd, 0.8);
        dealDamage(party, null, b.maxHp * C.BONK_DMG, b.x, b.y - 20, 0);
        return;
      }
      party.events.push(['thud', Math.round(b.x), Math.round(b.y)]);
      const off = Math.random() * Math.PI;
      for (let i = 0; i < 10; i++)
        pushBullet(party, b.x, b.y, off + (i / 10) * Math.PI * 2, 160 * party.diff.bullet, { r: 6, shape: 3, color: 5 });
      act.left--;
      if (act.left > 0) {
        act.track = a.walls ? a.track * party.diff.warn * 0.7 : 0;
        act.t = bt + a.warn * party.diff.warn * 0.75 + act.track;
        chargeAim(party, act);
      } else {
        b.act = null;
        party.walls = [];
        b.retarget = 0;
        b.cd = Math.max(b.cd, 0.7);
      }
    } else {
      b.vx = (dx / d) * sp;
      b.vy = (dy / d) * sp;
      b.x += (dx / d) * step;
      b.y += (dy / d) * step;
    }
    return;
  }
  if (act.type === 'hide') {
    if (act.stage === 'move') {
      const k = clamp((bt - act.t0) / 0.6, 0, 1);
      const e = k * k * (3 - 2 * k);
      b.x = act.sx + (act.lx - act.sx) * e;
      b.y = act.sy + (act.ly - act.sy) * e;
      b.air = k < 1 ? Math.sin(k * Math.PI) * 0.6 + 0.01 : 0;
      if (k >= 1) {
        const warn = (act.left === a.steps ? a.warn : a.next || a.warn) * party.diff.warn;
        act.stage = 'stare';
        act.t = bt + warn;
        addHz(party, { k: 'gaze', x: b.x, y: b.y, t1: act.t, tot: warn, dmg: a.dmg || 2 });
      }
    } else if (act.stage === 'stare' && bt >= act.t) {
      // 제일 많이 숨은 벽은 부서진다 → 다음에는 다른 벽을 찾아야 함
      const cnt = new Map();
      for (const p of alivePlayers(party)) {
        const w = sheltered(party.walls, b, p);
        if (w) cnt.set(w.q, (cnt.get(w.q) || 0) + 1);
      }
      act.broken = [...cnt].sort((x, y) => y[1] - x[1])[0]?.[0];
      act.stage = 'after';
      act.t = bt + 0.4;
    } else if (act.stage === 'after' && bt >= act.t) {
      if (act.broken) breakWall(party, act.broken);
      act.left--;
      if (act.left > 0) hideMove(party, act);
      else {
        b.act = null;
        party.walls = [];
        b.retarget = 0;
        b.cd = Math.max(b.cd, 0.6);
      }
    }
    return;
  }
  if (act.type === 'jump') {
    if (act.stage === 'up') {
      b.air = clamp(1 - (act.t - bt) / 0.4, 0, 1);
      if (bt >= act.t) {
        const t = act.spot || pickAlive(party) || { x: C.W / 2, y: C.H / 2 };
        act.spot = null;
        act.lx = clamp(t.x, C.BOSS_R, C.W - C.BOSS_R);
        act.ly = clamp(t.y, C.BOSS_R, C.H - C.BOSS_R);
        act.sx = b.x;
        act.sy = b.y;
        act.t0 = bt;
        act.t = bt + a.warn * party.diff.warn;
        act.stage = 'air';
        addHz(party, { k: 'land', x: act.lx, y: act.ly, r: a.r, t1: act.t, tot: act.t - bt, dmg: a.dmg || 3 });
      }
      return;
    }
    b.air = 1;
    const k = clamp((bt - act.t0) / Math.max(0.01, (act.t - act.t0) * 0.7), 0, 1);
    const e = k * k * (3 - 2 * k);
    b.x = act.sx + (act.lx - act.sx) * e;
    b.y = act.sy + (act.ly - act.sy) * e;
    if (bt >= act.t) {
      b.x = act.lx;
      b.y = act.ly;
      b.air = 0;
      party.events.push(['land', Math.round(b.x), Math.round(b.y), a.r]);
      const off = Math.random() * Math.PI;
      for (let i = 0; i < a.n; i++)
        pushBullet(party, b.x, b.y, off + (i / a.n) * Math.PI * 2, a.speed * party.diff.bullet, { r: 6, shape: 0, color: 4 });
      act.left--;
      if (act.left > 0) {
        act.stage = 'up';
        act.t = bt + 0.45;
      } else {
        b.act = null;
        b.retarget = 0;
        b.cd = Math.max(b.cd, 0.8);
      }
    }
  }
}

// 자유롭게 돌아다니기: 플레이어와 너무 가깝지 않은 곳을 골라 가속/감속하며 이동
function pickTarget(party) {
  const b = party.boss;
  const alive = alivePlayers(party);
  const yMax = 540 + 130 * b.phase;
  let best = null;
  let bestS = -Infinity;
  for (let i = 0; i < 12; i++) {
    const x = rand(80, C.W - 80);
    const y = rand(110, yMax);
    let near = 800;
    for (const p of alive) near = Math.min(near, Math.hypot(p.x - x, p.y - y));
    const far = Math.min(520, Math.hypot(x - b.x, y - b.y));
    const s = Math.min(near, 420) + far * 0.5;
    if (s > bestS) {
      bestS = s;
      best = { x, y };
    }
  }
  b.tx = best.x;
  b.ty = best.y;
  b.retarget = party.bt + rand(1.2, 2.8) / Math.sqrt(party.teacher.speed);
}

function moveBoss(party, dt) {
  const b = party.boss;
  const bt = party.bt;
  if (b.act) return actStep(party, dt);
  if (party.bossP && !party.show) return PVP.move(party, dt, party.now);
  b.air = 0;
  let tx = b.tx;
  let ty = b.ty;
  let spd = C.BOSS_SPEED * party.teacher.speed * (1 + 0.15 * b.phase) * (b.shield ? 0.8 : 1) * party.mod.speed;
  if (bt < b.trans || b.shield || party.show) {
    tx = C.W / 2;
    ty = b.shield ? 165 : 215;
    spd = 320;
  } else if (bt < b.stun || bt < b.hold) {
    tx = b.x;
    ty = b.y;
  } else if (b.mv) {
    // 코드 창에서 바꾼 움직임
    [tx, ty] = DEV.path(party);
    spd = TRICK.driven(party) ? Math.max(spd, 330) : spd || C.BOSS_SPEED * party.mod.speed;
  } else if (bt >= b.retarget || Math.hypot(b.tx - b.x, b.ty - b.y) < 14) {
    pickTarget(party);
    tx = b.tx;
    ty = b.ty;
  }
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy);
  const want = d > 1 ? Math.min(spd, d * 2.2) : 0;
  const dvx = d > 1 ? (dx / d) * want : 0;
  const dvy = d > 1 ? (dy / d) * want : 0;
  const k = Math.min(1, dt * 3);
  b.vx += (dvx - b.vx) * k;
  b.vy += (dvy - b.vy) * k;
  b.x = clamp(b.x + b.vx * dt, C.BOSS_R + 8, C.W - C.BOSS_R - 8);
  b.y = clamp(b.y + b.vy * dt, C.BOSS_R + 8, C.H - C.BOSS_R - 8);
}

// 협동 기믹: 모여!(쉐어) / 흩어져!(산개)
function startMech(party) {
  const b = party.boss;
  const d = party.diff;
  const alive = alivePlayers(party);
  if (alive.length < 2) return;
  const type = b.mechIdx % 2 === 0 ? 'share' : 'spread';
  b.mechIdx++;
  const warn = C.MECH_WARN * d.warn;
  const t1 = party.bt + warn;
  if (type === 'share') {
    const first = alive[Math.floor(Math.random() * alive.length)];
    const targets = [first];
    // 4명 이상이면 두 무리로 나눠서
    if (alive.length >= 4) {
      const second = alive
        .filter((p) => p !== first)
        .sort((p, q) => Math.hypot(q.x - first.x, q.y - first.y) - Math.hypot(p.x - first.x, p.y - first.y))[0];
      targets.push(second);
    }
    const need = Math.min(3, Math.ceil(alive.length / targets.length));
    for (const t of targets)
      addHz(party, { k: 'share', target: t.id, x: t.x, y: t.y, r: C.SHARE_R, t1, tot: warn, total: d.share, need });
  } else {
    for (const t of alive)
      addHz(party, { k: 'spread', target: t.id, x: t.x, y: t.y, r: C.SPREAD_R, t1, tot: warn, dmg: d.spreadDmg });
  }
  party.events.push(['mech', type]);
}

// ---------- 부하 (쫓아오는 녀석 / 튕겨 다니는 녀석) ----------
function spawnMinions(party, a) {
  const b = party.bossP ? party.bossP.aim : party.boss; // PVP: 찍은 곳에 소환
  const hpMul = 1 + C.MINION_HP_PER_EXTRA * (Math.max(1, party.players.size) - 1);
  for (let i = 0; i < a.count && party.minions.filter((m) => m.kind !== 4).length < C.MINION_MAX; i++) {
    const ang = (i / a.count) * Math.PI * 2 + rand(-0.3, 0.3);
    const sp = a.speed * 1.25 * party.diff.bullet;
    const hp = Math.round(a.hp * hpMul);
    party.minions.push({
      id: ++party.hid,
      x: clamp(b.x + Math.cos(ang) * 70, 20, C.W - 20),
      y: clamp(b.y + Math.sin(ang) * 70, 20, C.H - 20),
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      sp,
      hp,
      maxHp: hp,
      r: Math.round((a.r || 12) * 1.5),
      kind: a.kind === 'bounce' ? 1 : 0,
      look: a.look || '',
      until: party.bt + a.life,
      dmg: a.dmg || 1,
    });
  }
}

function hitMinion(party, m, dmg, owner, now) {
  if (m.dead) return;
  dmg *= dmgMul(owner, !!party.pvp);
  m.hp -= dmg;
  if (m.kind === 3) {
    if (m.hp <= 0) SHOW.answer(party, m, owner, HELP, now);
    return;
  }
  if (owner) gainUlt(owner, dmg * C.ULT_GAIN * 0.5);
  if (m.hp <= 0) {
    m.dead = true;
    party.score += Math.round(20 * party.diff.score * C.SCORE_MUL);
    party.events.push(['mk', Math.round(m.x), Math.round(m.y), m.look]);
    if (m.kind === 2) {
      party.events.push(['bombok', Math.round(m.x), Math.round(m.y)]);
      if (!party.boss.act && !party.boss.shield) party.boss.stun = Math.max(party.boss.stun, party.bt + C.BOMB_STUN_S);
    }
  }
}

const { thaw, tagView, setMouse } = require('./runner');
// 코드 창의 머리 위 글상자. 없으면 안 보낸다
function tagsOf(party) {
  const out = {};
  const put = (k, t) => t && (t = tagView(t)) && (out[k] = t);
  for (const p of party.players.values()) put(`p:${p.id}`, p.tag);
  put('b:0', party.trick.tag);
  for (const m of party.minions) if (!m.dead) put(`u:m${m.id}`, m.tag);
  for (const a of party.allies) put(`u:a${a.id}`, a.tag);
  return Object.keys(out).length ? out : undefined;
}
// 물든 색 (who.color)
function tintsOf(party) {
  const out = {};
  const put = (k, c) => c && (out[k] = c);
  for (const p of party.players.values()) put(`p:${p.id}`, p.tint);
  put('b:0', party.trick.tint);
  for (const m of party.minions) if (!m.dead) put(`u:m${m.id}`, m.tint);
  for (const a of party.allies) put(`u:a${a.id}`, a.tint);
  return Object.keys(out).length ? out : undefined;
}
function updateMinions(party, now, dt) {
  SUMMON.updateFoes(party, dt);
  const alive = alivePlayers(party);
  for (const m of party.minions) {
    if (m.dead || party.bt < m.halt) continue;
    if (m.kind === 3) {
      m.x += m.vx * dt;
      continue;
    }
    if (m.kind === 0 && alive.length) {
      let t = alive[0];
      let td = Infinity;
      for (const p of alive) {
        const d = Math.hypot(p.x - m.x, p.y - m.y);
        if (d < td) {
          td = d;
          t = p;
        }
      }
      const k = Math.min(1, dt * 2.2);
      m.vx += ((Math.cos(Math.atan2(t.y - m.y, t.x - m.x)) * m.sp) - m.vx) * k;
      m.vy += ((Math.sin(Math.atan2(t.y - m.y, t.x - m.x)) * m.sp) - m.vy) * k;
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.x < m.r || m.x > C.W - m.r) {
      m.vx = -m.vx;
      m.x = clamp(m.x, m.r, C.W - m.r);
    }
    if (m.y < m.r || m.y > C.H - m.r) {
      m.vy = -m.vy;
      m.y = clamp(m.y, m.r, C.H - m.r);
    }
    if (m.kind === 2) {
      // 제한 시간이 끝남: 전원 피해
      if (party.bt >= m.until) {
        m.dead = true;
        party.events.push(['bombx', Math.round(m.x), Math.round(m.y)]);
        if (surviving(party)) strike(party, m.dmg, 'bomb', () => true);
        else for (const p of alive) hurt(party, p, m.dmg, now, 'bomb');
      }
      continue;
    }
    for (const p of alive) {
      if (Math.hypot(p.x - (m.x - m.vx * p.lag), p.y - (m.y - m.vy * p.lag)) < m.r + C.HIT_R) {
        const hit = hurt(party, p, m.dmg, now, 'minion');
        // 쫓아오는 녀석은 부딪히면 터짐
        if (surviving(party)) m.rub = (m.rub || 0) + 1;
        if ((hit || m.rub > 10) && m.kind === 0) {
          m.dead = true;
          party.events.push(['mpop', Math.round(m.x), Math.round(m.y), m.look]);
        }
      }
    }
    if (party.bt >= m.until) {
      m.dead = true;
      party.events.push(['mpop', Math.round(m.x), Math.round(m.y), m.look]);
    }
  }
  party.minions = party.minions.filter((m) => !m.dead);
}

// src: 무엇에 맞았는지 (bullet, body, circle, land, line, ring, tiles, wave, share, spread)
// 넓은 자리를 통째로 때리는 공격은 대시 무적으로 못 피한다 (밖으로 나가야 함).
// 선(레이저, 충격파 고리, 그래프, 빙글 레이저)과 점(탄, 부하, 몸통 박치기)은 대시로 피할 수 있다.
const AREA = new Set(['circle', 'land', 'pool', 'tiles', 'gaze', 'share', 'spread', 'mugung', 'bomb', 'seal', 'fail']);
function hurt(party, p, dmg, now, src) {
  if (p.state !== 'alive' || (p.away && !party.pvp) || now < p.invUntil || (now < p.dinvUntil && !AREA.has(src)) || dmg <= 0 || !party.mod.damage) return false;
  if (surviving(party) && party.teacher.touch) {
    // 학생주임: 맞은 뒤 무적이 없고 닿아 있는 동안 조금씩 계속 깎인다. 숫자도 틱마다 하나씩
    p.hp = Math.round((p.hp - party.teacher.touch * party.mod.damage) * 100) / 100;
    party.events.push(['ph', p.id, Math.round(p.x), Math.round(p.y), party.teacher.touch, src || 'bullet', 1]);
    killCheck(party, p, now);
    return false; // 맞은 걸로 치지 않아서 겹쳐 있으면 계속 닿는다
  }
  dmg = Math.max(1, Math.round(dmg * party.diff.dmg * party.mod.damage));
  p.hp -= dmg;
  p.invUntil = now + C.HIT_INV_MS;
  party.events.push(['ph', p.id, Math.round(p.x), Math.round(p.y), dmg, src || 'bullet']);
  killCheck(party, p, now);
  return true;
}

// ---------- 내 화면 기준 피격 판정 ----------
// 플레이어 화면에 보이는 보스 쪽은 "조금 과거"이고, 그걸 보고 움직인 입력은 또 늦게 도착한다. 합치면 왕복 지연(p.lag)만큼 어긋난다.
// 그래서 지금 도착한 플레이어 위치를, p.lag 만큼 과거의 탄·광역기와 비교한다. 화면에서 피했으면 안 맞는다.
const LAG_MAX = 0.3;
const HELP = { hurt, HIT_R: C.HIT_R, SCORE_MUL: C.SCORE_MUL };
function setLag(party, id, ms) {
  const p = getP(party, id);
  if (p && typeof ms === 'number' && isFinite(ms)) p.lag = clamp(ms / 1000, 0, LAG_MAX);
}
const maxLag = (party) => alivePlayers(party).reduce((m, p) => Math.max(m, p.lag), 0);

// lag 초 전의 보스 위치
function bossAgo(party, lag) {
  const b = party.boss;
  if (!lag || !party.trail.length) return b;
  const want = party.bt - lag;
  for (let i = party.trail.length - 1; i >= 0; i--) if (party.trail[i].bt <= want) return party.trail[i];
  return party.trail[0];
}

// 한 번에 터지는 공격: 플레이어마다 자기 지연만큼 뒤에 판정
function strike(party, dmg, src, inside) {
  for (const p of alivePlayers(party)) party.late.push({ at: party.bt + p.lag, id: p.id, dmg, src, inside });
}
const STING_S = 0.7;
const BODY_R = 10; // 학생주임의 탄은 몸 어디를 스쳐도 닿은 것
function updateLate(party, now) {
  const wait = [];
  const due = [];
  for (const l of party.late) (party.bt >= l.at ? due : wait).push(l);
  party.late = wait;
  for (const l of due) {
    const p = party.players.get(l.id);
    if (p && p.state === 'alive' && l.inside(p)) hurt(party, p, l.dmg, now, l.src);
    // 학생주임: 한 번에 터지는 공격은 STING_S 동안 남아 있다
    if (surviving(party) && party.teacher.touch) {
      l.end = l.end ?? party.bt + STING_S;
      if (party.bt < l.end) party.late.push(l);
    }
  }
}

function updateHazards(party, now) {
  const bt = party.bt;
  const alive = () => alivePlayers(party);
  const extra = maxLag(party); // 지연이 있는 사람의 판정이 끝날 때까지 조금 더 남겨둠 (화면에는 안 보냄)
  const keep = [];
  // 지속되는 공격: 플레이어마다 "그 사람 화면의 시각"(at)으로 판정
  const each = (h, fn) => {
    for (const p of alive()) {
      const at = bt - p.lag;
      if (at < h.t1 || (h.t2 != null && at >= h.t2)) continue;
      // 보스를 따라다니는 공격은 그 사람 화면에서 보스가 있던 자리를 기준으로 (q: 그만큼 옮긴 위치)
      const o = h.fol ? bossAgo(party, p.lag) : h;
      fn(p, at, { x: p.x + h.x - o.x, y: p.y + h.y - o.y });
    }
  };
  for (const h of party.hazards) {
    // 지속되는 공격은 보스가 움직이면 같이 움직인다
    if (h.fol) {
      h.x = party.boss.x;
      h.y = party.boss.y;
      if (h.k === 'line') {
        const e = rayEnd(h.x, h.y, h.ang, -40);
        h.x2 = e.x;
        h.y2 = e.y;
      }
    }
    // 대상 따라다니기
    if (h.target && bt < h.t1) {
      const t = party.players.get(h.target);
      if (t && t.state === 'alive') {
        h.x = t.x;
        h.y = t.y;
      }
    }
    switch (h.k) {
      case 'circle':
      case 'land':
        if (bt >= h.t1) {
          strike(party, h.dmg, h.k, (p) => Math.hypot(p.x - h.x, p.y - h.y) < h.r + C.HIT_R);
          party.events.push(['boom', Math.round(h.x), Math.round(h.y), h.r, h.k === 'land' ? 1 : 0]);
          continue;
        }
        break;
      case 'line':
        if (bt >= h.t1) {
          if (!h.fired) {
            h.fired = true;
            party.events.push(['lzr', Math.round(h.x), Math.round(h.y), Math.round(h.x2), Math.round(h.y2)]);
          }
          each(h, (p, at, q) => {
            if (h.hit.has(p.id)) return;
            if (segDist(q.x, q.y, h.x, h.y, h.x2, h.y2) < h.w / 2 + C.HIT_R && hurt(party, p, h.dmg, now, 'line')) h.hit.add(p.id);
          });
          if (bt >= h.t2 + extra) continue;
        }
        break;
      case 'dash':
        break;
      case 'ring':
        if (bt >= h.t1) {
          each(h, (p, at, q) => {
            if (h.hit.has(p.id) || inGap(h, q.x, q.y)) return;
            const r = (at - h.t1) * h.speed;
            if (Math.abs(Math.hypot(q.x - h.x, q.y - h.y) - r) < h.thick / 2 + C.HIT_R && hurt(party, p, h.dmg, now, 'ring')) h.hit.add(p.id);
          });
          if ((bt - h.t1 - extra) * h.speed > 2100) continue;
        }
        break;
      case 'sweep':
        if (bt >= h.t1) {
          each(h, (p, at, q) => {
            const base = h.a0 + h.rot * (at - h.t1);
            for (let k = 0; k < h.arms; k++) {
              const ang = base + (k / h.arms) * Math.PI * 2;
              if (segDist(q.x, q.y, h.x, h.y, h.x + Math.cos(ang) * h.len, h.y + Math.sin(ang) * h.len) < h.w / 2 + C.HIT_R) {
                hurt(party, p, h.dmg, now, 'sweep');
                break;
              }
            }
          });
          if (bt >= h.t2 + extra) continue;
        }
        break;
      case 'pool':
        if (bt >= h.t1) {
          each(h, (p) => {
            if (Math.hypot(p.x - h.x, p.y - h.y) < h.r) hurt(party, p, h.dmg, now, 'pool');
          });
          if (bt >= h.t2 + extra) continue;
        }
        break;
      case 'tiles':
        if (bt >= h.t1) {
          strike(party, h.dmg, 'tiles', (p) => !tileSafe(h, p.x, p.y));
          party.events.push(['tiles', h.style]);
          continue;
        }
        break;
      case 'wave':
        if (bt >= h.t2 + extra) continue;
        each(h, (p, at) => {
          if (h.hit.has(p.id) || Math.abs(p.x - waveX(h, at)) > h.w / 2 + C.HIT_R || Math.abs(p.y - h.y) < h.gap / 2) return;
          if (hurt(party, p, h.dmg, now, 'wave')) h.hit.add(p.id);
        });
        break;
      case 'gaze':
        if (bt >= h.t1) {
          const walls = party.walls.slice();
          strike(party, h.dmg, 'gaze', (p) => !sheltered(walls, h, p));
          party.events.push(['gaze', Math.round(h.x), Math.round(h.y), ...walls.flatMap((q) => [q.x, q.y, q.w, q.h])]);
          continue;
        }
        break;
      case 'graph':
        each(h, (p, at, q) => {
          if (graphDist(h, at, q.x, q.y) < h.w / 2 + C.HIT_R) hurt(party, p, h.dmg, now, 'graph');
        });
        if (bt >= h.t2 + extra) continue;
        break;
      case 'mugung':
        // 세는 동안 천천히 퍼지는 탄 한 바퀴 → 멈춰 있어도 되는 자리를 골라야 함
        if (!h.shot && h.n && bt >= h.t1 - h.tot) {
          h.shot = true;
          const off = Math.random() * Math.PI;
          for (let i = 0; i < h.n; i++)
            pushBullet(party, party.boss.x, party.boss.y, off + (i / h.n) * Math.PI * 2, h.speed * party.diff.bullet, { r: 7, shape: 2, color: 7 });
        }
        if (bt >= h.t2 + extra) continue;
        each(h, (p, at) => {
          // 반응할 시간 0.35초는 봐줌
          if (at < h.t1 + 0.35 || h.hit.has(p.id) || !(M.inputDir(p.input) || p.dashLeft > 0)) return;
          if (hurt(party, p, h.dmg, now, 'mugung')) h.hit.add(p.id);
        });
        break;
      case 'share':
        // 막 뛰어 들어온 사람도 세어 주려고 제일 느린 사람의 지연만큼 기다렸다가 판정
        if (bt >= h.t1 + extra) {
          // 필요한 인원이 다 들어오면 성공(피해 없음), 모자라면 안에 있는 사람끼리 총 피해를 나눠 받음
          const inside = alive().filter((p) => Math.hypot(p.x - h.x, p.y - h.y) < h.r);
          const ok = inside.length >= h.need;
          if (!ok && inside.length) {
            const per = Math.ceil(h.total / inside.length);
            for (const p of inside) hurt(party, p, per, now, 'share');
          }
          party.events.push(['share', Math.round(h.x), Math.round(h.y), h.r, inside.length, ok ? 1 : 0]);
          continue;
        }
        break;
      case 'spread':
        if (bt >= h.t1) {
          strike(party, h.dmg, 'spread', (p) => p.id !== h.target && Math.hypot(p.x - h.x, p.y - h.y) < h.r);
          party.events.push(['spread', Math.round(h.x), Math.round(h.y), h.r]);
          continue;
        }
        break;
    }
    keep.push(h);
  }
  party.hazards = keep;
  updateLate(party, now);
}

// ---------- 쓰러짐 / 목숨 ----------
function loseLife(party, p, now) {
  p.lives--;
  p.revive = 0;
  party.events.push(['pd', p.id, Math.round(p.x), Math.round(p.y)]);
  if (p.lives > 0) {
    p.state = 'respawning';
    p.respawnAt = now + C.RESPAWN_MS;
  } else {
    p.state = 'out';
  }
}

function killCheck(party, p, now) {
  if (p.hp > 0) return;
  p.hp = 0;
  p.shooting = false;
  p.dashLeft = 0;
  p.beamUntil = 0;
  p.whirlUntil = 0;
  // 2명 이상이면 그 자리에 눕고, 동료가 살려줘야만 목숨 1개를 쓰고 일어난다. 마지막 목숨이었거나 혼자면 바로 죽는다
  // 버티기에서는 여럿이어도 눕지 않고 목숨 1개를 쓰고 바로 부활한다 (다 같이 누우면 남은 목숨까지 날아가서)
  if (!surviving(party) && p.lives > 1 && inGame(party).some((t) => t !== p)) {
    p.state = 'down';
    p.revive = 0;
    party.events.push(['pdn', p.id, Math.round(p.x), Math.round(p.y)]);
  } else {
    loseLife(party, p, now);
  }
}

function updateDown(party, now, dt) {
  const alive = alivePlayers(party);
  for (const p of party.players.values()) {
    if (p.state !== 'down') continue;
    const helpers = alive.filter((t) => Math.hypot(t.x - p.x, t.y - p.y) < C.REVIVE_R);
    if (helpers.length) {
      p.revive += ((dt * 1000) / C.REVIVE_MS) * (1 + 0.5 * (helpers.length - 1));
      if (p.revive >= 1) {
        for (const t of helpers) t.revives++;
        reviveNow(party, p, now, 0);
        continue;
      }
    } else {
      p.revive = Math.max(0, p.revive - dt * 0.5);
    }
  }
  // 일으켜 줄 사람이 한 명도 없으면 누워 있던 사람까지 모두 탈락
  if (!alivePlayers(party).length && ![...party.players.values()].some((p) => p.state === 'respawning'))
    for (const p of party.players.values()) {
      if (p.state !== 'down') continue;
      p.lives = 1;
      loseLife(party, p, now);
    }
}

// ---------- 회복 물약 ----------
function updatePotions(party) {
  if (party.bt >= party.potionAt) {
    party.potionAt = party.bt + C.POTION_EVERY_S / (1 + 0.25 * (inGame(party).length - 1));
    if (party.potions.length < C.POTION_MAX) {
      // 보스와 책장에서 떨어진 곳
      for (let k = 0; k < 12; k++) {
        const x = Math.round(rand(90, C.W - 90));
        const y = Math.round(rand(200, C.H - 130));
        if (Math.hypot(x - party.boss.x, y - party.boss.y) < 260) continue;
        if (party.walls.some((q) => Math.abs(q.x - x) < q.w / 2 + 40 && Math.abs(q.y - y) < q.h / 2 + 40)) continue;
        party.potions.push({ id: ++party.hid, x, y });
        party.events.push(['pot', x, y]);
        break;
      }
    }
  }
  // 다친 사람만 마신다 (체력이 가득이면 남겨둠)
  party.potions = party.potions.filter((q) => {
    const p = alivePlayers(party).find((t) => t.hp <= t.maxHp - 1 && Math.hypot(t.x - q.x, t.y - q.y) < C.POTION_R);
    if (!p) return true;
    const amt = Math.round(Math.min(C.POTION_HEAL, p.maxHp - p.hp) * 100) / 100;
    p.hp += amt;
    party.events.push(['hl', p.id, Math.round(p.x), Math.round(p.y), amt]);
    return false;
  });
}

// 지금 이동 속도 배율 (직업 x 속도 버프)
const moveMul = (p, now) => p.job.move * (p.job.q.type === 'roll' ? Roll.move(p.perk, p.roll.perk) : p.kk ? Roll.move('move', p.kk.move) : 1) * (now < p.hasteUntil ? p.haste : 1) * p.mod.speed;

// 졸지 마!: 한자리에 계속 서 있으면 선생님이 분필을 던진다. 가만히 서서 쏘기만 해서는 못 이긴다
const IDLE = { s: 4, again: 1.5, far: 70, r: 78, warn: 0.95 };
function updateIdle(party, dt) {
  const b = party.boss;
  const t = party.teacher;
  // 가만히 있어야 하거나 자리를 지켜야 하는 때는 세지 않는다
  const wait = party.pvp || t.dummy || t.survive || party.show || party.seal || party.bt < b.trans || party.bt < b.stun || hasHazard(party, ['mugung', 'tiles', 'gaze', 'share', 'spread', 'wave']);
  for (const p of party.players.values()) {
    if (p.state !== 'alive' || p.away || p.coding || p.ctl || !p.idleAt || Math.hypot(p.x - p.idleAt.x, p.y - p.idleAt.y) > IDLE.far) {
      p.idle = 0;
      p.idleAt = { x: p.x, y: p.y };
    } else if (!wait && (p.idle += dt) >= IDLE.s) {
      p.idle = IDLE.s - IDLE.again;
      const tot = IDLE.warn * party.diff.warn;
      addHz(party, { k: 'circle', x: p.x, y: p.y, r: IDLE.r, t1: party.bt + tot, tot, dmg: 2, obj: 'chalk' });
      party.events.push(['nap', p.id, Math.round(p.x), Math.round(p.y)]);
    }
  }
}

// ---------- 한 틱 ----------
function update(party, now, dt) {
  for (const id of Seat.gone(party, now)) removePlayer(party, id);
  if (Seat.paused(party)) {
    party.startedAt += dt * 1000;
    return;
  }
  if (party.pvp) {
    const v = PVP.verdict(party, now);
    if (v) {
      party.status = v;
      endBattle(party, now);
    }
  }
  party.now = now;
  // 부활 + 이동
  for (const p of party.players.values()) {
    if (party.status === 'playing' && p.state === 'respawning' && now >= p.respawnAt) {
      const s = respawnPoint();
      p.x = s.x;
      p.y = s.y;
      p.ep++;
      p.hp = p.maxHp;
      p.state = 'alive';
      p.invUntil = now + C.RESPAWN_INV_MS;
      p.dashLeft = 0;
      p.moveT = 0;
    }
    if (p.state === 'alive') {
      const env = SHOW.is(party, 'gravity') ? { floor: SHOW.FLOOR } : null;
      const forced = DEV.steer(party, p, now); // PVP 코드 보스가 조종하는 중
      const input = forced || (SHOW.is(party, 'type') ? null : env && p.tapUp ? { ...p.input, up: true } : p.input);
      p.bud = Math.min(Math.max(150, p.bud), p.bud + (env ? 1500 : M.BASE_SPEED * moveMul(p, now) * 1.5) * dt);
      // 화면에서 위치를 보내주는 동안은 그 위치를 그대로 쓰고, 끊기면(봇, 가려진 탭) 서버가 움직인다
      if (!forced && now - p.autoAt < AUTO_MS) p.dashLeft = Math.max(0, p.dashLeft - dt);
      else M.step(p, input, dt, moveMul(p, now), solidWalls(party), env);
    }
    p.tapUp = false;
  }

  if (party.status !== 'playing') return;
  const b = party.boss;
  if (b.intro > 0) {
    b.intro = Math.max(0, b.intro - dt);
    party.startedAt = now; // 시간은 싸움이 시작될 때부터 잰다
    return;
  }
  dt *= party.trick.speed; // 코드 창의 game.speed. 사람의 움직임은 위에서 끝났다
  const frozen = now < party.freezeUntil;
  if (!frozen) party.bt += dt;
  TRICK.update(party, now);
  const bt = party.bt;
  const still = now < party.trick.still; // freeze(all, 초): 우리 탄과 소환수도 멈춘다

  // 기본 공격 자동 연사
  for (const p of party.players.values()) {
    if (p.state !== 'alive' || !p.shooting || p.job.basic.off || still) continue;
    const basic = p.job.q.type === 'roll' ? Roll.shot(p.job.basic, p.roll.rate) : p.kk ? Roll.shot(Gun.shot(p.job.basic, p.gun), p.kk.rate) : Gun.shot(p.job.basic, p.gun);
    const cd = basic.cd / (now < p.rapidUntil ? p.job.q.rate || 1 : 1);
    const since = now - p.lastShot;
    if (since < cd) continue;
    // 틱 간격(33ms) 때문에 연사 속도가 깎이지 않도록 쿨타임 단위로 누적
    p.lastShot = since < cd * 2 ? p.lastShot + cd : now;
    fan(party, p, p.shootAngle, basic, SHOT.basic);
  }

  // 올나이트 레이저 (벼락치기 궁극기): 마우스 방향, 닿는 보스 탄 삭제, 보스에 닿으면 지속 피해
  for (const p of party.players.values()) {
    if (p.state !== 'alive' || now >= p.beamUntil) continue;
    const u = p.job.ult;
    const dx = Math.cos(p.shootAngle);
    const dy = Math.sin(p.shootAngle);
    party.bullets = party.bullets.filter((bl) => {
      const rx = bl.x - p.x;
      const ry = bl.y - p.y;
      return !(rx * dx + ry * dy > 0 && Math.abs(rx * dy - ry * dx) < u.width + bl.r);
    });
    for (const m of party.minions) {
      const mx = m.x - p.x;
      const my = m.y - p.y;
      if (mx * dx + my * dy > 0 && Math.abs(mx * dy - my * dx) < m.r + u.width) hitMinion(party, m, u.dps * dt, p, now);
    }
    const bx = b.x - p.x;
    const by = b.y - p.y;
    const proj = bx * dx + by * dy;
    if (b.air <= 0 && proj > 0 && Math.abs(bx * dy - by * dx) < C.BOSS_R + u.width) {
      p.beamAcc += u.dps * dt;
      if (p.beamAcc >= 18) {
        const d = Math.floor(p.beamAcc);
        p.beamAcc -= d;
        dealDamage(party, p, d, p.x + dx * (proj - C.BOSS_R * 0.7), p.y + dy * (proj - C.BOSS_R * 0.7), now);
      }
    }
  }

  // 체육대회 (체육부장 궁극기): 이 동안 던진 공은 stepOrbits 가 움직인다
  for (const p of party.players.values()) p.balling = p.state === 'alive' && now < p.whirlUntil;

  // 시간정지 파동
  if (party.wave) {
    const w = party.wave;
    w.r += C.WAVE_SPEED * dt;
    if (Math.hypot(b.x - w.x, b.y - w.y) <= w.r + C.BOSS_R) {
      party.freezeUntil = now + w.dur;
      party.wave = null;
      party.events.push(['fz', Math.round(b.x), Math.round(b.y)]);
    } else if (w.r > C.WAVE_MAX) {
      party.wave = null;
    }
  }

  if (!frozen && party.status === 'playing') {
    // 페이즈 전환이 끝나면 선생님의 특별 능력 → (여럿이면) 봉인
    if (b.showPending && bt >= b.trans) {
      b.showPending = false;
      SHOW.start(party);
    }
    SHOW.update(party, dt, HELP, now);
    if (party.show) b.mechAt = Math.max(b.mechAt, bt + 6);
    if (b.sealPending && !party.show && bt >= b.trans && bt >= b.stun) {
      b.sealPending = false;
      createSeal(party);
    }

    const dummy = party.teacher.dummy && !party.pvp;
    if (!dummy || b.mv) moveBoss(party, dt);
    party.trail.push({ bt, x: b.x, y: b.y, air: b.air, run: !!b.act && b.act.type === 'charge' && b.act.stage === 'run' ? b.act.a.dmg || 2 : 0 });
    while (party.trail.length && party.trail[0].bt < bt - LAG_MAX - 0.1) party.trail.shift();

    // 행동 고르기
    if (party.bossP) PVP.control(party, dt);
    if (surviving(party)) {
      updateSurvive(party, dt);
      alsoFire(party, dt);
    }
    const busy = dummy || !party.mod.attack || party.pvp || !!party.show || bt < b.trans || bt < b.stun || !!b.act || TRICK.driven(party);
    if (!busy) {
      b.cd -= dt;
      if (b.cd <= 0) {
        const a = nextAction(party);
        if (a) {
          doAction(party, a);
          // 부수기·그래프 중에는 탄막을 뜸하게
          const calm = !surviving(party) && (b.shield || hasHazard(party, ['graph', 'tiles', 'mugung']) || party.minions.some((m) => m.kind === 2));
          b.cd = ((calm ? Math.max(1.8, a.cd) * 1.7 : a.cd) * party.diff.cd) / (surviving(party) ? 1 / (party.teacher.phases[b.phase]?.fast || 1) : fireRate(party.players.size));
          // (overlap 이 없는 난이도) 전용 패턴이나, 움직이면 안 되는 무궁화가 끝날 때까지는 다른 공격을 쉬어서 거기에 집중하게
          if (b.sigUntil > bt && (!party.diff.overlap || a.type === 'mugung')) b.cd = b.sigUntil - bt + 0.5;
        } else b.cd = 0.3;
      }
      if (party.coop && !surviving(party) && bt >= b.mechAt && !b.shield && !b.act && !hasHazard(party, ['tiles', 'wave', 'share', 'spread', 'mugung', 'graph']) && !party.minions.some((m) => m.kind === 2)) {
        startMech(party);
        b.mechAt = bt + rand(party.diff.mech[0], party.diff.mech[1]);
      }
    }

    // 연속 발사 (회오리 등)
    if (bt >= b.trans && bt >= b.stun) {
      for (const s of b.streams) {
        s.timer -= dt;
        while (s.timer <= 0 && s.left > 0) {
          streamFire(party, s);
          s.left--;
          s.timer += s.interval;
        }
      }
      b.streams = b.streams.filter((s) => s.left > 0);
    }

    thaw(party.bullets, bt); // 코드 창의 freeze(bullets, 초)
    // 보스 탄 이동 (유도탄은 가까운 플레이어 쪽으로 천천히 꺾임)
    const alive = alivePlayers(party);
    for (const bl of party.bullets) {
      if (bl.hold) continue;
      if (bl.hom && bt < bl.hom.until && alive.length) {
        let t = alive[0];
        let td = Infinity;
        for (const p of alive) {
          const d = Math.hypot(p.x - bl.x, p.y - bl.y);
          if (d < td) {
            td = d;
            t = p;
          }
        }
        const sp = Math.hypot(bl.vx, bl.vy);
        const cur = Math.atan2(bl.vy, bl.vx);
        let diff = Math.atan2(t.y - bl.y, t.x - bl.x) - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const na = cur + clamp(diff, -bl.hom.turn * dt, bl.hom.turn * dt);
        bl.vx = Math.cos(na) * sp;
        bl.vy = Math.sin(na) * sp;
      }
      bl.x += bl.vx * dt;
      bl.y += bl.vy * dt;
    }
    const solid = solidWalls(party);
    if (solid.length) party.bullets = party.bullets.filter((bl) => !solid.some((q) => inRect(q, bl.x, bl.y, bl.r * 0.5)));
    party.bullets = party.bullets.filter((bl) => bl.x > -40 && bl.x < C.W + 40 && bl.y > -40 && bl.y < C.H + 40);

    updateIdle(party, dt);
    updateHazards(party, now);
    updateMinions(party, now, dt);
    updateSanta(party, dt);
    updateGifts(party, dt);
    updatePotions(party);

    // 보스 몸에 닿으면 (돌진 중에는 더 아픔)
    for (const p of alivePlayers(party)) {
      const o = p.lag ? bossAgo(party, p.lag) : party.trail[party.trail.length - 1];
      if (o && !dummy && o.air <= 0 && !party.show && bt >= b.stun && Math.hypot(p.x - o.x, p.y - o.y) < C.BOSS_R * 0.85 * party.trick.size + C.HIT_R * p.size) hurt(party, p, o.run || C.CONTACT_DMG, now, 'body');
    }

    // 플레이어 피격
    for (const p of party.players.values()) {
      if (p.state !== 'alive' || (p.away && !party.pvp) || now < p.invUntil || now < p.dinvUntil) continue;
      for (let i = 0; i < party.bullets.length; i++) {
        const bl = party.bullets[i];
        if (bt - bl.born < p.lag) continue; // 아직 그 사람 화면에는 없는 탄
        if (Math.hypot(bl.x - bl.vx * p.lag - p.x, bl.y - bl.vy * p.lag - p.y) < bl.r + (surviving(party) ? BODY_R : C.HIT_R) * p.size) {
          if (surviving(party) && party.teacher.touch) {
            // 탄은 사라지지 않고 뚫고 지나간다
            hurt(party, p, 1, now, 'bullet');
            if (p.state !== 'alive') break;
            continue;
          }
          party.bullets.splice(i, 1);
          hurt(party, p, bl.dmg || 1, now, 'bullet');
          break;
        }
      }
    }
  }

  if (!frozen || party.seal) updateSeal(party, dt, now);
  updateDown(party, now, dt);
  // 네크로맨서: 쿨타임이 AUTO_CD 까지 줄면 누르지 않아도 계속 소환한다
  if (party.status === 'playing')
    for (const p of party.players.values())
      if (p.state === 'alive') for (const k of ['q', 'e']) if (isAuto(p, p.job[k])) skill(party, p.id, k, p.shootAngle, now);
  if (party.status === 'playing') {
    BUILD.update(party, now, dt);
    DEV.update(party, now);
  }
  if (!still) {
    NECRO.update(party, dt, now);
    SUMMON.updateAllies(party);
    updateSleds(party, dt, now);
    updateRollers(party, dt);
  }

  // 플레이어 공격 이동 + 보스 피격
  if (!still) stepOrbits(party, dt);
  for (const s of still ? [] : party.shots) {
    if (s.ball) {
      const p = party.players.get(s.owner);
      if (!p || !p.balling) {
        if (s.kind === SHOT.ball) s.dead = true;
        s.ball = false; // 궁극기가 끝나면 날아가던 공은 보통 공으로
      }
    }
    if (s.homing) {
      // 유도탄: 보스 쪽으로 서서히 방향을 틀며 가속
      const a = Math.atan2(b.y - s.y, b.x - s.x);
      const k = Math.min(1, dt * 5);
      s.vx += (Math.cos(a) * C.HOMING_SPEED - s.vx) * k;
      s.vy += (Math.sin(a) * C.HOMING_SPEED - s.vy) * k;
    }
    s.px = s.x; // 빠른 탄이 한 틱에 뛰어넘지 않게, 지나온 길 전체로 판정
    s.py = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  party.minions = party.minions.filter((m) => !m.dead);
  if (!still) party.shots = party.shots.filter((s) => {
    if (s.dead) return false;
    const owner = party.players.get(s.owner);
    const lag = owner ? owner.lag : 0;
    const near = (x, y) => segDist(x, y, s.px, s.py, s.x, s.y);
    if (s.breaker || s.orb) party.bullets = party.bullets.filter((bl) => near(bl.x, bl.y) > s.r + bl.r);
    if (!s.homing) {
      for (const m of party.minions) {
        if (!m.dead && !(s.hit && s.hit.has(m.id)) && near(m.x - m.vx * lag, m.y - m.vy * lag) < m.r + s.r) {
          hitMinion(party, m, s.dmg, owner, now);
          if (s.breaker || s.ball) (s.hit = s.hit || new Set()).add(m.id);
          party.events.push(['mh', Math.round(m.x), Math.round(m.y), s.ji, s.owner]);
          if (!s.breaker && !s.ball) return false;
        }
      }
    }
    const o = s.homing || s.kind === SHOT.ball ? b : bossAgo(party, lag);
    if (o.air <= 0 && !(s.hit && s.hit.has('boss')) && near(o.x, o.y) < C.BOSS_R * party.trick.size + s.r) {
      // 맞은 자리는 보스 가장자리로
      const a = Math.atan2(s.py - o.y, s.px - o.x);
      dealDamage(party, owner, s.dmg, o.x + Math.cos(a) * C.BOSS_R * 0.7, o.y + Math.sin(a) * C.BOSS_R * 0.7, now);
      if (!s.ball) return false;
      (s.hit = s.hit || new Set()).add('boss');
    }
    if (s.orb) return true;
    // 체육대회 공은 맵 끝에 닿아도 돌아온다
    if (s.ball && (s.x < 0 || s.x > C.W || s.y < 0 || s.y > C.H)) {
      s.x = clamp(s.x, 0, C.W);
      s.y = clamp(s.y, 0, C.H);
      s.left = 0.01;
    }
    if (s.left) {
      s.left -= Math.hypot(s.x - s.px, s.y - s.py);
      if (s.left <= 0) {
        const p = s.ball && party.players.get(s.owner);
        if (!p) return false;
        joinOrbit(party, s, p);
        return true;
      }
    }
    return s.x > -30 && s.x < C.W + 30 && s.y > -30 && s.y < C.H + 30;
  });

  // 승패
  if (party.status !== 'playing') return;
  if (party.teacher.dummy && !party.pvp && alivePlayers(party).some((p) => Math.hypot(p.x - BREAK_BTN.x, p.y - BREAK_BTN.y) < BREAK_BTN.r)) b.hp = 0;
  if (b.hp <= 0) {
    b.hp = 0;
    party.status = 'won';
    party.bonus = Math.round(healthRatio(party) * 1000 * party.diff.score * C.SCORE_MUL);
    party.score += party.bonus;
    party.events.push(['win', Math.round(b.x), Math.round(b.y)]);
    endBattle(party, now);
  } else if (![...party.players.values()].some((p) => p.state !== 'out' && !p.away)) {
    party.status = 'lost';
    endBattle(party, now);
  }
}

function nextAction(party) {
  const b = party.boss;
  const ph = party.teacher.phases[Math.min(b.phase, party.teacher.phases.length - 1)];
  const acts = ph.actions;
  // 모여!/흩어져!/퀴즈 경고 중에는 탄막만, 봉인 중에는 큰 광역기 금지
  const mech = hasHazard(party, ['tiles', 'wave', 'share', 'spread', 'mugung', 'graph']) || party.minions.some((m) => m.kind === 2);
  // 특별 등장: 공격할 차례마다 일정 확률로 같이 나옴 (teachers.js 의 special). 선생님은 그대로 공격한다
  const sp = party.teacher.special;
  if (sp && !mech && !b.shield && party.bt >= b.santaAt && Math.random() < sp.chance) castSanta(party);
  for (let tries = 0; tries < acts.length * 2; tries++) {
    if (!b.bag.length) {
      b.bag = acts.map((_, i) => i).sort(() => Math.random() - 0.5);
      if (b.bag.length > 1 && b.bag[0] === b.last) b.bag.push(b.bag.shift());
      // 페이즈가 시작되면 그 선생님의 전용 패턴을 두 번째에 꼭 보여준다
      if (b.sigPhase !== b.phase) {
        b.sigPhase = b.phase;
        const s = b.bag.findIndex((i) => SIG.has(acts[i].type));
        if (s > 1) b.bag.splice(1, 0, b.bag.splice(s, 1)[0]);
      }
    }
    const i = b.bag.shift();
    const a = acts[i];
    if (mech && AOE.has(a.type)) continue;
    if (b.shield && AOE.has(a.type)) continue;
    if (a.type === 'bomb' && party.bt < b.bombAt) continue;
    b.last = i;
    return thin(party, a);
  }
  return null;
}

function endBattle(party, now) {
  party.endedAt = now;
  party.bullets = [];
  party.shots = [];
  party.hazards = [];
  party.late = [];
  party.gifts = [];
  party.potions = [];
  party.santa = null;
  party.walls = [];
  party.minions = [];
  party.allies = [];
  for (const p of party.players.values()) p.pets = 0;
  party.sleds = [];
  party.show = null;
  party.seal = null;
  party.wave = null;
  party.freezeUntil = 0;
  if (party.boss) {
    party.boss.streams = [];
    party.boss.act = null;
    party.boss.air = 0;
    party.boss.shield = false;
    party.boss.proof = null;
  }
  for (const p of party.players.values()) {
    p.shooting = false;
    p.beamUntil = 0;
    p.whirlUntil = 0;
    p.buffUntil = 0;
  }
}

// ---------- 클라이언트로 보내는 상태 ----------
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

// 빙글빙글 쏘는 중이면 [각도, 도는 속도(rad/초), 갈래 수, 색, 아직 준비 중이면 1]
function spinView(b) {
  const s = b.streams.find((q) => q.spin);
  if (!s) return null;
  const v = s.type === 'cross' ? s.rotSpeed : s.step / s.interval;
  const wait = s.timer > s.interval;
  return [r2(s.ang - v * Math.max(0, s.timer)), r2(v), s.arms || 2, s.color || 0, wait ? 1 : 0];
}

// 리더보드에 남길 한 판의 결과
function result(party, now) {
  return {
    score: party.score,
    rank: rankOf(rankValue(party)),
    won: party.status === 'won',
    diff: party.diff.id,
    teacherId: party.teacher.id,
    time: Math.round(party.bt),
    at: now,
    players: [...party.players.values()].map((p) => ({ name: p.name, job: p.job.id })),
  };
}

function hazardView(h, bt) {
  const o = { i: h.id, k: h.k, rem: r2(h.t1 - bt), tot: r2(h.tot) };
  if (h.fol) o.f = 1; // 화면에서 보스 그림에 붙여 그린다
  switch (h.k) {
    case 'circle':
    case 'land':
    case 'share':
    case 'spread':
      o.x = Math.round(h.x);
      o.y = Math.round(h.y);
      o.r = h.r;
      if (h.k === 'share') {
        o.n = h.need;
        o.t = h.target;
      }
      if (h.k === 'spread') o.t = h.target;
      if (h.obj) o.obj = h.obj;
      break;
    case 'line':
    case 'dash':
      o.x = Math.round(h.x);
      o.y = Math.round(h.y);
      o.x2 = Math.round(h.x2);
      o.y2 = Math.round(h.y2);
      o.w = h.w;
      if (h.t2) o.end = r2(h.t2 - bt);
      break;
    case 'sweep':
      o.x = Math.round(h.x);
      o.y = Math.round(h.y);
      o.n = h.arms;
      o.a = r2(h.a0 + h.rot * Math.max(0, bt - h.t1));
      o.rot = r2(h.rot);
      o.w = h.w;
      o.end = r2(h.t2 - bt);
      break;
    case 'gaze':
      o.x = Math.round(h.x);
      o.y = Math.round(h.y);
      break;
    case 'graph': {
      o.x = Math.round(h.x);
      o.y = Math.round(h.y);
      o.a = Math.round(graphAng(h, bt) * 1000) / 1000;
      o.rot = r2(h.rot);
      o.n = h.two ? 2 : 1;
      o.w = h.w;
      o.end = r2(h.t2 - bt);
      break;
    }
    case 'mugung':
      o.end = r2(h.t2 - bt);
      break;
    case 'pool':
      o.x = Math.round(h.x);
      o.y = Math.round(h.y);
      o.r = h.r;
      o.end = r2(h.t2 - bt);
      break;
    case 'ring':
      o.x = Math.round(h.x);
      o.y = Math.round(h.y);
      o.r = Math.round(Math.max(0, bt - h.t1) * h.speed);
      o.th = h.thick;
      o.g = h.gaps.map(r2);
      o.gw = h.gw;
      break;
    case 'tiles':
      o.c = h.cols;
      o.n = h.rows;
      o.sf = h.safe;
      o.st = h.style;
      o.q = h.q;
      o.lb = h.labels;
      o.rv = h.reveal;
      break;
    case 'wave':
      o.x = Math.round(waveX(h, bt));
      o.y = h.y;
      o.r = h.gap / 2;
      o.w = h.w;
      o.a = h.dir;
      o.rot = Math.round(h.speed);
      break;
  }
  return o;
}

function snapshot(party, now) {
  const b = party.boss;
  const bt = party.bt;
  return {
    status: party.status,
    hostId: party.hostId,
    diff: party.diff.id,
    coop: !!party.coop,
    score: party.score,
    bonus: party.bonus,
    rank: rankOf(rankValue(party)),
    time: party.startedAt ? Math.round(((party.endedAt || now) - party.startedAt) / 100) / 10 : 0,
    freeze: Math.max(0, party.freezeUntil - now),
    wave: party.wave ? [Math.round(party.wave.x), Math.round(party.wave.y), Math.round(party.wave.r)] : null,
    players: [...party.players.values()].map((p) => ({
      id: p.id,
      name: shownName(p.name),
      away: p.away ? 1 : undefined, // 연결이 끊겨 자리만 남은 사람
      dev: isDev(p.name) || undefined,
      color: p.color,
      job: p.job.id,
      x: p.x,
      y: p.y,
      hp: p.hp,
      maxHp: p.maxHp,
      lives: p.lives,
      state: p.state,
      inv: now < p.invUntil,
      dinv: now < p.dinvUntil,
      dashing: p.dashLeft > 0,
      cdQ: Math.max(0, p.qAt - now),
      cdE: Math.max(0, p.eAt - now),
      dash: Math.max(0, p.dashFull - now),
      rapid: Math.max(0, p.rapidUntil - now),
      haste: Math.max(0, p.hasteUntil - now),
      mul: moveMul(p, now),
      seq: p.seq,
      ep: p.ep,
      beam: Math.max(0, p.beamUntil - now),
      whirl: Math.max(0, p.whirlUntil - now),
      buff: Math.max(0, p.buffUntil - now),
      bd: p.job.build ? BUILD.view(p) : undefined,
      gun: p.gun || undefined,
      sz: p.size !== 1 ? r2(p.size) : undefined,
      look: p.look || undefined,
      drv: TRICK.driveView(p) || undefined, // 내가 직접 조종하는 것
      ctl: p.ctl ? p.ctl.mode : undefined, // 코드 보스가 움직이는 중
      binds: DEV.binds(p, now), // 직접 만든 스킬: 키, 이름, 남은 쿨타임, 쿨타임
      jobs: p.jobs.length || undefined, // 코드 창에서 돌고 있는 코드 수
      pets: p.pets || undefined,
      emp: NECRO.power(p, now) > 1 ? Math.max(1, p.empUntil - now) : undefined,
      roll: p.job.q.type === 'roll' ? [r2(p.roll.perk), r2(p.roll.rate), p.perk] : undefined,
      kk: p.kk ? [p.kk.damage, p.kk.rate, p.kk.dash].map(r2) : undefined, // 빌더가 코드로 돌린 룰렛
      aim: Math.round(p.shootAngle * 100) / 100,
      ult: Math.floor(p.ult),
      ultMax: p.job.ult.max,
      cdR: p.job.ult.cd ? Math.round(p.ultLeft) : undefined,
      respawn: p.state === 'respawning' ? Math.max(0, p.respawnAt - now) : 0,
      rev: p.state === 'down' ? r2(p.revive) : 0,
      dealt: Math.round(p.dealt),
      revives: p.revives,
    })),
    boss: b && {
      x: b.x,
      y: b.y,
      vx: Math.round(b.vx),
      hp: Math.ceil(b.hp),
      maxHp: b.maxHp,
      phase: b.phase,
      phases: party.diff.phases,
      endless: party.diff.endless || undefined,
      left: surviving(party) ? Math.ceil(b.left ?? party.teacher.survive) : undefined,
      proof: b.proof ? [b.proof.x, b.proof.y, b.proof.k] : undefined,
      th: thresholds(party),
      shield: b.shield,
      trans: r2(Math.max(0, b.trans - bt)),
      stun: r2(Math.max(0, b.stun - bt)),
      air: r2(b.air),
      intro: r2(b.intro),
      act: b.act ? b.act.type + ':' + b.act.stage : '',
      spin: spinView(b),
    },
    tr: TRICK.view(party),
    show: SHOW.view(party),
    seal: party.seal && {
      pads: party.seal.pads.map((p) => [Math.round(p.x), Math.round(p.y), p.on ? 1 : 0]),
      prog: r2(party.seal.prog / C.SEAL_S),
      left: r1(Math.max(0, party.seal.until - bt)),
      need: Math.min(party.seal.gather ? 3 : party.seal.pads.length, Math.max(1, alivePlayers(party).length)),
      r: party.seal.gather ? C.GATHER_R : 0,
      cnt: party.seal.cnt || 0,
    },
    hazards: party.hazards.filter((h) => h.t1 - bt <= h.tot + 0.01 && !(h.t2 != null && bt >= h.t2) && !(h.k === 'share' && bt >= h.t1)).map((h) => hazardView(h, bt)),
    santa: party.santa ? [Math.round(party.santa.x), party.santa.y, Math.round(party.santa.vx)] : null,
    btn: party.teacher && party.teacher.dummy && !party.pvp && party.status === 'playing' ? [BREAK_BTN.x, BREAK_BTN.y, BREAK_BTN.r] : undefined,
    potions: party.potions.map((q) => [q.x, q.y, q.id]),
    gifts: party.gifts.map((q) => [Math.round(q.x), Math.round(q.y), Math.round(q.vx), Math.round(q.vy), q.g, q.id]),
    walls: party.walls.map((q) => [q.id, q.x, q.y, q.w, q.h, bt >= q.on ? 1 : 0]),
    tags: tagsOf(party),
    tints: tintsOf(party),
    still: now < party.trick.still || undefined, // freeze(all, 초)
    minions: party.minions.filter((m) => !m.dead).map((m) => [Math.round(m.x), Math.round(m.y), m.r, m.kind, Math.round((m.hp / m.maxHp) * 100), m.id, m.look, m.kind === 2 ? r1(Math.max(0, m.until - bt)) : 0]),
    bullets: party.bullets.map((bl) => [
      Math.round(bl.x),
      Math.round(bl.y),
      bl.r,
      Math.round(bl.vx),
      Math.round(bl.vy),
      bl.dmg,
      bl.sh,
      bl.co,
    ]),
    allies: NECRO.view(party, now),
    sleds: party.sleds.map((s) => [Math.round(s.x), Math.round(s.y), Math.round(s.vx), Math.round(s.vy), s.id]),
    shots: party.shots.map((s) => [Math.round(s.x), Math.round(s.y), s.r, s.kind, Math.round(s.vx), Math.round(s.vy), s.ji, s.oi]),
    pvp: party.pvp ? PVP.view(party, now) : undefined,
    ev: party.events,
    bt: r1(bt),
  };
}

const NECRO = require('./necro')({ C, hitMinion, dealDamage, vulnerable: bossVulnerable, isAuto });
const BUILD = require('./builder')({ C, SHOT, jobIndex, useSkill, hitMinion, dealDamage, dmgMul, surviving, vulnerable: bossVulnerable });
const SUMMON = require('./summon')({ C, SHOT, jobIndex, TEACHERS, JOBS, pushBullet, alivePlayers, vulnerable: bossVulnerable, castSanta, castBomb, santa: KK.santa });
const DEV = require('./devtool')({ SUMMON, C, exec: BUILD.exec, MORE: BUILD.MORE, KK, NECRO, killCheck, surviving, shownName, clearShow: SHOW.clear, pvp: () => PVP });
const PVP = require('./pvp')({ shownName, C, M, enlarge, teacherOf, sanitizeInput, resetToWaiting, doAction, hasHazard, follow, AUTO_MS, SHOW, DEV, kindOf: (name) => (JOBS.find((j) => j.hidden && j.hidden === nameKey(name)) || {}).id || '' });

// 코드 창을 쓰는 사람 (PVP 에서는 보스)
const coder = (party, id) => party && (party.players.get(id) || (party.bossP && party.bossP.id === id ? party.bossP : null));

module.exports = {
  SUMMON,
  freeName,
  createPvp: PVP.create,
  moveTo,
  PVP,
  C,
  setLag,
  typeKey: SHOW.type,
  moveMul,
  SHOW,
  sheltered,
  graphDist,
  solidWalls,
  tileSafe,
  nearestSafe,
  waveX,
  JOBS,
  TEACHERS,
  DIFFS,
  COLORS,
  SHOT,
  jobOf,
  jobFor,
  isDev,
  shownName,
  canPick,
  teacherOf,
  diffOf,
  publicTeacher,
  publicJob,
  publicDiff,
  clientConfig,
  bossMaxHp,
  healthRatio,
  progress,
  rankValue,
  rankOf,
  result,
  sanitizeInput,
  createParty,
  addPlayer,
  removePlayer,
  shouldDelete,
  start,
  restart,
  setInput,
  shoot,
  stopShoot,
  dash,
  skill,
  // 빌더의 코드 창
  code: (party, id, text, now) => !!party && DEV.code(party, coder(party, id), text, now),
  codeMouse: (party, id, x, y, down, click) => {
    const p = party && !party.pvp && party.players.get(id);
    if (p && p.job.build) setMouse(p, x, y, down, click);
  },
  codeKey: (party, id, k, now) => !!party && !party.pvp && !!party.players.get(id) && DEV.press(party, party.players.get(id), k, now),
  codeInfo: (party, id, now) => (party ? DEV.info(party, coder(party, id), now) : null),
  codeOpen: (party, id, on) => !!coder(party, id) && DEV.open(party, coder(party, id), on),
  bossPower: (party, id, key) => PVP.power(party, id, key),
  bug: (party, id, now) => DEV.bug(party, getP(party, id), now),
  update,
  snapshot,
  alivePlayers,
  segDist,
  inGap,
};
