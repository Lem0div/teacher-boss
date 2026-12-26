// PVP서버: 한 명이 보스(선생님), 나머지는 한 팀. 방은 하나(id 'pvp')이고 항상 열려 있다.
// 전투 규칙은 보스전(game.js)과 똑같고, 보스만 사람이 움직이면서 고른 스킬 6개(1성 3개, 2성 2개, 3성 1개)를 1~6 키로 쓴다. 기본 공격은 없다.
const P = {
  MAX: 7, // 보스 1 + 도전자 6
  PICKS: 6,
  HP: 7000, // 도전자 1명일 때 보스 체력
  HP_EXTRA: 1.55, // 도전자가 1명 늘 때마다 +155% (사람 수에 맞춰 팽팽하게)
  LIMIT_S: 480, // 이 시간까지 버티면 보스 승리
  BUFFER: 1, // 아직 못 쓸 때 눌러도 이 시간 안이면 이어서 나감
  PHASE_CD: [1, 0.85, 0.7], // 페이즈별 쿨타임 배율
  SLOTS: [1, 1, 1, 2, 2, 3], // 칸마다 끼울 수 있는 별 등급. 2성은 2페이즈, 3성은 3페이즈부터 쓸 수 있다
  SPEED: 1.05, // 보스 이동 속도 배율
  BACK_MS: 15000, // 결과가 나오고 이 시간 뒤 자동으로 대기실
};
// 난이도: 중간고사와 비슷하게
const DIFF = { id: 'pvp', name: 'PVP', tag: 'PVP', desc: '한 명이 보스, 나머지는 한 팀', phases: 3, dmg: 1.2, overlap: true, hp: 1, cd: 1, bullet: 1, dens: 1, warn: 1.1, coop: true, minPlayers: 1, mech: [99, 99], share: 0, spreadDmg: 0, reveal: 0.35, score: 1, maxRank: 1 };

// 보스 스킬 목록. a 는 teachers.js 의 공격과 같은 모양, cd 는 쿨타임(초), big 은 한 번에 하나만 쓸 수 있는 큰 기술
const SKILLS = [
  { id: 'rain', star: 1, name: '글자 소나기', icon: 'pencil', cd: 4, desc: '위에서 글자가 쏟아진다', a: { type: 'rain', n: 16, speed: 185, r: 6, shape: 1, color: 0 } },
  { id: 'book', star: 1, name: '국어사전 쿵!', icon: 'book', cd: 4, desc: '찍은 곳에 사전 네 권이 떨어진다', a: { type: 'slam', obj: 'book', r: 66, warn: 1.1, dmg: 1, extra: 3 } },
  { id: 'ruler', star: 1, name: '자로 쭉!', icon: 'laser', cd: 4, desc: '찍은 쪽으로 레이저 세 줄', a: { type: 'line', mode: 'aim', count: 3, warn: 1.0, width: 24, dmg: 1, active: 0.35 } },
  { id: 'grid', star: 2, name: '격자 무늬', icon: 'breaker', cd: 7, desc: '찍은 곳에 가로세로 여섯 줄', a: { type: 'line', mode: 'grid', count: 6, warn: 1.2, width: 22, dmg: 1, active: 0.35 } },
  { id: 'ring', star: 1, name: '동그라미 그리기', icon: 'barrier', cd: 6, desc: '빈틈 있는 충격파 두 번', a: { type: 'shockwave', speed: 175, thick: 18, dmg: 1, gaps: 3, warn: 0.9, count: 2, gap: 0.9 } },
  { id: 'cross', star: 1, name: '더하기 빼기', icon: 'whirl', cd: 6, desc: '네 갈래로 돌면서 쏜다', a: { type: 'cross', arms: 4, dur: 2.0, interval: 0.14, speed: 170, rotSpeed: 1.1, r: 5, shape: 4, color: 2 } },
  { id: 'spiral', star: 1, name: 'ABC 회오리', icon: 'fortress', cd: 7, desc: '별이 빙글빙글 회오리친다', a: { type: 'spiral', count: 26, arms: 3, speed: 155, r: 5, shape: 2, color: 3, interval: 0.1, step: 0.33 } },
  { id: 'flower', star: 1, name: '꽃가루 폭발', icon: 'spread', cd: 5, desc: '사방으로 빠르고 느린 탄', a: { type: 'flower', n: 18, speeds: [150, 205], r: 6, shape: 0, color: 7 } },
  { id: 'magnet', star: 1, name: '자석 구슬', icon: 'convert', cd: 6, desc: '도전자를 따라가는 구슬 셋', a: { type: 'homing', count: 3, speed: 105, turn: 1.6, life: 2.4, r: 8, shape: 3, color: 3 } },
  { id: 'globe', star: 1, name: '지구본 데굴데굴', icon: 'big', cd: 6, desc: '옆에서 큰 지구본이 굴러온다', a: { type: 'side', n: 6, speed: 175, r: 17, shape: 5, color: 2 } },
  { id: 'rush', star: 2, name: '세계 일주 돌진', icon: 'dash', cd: 6, desc: '찍은 곳으로 돌진, 한 번 더', a: { type: 'charge', count: 2, warn: 0.75, speed: 720, dmg: 2 } },
  { id: 'jump', star: 2, name: '중력 점프', icon: 'plane', cd: 6, desc: '찍은 곳으로 점프해서 쾅', a: { type: 'jump', count: 1, r: 85, warn: 1.1, dmg: 2, n: 12, speed: 175 } },
  { id: 'sweep', star: 2, name: '빙글 레이저', icon: 'beam', cd: 9, desc: '레이저 두 줄이 돌면서 쓴다', a: { type: 'sweep', arms: 2, rot: 0.75, dur: 2.6, warn: 1.1, width: 18, dmg: 1 } },
  { id: 'pool', star: 1, name: '부글부글 용액', icon: 'rally', cd: 6, desc: '찍은 곳과 근처에 웅덩이', a: { type: 'pool', count: 3, r: 55, warn: 1.0, life: 5, dmg: 1 } },
  { id: 'notes', star: 1, name: '받아쓰기 공책', icon: 'postit', cd: 9, desc: '찍은 곳에 쫓아가는 공책 셋', a: { type: 'summon', kind: 'chase', look: 'note', count: 3, hp: 30, speed: 90, life: 8, r: 12, dmg: 1 } },
  { id: 'abc', star: 1, name: '알파벳 친구들', icon: 'star', cd: 8, desc: '찍은 곳에 튕겨 다니는 알파벳', a: { type: 'summon', kind: 'bounce', look: 'abc', count: 4, hp: 30, speed: 130, life: 8, r: 11, dmg: 1 } },
  { id: 'bomb', star: 2, name: '밀린 숙제', icon: 'lead', cd: 17, desc: '찍은 곳에 숙제. 10초 안에 못 부수면 피해', a: { type: 'bomb', look: '숙제', hp: 100, life: 10, dmg: 2 } },
  { id: 'graph', star: 2, name: 'y = ax 그래프', icon: 'rapid', cd: 14, big: true, desc: '보스를 따라다니며 도는 직선', a: { type: 'graph', turns: 2, rot: 0.55, warn: 2.0, width: 20, dmg: 1 } },
  { id: 'spell', star: 2, name: '맞춤법 원고지', icon: 'heal', cd: 13, big: true, desc: '맞춤법이 맞는 칸만 안전', a: { type: 'tiles', style: 'korean', safe: 2, warn: 2.8, dmg: 2 } },
  { id: 'map', star: 2, name: '세계지도', icon: 'shield', cd: 13, big: true, desc: '문제의 나라가 있는 대륙만 안전', a: { type: 'tiles', style: 'map', steps: 1, warn: 3.2, dmg: 2 } },
  { id: 'acid', star: 2, name: '산·염기 반응', icon: 'timeStop', cd: 12, big: true, desc: '바둑판이 번갈아 펑펑', a: { type: 'tiles', style: 'science', steps: 3, warn: 2.0, next: 1.5, dmg: 1 } },
  { id: 'exam', star: 2, name: '객관식 시험', icon: 'crown', cd: 13, big: true, desc: '정답 단어가 있는 줄만 안전', a: { type: 'tiles', style: 'english', steps: 1, warn: 3.2, dmg: 2 } },
  { id: 'gaze', star: 2, name: '눈 마주치면 발표!', icon: 'guard', cd: 14, big: true, desc: '책장 뒤에 안 숨으면 피해', a: { type: 'hide', steps: 1, warn: 2.4, next: 2.4, dmg: 2 } },
  { id: 'stop', star: 2, name: 'Red Light!', icon: 'skull', cd: 12, big: true, desc: '돌아본 동안 움직이면 피해', a: { type: 'mugung', steps: 2, stop: 1.1, n: 8, speed: 125, dmg: 2 } },
  // 3성: 선생님 특별 능력 (shows.js). 쓰는 동안 보스는 무적, 도전자가 이겨내면 보스가 기절한다
  { id: 'collect', star: 3, name: '받아쓰기', icon: 'pencil', cd: 45, desc: '글자를 순서대로 밟게 한다', show: { type: 'collect', name: '받아쓰기', how: '글자를 순서대로 밟아!' } },
  { id: 'solve', star: 3, name: '암산 사격', icon: 'big', cd: 45, desc: '정답 숫자만 쏘게 한다', show: { type: 'solve', name: '암산 사격', how: '정답 숫자만 쏴!' } },
  { id: 'land', star: 3, name: '땅따먹기', icon: 'fortress', cd: 45, desc: '돌아다니며 땅을 칠하게 한다', show: { type: 'land', name: '땅따먹기', how: '돌아다니며 땅을 칠해!' } },
  { id: 'gravity', star: 3, name: '중력 실험실', icon: 'plane', cd: 45, desc: '점프로 플라스크를 피하게 한다', show: { type: 'gravity', name: '중력 실험실', how: 'W로 점프! 굴러오는 플라스크를 피해!' } },
  { id: 'type', star: 3, name: 'Spelling Bee', icon: 'star', cd: 45, desc: '영어 단어를 치게 한다', show: { type: 'type', name: 'Spelling Bee', how: '키보드로 영어 단어를 쳐!' } },
];
const DEFAULT = ['book', 'ruler', 'magnet', 'rush', 'spell', 'solve'];
// 같이 나오면 피할 수 없는 큰 기술끼리는 앞의 것이 끝나야 나간다. 나머지는 마음대로 겹쳐 쓸 수 있다
const CLASH = { tiles: ['tiles', 'gaze', 'mugung'], hide: ['tiles', 'gaze', 'mugung'], mugung: ['tiles', 'gaze', 'mugung', 'graph'], graph: ['graph', 'mugung'] };
// 마우스로 찍어서 쓰는 스킬. spot: 찍은 곳에 떨어짐, move: 보스가 찍은 곳으로 이동, dir: 찍은 쪽으로
const AIM = { book: 'spot', pool: 'spot', notes: 'spot', abc: 'spot', bomb: 'spot', grid: 'spot', jump: 'move', rush: 'move', ruler: 'dir' };
const BODY = new Set(['charge', 'jump', 'hide']); // 몸으로 하는 기술

module.exports = (G) => {
  const { C, M } = G;
  const skillOf = (id) => SKILLS.find((k) => k.id === id);
  const acts = new Map(SKILLS.filter((k) => k.a).map((k) => [k.id, G.enlarge({ name: k.name, ...k.a })]));

  function create(now) {
    const party = { id: 'pvp', pvp: true, teacher: null, diff: DIFF, hostId: null, players: new Map(), createdAt: now, bossId: null, bossP: null, codeBoss: false, picks: DEFAULT.slice(), look: 'math' };
    G.resetToWaiting(party);
    return party;
  }
  const size = (party) => party.players.size + (party.bossP ? 1 : 0);

  // ---------- 대기실 ----------
  function claim(party, id, on) {
    if (party.status !== 'waiting' || !party.players.has(id)) return;
    if (on && !party.bossId) [party.bossId, party.codeBoss] = [id, false];
    if (!on && party.bossId === id) [party.bossId, party.codeBoss] = [null, false];
  }
  function choose(party, id, { look, picks, code } = {}) {
    if (party.status !== 'waiting' || party.bossId !== id) return;
    if (G.teacherOf(look) && !G.teacherOf(look).hidden && !G.teacherOf(look).dummy && !G.teacherOf(look).survive) party.look = look;
    if (typeof code === 'boolean') party.codeBoss = code && G.canCode(party.players.get(id)?.name); // 개발자만
    if (Array.isArray(picks)) {
      // 칸마다 별 등급이 맞는 스킬만, 같은 스킬은 한 번만
      const seen = new Set();
      party.picks = P.SLOTS.map((star, i) => {
        const k = skillOf(picks[i]);
        if (!k || k.star !== star || seen.has(k.id)) return '';
        seen.add(k.id);
        return k.id;
      });
    }
  }
  // 시작 직전: 보스를 도전자 명단에서 빼고 선생님을 만든다
  function prepare(party) {
    if (party.status !== 'waiting') return '이미 싸우는 중이야';
    if (!party.bossId) return '보스를 할 사람이 있어야 해';
    if (party.players.size < 2) return '도전자가 1명 이상 있어야 해';
    if (party.picks.some((id) => !id)) return `보스가 스킬 ${P.PICKS}개를 골라야 해`;
    const p = party.players.get(party.bossId);
    party.players.delete(party.bossId);
    party.bossP = p;
    p.input = G.sanitizeInput(null);
    p.aim = { x: C.W / 2, y: C.H - 200, state: 'alive' };
    p.cds = party.picks.map(() => 0);
    p.wordCds = {}; // 코드로 부른 스킬의 쿨타임 { id: party.bt }
    p.wordAt = 0;
    p.teleAt = 0;
    G.DEV.reset(p);
    p.autoAt = 0;
    p.ep = (p.ep || 0) + 1;
    p.seq = 0;
    p.bud = 0;
    p.want = null;
    const t = G.teacherOf(party.look);
    party.teacher = { ...t, speed: P.SPEED, special: null, show: skillOf(party.picks[5]).show, phases: [1, 2, 3].map((n) => ({ name: `${n}페이즈`, actions: [] })) };
    return '';
  }
  // 대기실로
  function back(party) {
    if (party.bossP) {
      party.players.set(party.bossP.id, party.bossP);
      party.bossP = null;
    }
    if (!party.players.has(party.bossId)) [party.bossId, party.codeBoss] = [null, false];
    if (!party.players.has(party.hostId)) party.hostId = party.players.size ? party.players.keys().next().value : null;
    G.resetToWaiting(party);
  }
  function leave(party, id) {
    party.players.delete(id);
    if (party.bossP?.id === id) party.bossP = null;
    if (party.bossId === id && party.status === 'waiting') [party.bossId, party.codeBoss] = [null, false];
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
  function press(party, id, i, x, y) {
    const p = party.bossP;
    if (p && p.id === id && party.status === 'playing' && !party.boss.intro && party.picks[i]) p.want = { i, until: party.bt + P.BUFFER, at: Number.isFinite(x) && Number.isFinite(y) ? { x: Math.max(0, Math.min(C.W, x)), y: Math.max(0, Math.min(C.H, y)) } : null };
  }
  // 직접 움직일 수 있는 때 (레이저를 쏘는 중에도 움직일 수 있다)
  const free = (party) => {
    const b = party.boss;
    return !!b && !b.intro && !b.act && !party.show && party.bt >= b.trans && party.bt >= b.stun;
  };
  const speed = (party) => C.BOSS_SPEED * P.SPEED * (1 + 0.15 * party.boss.phase) * party.mod.speed;
  function move(party, dt, now) {
    const b = party.boss;
    const p = party.bossP;
    b.air = 0;
    const ok = free(party);
    // 서버가 보스를 움직이는 동안(돌진, 특별 능력 등)에 보낸 옛 위치는 무시한다
    if (!ok && p.wasFree) p.ep++;
    p.wasFree = ok;
    p.bud = Math.min(120, p.bud + speed(party) * 1.5 * dt);
    if (ok && now - p.autoAt < G.AUTO_MS) return;
    M.bossStep(b, ok ? p.input : null, dt, speed(party), C.BOSS_R + 8);
  }
  // 보스 화면이 알려준 위치
  function moveTo(party, id, seq, ep, x, y, now) {
    const p = party.bossP;
    if (!p || p.id !== id || party.status !== 'playing' || ep !== p.ep || !free(party)) return;
    G.follow(party.boss, p, x, y, C.BOSS_R + 8);
    p.seq = seq;
    p.autoAt = now;
  }
  const running = (party, kind) => (kind === 'gaze' && party.boss.act?.type === 'hide') || G.hasHazard(party, [kind]);
  function canCast(party, k) {
    const b = party.boss;
    if (party.show) return k.star === 1 && party.bt >= party.show.t0 && ['collect', 'solve', 'land'].includes(party.show.k); // 도전자가 못 피하는 특별 능력 중에는 금지
    if (k.star === 3) return !G.DEV.bugged(party); // 버그 중에 무적이 되면 안 된다
    if (BODY.has(k.a.type) && b.act) return false; // 몸은 하나
    return !(CLASH[k.a.type] || []).some((kind) => running(party, kind));
  }
  function startShow(party) {
    const b = party.boss;
    party.bullets = [];
    party.hazards = [];
    party.late = [];
    party.walls = [];
    party.minions = [];
    b.streams = [];
    b.act = null;
    b.air = 0;
    G.SHOW.start(party);
  }
  function control(party, dt) {
    const p = party.bossP;
    const b = party.boss;
    p.cds = p.cds.map((v) => Math.max(0, v - dt));
    if (!p.want || party.bt < b.trans || party.bt < b.stun) return;
    const { i, until, at } = p.want;
    const k = skillOf(party.picks[i]);
    if (party.bt > until || b.phase + 1 < k.star) p.want = null;
    else if (p.cds[i] <= 0 && canCast(party, k)) {
      p.want = null;
      p.cds[i] = k.cd * P.PHASE_CD[Math.min(b.phase, 2)] * party.mod.cooldown;
      if (k.show) startShow(party);
      else {
        const live = p.aim;
        if (at) p.aim = { ...at, state: 'alive' }; // 찍은 곳
        G.doAction(party, acts.get(k.id));
        if (b.act && b.act.type === 'jump') b.act.spot = p.aim;
        p.aim = live;
      }
    }
  }

  // 코드로 부르는 스킬 (1성, 2성). 스킬마다 쿨타임이 있고 다 합쳐 CODE_GAP 초에 하나. 못 쓰면 이유를 돌려준다
  const CODE_GAP = 1.2;
  function word(party, id, x, y) {
    const b = party.boss;
    const p = party.bossP;
    const k = skillOf(id);
    if (party.bt < b.trans || party.bt < b.stun) return '지금은 움직일 수 없어요';
    const wait = Math.max(p.wordAt, p.wordCds[id] || 0) - party.bt;
    if (wait > 0) return `${id}() 는 ${Math.ceil(wait * 10) / 10}초 뒤에 나가요`;
    if (!canCast(party, k)) return `${id}() 는 다른 기술이 끝나야 나가요`;
    const near = [...party.players.values()].filter((q) => q.state === 'alive').sort((q, r) => Math.hypot(q.x - b.x, q.y - b.y) - Math.hypot(r.x - b.x, r.y - b.y))[0];
    if (!near) return '노릴 사람이 없어요';
    const live = p.aim;
    p.aim = { x: Math.max(0, Math.min(C.W, x ?? near.x)), y: Math.max(0, Math.min(C.H, y ?? near.y)), state: 'alive' };
    G.doAction(party, acts.get(id));
    if (b.act && b.act.type === 'jump') b.act.spot = p.aim;
    p.aim = live;
    p.wordAt = party.bt + CODE_GAP;
    p.wordCds[id] = party.bt + k.cd;
    return '';
  }
  const WORDS = SKILLS.filter((k) => k.star < 3).map((k) => ({ skill: k.id, id: k.id === 'stop' ? 'redlight' : k.id, /* stop() 은 코드 끄기 */ d: `${k.name}: ${k.desc}` }));

  function view(party, now) {
    const p = party.bossP;
    const who = p || party.players.get(party.bossId);
    const on = party.status === 'playing' && p;
    return {
      bossId: who ? who.id : '',
      bossName: who ? G.shownName(who.name) : '',
      look: party.look,
      picks: party.picks,
      canCode: (!!who && G.canCode(who.name)) || undefined,
      code: party.codeBoss || undefined,
      jobs: (on && party.codeBoss && p.jobs.length) || undefined,
      bug: on && party.codeBoss ? G.DEV.bugView(party) : undefined,
      cds: on ? p.cds.map((v) => Math.round(v * 10) / 10) : [],
      seq: p ? p.seq || 0 : 0,
      ep: p ? p.ep || 0 : 0,
      spd: on && free(party) ? speed(party) : 0,
      left: party.startedAt ? Math.max(0, Math.ceil(P.LIMIT_S - ((party.endedAt || now) - party.startedAt) / 1000)) : P.LIMIT_S,
    };
  }
  const maxHp = (n) => Math.round(P.HP * (1 + P.HP_EXTRA * (Math.max(1, n) - 1)));
  const publicSkills = SKILLS.map(({ id, name, icon, cd, desc, big, star }) => ({ id, name, icon, cd, desc, star, big: !!big, aim: AIM[id] || '', r: acts.get(id)?.r || 0 }));

  return { word, WORDS, P, DIFF, SKILLS, publicSkills, create, size, claim, choose, prepare, back, leave, verdict, aim, press, move, moveTo, control, view, maxHp };
};
