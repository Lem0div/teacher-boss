// 빌더의 summon: 지금까지 나온 것을 적이나 아군으로 부른다. 부른 뒤에도 편을 바꿀 수 있다
// 적은 party.minions 의 kind 4, 아군은 look 이 있는 party.allies (움직임과 때리기는 necro.js). s 에 어떤 녀석인지 들어 있다
const TRICK = require('./trick');
const FOE = 4;
const MAX = { teacher: 6, hero: 8, small: 12, all: 48 }; // 한 편에 따로 그리는 수. 넘으면 합쳐져서 그만큼 세진다
const TYPE = {
  teacher: { hp: 400, r: 40, speed: 105, dist: 300, touch: 1, hit: 1, shot: 1, every: 1.3 },
  hero: { hp: 150, r: 18, speed: 150, dist: 240, touch: 1, hit: 0.5, shot: 0.8, every: 0.6 },
  small: { hp: 40, r: 18, speed: 100, dist: 0, touch: 1, hit: 0.4 },
  big: { hp: 300, r: 40, speed: 80, dist: 0, touch: 2, hit: 1.5 },
};
// 선생님마다 쏘는 모양: 부채꼴(n 발, 벌어진 정도)이나 사방(ring)
const STYLE = {
  korean: { n: 5, spread: 0.16, shape: 1, color: 0, speed: 180 },
  math: { n: 4, ring: true, turn: 0.4, shape: 4, color: 2, speed: 170 },
  social: { n: 10, ring: true, shape: 0, color: 5, speed: 150 },
  science: { n: 6, ring: true, turn: 0.25, shape: 0, color: 4, speed: 160 },
  english: { n: 5, spread: 0.28, shape: 2, color: 3, speed: 175 },
  prefect: { n: 3, spread: 0.12, shape: 3, color: 6, speed: 230, r: 9 },
  nightmare: { n: 12, ring: true, turn: 0.13, shape: 2, color: 0, speed: 190 },
};
const HERO = { n: 1, spread: 0, shape: 1, color: 1, speed: 230 };
const SMALL = [['note', '공책'], ['num', '숫자'], ['abc', '알파벳'], ['flask', '플라스크'], ['gift', '선물'], ['compass', '나침반'], ['ball', '피구공'], ['skel', '해골'], ['robot', '로봇']];
const BIG = [['skelking', '대왕 해골'], ['titan', '대왕 로봇']];
const SHOTS = 260;
const BULLETS = 320;
const HUGE = 1e15;

module.exports = ({ C, SHOT, jobIndex, TEACHERS, JOBS, pushBullet, alivePlayers, vulnerable, castSanta, castBomb, santa }) => {
  const KINDS = [
    ...TEACHERS.map((t) => ({ id: t.id, name: t.name, type: 'teacher', look: `t:${t.id}:${t.color}`, style: STYLE[t.id], still: !!t.dummy })),
    ...JOBS.map((j) => ({ id: j.id, name: j.name, type: 'hero', look: `p:${j.id}:${j.color}`, style: HERO })),
    ...SMALL.map(([id, name]) => ({ id, name, type: 'small', look: `m:${id}` })),
    ...BIG.map(([id, name]) => ({ id, name, type: 'big', look: `m:${id}` })),
    { id: 'santa', name: '산타', once: true },
    { id: 'bomb', name: '숙제 폭탄', once: true },
  ];
  const key = (v) => String(v).toLowerCase().replace(/[\s_]/g, '');
  const NAMES = new Map();
  for (const k of KINDS) for (const n of [k.id, k.name, k.name.replace(' 선생님', ''), k.name.replace('악몽 ', '')]) NAMES.set(key(n), k);
  const find = (v) => NAMES.get(key(v));
  const SIDES = { ally: 'ally', enemy: 'enemy', 아군: 'ally', 적: 'enemy', 적군: 'enemy', team: 'ally', friend: 'ally' };
  const sideOf = (v) => (Object.hasOwn(SIDES, key(v)) ? SIDES[key(v)] : '');
  const VALS = [
    ...KINDS.flatMap((k) => { const n = `"${k.name.replace(' 선생님', '')}"`; return [[`${n}, "ally"`, `${k.name} 아군으로`], [`${n}, "enemy"`, `${k.name} 적으로`]]; }),
    ['"all", "ally"', '전부 아군으로'], ['"all", "enemy"', '전부 적으로... 진짜?'],
  ];

  const foes = (party) => party.minions.filter((m) => m.kind === FOE && !m.dead);
  const allies = (party) => party.allies.filter((a) => a.s && !a.dead);
  const all = (party) => [...foes(party), ...allies(party)];
  const inside = (v, max, r) => Math.max(r, Math.min(max - r, v));

  // u = { s 종류, n 몇 명분, x, y, hp, maxHp, dmg 배수 } 를 그 편의 목록에 넣는다
  function put(party, u, side, owner) {
    const t = TYPE[u.s.type];
    const o = { id: side === 'ally' ? ++party.aid : ++party.hid, s: u.s, look: u.s.look, tag: u.tag, tint: u.tint, n: u.n, x: u.x, y: u.y, vx: 0, vy: 0, r: t.r, hp: u.hp, maxHp: u.maxHp, power: u.power, owner, fireAt: party.bt + 0.6 + Math.random(), ang: 0 };
    if (side === 'ally') party.allies.push(Object.assign(o, { big: 0, side: Math.random() * Math.PI * 2, hitAt: 0, rush: 0, speed: u.s.still ? 0 : t.speed * 1.7, hit: t.hit * u.power }));
    else party.minions.push(Object.assign(o, { sp: t.speed, kind: FOE, until: Infinity, dmg: Math.min(99, t.touch * u.power) }));
    // 한꺼번에 많이 부르면 이펙트는 몇 개만
    if (party.events.filter((e) => e[0] === 'sum').length < 5) party.events.push(['sum', Math.round(o.x), Math.round(o.y), side === 'ally' ? 1 : 0, o.r]);
    return o;
  }
  function one(party, p, s, side, n, now) {
    if (s.once) {
      if (s.id === 'santa') side === 'ally' ? santa(party, p, 4 * n) : castSanta(party);
      else if (side === 'ally') p.bombs.length < 60 && p.bombs.push({ at: now + 450, dmg: 6 * n });
      else if (party.minions.filter((m) => m.kind === 2).length < 3) castBomb(party, { look: '숙제', hp: 80, life: 10, dmg: 2 });
      return;
    }
    const t = TYPE[s.type];
    const list = side === 'ally' ? allies(party) : foes(party);
    const same = list.filter((o) => o.s === s);
    const max = MAX[s.type] || MAX.teacher;
    let total = list.length;
    while (n > 0 && same.length < max && (total < MAX.all || !same.length)) {
      n--;
      total++;
      const from = side === 'ally' ? p : party.boss;
      const a = Math.random() * Math.PI * 2;
      const d = 60 + Math.random() * 90;
      same.push(put(party, { s, n: 1, x: inside(from.x + Math.cos(a) * d, C.W, t.r), y: inside(from.y + Math.sin(a) * d, C.H, t.r), hp: t.hp, maxHp: t.hp, power: 1 }, side, p.id));
    }
    if (n <= 0) return;
    // 남은 수는 나눠서 합친다
    const few = n < same.length ? same.sort((o, m) => o.n - m.n).slice(0, n) : same;
    for (const o of few) {
      const add = n >= 1e14 ? HUGE : n / few.length;
      o.n = Math.min(HUGE, o.n + add);
      o.hp = Math.min(HUGE, o.hp + t.hp * add);
      o.maxHp = Math.min(HUGE, o.maxHp + t.hp * add);
    }
  }
  function summon(party, p, name, side, n, now) {
    const list = key(name) === 'all' || name === '전부' ? KINDS.filter((k) => !k.once) : [find(name)];
    for (const s of list) one(party, p, s, side, n, now);
  }
  // 편 바꾸기
  function turn(party, u, side, p) {
    if (u.dead || (side === 'enemy') === (u.kind === FOE)) return u;
    u.dead = true;
    party.minions = party.minions.filter((m) => m !== u);
    party.allies = party.allies.filter((a) => a !== u);
    return put(party, u, side, p.id);
  }
  function remove(party, u) {
    u.dead = true;
    party.minions = party.minions.filter((m) => m !== u);
    party.allies = party.allies.filter((a) => a !== u);
  }
  const setPower = (u, v) => {
    u.power = v;
    if (u.kind === FOE) u.dmg = Math.min(99, TYPE[u.s.type].touch * v);
    else u.hit = TYPE[u.s.type].hit * v;
  };

  const near = (list, u) => list.reduce((b, o) => (!b || Math.hypot(o.x - u.x, o.y - u.y) < Math.hypot(b.x - u.x, b.y - u.y) ? o : b), null);
  function fire(u, t, st, shoot) {
    const a = Math.atan2(t.y - u.y, t.x - u.x);
    u.ang += st.turn || 0;
    for (let i = 0; i < st.n; i++) shoot(st.ring ? a + u.ang + (i / st.n) * Math.PI * 2 : a + (i - (st.n - 1) / 2) * st.spread, st);
  }
  // 적: 거리를 두고 빙빙 돌며 쏜다. 작은 녀석은 쫓아온다
  function updateFoes(party, dt) {
    const alive = alivePlayers(party);
    if (!alive.length) return;
    for (const u of party.minions) {
      if (u.kind !== FOE || u.dead) continue;
      if (party.bt < u.halt) {
        u.vx = u.vy = 0;
        continue;
      }
      const t = TYPE[u.s.type];
      const p = near(alive, u);
      const d = Math.hypot(p.x - u.x, p.y - u.y) || 1;
      const [dx, dy] = [(p.x - u.x) / d, (p.y - u.y) / d];
      const to = TRICK.unitGoal(party, u);
      if (to) {
        // 코드로 정한 움직임이나 직접 조종
        const q = Math.hypot(to[0] - u.x, to[1] - u.y);
        const v = Math.min(Math.max(220, t.speed * 1.6), q * 6);
        const k2 = Math.min(1, dt * 5);
        u.vx += ((q ? (to[0] - u.x) / q : 0) * v - u.vx) * k2;
        u.vy += ((q ? (to[1] - u.y) / q : 0) * v - u.vy) * k2;
      }
      const go = u.s.still ? 0 : t.dist ? Math.max(-1, Math.min(1, (d - t.dist) / 60)) : 1;
      const side = u.s.still || !t.dist ? 0 : (u.id % 2 ? 1 : -1) * 0.6;
      const k = Math.min(1, dt * 2.5);
      if (!to) {
        u.vx += ((dx * go - dy * side) * t.speed - u.vx) * k;
        u.vy += ((dy * go + dx * side) * t.speed - u.vy) * k;
      }
      // 서로 겹치지 않게 살짝 밀어낸다
      const o = near(party.minions.filter((m) => m !== u && m.kind === FOE), u);
      if (o && !to && !u.s.still) {
        const q = Math.hypot(o.x - u.x, o.y - u.y) || 1;
        if (q < (u.r + o.r) * 0.9) {
          u.vx += ((u.x - o.x) / q) * 260 * dt;
          u.vy += ((u.y - o.y) / q) * 260 * dt;
        }
      }
      if (!u.s.style || party.bt < u.fireAt) continue;
      u.fireAt = party.bt + t.every * 1.5;
      if (party.bullets.length < BULLETS) fire(u, p, u.s.style, (a, st) => pushBullet(party, u.x, u.y, a, st.speed * party.diff.bullet, { r: st.r || 6, shape: st.shape, color: st.color, dmg: Math.min(99, u.power) }));
    }
  }
  // 아군: 움직이고 붙어서 때리는 것은 necro.js 가 하고, 여기서는 쏘기만
  function updateAllies(party) {
    for (const u of party.allies) {
      if (!u.s || !u.s.style || party.bt < u.fireAt || party.bt < u.halt) continue;
      const p = party.players.get(u.owner);
      const m = near(party.minions.filter((o) => !o.dead && o.kind !== 3), u);
      const boss = vulnerable(party) && party.boss;
      const t = m && (m.kind === 2 || !boss || Math.hypot(m.x - u.x, m.y - u.y) < 320) ? m : boss;
      if (!p || !t) continue;
      const ty = TYPE[u.s.type];
      u.fireAt = party.bt + ty.every;
      const dmg = Math.min(HUGE, ty.shot * u.power * u.n);
      fire(u, t, u.s.style, (a) => {
        if (party.shots.length < SHOTS) party.shots.push({ x: u.x, y: u.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, dmg, r: 8, kind: t === boss ? SHOT.homing : SHOT.skill, breaker: false, homing: t === boss, ji: jobIndex(p.job), owner: p.id });
      });
    }
  }
  // 코드 창의 shoot: 곧게 날아가는 총알 하나
  const shot = (party, p, x, y, a, dmg, speed, r) => party.shots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, r, kind: SHOT.skill, breaker: false, homing: false, ji: jobIndex(p.job), owner: p.id });
  return { shot, FOE, VALS, KINDS, find, sideOf, summon, turn, remove, setPower, all, updateFoes, updateAllies };
};
