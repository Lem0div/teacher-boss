// 빌더의 코드 창(R)에서만 부르는 공격들. unit 은 숫자 1 의 한 번 데미지 (여기에 직업 배수가 곱해진다)
// 오래 남는 것은 p.casts 에 있고, 화면은 ['cs', 사람, 이름, x, y, 각도, 초] 를 받아 혼자 그린다
const LIST = {
  beam: { d: '굵은 레이저를 2초 동안 계속 쏘기 (마우스 쪽)', unit: 0.6, secs: 2, every: 0.1 },
  cross: { d: '여덟 방향으로 레이저 쏘기', unit: 2.5 },
  sky: { d: '하늘에서 적에게 거대한 레이저 떨어뜨리기, 탄 지움', unit: 5, secs: 0.6 },
  lightning: { d: '번개. 가까운 적 여섯까지 옮겨 다님', unit: 3 },
  missile: { d: '유도 미사일 8발', unit: 0.7 },
  nova: { d: '사방으로 총알 24발', unit: 1 },
  meteor: { d: '운석 6개 떨어뜨리기, 탄 지움', unit: 1.2, secs: 1.8, every: 0.3 },
  slash: { d: '앞을 크게 베기 (가까울 때), 탄 지움', unit: 6 },
  tornado: { d: '앞으로 가는 회오리. 탄을 삼킴', unit: 0.8, secs: 3.5, every: 0.25 },
  blackhole: { d: '적 자리에 블랙홀. 탄과 부하를 빨아들이다 터짐', unit: 5, secs: 2.5 },
  drone: { d: '8초 동안 따라다니며 쏘는 드론 (몇 대든)', unit: 0.6, secs: 8, every: 0.35, volley: 12 },
};
const MAX = 40; // 한 사람이 동시에 띄울 수 있는 수
const SHOTS = 300;
const NUMBER = 3; // 문제의 보기는 건드리지 않는다
const TORNADO = { speed: 260, r: 90 };
const HOLE = { r: 260, boom: 190 };
const SLASH = { r: 270, half: 1.1 };

module.exports = ({ C, SHOT, jobIndex, hitMinion, dealDamage, dmgMul, surviving, vulnerable, bomb }) => {
  const hitBoss = (party, p, dmg, now) => vulnerable(party) && dealDamage(party, p, dmg, party.boss.x, party.boss.y, now);
  const targets = (party) => party.minions.filter((m) => !m.dead && m.kind !== NUMBER);
  const wipe = (party, keep) => (party.bullets = party.bullets.filter(keep));
  const show = (party, p, id, x, y, ang = 0, secs = 0) => party.events.push(['cs', p.id, id, Math.round(x), Math.round(y), Math.round(ang * 1000) / 1000, secs]);
  // 부숴야 하는 것이 있으면 그것부터, 없으면 선생님
  const aimed = (party) => targets(party).find((m) => m.kind === 2) || party.boss;

  // 원 안의 적을 전부 때린다
  function area(party, p, x, y, r, dmg, now) {
    for (const m of targets(party)) if (Math.hypot(m.x - x, m.y - y) < r + m.r) hitMinion(party, m, dmg, p, now);
    if (Math.hypot(party.boss.x - x, party.boss.y - y) < r + C.BOSS_R) hitBoss(party, p, dmg, now);
  }
  // 하나만 베기. 쓴 숫자가 그대로 들어간다
  function cut(party, p, o, dmg, now) {
    const b = party.boss;
    if (o !== b) {
      if (o.kind === NUMBER) return;
      party.events.push(['bh', Math.round(o.x), Math.round(o.y), dmg, jobIndex(p.job), p.id]);
      const k = dmgMul(p, !!party.pvp);
      return hitMinion(party, o, k ? dmg / k : dmg, p, now);
    }
    if (surviving(party)) return party.events.push(['blk', Math.round(b.x), Math.round(b.y)]); // 버티기는 못 벤다
    const real = Math.min(dmg, b.hp);
    if (!party.diff.endless || !party.teacher.dummy) b.hp = dmg >= 1e15 ? 0 : Math.max(0, b.hp - dmg);
    p.dealt += real;
    party.score += Math.round(Math.min(real, b.maxHp) * party.diff.score * C.SCORE_MUL);
    party.events.push(['bh', Math.round(b.x), Math.round(b.y), dmg, jobIndex(p.job), p.id]);
  }
  // 직선 여러 줄. 여러 줄에 걸려도 한 번만 맞는다
  function rays(party, p, angs, w, dmg, now) {
    const on = (o, r) =>
      angs.some((a) => {
        const dx = o.x - p.x;
        const dy = o.y - p.y;
        return dx * Math.cos(a) + dy * Math.sin(a) > 0 && Math.abs(dx * Math.sin(a) - dy * Math.cos(a)) < r + w;
      });
    for (const m of targets(party)) if (on(m, m.r)) hitMinion(party, m, dmg, p, now);
    if (on(party.boss, C.BOSS_R)) hitBoss(party, p, dmg, now);
  }
  function shot(party, p, x, y, a, dmg, homing) {
    if (party.shots.length >= SHOTS) return;
    party.shots.push({ x, y, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, dmg, r: 8, kind: homing ? SHOT.homing : SHOT.skill, breaker: false, homing, ji: jobIndex(p.job), owner: p.id });
  }

  function cast(party, p, id, v, now) {
    const s = LIST[id];
    const b = party.boss;
    const dmg = v * s.unit;
    const a = p.shootAngle || 0;
    const add = (o) => p.casts.push({ id, dmg, next: now, until: now + s.secs * 1000, ...o });
    if (id === 'cross') {
      rays(party, p, Array.from({ length: 8 }, (_, i) => a + (i * Math.PI) / 4), 14, dmg, now);
      return show(party, p, id, p.x, p.y, a);
    }
    if (id === 'lightning') {
      const near = targets(party).sort((m, n) => Math.hypot(m.x - p.x, m.y - p.y) - Math.hypot(n.x - p.x, n.y - p.y)).slice(0, 5);
      const pts = [...near, b].flatMap((o) => [Math.round(o.x), Math.round(o.y)]);
      for (const m of near) hitMinion(party, m, dmg, p, now);
      hitBoss(party, p, dmg, now);
      return party.events.push(['cs', p.id, id, Math.round(p.x), Math.round(p.y), 0, 0, ...pts]);
    }
    if (id === 'missile' || id === 'nova') {
      const n = id === 'nova' ? 24 : 8;
      for (let i = 0; i < n; i++) shot(party, p, p.x, p.y, a + (i / n) * Math.PI * 2, dmg, id === 'missile');
      return show(party, p, id, p.x, p.y);
    }
    if (id === 'slash') {
      const off = (o) => Math.abs(Math.atan2(Math.sin(Math.atan2(o.y - p.y, o.x - p.x) - a), Math.cos(Math.atan2(o.y - p.y, o.x - p.x) - a)));
      const inside = (o, r) => Math.hypot(o.x - p.x, o.y - p.y) < SLASH.r + r && off(o) < SLASH.half;
      wipe(party, (q) => !inside(q, q.r));
      for (const m of targets(party)) if (inside(m, m.r)) hitMinion(party, m, dmg, p, now);
      if (inside(b, C.BOSS_R)) hitBoss(party, p, dmg, now);
      return show(party, p, id, p.x, p.y, a);
    }
    if (id === 'drone') {
      // 수에 제한이 없다. 같은 순간에 부른 것은 한 묶음으로 센다
      const last = p.drones[p.drones.length - 1];
      if (last && last.at === now) {
        last.n++;
        last.dmg = Math.min(1e15, last.dmg + dmg);
        return;
      }
      p.drones.push({ at: now, n: 1, dmg, until: now + s.secs * 1000 });
      return show(party, p, id, p.x, p.y);
    }
    if (p.casts.length >= MAX) return;
    const t = id === 'sky' || id === 'blackhole' ? aimed(party) : p;
    add({ x: t.x, y: t.y, a });
    show(party, p, id, t.x, t.y, a, s.secs);
  }

  function step(party, p, c, now, dt) {
    const s = LIST[c.id];
    if (c.id === 'tornado') {
      c.x += Math.cos(c.a) * TORNADO.speed * dt;
      c.y += Math.sin(c.a) * TORNADO.speed * dt;
      wipe(party, (q) => Math.hypot(q.x - c.x, q.y - c.y) > TORNADO.r + q.r);
    }
    if (c.id === 'blackhole') {
      const pull = (o, k) => {
        const d = Math.hypot(o.x - c.x, o.y - c.y);
        if (d > HOLE.r || d < 1) return d;
        o.x += ((c.x - o.x) / d) * Math.min(d, k * dt);
        o.y += ((c.y - o.y) / d) * Math.min(d, k * dt);
        return d;
      };
      wipe(party, (q) => pull(q, 420) > 26);
      for (const m of targets(party)) if (m.kind !== 2) pull(m, 200);
      if (!party.boss.act) pull(party.boss, 220); // 돌진, 점프 중에는 안 끌린다
    }
    while (s.every && now >= c.next && c.next < c.until) {
      c.next += s.every * 1000;
      if (c.id === 'beam') rays(party, p, [p.shootAngle], 24, c.dmg, now);
      else if (c.id === 'meteor') bomb(party, p, c.dmg, now);
      else if (c.id === 'tornado') area(party, p, c.x, c.y, TORNADO.r, c.dmg, now);
    }
    if (now < c.until) return true;
    if (c.id === 'sky') {
      wipe(party, (q) => Math.abs(q.x - c.x) > 80 + q.r);
      area(party, p, c.x, c.y, 90, c.dmg, now);
      show(party, p, 'skyhit', c.x, c.y);
    }
    if (c.id === 'blackhole') {
      area(party, p, c.x, c.y, HOLE.boom, c.dmg, now);
      show(party, p, 'holehit', c.x, c.y);
    }
    return false;
  }
  // 드론이 아무리 많아도 탄은 한 번에 volley 발까지. 대신 데미지를 모아서 쏜다
  const count = (p) => p.drones.reduce((n, d) => n + d.n, 0);
  function drones(party, p, now) {
    p.drones = p.drones.filter((d) => now < d.until);
    if (!p.drones.length || now < p.droneAt) return;
    const s = LIST.drone;
    p.droneAt = now + s.every * 1000;
    const n = Math.min(s.volley, count(p));
    const dmg = Math.min(1e15, p.drones.reduce((v, d) => v + d.dmg, 0)) / n;
    for (let i = 0; i < n; i++) {
      const a = now / 500 + (i / n) * Math.PI * 2;
      const [x, y] = [p.x + Math.cos(a) * 52, p.y + Math.sin(a) * 52];
      shot(party, p, x, y, Math.atan2(party.boss.y - y, party.boss.x - x), dmg, true);
    }
  }
  function update(party, p, now, dt) {
    if (party.boss) drones(party, p, now);
    if (p.casts.length) p.casts = p.casts.filter((c) => party.boss && step(party, p, c, now, dt));
  }
  return { LIST, area, cut, cast, update, count };
};
