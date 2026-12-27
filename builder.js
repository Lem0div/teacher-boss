// 히든 직업 빌더: 코드 창(R)에서 부르는 기본 공격 다섯과 폭탄, 드론의 진행. 새 공격은 codeskill.js, 코드 창은 devtool.js
const { INF } = require('./shared/script');
const UNIT = { fire: 2, laser: 2.5, bomb: 3 }; // 숫자 1 의 데미지 (여기에 직업 배수 build 가 곱해진다)
const HEAL = { max: 5, cd: 4000 };
const SHIELD = { max: 4, cd: 8000 };
const NUMBER = 3; // 문제의 보기는 건드리지 않는다

module.exports = ({ C, SHOT, jobIndex, useSkill, hitMinion, dealDamage, dmgMul, surviving, vulnerable }) => {
  const reset = (p) => {
    p.wordAt = {}; // heal, shield 쿨타임
    p.bombs = []; // 떨어지는 중인 폭탄 { at, dmg }
    p.drones = []; // 드론 묶음 { at, n, dmg, until }
    p.droneAt = 0;
    p.casts = []; // 코드 창 공격 중 오래 남는 것 (codeskill.js)
  };

  function bomb(party, p, dmg, now) {
    const b = party.boss;
    // 부숴야 하는 것이 있으면 그것부터, 없으면 선생님
    const m = party.minions.find((q) => !q.dead && q.kind === 2);
    const x = (m || b).x + (Math.random() - 0.5) * (m ? 10 : C.BOSS_R);
    const y = (m || b).y + (Math.random() - 0.5) * (m ? 10 : C.BOSS_R);
    party.events.push(['bz', Math.round(x), Math.round(y)]);
    party.bullets = party.bullets.filter((q) => Math.hypot(q.x - x, q.y - y) > 220);
    for (const q of party.minions) if (!q.dead && q.kind !== NUMBER && Math.hypot(q.x - x, q.y - y) < 130 + q.r) hitMinion(party, q, dmg, p, now);
    if (!m && vulnerable(party)) dealDamage(party, p, dmg, x, y, now);
  }

  const MORE = require('./codeskill')({ C, SHOT, jobIndex, hitMinion, dealDamage, dmgMul, surviving, vulnerable, bomb });

  // 명령어 하나 실행. 못 하면 이유를 돌려준다
  function exec(party, p, id, value, now) {
    const v = Math.min(INF, Math.floor(value));
    if (v < 1) return `${id}(${v})? 1보다 커야 해요`;
    if (id === 'heal' || id === 'shield') {
      const left = (p.wordAt[id] || 0) - now;
      if (left > 0) return `${id} ${Math.ceil(left / 1000)}초 뒤에`;
      const spec = id === 'heal' ? HEAL : SHIELD;
      p.wordAt[id] = now + spec.cd;
      const n = Math.min(spec.max, v);
      useSkill(party, p, id === 'heal' ? { type: 'heal', amount: n } : { type: 'shield', dur: n * 1000 }, p.shootAngle, now);
    } else if (id === 'fire') {
      const a = p.shootAngle + (Math.random() - 0.5) * 0.8;
      party.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, dmg: v * UNIT.fire, r: 8, kind: SHOT.homing, breaker: false, homing: true, ji: jobIndex(p.job), owner: p.id });
    } else if (id === 'laser') useSkill(party, p, { type: 'laser', dmg: v * UNIT.laser, width: 14 }, p.shootAngle, now);
    else if (id === 'bomb') p.bombs.push({ at: now + 450, dmg: v * UNIT.bomb });
    party.events.push(['cx', p.id, id, v]);
    return '';
  }

  function update(party, now, dt = 0) {
    for (const p of party.players.values()) {
      if (!p.job.build) continue;
      if (p.state !== 'alive' || !party.boss) {
        p.bombs = [];
        p.casts = [];
        p.drones = [];
        continue;
      }
      MORE.update(party, p, now, dt);
      const due = p.bombs.filter((q) => now >= q.at);
      if (due.length) p.bombs = p.bombs.filter((q) => now < q.at);
      for (const q of due) if (party.boss) bomb(party, p, q.dmg, now);
    }
  }
  const view = (p) => [MORE.count(p)];
  return { reset, update, view, exec, MORE };
};
