// 봇 밸런스 시뮬레이터. 실제 서버와 같은 game.js 로 봇이 직접 플레이한다.
//   node sim.js                                        난이도별 요약 (인원별, 직업은 랜덤)
//   node sim.js --diff mid --size 3 --level mid --n 60 중간고사 3인 파티
//   node sim.js --diff quiz --size 1                   쪽지시험 솔로, 직업별로
//   node sim.js --jobs honor,leader --teacher math --diff final --level pro
// 봇은 사람처럼 일부 탄만 보고, 위치를 조금 틀리게 인식하고, 가끔 실수한다.
// 협동 기믹(모여!/흩어져!/봉인 발판/부활)도 실력에 따라 확률적으로 수행한다.
const { COMBOS } = require('./shared/builder');
const G = require('./game');
const M = require('./shared/movement');

const LEVELS = {
  //        see: 탄을 볼 확률, noise: 위치 오차(px), think: 몇 틱마다 판단, mistake: 판단 실수 확률, coop: 기믹 이해도
  // newbie = 게임을 잘 안 하는 사람. 반응이 느리고(0.4초) 조준도 자주 빗나감. 쪽지시험은 이 봇도 절반 넘게 이겨야 함. 중간·기말은 casual 기준
  newbie: { see: 0.22, noise: 40, think: 12, mistake: 0.4, dashSkill: 0.06, aimNoise: 0.32, look: 0.35, coop: 0.4 },
  casual: { see: 0.5, noise: 18, think: 5, mistake: 0.1, dashSkill: 0.45, aimNoise: 0.12, look: 0.6, coop: 0.7 },
  mid: { see: 0.8, noise: 8, think: 3, mistake: 0.035, dashSkill: 0.8, aimNoise: 0.06, look: 0.7, coop: 0.9 },
  pro: { see: 0.97, noise: 2, think: 1, mistake: 0.005, dashSkill: 1, aimNoise: 0.02, look: 0.8, coop: 1 },
};

const C = G.C;
const DIRS = [null];
for (let i = 0; i < 8; i++) DIRS.push({ x: Math.cos((i / 8) * Math.PI * 2), y: Math.sin((i / 8) * Math.PI * 2) });
const toInput = (d) =>
  d
    ? { up: d.y < -0.3, down: d.y > 0.3, left: d.x < -0.3, right: d.x > 0.3 }
    : { up: false, down: false, left: false, right: false };

const TICK_MS = 1000 / 30;
const DT = TICK_MS / 1000;
const MAX_MS = 360000; // 6분 안에 못 잡으면 패배 처리
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const posAt = (p, d, t) => {
  const sp = M.BASE_SPEED * p.job.move * (p.hasteOn ? p.haste : 1);
  return {
    x: clamp(p.x + (d ? d.x * sp * t : 0), 10, C.W - 10),
    y: clamp(p.y + (d ? d.y * sp * t : 0), 10, C.H - 10),
  };
};

// 방향 d로 움직였을 때 앞으로 look초 동안 탄에 맞을 위험도
function bulletDanger(p, d, seen, look, frozen) {
  let score = 0;
  for (let t = 0.1; t <= look + 1e-9; t += 0.1) {
    const { x: px, y: py } = posAt(p, d, t);
    const w = 1.6 - t; // 가까운 미래일수록 중요
    for (const b of seen) {
      const bx = b.x + (frozen ? 0 : b.vx * t);
      const by = b.y + (frozen ? 0 : b.vy * t);
      const dd = Math.hypot(bx - px, by - py) - b.r - C.HIT_R;
      if (dd < 18) score += (18 - dd) * (18 - dd) * w * (b.dmg || 1);
    }
  }
  return score;
}

// 광역기 위험도: 터지는 순간 그 안에 있을지
function hazardDanger(party, p, d, look, frozen) {
  const bt = party.bt;
  const b = party.boss;
  let score = 0;
  const end = posAt(p, d, look);
  for (const h of party.hazards) {
    const rem = frozen ? h.t1 - bt + 99 : h.t1 - bt;
    switch (h.k) {
      case 'circle':
      case 'land': {
        const tt = clamp(rem, 0.05, look);
        const q = posAt(p, d, tt);
        const inside = Math.hypot(q.x - h.x, q.y - h.y) < h.r + C.HIT_R + 8;
        if (inside) score += rem <= look + 0.15 ? 2500 * h.dmg : 250;
        break;
      }
      case 'line':
      case 'dash': {
        const t2 = h.k === 'dash' ? h.t1 + 0.9 : h.t2;
        for (let t = 0.1; t <= look + 1e-9; t += 0.1) {
          if (bt + t < h.t1 - 0.15 || bt + t > t2) continue;
          const q = posAt(p, d, t);
          if (G.segDist(q.x, q.y, h.x, h.y, h.x2, h.y2) < h.w / 2 + C.HIT_R + 8) score += 900;
        }
        if (rem > look && G.segDist(end.x, end.y, h.x, h.y, h.x2, h.y2) < h.w / 2 + C.HIT_R + 8) score += 200;
        break;
      }
      case 'ring':
        for (let t = 0.1; t <= look + 1e-9; t += 0.1) {
          const r = (bt + t - h.t1) * h.speed;
          if (r <= 0) continue;
          const q = posAt(p, d, t);
          if (Math.abs(Math.hypot(q.x - h.x, q.y - h.y) - r) < h.thick / 2 + C.HIT_R + 6 && !G.inGap(h, q.x, q.y)) score += 900;
        }
        break;
      case 'sweep':
        for (let t = 0.1; t <= look + 1e-9; t += 0.1) {
          if (bt + t < h.t1 - 0.1 || bt + t > h.t2) continue;
          const base = h.a0 + h.rot * Math.max(0, bt + t - h.t1);
          const q = posAt(p, d, t);
          for (let k = 0; k < h.arms; k++) {
            const ang = base + (k / h.arms) * Math.PI * 2;
            if (G.segDist(q.x, q.y, h.x, h.y, h.x + Math.cos(ang) * h.len, h.y + Math.sin(ang) * h.len) < h.w / 2 + C.HIT_R + 8) score += 900;
          }
        }
        break;
      case 'pool': {
        const q = posAt(p, d, Math.min(look, 0.3));
        if (Math.hypot(q.x - h.x, q.y - h.y) < h.r + 6 && bt + 0.3 >= h.t1) score += 1500;
        else if (Math.hypot(end.x - h.x, end.y - h.y) < h.r + 6) score += 300;
        break;
      }
      case 'tiles': {
        if (rem > h.tot) break; // 아직 화면에 안 보임
        const q = posAt(p, d, clamp(rem, 0.05, look));
        if (!G.tileSafe(h, q.x, q.y)) score += rem <= look + 0.2 ? 3000 : 120;
        break;
      }
      case 'graph':
        for (let t = 0.1; t <= look + 0.3; t += 0.1) {
          if (bt + t < h.t1 - 0.2 || bt + t > h.t2) continue;
          const q = posAt(p, d, Math.min(t, look));
          if (G.graphDist(h, bt + t, q.x, q.y) < h.w / 2 + C.HIT_R + 10) score += 900;
        }
        break;
      case 'wave':
        for (let t = 0.1; t <= look + 1e-9; t += 0.1) {
          if (bt + t < h.t1) continue;
          const q = posAt(p, d, t);
          if (Math.abs(q.x - G.waveX(h, bt + t)) < h.w / 2 + 14 && Math.abs(q.y - h.y) > h.gap / 2 - 6) score += 900;
        }
        break;
    }
  }
  // 보스 몸
  if (b && b.air <= 0) {
    for (let t = 0.1; t <= look + 1e-9; t += 0.2) {
      const q = posAt(p, d, t);
      const bx = b.x + b.vx * t;
      const by = b.y + b.vy * t;
      const dd = Math.hypot(q.x - bx, q.y - by) - C.BOSS_R - C.HIT_R;
      if (dd < 25) score += (25 - dd) * 30;
    }
  }
  return score;
}

// 지금 어디로 가고 싶은지 (협동 기믹)
function goalOf(party, p, bot) {
  const proof = party.boss && party.boss.proof;
  if (proof) return { x: proof.x, y: proof.y, w: 1.2, tight: 10 };
  const lv = bot.lv;
  const alive = G.alivePlayers(party);
  if (Math.random() > lv.coop) return null; // 이번 판단에서는 기믹을 깜빡함

  // 특별 능력: 글자 밟기 / 땅 칠하기
  const show = party.show;
  if (show && party.bt >= show.t0) {
    if (show.k === 'collect') {
      const q = show.items.find((o) => !o.hit && o.ch === show.word[show.got]);
      // 틀린 글자는 돌아서 간다
      if (q) return { x: q.x, y: q.y, w: 3, tight: 5, avoid: show.items.filter((o) => !o.hit && o !== q) };
    }
    if (show.k === 'land') {
      const q = G.SHOW.nearestCell(show, 0, p.x, p.y);
      if (q) return { x: q.x, y: q.y, w: 3, tight: 5 };
    }
  }

  // 봉인 발판: 파티 순서대로 왼쪽 발판부터 하나씩 (미리 정해둔 약속)
  if (party.seal) {
    const pads = party.seal.pads.slice().sort((a, b) => a.x - b.x);
    const order = alive.slice().sort((a, b) => (a.id < b.id ? -1 : 1));
    const k = order.indexOf(p);
    if (k >= 0) {
      const pd = pads[k % pads.length];
      return { x: pd.x, y: pd.y, w: 4, tight: C.PAD_R * 0.45 };
    }
  }

  // 모여!
  const shares = party.hazards.filter((h) => h.k === 'share');
  if (shares.length) {
    const mine = shares.find((h) => h.target === p.id);
    if (mine) {
      // 대상이면 동료 쪽으로
      const others = alive.filter((t) => t !== p);
      if (others.length) {
        const cx = others.reduce((s, t) => s + t.x, 0) / others.length;
        const cy = others.reduce((s, t) => s + t.y, 0) / others.length;
        return { x: cx, y: cy, w: 1, tight: 30 };
      }
      return null;
    }
    let best = shares[0];
    for (const h of shares) if (Math.hypot(h.x - p.x, h.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y)) best = h;
    return { x: best.x, y: best.y, w: 3, tight: best.r * 0.5 };
  }

  // 전용 패턴: 안전한 칸 / 파도 사이의 섬
  const tiles = party.hazards.find((h) => h.k === 'tiles' && h.t1 - party.bt <= h.tot);
  if (tiles) {
    // 정답이 드러나기 전에는 못 움직임
    if (1 - (tiles.t1 - party.bt) / tiles.tot < tiles.reveal) return null;
    const s = G.nearestSafe(tiles, p.x, p.y);
    return { x: s.x, y: s.y, w: 3, tight: 6 };
  }
  // 벽 뒤에 숨기 / 벽을 사이에 두고 돌진 유인
  const gaze = party.hazards.find((h) => h.k === 'gaze') || (party.walls.length && party.boss.act ? party.boss : null);
  if (gaze && party.walls.length) {
    let best = null;
    for (const q of party.walls) {
      const a = Math.atan2(q.y - gaze.y, q.x - gaze.x);
      const x = clamp(q.x + Math.cos(a) * 95, 14, C.W - 14);
      const y = clamp(q.y + Math.sin(a) * 78, 14, C.H - 14);
      const d = Math.hypot(x - p.x, y - p.y);
      if (!best || d < best.d) best = { x, y, d, w: 3, tight: 10 };
    }
    return best;
  }
  const wave = party.hazards.find((h) => h.k === 'wave' && h.t1 - party.bt <= h.tot && (G.waveX(h, party.bt) - p.x) * h.dir < h.w);
  if (wave) return { x: p.x, y: wave.y, w: 3, tight: wave.gap * 0.2 };

  // 흩어져!: 동료에게서 멀어지기
  if (party.hazards.some((h) => h.k === 'spread')) return { spread: true };

  // 쓰러진 동료 살리기 (가장 가까운 사람만)
  for (const t of party.players.values()) {
    if (t.state !== 'down') continue;
    const nearest = alive.slice().sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
    if (nearest === p) return { x: t.x, y: t.y, w: 2, tight: C.REVIVE_R * 0.5 };
  }
  // 다쳤으면 회복 물약 먹으러 가기
  if (p.hp <= p.maxHp - 3) {
    const q = party.potions.slice().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (q && Math.hypot(q.x - p.x, q.y - p.y) < 400 + 650 * bot.lv.coop) return { x: q.x, y: q.y, w: 1.5, tight: 12 };
  }
  return null;
}

function prefer(party, p, d, goal) {
  const b = party.boss;
  const q = posAt(p, d, 0.4);
  let s = 0;
  if (goal && goal.spread) {
    let near = 200;
    for (const t of G.alivePlayers(party)) if (t !== p) near = Math.min(near, Math.hypot(t.x - q.x, t.y - q.y));
    s += (200 - near) * 4;
  } else if (goal) {
    const dd = Math.hypot(goal.x - q.x, goal.y - q.y);
    s += Math.max(0, dd - goal.tight) * goal.w;
    for (const o of goal.avoid || []) if (G.segDist(o.x, o.y, p.x, p.y, q.x, q.y) < 48) s += 200;
    return s;
  }
  s += Math.abs(q.y - (C.H - 210)) * 0.14; // 아래쪽에 머물기
  if (b) {
    const db = Math.hypot(q.x - b.x, q.y - b.y);
    s += db < 260 ? (260 - db) * 1.2 : 0; // 보스와 거리 두기
    s += db > 480 ? (db - 480) * 0.5 : 0; // 넓은 맵에서 너무 멀면 다가감
    const num = party.minions.find((m) => m.kind === 3);
    if (num && p.job.basic.range) return s + Math.abs(q.y - 800) + Math.abs(q.x - C.W / 2) * 0.3;
    const far = p.job.basic.range ? db - p.job.basic.range - C.BOSS_R + 20 : 0; // 중거리 직업은 사거리 안으로
    if (far > 0) s += far * 1.5;
    s += Math.abs(q.x - b.x) * 0.04;
  }
  if (q.x < 40 || q.x > C.W - 40) s += 60;
  if (q.y > C.H - 25) s += 60;
  return s;
}

function makeBot(level) {
  return { level, lv: LEVELS[level], dir: null, mistakeTicks: 0, tick: Math.floor(Math.random() * 5) };
}

function botAct(party, p, bot, now) {
  if (p.state !== 'alive') return;
  const lv = bot.lv;
  const b = party.boss;
  const frozen = now < party.freezeUntil;
  p.hasteOn = now < p.hasteUntil;

  const show = party.show && party.bt >= party.show.t0 ? party.show : null;
  if (show && show.k === 'type') {
    // 사람 타자 속도 흉내 (초당 글자 수)
    const cps = { newbie: 0.9, casual: 2, mid: 3.5, pro: 6 }[bot.level];
    if (Math.random() < cps * DT) G.typeKey(party, p.id, Math.random() < 0.1 ? '?' : show.text[show.pos.get(p.id) || 0] || '?');
    return;
  }
  if (show && show.k === 'gravity') {
    bot.seenObs = bot.seenObs || new Map();
    let up = false;
    for (const o of show.obs) {
      const key = show.t0 + ':' + o.id;
      if (!bot.seenObs.has(key)) bot.seenObs.set(key, Math.random() < 0.3 + lv.coop * 0.65);
      const eta = (p.x - o.x) / o.vx;
      if (!o.high && eta > 0 && eta < 0.32 && bot.seenObs.get(key)) up = true;
    }
    G.setInput(party, p.id, { up, down: false, left: false, right: false });
    return;
  }

  // 조준 + 기본 공격 (꾹 누르고 있음)
  const ang = Math.atan2(b.y - p.y, b.x - p.x) + (Math.random() - 0.5) * 2 * lv.aimNoise;
  if (!party.minions.some((m) => m.kind >= 2)) G.shoot(party, p.id, ang);

  bot.tick++;
  if (bot.tick % (show ? Math.min(4, lv.think) : lv.think) !== 0) return; // 특별 능력 중에는 탄이 없어서 덜 헤맴

  // 일부 탄만 보고, 위치는 조금 틀리게
  const seen = [];
  for (const bl of party.bullets) {
    if (Math.hypot(bl.x - p.x, bl.y - p.y) > 330) continue;
    if (Math.random() > lv.see) continue;
    seen.push({
      x: bl.x + (Math.random() - 0.5) * 2 * lv.noise,
      y: bl.y + (Math.random() - 0.5) * 2 * lv.noise,
      vx: bl.vx,
      vy: bl.vy,
      r: bl.r,
      dmg: bl.dmg,
    });
  }

  for (const q of party.gifts) if (Math.hypot(q.x - p.x, q.y - p.y) < 330 && Math.random() < lv.see) seen.push({ x: q.x, y: q.y, vx: q.vx, vy: q.vy, r: q.r, dmg: 0.5 });
  for (const m of party.minions) {
    if (Math.hypot(m.x - p.x, m.y - p.y) > 330 || Math.random() > lv.see) continue;
    seen.push({ x: m.x, y: m.y, vx: m.vx, vy: m.vy, r: m.r, dmg: m.dmg });
  }
  // 가까이 붙은 부하부터 처리
  let near = null;
  const bomb = party.minions.find((m) => m.kind === 2);
  const nums = party.minions.filter((m) => m.kind === 3);
  if (nums.length) {
    // 가끔 계산을 틀림
    if (bot.q !== show?.q) {
      bot.q = show?.q;
      bot.pickNum = Math.random() < 0.6 + lv.coop * 0.38 ? null : nums[Math.floor(Math.random() * nums.length)].look;
    }
    near = nums.find((m) => m.look === (bot.pickNum || show?.a)) || nums[0];
  } else if (bomb) near = bomb;
  else for (const m of party.minions) if (Math.hypot(m.x - p.x, m.y - p.y) < 170 && (!near || Math.hypot(m.x - p.x, m.y - p.y) < Math.hypot(near.x - p.x, near.y - p.y))) near = m;
  if (near) G.shoot(party, p.id, Math.atan2(near.y - p.y, near.x - p.x) + (Math.random() - 0.5) * 2 * lv.aimNoise);

  const goal = goalOf(party, p, bot);
  let best = null;
  let bestScore = Infinity;
  let curDanger = 0;
  for (const d of DIRS) {
    const dg = bulletDanger(p, d, seen, lv.look, frozen) + hazardDanger(party, p, d, lv.look, frozen);
    if (d === bot.dir) curDanger = dg;
    const sc = dg + prefer(party, p, d, goal);
    if (sc < bestScore) {
      bestScore = sc;
      best = d;
    }
  }

  if (bot.mistakeTicks > 0) {
    bot.mistakeTicks -= lv.think;
  } else if (Math.random() < lv.mistake) {
    bot.dir = DIRS[Math.floor(Math.random() * DIRS.length)];
    bot.mistakeTicks = 12;
  } else {
    bot.dir = best;
  }
  // 무궁화 꽃이 피었습니다: 가끔 멈추는 걸 까먹음
  const mug = party.hazards.find((h) => h.k === 'mugung' && party.bt > h.t1 - 0.1 && party.bt < h.t2);
  if (mug) {
    if (bot.mug !== mug.id) {
      bot.mug = mug.id;
      bot.mugOk = Math.random() < 0.45 + lv.coop * 0.55;
    }
    if (bot.mugOk) bot.dir = null;
  }
  G.setInput(party, p.id, toInput(bot.dir));

  // 곧 맞을 것 같으면 대시
  const nearDanger = bulletDanger(p, bot.dir, seen, 0.2, frozen) + hazardDanger(party, p, bot.dir, 0.25, frozen) * 0.5;
  if (nearDanger > 250 && Math.random() < lv.dashSkill) {
    if (p.dashFull - now <= 4000 && now >= (bot.dashAt || 0) && bot.dir && !mug && G.dash(party, p.id, now)) bot.dashAt = now + 500;
  }

  // 스킬
  const all = [...party.players.values()];
  const hurtAlly = all.some((t) => t.state === 'alive' && t.hp < t.maxHp);
  const scared = nearDanger > 150 || curDanger > 600;
  if (p.job.build) {
    // 빌더: 쿨타임이 찬 조합을 골라 사람처럼 한 글자씩(0.17초마다) 누른다
    if (!bot.keys && now >= (bot.keyAt || 0)) {
      const ok = COMBOS.filter((c) => now >= (p.comboAt[c.id] || 0));
      bot.keys = ok.length ? ok[Math.floor(Math.random() * ok.length)].seq : 'v';
    }
    if (bot.keys && now >= (bot.keyAt || 0) && G.skill(party, p.id, bot.keys[0], ang, now)) {
      bot.keys = bot.keys.slice(1);
      bot.keyAt = now + (bot.keys ? 170 : 300);
    }
    return;
  }
  for (const key of ['q', 'e']) {
    const spec = p.job[key];
    if (now < p[key === 'q' ? 'qAt' : 'eAt']) continue;
    let use = true;
    if (spec.type === 'roll') use = true;
    else if (spec.type === 'heal') use = hurtAlly;
    else if (spec.type === 'guard' || spec.type === 'shield' || spec.type === 'haste' || spec.type === 'barrier') use = scared;
    if (use) G.skill(party, p.id, key, ang, now);
  }
  // 궁극기: 직업마다 쓰기 좋은 타이밍에
  const u = p.job.ult;
  if (p.ult >= u.max) {
    let use = true;
    if (u.type === 'convert') use = party.bullets.length >= 25;
    else if (u.type === 'corpse') use = !b.shield && p.pets >= 30;
    else if (u.type === 'whirl') use = !b.shield;
    else if (u.type === 'rally')
      use = all.some((t) => t.state === 'respawning' || t.state === 'down' || (t.state === 'alive' && t.hp <= t.maxHp - 3));
    else if (u.type === 'fortress') use = scared || party.bullets.length >= 40 || party.hazards.length >= 3;
    else if (u.type === 'timeStop') use = !!party.seal || party.bullets.length >= 30 || party.hazards.length >= 3;
    if (use) G.skill(party, p.id, 'r', ang, now);
  }
}

function runGame(jobIds, teacherId, diffId, level) {
  let now = 1e9;
  const party = G.createParty('sim', teacherId, diffId, now);
  jobIds.forEach((j, i) => G.addPlayer(party, 'b' + i, G.jobOf(j).hidden || 'bot' + i, j, process.env.PERK || ['dmg', 'move', 'dash', 'hp'][Math.floor(Math.random() * 4)]));
  const res = G.start(party, now);
  if (res.error) return { error: res.error };
  const bots = jobIds.map(() => makeBot(level));
  const startAt = now;
  let revives = 0;

  while (party.status === 'playing' && now - startAt < MAX_MS) {
    now += TICK_MS;
    let i = 0;
    for (const p of party.players.values()) botAct(party, p, bots[i++], now);
    G.update(party, now, DT);
    for (const e of party.events) if (e[0] === 'rv') revives++;
    party.events = [];
  }

  const ps = [...party.players.values()];
  const livesLost = ps.reduce((s, p) => s + (C.MAX_LIVES - p.lives), 0) / ps.length;
  return {
    won: party.status === 'won',
    time: (now - startAt) / 1000,
    livesLost,
    revives,
    phase: party.boss.phase,
    progress: G.progress(party),
    rank: G.rankOf(G.rankValue(party)),
  };
}

function runMany(jobPick, teacherIds, diffId, level, n) {
  let wins = 0;
  let winTime = 0;
  let lives = 0;
  let revives = 0;
  let progress = 0;
  const ranks = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  for (let i = 0; i < n; i++) {
    const t = teacherIds[i % teacherIds.length];
    const r = runGame(jobPick(i), t, diffId, level);
    if (r.error) return { error: r.error };
    if (r.won) {
      wins++;
      winTime += r.time;
    }
    lives += r.livesLost;
    revives += r.revives;
    progress += r.progress;
    ranks[r.rank] = (ranks[r.rank] || 0) + 1;
  }
  return { ranks, win: wins / n, time: wins ? winTime / wins : 0, lives: lives / n, revives: revives / n, progress: progress / n };
}

// ---------- CLI ----------
function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const allJobs = G.JOBS.filter((j) => !j.hidden).map((j) => j.id);
const randomJobs = (k) => () => Array.from({ length: k }, () => allJobs[Math.floor(Math.random() * allJobs.length)]);
const name = (id) => G.jobOf(id).name;
const pct = (v) => `${Math.round(v * 100)}%`.padStart(4);
const row = (label, r) =>
  r.error
    ? `${label.padEnd(26)} ${r.error}`
    : `${label.padEnd(26)} 승률 ${pct(r.win)}  클리어 ${r.time ? r.time.toFixed(0).padStart(3) + '초' : '  -  '}  평균 진행 ${pct(r.progress)}  1인당 잃은 목숨 ${r.lives.toFixed(1)}  부활 ${r.revives.toFixed(1)}  등급 ${Object.entries(r.ranks).filter(([, v]) => v).map(([k, v]) => k + v).join(' ')}`;

if (require.main === module) {
  const level = arg('level', 'casual');
  if (!LEVELS[level]) {
    console.error('level 은 casual / mid / pro');
    process.exit(1);
  }
  const n = Number(arg('n', 40));
  const teacherArg = arg('teacher', '');
  const teacherIds = teacherArg ? teacherArg.split(',') : G.TEACHERS.filter((t) => !t.hidden && !t.dummy && !t.survive).map((t) => t.id);
  for (const t of teacherIds) {
    if (!G.teacherOf(t)) {
      console.error('없는 선생님: ' + t);
      process.exit(1);
    }
  }
  const diffArg = arg('diff', '');
  const size = Number(arg('size', 0));
  const jobsArg = arg('jobs', '');

  if (jobsArg) {
    const ids = jobsArg.split(',');
    const d = diffArg || 'quiz';
    console.log(`[${level}] ${G.diffOf(d).name} / ${n}판`);
    console.log(row(ids.map(name).join(' + '), runMany(() => ids, teacherIds, d, level, n)));
  } else if (diffArg && size === 1) {
    console.log(`[${level}] ${G.diffOf(diffArg).name} 솔로 / ${n}판씩`);
    for (const j of allJobs) console.log(row(name(j), runMany(() => [j], teacherIds, diffArg, level, n)));
  } else if (diffArg) {
    const k = size || 3;
    console.log(`[${level}] ${G.diffOf(diffArg).name} ${k}인 (직업 랜덤) / ${n}판`);
    console.log(row(`${k}인 파티`, runMany(randomJobs(k), teacherIds, diffArg, level, n)));
  } else {
    console.log(`[${level}] 난이도별 요약 (직업 랜덤) / ${n}판씩`);
    const plan = { quiz: [1, 3], mid: [1, 2, 4], final: [1, 3, 6] };
    for (const d of G.DIFFS)
      for (const k of plan[d.id] || [3]) console.log(row(`${d.name} ${k}인`, runMany(randomJobs(k), teacherIds, d.id, level, n)));
  }
}

module.exports = { makeBot, botAct, runGame, runMany, LEVELS };
