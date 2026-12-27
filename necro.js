// 히든 직업 네크로맨서의 해골 부하. 끝없이 나오고 절대 안 죽는다. 궁극기를 쓰면 전부 달려가 터진다.
const CFG = {
  // 화면에 따로 그리는 수. 넘으면 있던 해골에 합쳐서 그만큼 세진다 (수는 끝없이 늘지만 서버와 화면이 느려지지 않게)
  MAX: 60,
  MAX_BIG: 6,
  R: 13,
  SPEED: 200, // 걷는 속도
  HIT_S: 1, // 붙어서 때리는 간격(초)
  RUSH_SPEED: 780,
  ROBOT: { dmg: 0.3, bigDmg: 1, rush: 8, bigRush: 40 }, // 빌더의 로봇: 한 번 때릴 때, 폭발할 때 (직업 배수가 곱해진다)
  BIG: { r: 42, speed: 170, hitS: 0.5 },
};
const { horde } = require('./shared/roll');
const BOMB = 2; // 부하 종류: 시간 안에 부숴야 하는 것
const NUMBER = 3; // 문제의 보기. 해골이 멋대로 고르지 않고 주인이 마우스로 가리킨 것만 때린다
const NUMBER_DMG = 3;

const TRICK = require('./trick');
module.exports = ({ C, hitMinion, dealDamage, vulnerable, isAuto }) => {
  const mine = (party, id, big) => party.allies.filter((a) => a.owner === id && !a.s && !!a.big === big && !a.rush);

  // 해골 강화 배수. always 마리를 넘기면 항상 켜져 있다
  const power = (p, now) => {
    const q = p.job.q;
    return q.type === 'empower' && (now < p.empUntil || p.pets >= q.always) ? q.mul : 1;
  };
  // big: 대왕 해골이 한 번에 주는 피해 (보통 해골이면 없음)
  function summon(party, p, n, big) {
    for (let i = 0; i < n; i++) {
      p.pets++;
      const a = Math.random() * Math.PI * 2;
      const d = big ? 70 : 30 + Math.random() * 45;
      const x = Math.max(20, Math.min(C.W - 20, p.x + Math.cos(a) * d));
      const y = Math.max(20, Math.min(C.H - 20, p.y + Math.sin(a) * d));
      const list = mine(party, p.id, !!big);
      // 꽉 차서 합쳐질 때는 한 번에 하나만 (쿨타임이 0.01초면 이펙트가 너무 많아진다)
      if (!i || list.length < CFG.MAX) party.events.push(['al', Math.round(x), Math.round(y), big && list.length < CFG.MAX_BIG ? 1 : 0]);
      if (list.length >= (big ? CFG.MAX_BIG : CFG.MAX)) {
        list.reduce((m, o) => (o.n < m.n ? o : m)).n++;
        continue;
      }
      party.allies.push({ id: ++party.aid, owner: p.id, n: 1, x, y, vx: 0, vy: 0, r: big ? CFG.BIG.r : CFG.R, big: big || 0, side: Math.random() * Math.PI * 2, hitAt: 0, rush: 0 });
    }
  }
  // 빌더의 로봇 n 대. 자리가 차면 있는 로봇에 나눠서 합친다 (n 이 아무리 커도 된다)
  function robots(party, p, n, big, now) {
    p.pets = Math.min(1e15, p.pets + n);
    const list = mine(party, p.id, !!big);
    const max = big ? CFG.MAX_BIG : CFG.MAX;
    while (n > 0 && list.length < max) {
      n--;
      const a = Math.random() * Math.PI * 2;
      const d = big ? 70 : 30 + Math.random() * 45;
      const o = { id: ++party.aid, owner: p.id, n: 1, x: Math.max(20, Math.min(C.W - 20, p.x + Math.cos(a) * d)), y: Math.max(20, Math.min(C.H - 20, p.y + Math.sin(a) * d)), vx: 0, vy: 0, r: big ? CFG.BIG.r : CFG.R, big: big ? 1 : 0, side: Math.random() * Math.PI * 2, hitAt: 0, rush: 0 };
      party.allies.push(o);
      list.push(o);
      if (p.robotAt !== now) party.events.push(['al', Math.round(o.x), Math.round(o.y), big ? 1 : 0]);
      p.robotAt = now;
    }
    if (n <= 0) return;
    if (n >= 1e14) for (const o of list) o.n = 1e15; // inf 는 나누지 않는다
    else if (n >= list.length) for (const o of list) o.n = Math.min(1e15, o.n + n / list.length);
    else list.sort((o, m) => o.n - m.n).slice(0, n).forEach((o) => o.n++);
  }
  // 전부 폭발: 지금까지 소환한 해골이 모두 달려가 터진다
  function burst(party, p, u, now) {
    const k = power(p, now) * (p.job.build ? 1 : horde(p.pets)); // 강화 중에 터뜨리면 폭발도 그만큼 세다
    for (const a of party.allies) if (a.owner === p.id && !a.s && !a.rush) a.rush = (a.big ? u.bigDmg : u.dmg) * a.n * k;
    p.pets = 0;
  }
  function kill(party, a) {
    a.dead = true;
    party.events.push(['ak', Math.round(a.x), Math.round(a.y)]);
  }

  function update(party, dt, now) {
    const b = party.boss;
    // 가만히 있어도 계속 나온다
    for (const p of party.players.values()) {
      const s = p.job.passive;
      if (!s || p.state !== 'alive') continue;
      p.summonIn = (p.summonIn ?? 0) - dt;
      if (p.summonIn <= 0) {
        p.summonIn += isAuto(p, p.job.e) ? s.fast : s.every;
        summon(party, p, 1);
      }
    }
    if (!party.allies.length) return;
    const open = vulnerable(party);
    const foes = party.minions.filter((m) => !m.dead && m.kind !== NUMBER);
    const bomb = foes.find((m) => m.kind === BOMB);
    const numbers = party.minions.filter((m) => !m.dead && m.kind === NUMBER);
    const pick = new Map();
    if (numbers.length)
      for (const p of party.players.values()) {
        let best = 0.35; // 가리킨 방향에서 이만큼(라디안) 안에 있는 숫자
        for (const m of numbers) {
          const d = Math.atan2(m.y - p.y, m.x - p.x) - p.shootAngle;
          const off = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
          if (off < best) {
            best = off;
            pick.set(p.id, m);
          }
        }
      }
    const sum = new Map(); // 주인마다 이번 틱에 보스에게 준 피해 (숫자가 너무 많이 뜨지 않게 모아서)
    for (const a of party.allies) {
      const p = party.players.get(a.owner);
      if (!p) {
        a.dead = true;
        continue;
      }
      if (party.bt < a.halt) {
        a.vx = a.vy = 0; // 코드 창의 freeze
        continue;
      }
      // 목표: 부숴야 하는 것 → 가까운 부하 → 선생님. 선생님을 못 때릴 때는 주인 곁을 지킨다
      let t = bomb || pick.get(p.id);
      if (t && t.dead) t = null;
      if (!t) {
        let best = 260;
        for (const m of foes) {
          const d = Math.hypot(m.x - a.x, m.y - a.y);
          if (d < best) {
            best = d;
            t = m;
          }
        }
      }
      const boss = !t && open;
      const o = t || (boss ? b : p);
      const reach = (t ? t.r : boss ? C.BOSS_R : 55) + a.r;
      const far = boss ? 1 : 0.8; // 선생님 둘레에 빙 둘러선다 (안쪽으로 들어가면 가려진다)
      let tx = o.x + Math.cos(a.side) * reach * far;
      let ty = o.y + Math.sin(a.side) * reach * far;
      const to = !a.rush && TRICK.unitGoal(party, a); // 코드로 정한 움직임이나 직접 조종
      if (to) [tx, ty] = to;
      const d = Math.hypot(tx - a.x, ty - a.y);
      const sp = Math.min(to ? Math.max(260, a.speed || 0) : a.rush ? CFG.RUSH_SPEED : a.s ? a.speed : a.big ? CFG.BIG.speed : CFG.SPEED, d * 8);
      const k = Math.min(1, dt * 7);
      a.vx += ((d ? (tx - a.x) / d : 0) * sp - a.vx) * k;
      a.vy += ((d ? (ty - a.y) / d : 0) * sp - a.vy) * k;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (to) [a.x, a.y] = [Math.max(a.r, Math.min(C.W - a.r, a.x)), Math.max(a.r, Math.min(C.H - a.r, a.y))];
      if ((t || boss) && party.bt >= a.hitAt && Math.hypot(o.x - a.x, o.y - a.y) < reach + 10) {
        const dmg = a.rush || (t && t.kind === NUMBER ? NUMBER_DMG : (a.s ? a.hit : p.job.build ? (a.big ? CFG.ROBOT.bigDmg : CFG.ROBOT.dmg) : (a.big || p.job.passive.dmg) * horde(p.pets)) * power(p, now)) * a.n;
        a.struck = party.bt; // 때리는 동작용
        a.side2 = o.x < a.x ? -1 : 1;
        a.hitAt = party.bt + (a.big ? CFG.BIG.hitS : CFG.HIT_S);
        if (t) hitMinion(party, t, dmg, p, now);
        else sum.set(p, (sum.get(p) || 0) + dmg);
        if (a.rush) kill(party, a);
      }
      // 탄을 대신 맞아 준다. 맞아도 안 죽는다
      if (!a.dead) party.bullets = party.bullets.filter((bl) => Math.hypot(bl.x - a.x, bl.y - a.y) >= bl.r + a.r);
    }
    party.allies = party.allies.filter((a) => !a.dead);
    for (const [p, dmg] of sum) {
      const a = Math.random() * Math.PI * 2;
      dealDamage(party, p, dmg, b.x + Math.cos(a) * C.BOSS_R * 0.7, b.y + Math.sin(a) * C.BOSS_R * 0.7, now);
    }
  }
  // 때리는 동작이 얼마나 지났는지 1~100 (왼쪽을 때리면 음수, 안 때리면 0)
  const swing = (party, a) => {
    const u = (party.bt - a.struck) / (a.big ? CFG.BIG.hitS : CFG.HIT_S);
    return u >= 0 && u < 1.1 ? a.side2 * Math.max(1, Math.min(100, Math.round(u * 100))) : 0;
  };
  const view = (party, now) => party.allies.map((a) => [Math.round(a.x), Math.round(a.y), Math.round(a.vx), Math.round(a.vy), a.big ? 1 : 0, a.id, a.rush ? 1 : 0, a.n, party.players.has(a.owner) && power(party.players.get(a.owner), now) > 1 ? 1 : 0, swing(party, a), party.players.get(a.owner)?.job.build ? 1 : 0, a.look || 0, a.look ? Math.round(a.r) : 0]);
  return { CFG, power, summon, robots, burst, update, view };
};
