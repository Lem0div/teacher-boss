// 홈 교실의 놀이. 빌더가 R 메뉴로 켠다: 미니게임, 보스 소환, PVP 상태, 축구, 장난, 딜리트. 홈에 있는 사람 모두가 같이 논다
const { W, H, TOP, BOARD, GOAL, TILE, FINISH } = require('./shared/room');
const R = 16;
const HP = 5;
const TRICK = require('./trick');
const { thaw, tagView } = require('./runner');
const M = require('./shared/movement');
const MAX_UNITS = 40; // 따로 돌아다니는 소환수. 넘으면 합쳐져서 세진다
const UNIT = { teacher: { r: 40, hp: 40, speed: 130, every: 1.5 }, hero: { r: 18, hp: 15, speed: 170, every: 0.8 }, small: { r: 18, hp: 6, speed: 120 }, big: { r: 40, hp: 40, speed: 100 } };
const SAFE_X = W - 280; // 오른쪽 PVP 문 앞에는 다시 태어나지 않게
const FIGHT = { shotCd: 420, speed: 520, back: 2200, inv: 1500, touch: 700, life: 2.2 };
const BALL = { r: 26, drag: 0.9, max: 900 };
const BOSS = { r: 62, hp: 60, hpEach: 40, speed: 100, chase: 150, cd: 1.5 };
const GAMES = {
  dodge: { name: '분필 피하기', how: '떨어지는 분필을 피해! 끝까지 남으면 승리', secs: 45 },
  stars: { name: '별 모으기', how: '별을 밟아서 모아! 제일 많이 모으면 승리', secs: 30, late: true },
  tag: { name: '술래잡기', how: '술래에게 닿으면 내가 술래! 끝날 때 술래면 패배', secs: 40, min: 2, late: true },
  paint: { name: '땅따먹기', how: '걸어간 칸이 내 색이 돼! 제일 넓으면 승리', secs: 40, late: true },
  light: { name: '무궁화 꽃이 피었습니다', how: '"멈춰!" 에 움직이면 처음으로. 결승선까지 먼저!', secs: 75, late: true },
  bomb: { name: '폭탄 돌리기', how: '닿으면 폭탄이 넘어간다. 언제 터질지 몰라!', secs: 0, min: 2 },
  chairs: { name: '의자 뺏기', how: '음악이 멈추면 의자에 앉아! 의자는 하나 모자라', secs: 0, min: 2 },
};
const READY = 3; // 미니게임 시작 전 준비(초)
const SUNRISE = 30; // 해돋이 보기 (초)
const NEWYEAR = 45; // 신년 행사 보기 (초). 12초 전부터
const SHOW = 5; // 결과를 보여주는 시간(초)
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 장난 (여러 개를 같이 켤 수 있다)
const PRANKS = {
  dark: ['불 끄기', '손전등만 켜진 고원', '#8a63d2'],
  ice: ['빙판 바닥', '미끄러진다! 바로 못 멈춘다', '#4cc9f0'],
  size: ['크기 뽑기', '누구는 거인, 누구는 꼬마', '#ff9f1c'],
};
const COLS = Math.floor(W / TILE);
const ROWS = Math.floor((H - TOP) / TILE);

module.exports = ({ SUMMON, jobFor, teacherOf, shownName, sanitizeInput }) => {
  const fresh = () => ({ tags: {}, tints: {}, pvp: false, boss: null, game: null, ball: null, dark: false, ice: false, size: false, party: 0, partyAt: 0, sun: 0, ny: 0, units: [], flip: false, speed: 1, freeze: 0, dance: 0, later: [], past: [], pastAt: 0, shots: [], ev: [], id: 0, was: false });
  let w = fresh();

  const canUse = (p) => !!p && p.job === 'builder' && jobFor('builder', p.name).id === 'builder';
  const enter = (p) => Object.assign(p, { maxX: W, hp: HP, dead: 0, inv: 0, ep: 0, aim: null, shotAt: 0, kills: 0, out: false, pts: 0, size: w.size ? rollSize() : 1, look: '', spd: 1, power: 1, max: HP, gun: null, input: {}, ctl: null, drive: null, invUntil: 0, dinvUntil: 0, dashLeft: 0, moveT: 0 }) && CODE.reset(p);
  const rollSize = () => (Math.random() < 0.5 ? rand(0.5, 0.75) : rand(1.5, 2.4));
  const radius = (p) => R * (p.size || 1);
  const place = (p, x = rand(60, SAFE_X), y = rand(TOP + 40, H - 100)) => {
    p.x = x;
    p.y = y;
    p.ep++;
  };
  const say = (text, sub = '', color = '#ffd84d') => w.ev.push(['say', text, sub, color]);

  // ---------- 메뉴 ----------
  function clear() {
    w = { ...fresh(), ev: w.ev, id: w.id, was: true };
  }
  function command(lobby, id, cmd, arg, now) {
    const p = lobby.get(id);
    if (!canUse(p) || now < (p.menuAt || 0)) return false;
    p.menuAt = now + 400;
    const people = [...lobby.values()];
    if (cmd === 'delete') {
      const b = w.boss;
      for (const q of people) Object.assign(q, { dead: 0, hp: HP, max: HP, out: false, size: 1, look: '', spd: 1, power: 1, gun: null });
      for (const q of people) TRICK.release(stage(lobby), q);
      clear();
      w.ev.push(['del', Math.round(b ? b.x : W / 2), Math.round(b ? b.y : 600)]);
      say('딜리트!', '전부 지워졌다', '#4dff9a');
      return true;
    }
    if (cmd === 'boss') {
      const t = teacherOf(arg);
      if (!t || t.dummy) return false;
      if (w.game) w.game = null;
      const hp = BOSS.hp + BOSS.hpEach * people.length;
      w.boss = { id: t.id, name: t.name, color: t.color, x: W / 2, y: 420, tx: W / 2, ty: 480, hp, max: hp, cd: 2, n: 0, vx: 0, vy: 0, size: 1, power: 1, spd: 1, attack: true, look: '', mv: null };
      w.ev.push(['boom', W / 2, 420]);
      say(`${t.name} 등장!`, w.pvp ? '모두를 공격한다!' : 'PVP 상태를 켜면 싸울 수 있다', t.color);
      return true;
    }
    if (cmd === 'pvp') {
      w.pvp = !w.pvp;
      w.game = null;
      w.shots = [];
      for (const q of people) Object.assign(q, { hp: HP, max: HP, dead: 0, kills: 0, out: false, inv: now + 2000 });
      if (w.boss) w.boss.hp = w.boss.max;
      say(w.pvp ? 'PVP 상태!' : 'PVP 끝', w.pvp ? '서로 싸워라! 쓰러져도 계속 다시 나온다' : '다시 평화로운 고원', w.pvp ? '#e8475f' : '#3dbf6e');
      return true;
    }
    if (cmd === 'ball') {
      if (w.game) w.game = null;
      w.ball = w.ball ? null : { x: W / 2, y: GOAL.y, vx: 0, vy: 0, a: 0, b: 0, wait: 0, last: '' };
      say(w.ball ? '축구!' : '축구 끝', w.ball ? '공에 부딪히면 날아간다. 양쪽 골대에 넣어라!' : '', '#3dbf6e');
      return true;
    }
    if (cmd === 'prank' && Object.hasOwn(PRANKS, arg)) {
      const [name, how, color] = PRANKS[arg];
      w[arg] = !w[arg];
      if (arg === 'size') for (const q of people) q.size = w.size ? rollSize() : 1;
      say(w[arg] ? name : `${name} 끝`, w[arg] ? how : '원래대로', color);
      return true;
    }
    if (cmd === 'prank' && arg === 'sunrise') {
      w.sun = SUNRISE;
      w.ny = 0;
      say('해돋이!', '다 같이 소원을 빌자', '#ff9d3c');
      return true;
    }
    if (cmd === 'prank' && arg === 'newyear') {
      w.ny = NEWYEAR;
      w.sun = 0;
      return true;
    }
    if (cmd === 'prank' && arg === 'party') {
      w.party = 7;
      say('폭죽 파티!', '', '#ff6b9a');
      return true;
    }
    if (cmd === 'game' && Object.hasOwn(GAMES, arg)) {
      const g = GAMES[arg];
      if (people.length < (g.min || 1)) {
        w.ev.push(['no', id, `${g.name}는 ${g.min}명부터 할 수 있어`]);
        return false;
      }
      w.pvp = false;
      w.boss = null;
      w.units = [];
      w.ball = null;
      w.shots = [];
      for (const q of people) Object.assign(q, { hp: HP, dead: 0, out: false, pts: 0 });
      w.game = { k: arg, t: -READY, left: g.secs, next: 0, stars: [], it: arg === 'tag' ? people[Math.floor(Math.random() * people.length)].id : '', tagAt: 0, end: '', over: 0, ...setup(arg, people) };
      say(g.name, g.how, '#4cc9f0');
      return true;
    }
    return false;
  }

  // 놀이마다 처음에 준비할 것
  function setup(k, people) {
    if (k === 'paint') return { tiles: Array(COLS * ROWS).fill(' '), who: [] };
    if (k === 'light') {
      for (const p of people) place(p, 50, rand(TOP + 40, H - 60));
      return { red: false, turnAt: 2.5, checkAt: 0, spots: new Map() };
    }
    if (k === 'bomb') return { it: people[Math.floor(Math.random() * people.length)].id, fuse: rand(9, 16) };
    if (k === 'chairs') return { chairs: [], turnAt: rand(3, 6), round: 1 };
    return {};
  }

  // ---------- PVP ----------
  function hurt(p, dmg, by, lobby, now) {
    if (!w.pvp || p.dead || now < p.inv || p.drive || p.coding || dmg <= 0) return false;
    p.hp -= dmg;
    w.ev.push(['hit', p.id, Math.round(p.x), Math.round(p.y), dmg]);
    if (p.hp > 0) return true;
    p.hp = 0;
    p.dead = now + FIGHT.back;
    const q = lobby.get(by);
    if (q && q !== p) q.kills++;
    w.ev.push(['ko', p.id, Math.round(p.x), Math.round(p.y), q ? shownName(q.name) : by === 'boss' && w.boss ? w.boss.name : (w.units.find((u) => `u${u.id}` === by) || { s: { name: '' } }).s.name, shownName(p.name)]);
    return true;
  }
  function hurtBoss(dmg, always) {
    const b = w.boss;
    if (!b || !(w.pvp || always) || dmg <= 0) return;
    b.hp -= dmg;
    w.ev.push(['bhit', Math.round(b.x + rand(-20, 20)), Math.round(b.y - 30), dmg]);
    if (b.hp > 0) return;
    w.ev.push(['win', Math.round(b.x), Math.round(b.y)]);
    say(`${b.name}을 쓰러뜨렸다!`, '', '#3dbf6e');
    w.boss = null;
    w.shots = w.shots.filter((s) => s.by !== 'boss');
  }
  const powerOf = (lobby, by, dmg) => dmg * ((lobby.get(by) || {}).power ?? 1);
  const shoot = (by, x, y, a, o = {}) =>
    w.shots.length < 400 && w.shots.push({ id: ++w.id, home: o.home || false, by, x: x + Math.cos(a) * 22, y: y + Math.sin(a) * 22, vx: Math.cos(a) * (o.speed || FIGHT.speed), vy: Math.sin(a) * (o.speed || FIGHT.speed), r: o.r || 7, dmg: o.dmg ?? 1, job: o.job || '', life: o.life || FIGHT.life });
  // 홈 스킬이 PVP 에서 하는 일. 직업 스킬의 종류만 보고 단순하게
  function skill(lobby, p, key, ang, now) {
    if (!w.pvp || p.dead) return;
    const j = jobFor(p.job, p.name);
    const { type } = key === 'r' ? j.ult : j[key];
    const o = { job: p.job };
    if (type === 'spread') for (let i = -2; i <= 2; i++) shoot(p.id, p.x, p.y, ang + i * 0.16, o);
    else if (type === 'laser' || type === 'beam') {
      for (const q of lobby.values()) if (q !== p && onRay(p, ang, q, 26)) hurt(q, 2, p.id, lobby, now);
      if (w.boss && onRay(p, ang, w.boss, BOSS.r + 12)) hurtBoss(key === 'r' ? 12 : 5);
    } else if (['heal', 'rally'].includes(type)) p.hp = Math.min(HP, p.hp + 2);
    else if (['guard', 'shield', 'barrier', 'fortress', 'timeStop'].includes(type)) p.inv = Math.max(p.inv, now + 1500);
    else if (key === 'r') for (let i = 0; i < 14; i++) shoot(p.id, p.x, p.y, (i / 14) * Math.PI * 2, o);
    else if (!['haste', 'rapid'].includes(type)) shoot(p.id, p.x, p.y, ang, { ...o, r: 15, dmg: 2, speed: 430 });
  }
  const onRay = (p, a, q, r) => {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    return dx * Math.cos(a) + dy * Math.sin(a) > 0 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < r;
  };

  function stepBoss(lobby, dt, now) {
    const b = w.boss;
    if (now < b.halt) return void (b.vx = b.vy = 0); // 코드 창의 freeze
    b.x = clamp(b.x + b.vx * dt, 70, W - 70);
    b.y = clamp(b.y + b.vy * dt, TOP + 30, H - 70);
    b.vx *= Math.exp(-dt * 4);
    b.vy *= Math.exp(-dt * 4);
    const foes = w.pvp ? [...lobby.values()].filter((p) => !p.dead) : [];
    const near = foes.sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    const to = TRICK.unitGoal(stage(lobby), b);
    const driver = b.mv && b.mv.mode === 'drive' && lobby.get(b.mv.id);
    if (to) [b.tx, b.ty] = to;
    else if (near) [b.tx, b.ty] = [near.x, near.y];
    else if (Math.hypot(b.tx - b.x, b.ty - b.y) < 12) [b.tx, b.ty] = [rand(100, SAFE_X), rand(TOP + 60, H - 140)];
    const d = Math.hypot(b.tx - b.x, b.ty - b.y);
    const sp = driver ? 330 : (near || to ? BOSS.chase : BOSS.speed) * b.spd;
    if (d > (near && !to ? 80 : 4)) {
      b.x = clamp(b.x + ((b.tx - b.x) / d) * sp * dt, 70, W - 70);
      b.y = clamp(b.y + ((b.ty - b.y) / d) * sp * dt, TOP + 30, H - 70);
    }
    if (!w.pvp || !b.attack) return;
    for (const p of foes)
      if (Math.hypot(p.x - b.x, p.y - b.y) < BOSS.r * b.size + radius(p) && p !== driver && now > (p.touchAt || 0)) {
        p.touchAt = now + FIGHT.touch;
        hurt(p, b.power, 'boss', lobby, now);
      }
    b.cd -= dt;
    if (b.cd > 0) return;
    if (!near && !driver) return;
    b.cd = driver ? 0.7 : BOSS.cd;
    const a = driver ? driver.aim ?? 0 : Math.atan2(near.y - b.y, near.x - b.x); // 조종 중이면 마우스 쪽으로 쏜다
    const o = { speed: 290, r: 11, life: 5, dmg: b.power };
    if (++b.n % 3 || driver) for (let i = -2; i <= 2; i++) shoot('boss', b.x, b.y, a + i * 0.24, o);
    else for (let i = 0; i < 16; i++) shoot('boss', b.x, b.y, a + (i / 16) * Math.PI * 2, { ...o, speed: 210 });
  }
  function stepShots(lobby, dt, now) {
    thaw(w.shots, now);
    for (const s of w.shots) {
      if (s.hold) continue;
      if (s.home) {
        const t = nearFoe(lobby, s, s.by);
        if (t) {
          const v = Math.hypot(s.vx, s.vy);
          const a = Math.atan2(t.y - s.y, t.x - s.x);
          const k = Math.min(1, dt * 5);
          s.vx += (Math.cos(a) * v - s.vx) * k;
          s.vy += (Math.sin(a) * v - s.vy) * k;
        }
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.x < 6 || s.x > W - 6 || s.y < BOARD + 4 || s.y > H - 6) s.life = 0;
      if (s.life <= 0) continue;
      const b = w.boss;
      if (s.by !== 'boss' && b && Math.hypot(b.x - s.x, b.y - s.y) < BOSS.r * b.size + s.r && s.by[0] !== 'u') {
        s.life = 0;
        hurtBoss(powerOf(lobby, s.by, s.dmg));
        continue;
      }
      const u = s.by !== 'boss' && s.by[0] !== 'u' && w.units.find((q) => q.side === 'enemy' && !q.dead && Math.hypot(q.x - s.x, q.y - s.y) < q.r * q.size + s.r);
      if (u) {
        s.life = 0;
        hurtUnit(u, powerOf(lobby, s.by, s.dmg));
        continue;
      }
      if (w.ball && Math.hypot(w.ball.x - s.x, w.ball.y - s.y) < BALL.r + s.r) {
        s.life = 0;
        w.ball.vx += s.vx * 0.5;
        w.ball.vy += s.vy * 0.5;
        w.ball.last = s.by;
        continue;
      }
      for (const p of lobby.values())
        if (p.id !== s.by && !p.dead && Math.hypot(p.x - s.x, p.y - s.y) < radius(p) + s.r) {
          s.life = 0;
          hurt(p, powerOf(lobby, s.by, s.dmg), s.by, lobby, now);
          break;
        }
    }
    w.shots = w.shots.filter((s) => s.life > 0);
  }

  // ---------- 코드 창 ----------
  // trick.js 가 쓰는 모양으로 본 교실
  const stage = (lobby) => ({ players: lobby, boss: w.boss, bt: w.t || 0, events: w.ev });
  function hurtUnit(u, dmg, always) {
    if (!(w.pvp || always) || u.side !== 'enemy' || dmg <= 0) return;
    u.hp -= dmg;
    w.ev.push(['bhit', Math.round(u.x), Math.round(u.y - 20), Math.round(dmg * 10) / 10]);
    if (u.hp > 0) return;
    u.dead = true;
    w.ev.push(['del', Math.round(u.x), Math.round(u.y)]);
  }
  // o 에서 제일 가까운 상대 (by 와 그 사람의 소환수는 빼고)
  function nearFoe(lobby, o, by) {
    const list = [...[...lobby.values()].filter((p) => p.id !== by && !p.dead), ...(w.boss ? [w.boss] : []), ...w.units.filter((u) => u.side === 'enemy' && !u.dead)];
    return list.reduce((m, q) => (!m || Math.hypot(q.x - o.x, q.y - o.y) < Math.hypot(m.x - o.x, m.y - o.y) ? q : m), null);
  }
  function area(lobby, p, x, y, r, dmg, now) {
    for (const q of lobby.values()) if (q !== p && Math.hypot(q.x - x, q.y - y) < r + radius(q)) hurt(q, dmg * p.power, p.id, lobby, now);
    for (const u of w.units) if (!u.dead && Math.hypot(u.x - x, u.y - y) < r + u.r) hurtUnit(u, dmg * p.power);
    if (w.boss && Math.hypot(w.boss.x - x, w.boss.y - y) < r + BOSS.r * w.boss.size) hurtBoss(dmg * p.power);
    if (w.ball) {
      const d = Math.hypot(w.ball.x - x, w.ball.y - y) || 1;
      if (d < r + BALL.r) Object.assign(w.ball, { vx: w.ball.vx + ((w.ball.x - x) / d) * 600, vy: w.ball.vy + ((w.ball.y - y) / d) * 600, last: p.id });
    }
  }
  // 하나만 때리기 (slash, damage). 선생님과 소환수는 PVP 상태가 아니어도 된다
  function cut(lobby, p, o, dmg, now) {
    if (o === w.boss) hurtBoss(dmg, true);
    else if (w.units.includes(o)) hurtUnit(o, dmg, true);
    else hurt(o, dmg, p.id, lobby, now);
  }
  function ray(lobby, p, a, dmg, width, now) {
    for (const q of lobby.values()) if (q !== p && onRay(p, a, q, radius(q) + width)) hurt(q, dmg * p.power, p.id, lobby, now);
    for (const u of w.units) if (!u.dead && onRay(p, a, u, u.r + width)) hurtUnit(u, dmg * p.power);
    if (w.boss && onRay(p, a, w.boss, BOSS.r * w.boss.size + width)) hurtBoss(dmg * p.power);
  }
  function spawn(p, s, side, n) {
    if (!(n >= 1)) return;
    const t = UNIT[s.type];
    const same = w.units.filter((u) => !u.dead && u.s === s && u.side === side && u.owner === p.id);
    for (; n > 0 && w.units.length < MAX_UNITS && same.length < 15; n--) {
      const u = { id: ++w.id, s, side, owner: p.id, n: 1, x: clamp(p.x + rand(-160, 160), 40, W - 40), y: clamp(p.y + rand(-160, 160), TOP + 10, H - 40), vx: 0, vy: 0, tx: 0, ty: 0, r: t.r, hp: t.hp, max: t.hp, size: 1, power: 1, spd: s.still ? 0 : 1, cd: rand(0.3, 1.2), mv: null, touch: 0, dead: false };
      [u.tx, u.ty] = [u.x, u.y];
      w.units.push(u);
      same.push(u);
      if (w.ev.length < 60) w.ev.push(['cboom', Math.round(u.x), Math.round(u.y), u.r, side === 'ally' ? 1 : 0]);
    }
    // 남은 수는 합쳐서 세진다
    if (n > 0 && same.length) for (const u of same) {
      const add = Math.min(1e12, n / same.length);
      Object.assign(u, { n: u.n + add, power: u.power + add * 0.2, hp: u.hp + add * t.hp, max: u.max + add * t.hp });
    }
  }
  function stepUnits(lobby, dt, now) {
    for (const u of w.units) {
      if (u.dead) continue;
      if (now < u.halt) {
        u.vx = u.vy = 0;
        continue;
      }
      const t = UNIT[u.s.type];
      const to = TRICK.unitGoal(stage(lobby), u);
      const driver = u.mv && u.mv.mode === 'drive' && lobby.get(u.mv.id);
      const foes = !w.pvp ? [] : [...[...lobby.values()].filter((p) => !p.dead && (u.side === 'enemy' || p.id !== u.owner)), ...(u.side === 'ally' ? [...(w.boss ? [w.boss] : []), ...w.units.filter((q) => q.side === 'enemy' && !q.dead)] : [])];
      const foe = foes.reduce((m, q) => (!m || Math.hypot(q.x - u.x, q.y - u.y) < Math.hypot(m.x - u.x, m.y - u.y) ? q : m), null);
      const own = lobby.get(u.owner);
      if (to) [u.tx, u.ty] = to;
      else if (foe) {
        const d = Math.hypot(foe.x - u.x, foe.y - u.y) || 1;
        const keep = u.s.style ? 200 : 0; // 쏘는 녀석은 거리를 둔다
        [u.tx, u.ty] = d > keep ? [foe.x, foe.y] : [u.x + (foe.y - u.y) / d * 60 * (u.id % 2 ? 1 : -1), u.y - (foe.x - u.x) / d * 60 * (u.id % 2 ? 1 : -1)];
      } else if (Math.hypot(u.tx - u.x, u.ty - u.y) < 14) [u.tx, u.ty] = u.side === 'ally' && own && Math.random() < 0.5 ? [own.x + rand(-140, 140), own.y + rand(-140, 140)] : [rand(60, SAFE_X), rand(TOP + 20, H - 60)];
      const d = Math.hypot(u.tx - u.x, u.ty - u.y);
      const sp = driver ? 330 : Math.min(d * 6, (foe || (to && u.mv) ? 1.5 : 1) * t.speed * u.spd);
      const k = Math.min(1, dt * 6);
      u.vx += ((d > 3 ? (u.tx - u.x) / d : 0) * sp - u.vx) * k;
      u.vy += ((d > 3 ? (u.ty - u.y) / d : 0) * sp - u.vy) * k;
      u.x = clamp(u.x + u.vx * dt, u.r, W - u.r);
      u.y = clamp(u.y + u.vy * dt, TOP, H - u.r);
      if (!w.pvp) continue;
      const by = u.side === 'ally' ? u.owner : `u${u.id}`;
      for (const q of foes) {
        if (now < u.touch || q === driver || Math.hypot(q.x - u.x, q.y - u.y) > u.r * u.size + (q.s ? q.r * q.size : q === w.boss ? BOSS.r * q.size : radius(q))) continue;
        u.touch = now + 700;
        if (q === w.boss) hurtBoss(u.power);
        else if (q.s) hurtUnit(q, u.power);
        else hurt(q, u.power, by, lobby, now);
      }
      u.cd -= dt;
      if (u.cd > 0 || !u.s.style || !(foe || driver)) continue;
      u.cd = driver ? 0.45 : t.every;
      const a = driver ? driver.aim ?? 0 : Math.atan2(foe.y - u.y, foe.x - u.x);
      const st = u.s.style;
      const n = Math.min(8, st.n);
      for (let i = 0; i < n; i++) shoot(by, u.x, u.y, st.ring && !driver ? a + (i / n) * Math.PI * 2 : a + (i - (n - 1) / 2) * (st.spread || 0.2), { speed: 280, r: 8, life: 4, dmg: u.power * 0.5, job: u.side === 'ally' ? own && own.job : '' });
    }
    w.units = w.units.filter((u) => !u.dead);
  }
  function rewind(lobby, s, now) {
    const at = w.past.findLast((q) => q.at <= now - s * 1000) || w.past[0];
    if (!at) return;
    for (const [id, x, y, hp] of at.p) {
      const p = lobby.get(id);
      if (!p || p.dead) continue;
      place(p, x, y);
      p.hp = Math.max(1, hp);
    }
    if (at.b && w.boss) Object.assign(w.boss, { x: at.b[0], y: at.b[1], tx: at.b[0], ty: at.b[1], hp: at.b[2] });
    for (const [id, x, y] of at.u) {
      const u = w.units.find((q) => q.id === id);
      if (u) Object.assign(u, { x, y, tx: x, ty: y });
    }
    w.shots = [];
    w.past = w.past.filter((q) => q.at <= at.at);
  }
  // 사람을 얼리기 (최대 30초). 움직임과 대시만 막는다
  function halt(lobby, p, s, now) {
    if (p.dead) return;
    if (p.drive) TRICK.release(stage(lobby), p);
    const by = p.ctl && p.ctl.mode === 'drive' && lobby.get(p.ctl.by);
    if (by && by.drive) TRICK.release(stage(lobby), by);
    p.dashLeft = 0;
    p.ctl = { mode: 'stop', until: now + Math.min(30, s) * 1000 };
  }
  // 코드, 직접 조종, 되감기 기록
  function stepCode(lobby, dt, now) {
    w.t = (w.t || 0) + dt;
    if (now > w.pastAt) {
      w.pastAt = now + 250;
      w.past.push({ at: now, p: [...lobby.values()].map((p) => [p.id, p.x, p.y, p.hp]), b: w.boss && [w.boss.x, w.boss.y, w.boss.hp], u: w.units.map((u) => [u.id, u.x, u.y]) });
      if (w.past.length > 40) w.past.shift();
    }
    const due = w.later.filter((q) => now >= q.at);
    w.later = w.later.filter((q) => now < q.at);
    for (const q of due) q.fn();
    for (const p of lobby.values()) {
      if (canUse(p)) CODE.update(lobby, p, now);
      const d = p.drive;
      if (d) {
        const lost = d.k === 'p' ? d.o.dead || lobby.get(d.o.id) !== d.o || !d.o.ctl : d.k === 'b' ? d.o !== w.boss : d.o !== w.ball && (d.o.dead || !w.units.includes(d.o));
        if (lost || p.dead || !canUse(p) || now >= d.until) TRICK.release(stage(lobby), p);
        else if (d.k !== 'p') d.o.mv = { mode: 'drive', id: p.id };
      }
      // 조종하던 사람이 나갔으면 풀어 준다
      if (p.ctl && (p.ctl.mode === 'stop' ? now >= p.ctl.until || p.dead : !(lobby.get(p.ctl.by) || {}).drive)) {
        p.ctl = null;
        p.ep++;
      }
      const by = p.ctl && p.ctl.by !== p.id && lobby.get(p.ctl.by);
      if (by && !p.dead) {
        M.step(p, by.input, dt, p.spd);
        p.x = clamp(p.x, 10, W - 10);
        p.y = clamp(p.y, TOP, H - 10);
      }
    }
    const b = w.ball;
    const by = b && b.mv && lobby.get(b.mv.id);
    const dir = by && M.inputDir(by.input);
    if (dir) {
      b.vx += (dir.x * 420 - b.vx) * Math.min(1, dt * 5);
      b.vy += (dir.y * 420 - b.vy) * Math.min(1, dt * 5);
    }
  }
  const CODE = require('./homecode')({ SUMMON, shownName, teacherOf, api: { w: () => w, halt, HP, GAMES, canUse: (p) => canUse(p), stage: (l) => stage(l), command, shoot, area, cut, ray, bossR: BOSS.r, radius, spawn, rewind, near: (lobby, p) => nearFoe(lobby, p, p.id) } });
  const input = (p, keys) => (p.input = sanitizeInput(keys));
  // 조종 중의 SPACE 와 Q
  const drive = (lobby, p, k, now) => p.drive && (k === 'stop' ? TRICK.release(stage(lobby), p) : TRICK.lunge(stage(lobby), p, now));

  // ---------- 미니게임 ----------
  function finish(names, sub) {
    w.game.over = SHOW;
    w.game.stars = [];
    w.shots = [];
    say(names ? `${names} 승리!` : '끝!', sub, '#ffd84d');
    w.ev.push(['win', W / 2, 560]);
  }
  function stepGame(lobby, dt, now) {
    const g = w.game;
    const spec = GAMES[g.k];
    const people = [...lobby.values()];
    if (g.over > 0) {
      g.over -= dt;
      if (g.over <= 0) {
        w.game = null;
        for (const p of people) p.out = false;
      }
      return;
    }
    g.t += dt;
    if (g.t < 0) {
      if (g.k === 'light') for (const p of people) if (p.x > 130) place(p, 50, p.y); // 먼저 뛰어나가면 처음으로
      return;
    }
    const names = (list) => list.slice(0, 3).map((p) => shownName(p.name)).join(', ');
    if (spec.secs) g.left = Math.max(0, spec.secs - g.t);
    if (NEW[g.k]) return NEW[g.k](g, people, dt, now, names);
    if (g.k === 'dodge') {
      g.next -= dt;
      if (g.next <= 0) {
        g.next = Math.max(0.045, 0.24 - g.t * 0.0045) / 1.7; // 맵이 넓은 만큼 많이
        const aimed = people.filter((p) => !p.out);
        const x = aimed.length && Math.random() < 0.3 ? aimed[Math.floor(Math.random() * aimed.length)].x : rand(20, W - 20);
        w.shots.push({ id: ++w.id, by: 'chalk', x, y: BOARD + 8, vx: rand(-60, 60), vy: rand(250, 340) + g.t * 5, r: 11, dmg: 1, job: '', life: 6 });
      }
      for (const s of w.shots) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y > H - 4) s.life = 0;
        for (const p of people)
          if (!p.out && Math.hypot(p.x - s.x, p.y - s.y) < radius(p) * 0.75 + s.r) {
            p.out = true;
            p.pts = Math.round(g.t);
            w.ev.push(['ko', p.id, Math.round(p.x), Math.round(p.y), '분필', shownName(p.name)]);
          }
      }
      w.shots = w.shots.filter((s) => s.life > 0);
      const live = people.filter((p) => !p.out);
      const many = people.length > 1;
      if (g.left <= 0) finish(names(live), `${spec.secs}초를 버텼다!`);
      else if (!live.length || (many && live.length === 1)) finish(many ? names(live) : '', `${Math.round(g.t)}초 버텼다`);
    } else if (g.k === 'stars') {
      g.next -= dt;
      if (g.next <= 0 && g.stars.length < 18 + people.length * 2) {
        g.next = 0.22;
        g.stars.push({ id: ++w.id, x: rand(50, SAFE_X + 60), y: rand(TOP + 20, H - 140), big: Math.random() < 0.12 });
      }
      for (const p of people)
        g.stars = g.stars.filter((s) => {
          if (Math.hypot(p.x - s.x, p.y - s.y) > radius(p) + (s.big ? 28 : 19)) return true;
          p.pts += s.big ? 3 : 1;
          w.ev.push(['star', p.id, Math.round(s.x), Math.round(s.y), s.big ? 3 : 1]);
          return false;
        });
      if (g.left <= 0) {
        const best = Math.max(...people.map((p) => p.pts), 0);
        finish(names(people.filter((p) => p.pts === best && best > 0)), `별 ${best}개`);
      }
    } else {
      const it = lobby.get(g.it) || people[0];
      if (!it) return void (w.game = null);
      g.it = it.id;
      if (now > g.tagAt) {
        const q = people.find((p) => p !== it && Math.hypot(p.x - it.x, p.y - it.y) < radius(p) + radius(it) + 8);
        if (q) {
          g.it = q.id;
          g.tagAt = now + 1200;
          w.ev.push(['tag', q.id, Math.round(q.x), Math.round(q.y)]);
        }
      }
      if (g.left <= 0) finish(names(people.filter((p) => p.id !== g.it)), `마지막 술래: ${shownName(lobby.get(g.it).name)}`);
    }
  }

  const NEW = {
    paint(g, people, dt, now, names) {
      for (const p of people) {
        let i = g.who.indexOf(p.id);
        if (i < 0) i = g.who.push(p.id) - 1;
        const c = Math.floor(p.x / TILE);
        const r = Math.floor((p.y - TOP) / TILE);
        if (c >= 0 && c < COLS && r >= 0 && r < ROWS) g.tiles[r * COLS + c] = String.fromCharCode(97 + (i % 26));
      }
      for (const p of people) {
        const ch = String.fromCharCode(97 + (g.who.indexOf(p.id) % 26));
        p.pts = g.tiles.reduce((n, t) => n + (t === ch ? 1 : 0), 0);
      }
      if (g.left > 0) return;
      const best = Math.max(...people.map((p) => p.pts), 0);
      finish(names(people.filter((p) => p.pts === best && best > 0)), `${best}칸 차지`);
    },
    light(g, people, dt, now, names) {
      if (g.t >= g.turnAt) {
        g.red = !g.red;
        g.turnAt = g.t + (g.red ? rand(1.3, 2.4) : rand(1.2, 3.4));
        g.checkAt = g.t + 0.45; // 인터넷이 느린 사람도 멈출 시간
        g.spots = new Map();
        w.ev.push(['light', g.red ? 1 : 0]);
      }
      if (g.red && g.t > g.checkAt)
        for (const p of people) {
          const s = g.spots.get(p.id);
          if (!s) g.spots.set(p.id, { x: p.x, y: p.y });
          else if (Math.hypot(p.x - s.x, p.y - s.y) > 9) {
            w.ev.push(['caught', p.id, Math.round(p.x), Math.round(p.y)]);
            place(p, 50, p.y);
            g.spots.delete(p.id);
          }
        }
      const won = people.filter((p) => p.x >= FINISH);
      if (won.length) finish(names(won), `${Math.round(g.t)}초 만에 도착`);
      else if (g.left <= 0) finish('', '아무도 못 들어왔다');
    },
    bomb(g, people, dt, now, names) {
      const live = people.filter((p) => !p.out);
      g.left = live.length;
      if (live.length < 2) return finish(names(live), '끝까지 살아남았다');
      const it = live.find((p) => p.id === g.it) || live[Math.floor(Math.random() * live.length)];
      g.it = it.id;
      if (now > g.tagAt) {
        const q = live.find((p) => p !== it && Math.hypot(p.x - it.x, p.y - it.y) < radius(p) + radius(it) + 8);
        if (q) {
          g.it = q.id;
          g.tagAt = now + 900;
          w.ev.push(['tag', q.id, Math.round(q.x), Math.round(q.y), 1]);
        }
      }
      g.fuse -= dt;
      if (g.fuse > 0) return;
      const p = live.find((q) => q.id === g.it);
      p.out = true;
      w.ev.push(['boom', Math.round(p.x), Math.round(p.y)], ['ko', p.id, Math.round(p.x), Math.round(p.y), '폭탄', shownName(p.name)]);
      const rest = live.filter((q) => q !== p);
      g.it = rest[Math.floor(Math.random() * rest.length)].id;
      g.fuse = rand(7, 14);
      g.tagAt = now + 900;
    },
    chairs(g, people, dt, now, names) {
      const live = people.filter((p) => !p.out);
      g.left = live.length;
      if (live.length < 2) return finish(names(live), '마지막 의자의 주인');
      if (!g.chairs.length) {
        if (g.t < g.turnAt) return;
        // 음악이 멈췄다! 의자가 나타난다
        for (let i = 0; i < live.length - 1; i++) {
          let c;
          let tries = 0;
          do c = { x: rand(W / 2 - 560, W / 2 + 560), y: rand(TOP + 60, H - 150), by: '' };
          while (tries++ < 30 && (g.chairs.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 110) || live.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 130)));
          g.chairs.push(c);
        }
        g.turnAt = g.t + 8;
        w.ev.push(['light', 1]);
        return;
      }
      for (const p of live) {
        if (g.chairs.some((c) => c.by === p.id)) continue;
        const c = g.chairs.find((o) => !o.by && Math.hypot(o.x - p.x, o.y - p.y) < radius(p) + 18);
        if (!c) continue;
        c.by = p.id;
        w.ev.push(['star', p.id, Math.round(c.x), Math.round(c.y), 0]);
      }
      const sat = live.filter((p) => g.chairs.some((c) => c.by === p.id));
      if (g.chairs.some((c) => !c.by) && g.t < g.turnAt) return;
      if (sat.length)
        for (const p of live)
          if (!sat.includes(p)) {
            p.out = true;
            w.ev.push(['ko', p.id, Math.round(p.x), Math.round(p.y), '의자', shownName(p.name)]);
          }
      g.chairs = [];
      g.round++;
      g.turnAt = g.t + rand(3, 6);
      w.ev.push(['light', 0]);
    },
  };

  // 축구: 부딪히면 밀려나고, 벽에서 튕기고, 양쪽 골대에 들어가면 점수
  function stepBall(lobby, dt, now) {
    const b = w.ball;
    thaw([b], now);
    if (b.hold) return;
    if (b.wait > 0) {
      b.wait -= dt;
      if (b.wait <= 0) Object.assign(b, { x: W / 2, y: GOAL.y, vx: 0, vy: 0 });
      return;
    }
    for (const p of lobby.values()) {
      if (p.dead) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y) || 1;
      const reach = BALL.r + radius(p);
      if (d >= reach) continue;
      const [nx, ny] = [(b.x - p.x) / d, (b.y - p.y) / d];
      const run = Math.min(700, Math.hypot(p.x - (p.lx ?? p.x), p.y - (p.ly ?? p.y)) / dt); // 뛰거나 대시하며 차면 더 세게
      const hit = 180 + run * 1.25;
      const now = b.vx * nx + b.vy * ny;
      if (now < hit) {
        b.vx += nx * (hit - now);
        b.vy += ny * (hit - now);
        if (b.last !== p.id || now < hit * 0.4) w.ev.push(['kick', Math.round(b.x), Math.round(b.y)]);
      }
      b.x = p.x + nx * reach;
      b.y = p.y + ny * reach;
      b.last = p.id;
    }
    for (const p of lobby.values()) [p.lx, p.ly] = [p.x, p.y];
    const v = Math.hypot(b.vx, b.vy);
    if (v > BALL.max) [b.vx, b.vy] = [(b.vx / v) * BALL.max, (b.vy / v) * BALL.max];
    const k = Math.exp(-BALL.drag * (w.ice ? 0.2 : 1) * dt);
    b.vx *= k;
    b.vy *= k;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (Math.abs(b.y - GOAL.y) < GOAL.h / 2 && (b.x < BALL.r || b.x > W - BALL.r)) {
      const left = b.x < W / 2;
      if (left) b.b++;
      else b.a++;
      const q = lobby.get(b.last);
      b.wait = 1.6;
      w.ev.push(['win', Math.round(b.x), Math.round(b.y)]);
      say('골!!', `${b.a} : ${b.b}${q ? ` · ${shownName(q.name)}` : ''}`, left ? '#e8475f' : '#4c9bff');
      return;
    }
    if (b.x < BALL.r || b.x > W - BALL.r) b.vx *= -0.8;
    if (b.y < BOARD + BALL.r || b.y > H - BALL.r) b.vy *= -0.8;
    b.x = clamp(b.x, BALL.r, W - BALL.r);
    b.y = clamp(b.y, BOARD + BALL.r, H - BALL.r);
  }

  function update(lobby, now, dt) {
    w.now = now;
    for (const k of Object.keys(w.tags)) if (!lobby.has(k.slice(2)) || w.tags[k].v === '' && w.tags[k].c === '#2b2233' && w.tags[k].s === 1) delete w.tags[k]; // 나간 사람, 지운 글
    for (const k of Object.keys(w.tints)) if (!w.tints[k] || !lobby.has(k.slice(2))) delete w.tints[k];
    if (!lobby.size) {
      if (w.pvp || w.boss || w.game || w.ball || w.dark || w.ice || w.size || w.units.length || w.flip || w.speed !== 1) w = fresh();
      return;
    }
    stepCode(lobby, dt, now);
    if (now < w.freeze) return;
    dt *= w.speed;
    if (w.sun > 0) w.sun = Math.max(0, w.sun - dt);
    if (w.ny > 0) w.ny = Math.max(0, w.ny - dt);
    if (w.party > 0) {
      w.party -= dt;
      w.partyAt -= dt;
      if (w.partyAt <= 0) {
        w.partyAt = 0.22;
        w.ev.push(['fw', Math.round(rand(80, W - 80)), Math.round(rand(BOARD + 40, H - 120))]);
      }
    }
    if (w.game) return stepGame(lobby, dt, now);
    if (w.pvp)
      for (const p of lobby.values()) {
        if (p.dead && now >= p.dead) {
          Object.assign(p, { dead: 0, hp: p.max || HP, inv: now + FIGHT.inv });
          place(p);
        }
        const g = p.gun;
        if (!p.dead && !p.drive && p.aim != null && now - p.shotAt >= (g ? g.cd : FIGHT.shotCd)) {
          p.shotAt = now;
          const n = g ? Math.floor(g.count) : 1;
          for (let i = 0; i < n; i++) shoot(p.id, p.x, p.y, p.aim + (i - (n - 1) / 2) * (g ? g.spread : 0), { job: p.job, ...(g && { dmg: g.dmg, speed: g.speed, r: g.r }) });
        }
      }
    if (w.ball) stepBall(lobby, dt, now);
    if (w.units.length) stepUnits(lobby, dt, now);
    if (w.boss) stepBoss(lobby, dt, now);
    if (w.shots.length) stepShots(lobby, dt, now);
  }

  // 화면에 보낼 것. 아무 일도 없으면 null (방금 끝났을 때는 한 번 더 보내서 지운다)
  function view(now = Date.now()) {
    w.now = now;
    const on = w.pvp || !!w.boss || !!w.game || !!w.ball || w.dark || w.ice || w.size || w.flip || w.units.length > 0 || w.dance > w.now || w.freeze > w.now || w.sun > 0 || w.ny > 0 || w.ev.length > 0 || Object.keys(w.tags).length > 0 || Object.keys(w.tints).length > 0;
    if (!on && !w.was) return null;
    w.was = on;
    const g = w.game;
    const b = w.boss;
    const tags = {};
    for (const [k, t] of [...Object.entries(w.tags), ['b', b && b.tag], ...w.units.map((u) => [`u:${u.id}`, u.tag])]) {
      const v = tagView(t);
      if (v) tags[k] = v;
    }
    const tints = Object.fromEntries([...Object.entries(w.tints), ['b', b && b.tint], ...w.units.map((u) => [`u:${u.id}`, u.tint])].filter((q) => q[1]));
    const out = {
      pvp: w.pvp,
      tags: Object.keys(tags).length ? tags : undefined,
      tints: Object.keys(tints).length ? tints : undefined,
      dark: w.dark || undefined,
      ice: w.ice || undefined,
      size: w.size || undefined,
      flip: w.flip || undefined,
      dance: w.dance > now || undefined,
      still: w.freeze > now || undefined,
      sun: w.sun > 0 ? Math.round((1 - w.sun / SUNRISE) * 1000) / 1000 : undefined,
      ny: w.ny > 0 ? Math.round((NEWYEAR - w.ny - 12) * 100) / 100 : undefined, // 정각까지 (빼기면 남은 초)
      speed: w.speed !== 1 ? w.speed : undefined,
      units: w.units.length ? w.units.map((u) => [u.id, Math.round(u.x), Math.round(u.y), Math.round(u.r * u.size), u.s.look, u.side === 'enemy' ? 1 : 0, Math.round((u.hp / u.max) * 100)]) : undefined,
      ball: w.ball ? [Math.round(w.ball.x), Math.round(w.ball.y), w.ball.a, w.ball.b, Math.round(Math.hypot(w.ball.vx, w.ball.vy))] : undefined,
      boss: b && { id: b.id, name: b.name, color: b.color, x: Math.round(b.x), y: Math.round(b.y), hp: b.hp / b.max, size: b.size !== 1 ? b.size : undefined, look: b.look || undefined },
      game: g && { k: g.k, name: GAMES[g.k].name, ready: g.t < 0 ? Math.ceil(-g.t) : 0, left: Math.ceil(g.left), it: g.it, over: g.over > 0, red: g.red || undefined, tiles: g.tiles && g.tiles.join(''), who: g.who, chairs: g.chairs && g.chairs.map((c) => [Math.round(c.x), Math.round(c.y), c.by ? 1 : 0]), hot: g.fuse != null ? Math.min(3, Math.floor(g.fuse / 3)) : undefined, stars: g.stars.map((s) => [Math.round(s.x), Math.round(s.y), s.big ? 1 : 0, s.id]) },
      shots: w.shots.map((s) => [Math.round(s.x), Math.round(s.y), Math.round(s.vx), Math.round(s.vy), s.r, s.by === 'boss' || s.by[0] === 'u' ? 1 : s.by === 'chalk' ? 2 : 0, s.job, s.by]),
      ev: w.ev,
    };
    w.ev = [];
    return out;
  }
  // 사람마다 덧붙일 것
  const extra = (p, now) => ({
    ep: p.ep || undefined,
    hp: w.pvp ? Math.min(1, p.hp / (p.max || HP)) : undefined,
    look: p.look || undefined,
    spd: p.spd !== 1 ? p.spd : undefined,
    ctl: p.ctl ? (p.drive ? 2 : p.ctl.mode === 'stop' ? 3 : 1) : undefined,
    drv: p.drive ? [p.drive.k, p.drive.k === 'p' || p.drive.o.s ? p.drive.o.id : p.drive.k === 'u' ? 'ball' : 0, p.drive.name] : undefined,
    binds: canUse(p) ? CODE.binds(p, now) : undefined,
    jobs: (p.jobs && p.jobs.length) || undefined,
    dead: w.pvp && p.dead ? Math.max(1, p.dead - now) : undefined,
    inv: w.pvp && now < p.inv ? 1 : undefined,
    out: (w.game && p.out) || undefined,
    pts: w.pvp ? p.kills : w.game && (w.game.k === 'stars' || w.game.k === 'paint') ? p.pts : undefined,
    size: p.size !== 1 ? Math.round(p.size * 100) / 100 : undefined,
  });
  // 미니게임 도중에 들어온 사람은 구경 (late 인 놀이는 같이)
  const join = (p) => {
    enter(p);
    if (w.game && !GAMES[w.game.k].late) p.out = true;
    w.was = true;
  };
  return { CODE, input, drive, join, command, skill, update, view, extra, canUse, max: HP };
};
