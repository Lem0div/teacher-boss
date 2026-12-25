// PVP서버: 한 명이 보스(선생님), 나머지는 한 팀. 방은 하나(id 'pvp')이고 항상 열려 있다.
// 전투 규칙은 보스전(game.js)과 똑같고, 보스만 사람이 움직이면서 고른 스킬 6개를 1~6 키로 쓴다.
const P = {
  MAX: 7, // 보스 1 + 도전자 6
  PICKS: 6,
  HP: 3500, // 도전자 1명일 때 보스 체력
  HP_EXTRA: 1.55, // 도전자가 1명 늘 때마다 +155% (사람 수에 맞춰 팽팽하게)
  LIMIT_S: 300, // 이 시간까지 버티면 보스 승리
  GCD: 0.55, // 스킬과 스킬 사이 최소 간격(초)
  BUFFER: 0.6, // 아직 못 쓸 때 눌러도 이 시간 안이면 이어서 나감
  PHASE_CD: 0.8, // 2페이즈부터 쿨타임 배율
  SPEED: 1.05, // 보스 이동 속도 배율
  BASIC: { cd: 1.1, a: { type: 'fan', n: 3, speed: 200, spread: 0.2, r: 6, shape: 0, color: 5 } }, // 자동으로 나가는 기본 공격
  BACK_MS: 15000, // 결과가 나오고 이 시간 뒤 자동으로 대기실
};
// 난이도: 중간고사와 비슷하게
const DIFF = { id: 'pvp', name: 'PVP', tag: 'PVP', desc: '한 명이 보스, 나머지는 한 팀', phases: 2, dmg: 1.2, overlap: true, hp: 1, cd: 1, bullet: 1, dens: 1, warn: 1.1, coop: true, minPlayers: 1, mech: [99, 99], share: 0, spreadDmg: 0, reveal: 0.35, score: 1, maxRank: 1 };

// 보스 스킬 목록. a 는 teachers.js 의 공격과 같은 모양, cd 는 쿨타임(초), big 은 한 번에 하나만 쓸 수 있는 큰 기술
const SKILLS = [
  { id: 'rain', name: '글자 소나기', icon: 'pencil', cd: 4, desc: '위에서 글자가 쏟아진다', a: { type: 'rain', n: 16, speed: 185, r: 6, shape: 1, color: 0 } },
  { id: 'book', name: '국어사전 쿵!', icon: 'book', cd: 4, desc: '마우스 위치에 사전이 떨어진다', a: { type: 'slam', obj: 'book', r: 66, warn: 1.1, dmg: 1, extra: 3 } },
  { id: 'ruler', name: '자로 쭉!', icon: 'laser', cd: 4, desc: '마우스 쪽으로 레이저 세 줄', a: { type: 'line', mode: 'aim', count: 3, warn: 1.0, width: 24, dmg: 1, active: 0.35 } },
  { id: 'grid', name: '격자 무늬', icon: 'breaker', cd: 7, desc: '가로세로 레이저 여섯 줄', a: { type: 'line', mode: 'grid', count: 6, warn: 1.2, width: 22, dmg: 1, active: 0.35 } },
  { id: 'ring', name: '동그라미 그리기', icon: 'barrier', cd: 6, desc: '빈틈 있는 충격파 두 번', a: { type: 'shockwave', speed: 175, thick: 18, dmg: 1, gaps: 3, warn: 0.9, count: 2, gap: 0.9 } },
  { id: 'cross', name: '더하기 빼기', icon: 'whirl', cd: 6, desc: '네 갈래로 돌면서 쏜다', a: { type: 'cross', arms: 4, dur: 2.0, interval: 0.14, speed: 170, rotSpeed: 1.1, r: 5, shape: 4, color: 2 } },
  { id: 'spiral', name: 'ABC 회오리', icon: 'fortress', cd: 7, desc: '별이 빙글빙글 회오리친다', a: { type: 'spiral', count: 26, arms: 3, speed: 155, r: 5, shape: 2, color: 3, interval: 0.1, step: 0.33 } },
  { id: 'flower', name: '꽃가루 폭발', icon: 'spread', cd: 5, desc: '사방으로 빠르고 느린 탄', a: { type: 'flower', n: 18, speeds: [150, 205], r: 6, shape: 0, color: 7 } },
  { id: 'magnet', name: '자석 구슬', icon: 'convert', cd: 6, desc: '도전자를 따라가는 구슬 셋', a: { type: 'homing', count: 3, speed: 105, turn: 1.6, life: 2.4, r: 8, shape: 3, color: 3 } },
  { id: 'globe', name: '지구본 데굴데굴', icon: 'big', cd: 6, desc: '옆에서 큰 지구본이 굴러온다', a: { type: 'side', n: 6, speed: 175, r: 17, shape: 5, color: 2 } },
  { id: 'rush', name: '세계 일주 돌진', icon: 'dash', cd: 6, desc: '마우스 쪽으로 두 번 돌진', a: { type: 'charge', count: 2, warn: 0.75, speed: 720, dmg: 2 } },
  { id: 'jump', name: '중력 점프', icon: 'plane', cd: 6, desc: '마우스 위치로 점프해서 쾅', a: { type: 'jump', count: 1, r: 85, warn: 1.1, dmg: 2, n: 12, speed: 175 } },
  { id: 'sweep', name: '빙글 레이저', icon: 'beam', cd: 9, desc: '레이저 두 줄이 돌면서 쓴다', a: { type: 'sweep', arms: 2, rot: 0.75, dur: 2.6, warn: 1.1, width: 18, dmg: 1 } },
  { id: 'pool', name: '부글부글 용액', icon: 'rally', cd: 6, desc: '마우스 위치와 근처에 웅덩이', a: { type: 'pool', count: 3, r: 55, warn: 1.0, life: 5, dmg: 1 } },
  { id: 'notes', name: '받아쓰기 공책', icon: 'postit', cd: 9, desc: '쫓아가는 공책 셋 소환', a: { type: 'summon', kind: 'chase', look: 'note', count: 3, hp: 30, speed: 90, life: 8, r: 12, dmg: 1 } },
  { id: 'abc', name: '알파벳 친구들', icon: 'star', cd: 8, desc: '튕겨 다니는 알파벳 넷 소환', a: { type: 'summon', kind: 'bounce', look: 'abc', count: 4, hp: 30, speed: 130, life: 8, r: 11, dmg: 1 } },
  { id: 'bomb', name: '밀린 숙제', icon: 'lead', cd: 17, desc: '10초 안에 못 부수면 모두 피해', a: { type: 'bomb', look: '숙제', hp: 100, life: 10, dmg: 2 } },
  { id: 'graph', name: 'y = ax 그래프', icon: 'rapid', cd: 14, big: true, desc: '맵 전체를 도는 직선', a: { type: 'graph', turns: 2, rot: 0.55, warn: 2.0, width: 20, dmg: 1 } },
  { id: 'spell', name: '맞춤법 원고지', icon: 'heal', cd: 13, big: true, desc: '맞춤법이 맞는 칸만 안전', a: { type: 'tiles', style: 'korean', safe: 2, warn: 2.8, dmg: 2 } },
  { id: 'map', name: '세계지도', icon: 'shield', cd: 13, big: true, desc: '문제의 나라가 있는 대륙만 안전', a: { type: 'tiles', style: 'map', steps: 1, warn: 3.2, dmg: 2 } },
  { id: 'acid', name: '산·염기 반응', icon: 'timeStop', cd: 12, big: true, desc: '바둑판이 번갈아 펑펑', a: { type: 'tiles', style: 'science', steps: 3, warn: 2.0, next: 1.5, dmg: 1 } },
  { id: 'exam', name: '객관식 시험', icon: 'crown', cd: 13, big: true, desc: '정답 단어가 있는 줄만 안전', a: { type: 'tiles', style: 'english', steps: 1, warn: 3.2, dmg: 2 } },
  { id: 'gaze', name: '눈 마주치면 발표!', icon: 'guard', cd: 14, big: true, desc: '책장 뒤에 안 숨으면 피해', a: { type: 'hide', steps: 1, warn: 2.4, next: 2.4, dmg: 2 } },
  { id: 'stop', name: 'Red Light!', icon: 'skull', cd: 12, big: true, desc: '돌아본 동안 움직이면 피해', a: { type: 'mugung', steps: 2, stop: 1.1, n: 8, speed: 125, dmg: 2 } },
];
const DEFAULT = ['book', 'ruler', 'rush', 'magnet', 'cross', 'spell'];
const BODY = new Set(['charge', 'jump', 'hide']); // 몸으로 하는 기술

module.exports = (G) => {
  const { C, M } = G;
  const skillOf = (id) => SKILLS.find((k) => k.id === id);
  const acts = new Map(SKILLS.map((k) => [k.id, G.enlarge({ name: k.name, ...k.a })]));

  function create(now) {
    const party = { id: 'pvp', pvp: true, teacher: null, diff: DIFF, hostId: null, players: new Map(), createdAt: now, bossId: null, bossP: null, picks: DEFAULT.slice(), look: 'math' };
    G.resetToWaiting(party);
    return party;
  }
  const size = (party) => party.players.size + (party.bossP ? 1 : 0);

  // ---------- 대기실 ----------
  function claim(party, id, on) {
    if (party.status !== 'waiting' || !party.players.has(id)) return;
    if (on && !party.bossId) party.bossId = id;
    if (!on && party.bossId === id) party.bossId = null;
  }
  function choose(party, id, { look, picks } = {}) {
    if (party.status !== 'waiting' || party.bossId !== id) return;
    if (G.teacherOf(look)) party.look = look;
    if (Array.isArray(picks)) {
      const ok = [...new Set(picks)].filter(skillOf);
      if (ok.length <= P.PICKS) party.picks = ok;
    }
  }
  // 시작 직전: 보스를 도전자 명단에서 빼고 선생님을 만든다
  function prepare(party) {
    if (party.status !== 'waiting') return '이미 싸우는 중이야';
    if (!party.bossId) return '보스를 할 사람이 있어야 해';
    if (party.players.size < 2) return '도전자가 1명 이상 있어야 해';
    if (party.picks.length !== P.PICKS) return `보스가 스킬 ${P.PICKS}개를 골라야 해`;
    const p = party.players.get(party.bossId);
    party.players.delete(party.bossId);
    party.bossP = p;
    p.input = G.sanitizeInput(null);
    p.aim = { x: C.W / 2, y: C.H - 200, state: 'alive' };
    p.cds = party.picks.map(() => 0);
    p.gcd = 1.5;
    p.basic = 2;
    p.want = null;
    const t = G.teacherOf(party.look);
    party.teacher = { ...t, speed: P.SPEED, special: null, phases: [{ name: '1페이즈', actions: [] }, { name: '분노', actions: [] }] };
    return '';
  }
  // 대기실로
  function back(party) {
    if (party.bossP) {
      party.players.set(party.bossP.id, party.bossP);
      party.bossP = null;
    }
    if (!party.players.has(party.bossId)) party.bossId = null;
    if (!party.players.has(party.hostId)) party.hostId = party.players.size ? party.players.keys().next().value : null;
    G.resetToWaiting(party);
  }
  function leave(party, id) {
    party.players.delete(id);
    if (party.bossP?.id === id) party.bossP = null;
    if (party.bossId === id && party.status === 'waiting') party.bossId = null;
    if (party.hostId === id) party.hostId = party.players.size ? party.players.keys().next().value : party.bossP?.id || null;
    if (party.status !== 'waiting' && !party.players.size) back(party);
  }
  // 매 틱 확인. 끝났으면 'won'(도전자 승리) / 'lost'(보스 승리)
  function verdict(party, now) {
    if (party.status === 'won' || party.status === 'lost') {
      if (now - party.endedAt > P.BACK_MS) back(party);
      return null;
    }
    if (party.status !== 'playing') return null;
    if (!party.bossP) return 'won'; // 보스가 나감
    if (now - party.startedAt > P.LIMIT_S * 1000) return 'lost';
    return null;
  }

  // ---------- 보스 조종 ----------
  function aim(party, id, x, y) {
    const p = party.bossP;
    if (!p || p.id !== id || !Number.isFinite(x) || !Number.isFinite(y)) return;
    p.aim.x = Math.max(0, Math.min(C.W, x));
    p.aim.y = Math.max(0, Math.min(C.H, y));
  }
  function press(party, id, i) {
    const p = party.bossP;
    if (p && p.id === id && party.status === 'playing' && party.picks[i]) p.want = { i, until: party.bt + P.BUFFER };
  }
  const free = (party) => {
    const b = party.boss;
    return !!b && !b.act && party.bt >= b.trans && party.bt >= b.stun && party.bt >= b.hold;
  };
  const speed = (party) => C.BOSS_SPEED * P.SPEED * (1 + 0.15 * party.boss.phase);
  function move(party, dt) {
    const b = party.boss;
    b.air = 0;
    M.bossStep(b, free(party) ? party.bossP.input : null, dt, speed(party), C.BOSS_R + 8);
  }
  function canCast(party, k) {
    const b = party.boss;
    if (party.bt < b.trans || party.bt < b.stun || b.act || party.bossP.gcd > 0) return false;
    if (BODY.has(k.a.type) && party.bt < b.hold) return false;
    if (k.big && (party.bt < b.sigUntil || G.hasHazard(party, ['graph', 'tiles', 'mugung']))) return false;
    return true;
  }
  function control(party, dt) {
    const p = party.bossP;
    const b = party.boss;
    p.gcd = Math.max(0, p.gcd - dt);
    p.cds = p.cds.map((v) => Math.max(0, v - dt));
    if (party.bt < b.trans || party.bt < b.stun) return;
    if (p.want) {
      const { i, until } = p.want;
      const k = skillOf(party.picks[i]);
      if (party.bt > until) p.want = null;
      else if (p.cds[i] <= 0 && canCast(party, k)) {
        p.want = null;
        p.gcd = P.GCD;
        p.cds[i] = k.cd * (b.phase ? P.PHASE_CD : 1);
        G.doAction(party, acts.get(k.id));
        return;
      }
    }
    p.basic -= dt;
    if (p.basic <= 0 && !b.act) {
      p.basic = P.BASIC.cd;
      G.doAction(party, P.BASIC.a);
    }
  }

  function view(party, now) {
    const p = party.bossP;
    const who = p || party.players.get(party.bossId);
    const on = party.status === 'playing' && p;
    return {
      bossId: who ? who.id : '',
      bossName: who ? who.name : '',
      look: party.look,
      picks: party.picks,
      cds: on ? p.cds.map((v) => Math.round(v * 10) / 10) : [],
      spd: on && free(party) ? speed(party) : 0,
      left: party.startedAt ? Math.max(0, Math.ceil(P.LIMIT_S - ((party.endedAt || now) - party.startedAt) / 1000)) : P.LIMIT_S,
    };
  }
  const maxHp = (n) => Math.round(P.HP * (1 + P.HP_EXTRA * (Math.max(1, n) - 1)));
  const publicSkills = SKILLS.map(({ id, name, icon, cd, desc, big }) => ({ id, name, icon, cd, desc, big: !!big }));

  return { P, DIFF, SKILLS, publicSkills, create, size, claim, choose, prepare, back, leave, verdict, aim, press, move, control, view, maxHp };
};
