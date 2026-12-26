// 히든 직업 빌더: 코드 8개를 순서대로 눌러 조합 스킬을 만든다. 코드과 조합 목록은 shared/builder.js
const { BLOCKS, COMBOS, KEEP, GAP, FORGET, match } = require('./shared/builder');
const LOOP_MS = 3000; // while(true) 반복 간격
const LOOPS = 6; // 동시에 도는 반복 수. 넘으면 간격이 짧아진다
// 반복할 수 있는 것 (시간 정지나 기절을 끝없이 반복하면 싸움이 안 끝난다)
const ATTACK = ['dragon', 'storm', 'rocket', 'meteor', 'nuke', 'santa', 'robot'];
const NUMBER = 3; // 문제의 보기는 건드리지 않는다

module.exports = ({ C, M, SHOT, jobIndex, useSkill, useUlt, hitMinion, dealDamage, vulnerable, callSled, NECRO }) => {
  const reset = (p) => {
    p.seq8 = '';
    p.pressAt = 0;
    p.blockAt = {};
    p.comboAt = {};
    p.todo = []; // 조금 뒤에 일어날 일 { at, f }
    p.lastCombo = null;
    p.lastAtk = 'storm';
    p.ver = 0; // 버전: 조합을 성공할 때마다 +1, 데미지 1.15배씩
    p.copies = 0; // Ctrl+V 를 쓴 횟수. 쓸 때마다 한 번씩 더 복사된다
    p.loops = []; // while(true) 로 저절로 반복되는 조합 { id, at }
    p.loopMs = LOOP_MS;
  };
  const later = (p, at, f) => p.todo.push({ at, f });
  const clearBullets = (party) => (party.bullets = []);

  function swarm(party, p, n, dmg) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const sp = 200 + Math.random() * 260;
      party.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, r: 5, kind: SHOT.homing, breaker: false, homing: true, ji: jobIndex(p.job), owner: p.id });
    }
  }
  // 하늘에서 떨어지는 공격: 부숴야 하는 것이 있으면 그것부터, 없으면 선생님
  function strike(party, p, dmg, look, now, r = 110) {
    const b = party.boss;
    if (!b) return;
    const m = party.minions.find((q) => !q.dead && q.kind === 2);
    const x = (m || b).x + (Math.random() - 0.5) * (m ? 10 : C.BOSS_R);
    const y = (m || b).y + (Math.random() - 0.5) * (m ? 10 : C.BOSS_R);
    party.events.push(['bz', Math.round(x), Math.round(y), look]);
    for (const q of party.minions) if (!q.dead && q.kind !== NUMBER && Math.hypot(q.x - x, q.y - y) < r + q.r) hitMinion(party, q, dmg, p, now);
    if ((!m || r > 200) && vulnerable(party)) dealDamage(party, p, dmg, x, y, now);
  }
  // 선생님이 못 맞는 동안(페이즈 전환 등)에는 헛방이 되지 않게 기다렸다가 떨어뜨린다
  const drop = (p, at, f) => {
    const end = at + 12000;
    const go = (party, t) => (vulnerable(party) || t > end ? f(party, t) : later(p, t + 200, go));
    later(p, at, go);
  };
  const rain = (p, now, n, gap, dmg, look) => {
    for (let i = 0; i < n; i++) drop(p, now + 150 + i * gap, (party, t) => strike(party, p, dmg, look, t));
  };
  const bigBomb = (p, now, wait, dmg) =>
    drop(p, now + wait, (party, t) => {
      clearBullets(party);
      strike(party, p, dmg, 'nuke', t, 2000);
    });
  const protect = (party, p, dur) => {
    for (const t of party.players.values()) {
      if (t.state !== 'alive') continue;
      t.invUntil = Math.max(t.invUntil, dur);
      party.events.push(['gd', t.id, Math.round(t.x), Math.round(t.y), 0]);
    }
  };

  const FX = {
    dragon: (party, p, now, angle) => {
      p.beamUntil = Math.max(now, p.beamUntil) + 3000;
      p.shootAngle = angle;
    },
    storm: (party, p, now) => rain(p, now, 10, 110, 100, 'bolt'),
    ice: (party, p) => (party.wave = { x: p.x, y: p.y, r: 0, owner: p.id, dur: 4000 }),
    rocket: (party, p) => swarm(party, p, 24, 45),
    fort: (party, p, now) => {
      clearBullets(party);
      protect(party, p, now + 4000);
    },
    er: (party, p, now, angle) => useUlt(party, p, { type: 'rally', heal: 5, invDur: 1500 }, angle, now),
    orbit: (party, p, now) => {
      p.whirlUntil = Math.max(now, p.whirlUntil) + 10000;
      p.balling = true;
    },
    meteor: (party, p, now) => rain(p, now, 20, 90, 85, 'met'),
    nuke: (party, p, now) => {
      party.events.push(['bz', Math.round(party.boss.x), Math.round(party.boss.y), 'wait']);
      bigBomb(p, now, 1500, 2000);
    },
    santa: (party, p) => callSled(party, p, { dmg: 260, passes: 3 }),
    robot: (party, p) => NECRO.summon(party, p, 1, 15),
    star: (party, p, now) => {
      p.invUntil = Math.max(p.invUntil, now + 6000);
      p.hasteUntil = now + 6000;
      p.haste = 1.5;
      p.buffUntil = now + 6000; // 데미지 배수는 jobs.js 의 ult.dmgMul
    },
    copy: (party, p, now) => {
      const id = p.lastCombo;
      if (!id) return;
      p.copies++;
      p.ver += p.copies - 1;
      for (let i = 0; i < Math.min(8, p.copies + 1); i++) later(p, now + 150 + i * 350, (pt, t) => FX[id](pt, p, t, p.shootAngle));
    },
    bug: (party, p, now) => {
      const b = party.boss;
      // 사람이 하는 보스(PVP)는 못 멈추고 데미지만
      if (!party.pvp && vulnerable(party)) b.stun = Math.max(b.stun, party.bt + 4);
      strike(party, p, 200, 'bug', now);
    },
    flip: (party, p, now, angle) => useUlt(party, p, { type: 'convert', dmgPer: 25, maxShots: 60 }, angle, now),
    fresh: (party, p) => {
      p.blockAt = {};
      p.comboAt = { fresh: p.comboAt.fresh };
      p.dashFull = 0;
      p.hp = Math.min(p.maxHp, p.hp + 2);
    },
    loop: (party, p, now) => {
      if (p.loops.length < LOOPS) p.loops.push({ id: p.lastAtk, at: now + 500 });
      else p.loopMs = Math.max(500, p.loopMs * 0.8);
    },
    major: (party, p) => {
      p.ver += 9; // 성공 +1 까지 합쳐 10
    },
    final: (party, p, now) => {
      p.ver += 19;
      clearBullets(party);
      protect(party, p, now + 5000);
      party.wave = { x: p.x, y: p.y, r: 0, owner: p.id, dur: 3000 };
      rain(p, now, 40, 70, 100, 'met');
      NECRO.summon(party, p, 3, 15);
      bigBomb(p, now, 3300, 5000);
    },
  };

  function press(party, p, key, angle, now) {
    const block = BLOCKS.find((k) => k.key === key);
    if (!block || now - p.pressAt < GAP) return false;
    if (now - p.pressAt > FORGET) p.seq8 = '';
    p.pressAt = now;
    p.shootAngle = angle;
    if (now >= (p.blockAt[key] || 0)) {
      p.blockAt[key] = now + block.cd;
      if (block.type === 'swarm') swarm(party, p, block.count, block.dmg);
      else useSkill(party, p, block, angle, now);
    }
    p.seq8 = (p.seq8 + key).slice(-KEEP);
    const i = match(p.seq8);
    if (i < 0) return true;
    p.seq8 = '';
    const c = COMBOS[i];
    if (now < (p.comboAt[c.id] || 0) || (c.id === 'copy' && !p.lastCombo)) {
      party.events.push(['cbno', p.id, i]);
      return true;
    }
    p.comboAt[c.id] = now + c.cd;
    FX[c.id](party, p, now, angle);
    if (!['copy', 'fresh', 'final', 'loop', 'major'].includes(c.id)) p.lastCombo = c.id;
    if (ATTACK.includes(c.id)) p.lastAtk = c.id;
    p.ver++;
    party.events.push(['cb', p.id, Math.round(p.x), Math.round(p.y), i, 0, p.ver]);
    return true;
  }

  function update(party, now) {
    for (const p of party.players.values()) {
      if (p.state === 'alive' && party.boss && vulnerable(party))
        for (const l of p.loops.slice(0, party.pvp ? 1 : LOOPS)) {
          if (now < l.at) continue;
          l.at = now + p.loopMs;
          FX[l.id](party, p, now, p.shootAngle);
          p.ver++;
          party.events.push(['cb', p.id, Math.round(p.x), Math.round(p.y), COMBOS.findIndex((c) => c.id === l.id), 1, p.ver]);
        }
      if (!p.todo.length) continue;
      const due = p.todo.filter((q) => now >= q.at);
      if (!due.length) continue;
      p.todo = p.todo.filter((q) => now < q.at);
      if (party.boss && p.state === 'alive') for (const q of due) q.f(party, now);
    }
  }

  // 화면에 보낼 것: 쌓은 코드, 코드과 조합의 남은 쿨타임(ms)
  const view = (p, now) => [now - p.pressAt > FORGET ? '' : p.seq8, BLOCKS.map((k) => Math.max(0, (p.blockAt[k.key] || 0) - now)), COMBOS.map((c) => Math.max(0, (p.comboAt[c.id] || 0) - now)), p.ver, p.loops.length];
  return { reset, press, update, view };
};
