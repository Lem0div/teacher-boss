// 봇 밸런스 시뮬레이터. 실제 서버와 같은 game.js 로 봇이 직접 플레이한다.
//   node sim.js                                   솔로 요약 (직업별, 선생님 전체)
//   node sim.js --matrix 3 --level casual --n 60  3인 파티 조합
//   node sim.js --jobs honor,leader --teacher math --level mid --n 100
// 봇은 사람처럼 일부 탄만 보고, 위치를 조금 틀리게 인식하고, 가끔 실수한다.
const G = require('./game');
const M = require('./shared/movement');

const LEVELS = {
  //        see: 탄을 볼 확률, noise: 위치 오차(px), think: 몇 틱마다 판단, mistake: 판단 실수 확률
  casual: { see: 0.5, noise: 18, think: 5, mistake: 0.1, dashSkill: 0.45, aimNoise: 0.12, look: 0.5 },
  mid: { see: 0.8, noise: 8, think: 3, mistake: 0.035, dashSkill: 0.8, aimNoise: 0.06, look: 0.6 },
  pro: { see: 0.97, noise: 2, think: 1, mistake: 0.005, dashSkill: 1, aimNoise: 0.02, look: 0.7 },
};

const DIRS = [null];
for (let i = 0; i < 8; i++) DIRS.push({ x: Math.cos((i / 8) * Math.PI * 2), y: Math.sin((i / 8) * Math.PI * 2) });
const toInput = (d) =>
  d
    ? { up: d.y < -0.3, down: d.y > 0.3, left: d.x < -0.3, right: d.x > 0.3 }
    : { up: false, down: false, left: false, right: false };

const TICK_MS = 1000 / 30;
const DT = TICK_MS / 1000;
const MAX_MS = 300000; // 5분 안에 못 잡으면 패배 처리

// 방향 d로 움직였을 때 앞으로 look초 동안의 위험도
function danger(p, d, seen, look, frozen) {
  const sp = M.BASE_SPEED * p.job.move;
  let score = 0;
  for (let t = 0.1; t <= look + 1e-9; t += 0.1) {
    const px = Math.max(10, Math.min(G.C.W - 10, p.x + (d ? d.x * sp * t : 0)));
    const py = Math.max(10, Math.min(G.C.H - 10, p.y + (d ? d.y * sp * t : 0)));
    const w = 1.6 - t; // 가까운 미래일수록 중요
    for (const b of seen) {
      const bx = b.x + (frozen ? 0 : b.vx * t);
      const by = b.y + (frozen ? 0 : b.vy * t);
      const dd = Math.hypot(bx - px, by - py) - b.r - G.C.HIT_R;
      if (dd < 18) score += (18 - dd) * (18 - dd) * w * (b.dmg || 1);
    }
  }
  return score;
}

function prefer(p, d, boss) {
  const sp = M.BASE_SPEED * p.job.move * 0.4;
  const x = p.x + (d ? d.x * sp : 0);
  const y = p.y + (d ? d.y * sp : 0);
  let s = 0;
  s += Math.abs(y - (G.C.H - 150)) * 0.25; // 아래쪽에 머물기
  if (boss) s += Math.abs(x - boss.x) * 0.06; // 보스 밑에 있기
  if (x < 40 || x > G.C.W - 40) s += 60;
  if (y > G.C.H - 25) s += 60;
  return s;
}

function makeBot(level) {
  return { lv: LEVELS[level], dir: null, mistakeTicks: 0, tick: Math.floor(Math.random() * 5) };
}

function botAct(party, p, bot, now) {
  if (p.state !== 'alive') return;
  const lv = bot.lv;
  const b = party.boss;
  const frozen = now < party.freezeUntil;

  // 조준 + 기본 공격 (꾹 누르고 있음)
  const ang = Math.atan2(b.y - p.y, b.x - p.x) + (Math.random() - 0.5) * 2 * lv.aimNoise;
  G.shoot(party, p.id, ang);

  bot.tick++;
  if (bot.tick % lv.think !== 0) return;

  // 일부 탄만 보고, 위치는 조금 틀리게
  const seen = [];
  for (const bl of party.bullets) {
    if (Math.hypot(bl.x - p.x, bl.y - p.y) > 260) continue;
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

  let best = null;
  let bestScore = Infinity;
  let curDanger = 0;
  for (const d of DIRS) {
    const dg = danger(p, d, seen, lv.look, frozen);
    if (d === bot.dir) curDanger = dg;
    const sc = dg + prefer(p, d, b);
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
  G.setInput(party, p.id, toInput(bot.dir));

  // 곧 맞을 것 같으면 대시
  const nearDanger = danger(p, bot.dir, seen, 0.2, frozen);
  if (nearDanger > 250 && Math.random() < lv.dashSkill) {
    if (now >= p.dashCdAt && bot.dir) G.dash(party, p.id, now);
  }

  // 스킬
  const party3 = [...party.players.values()];
  const hurtAlly = party3.some((t) => t.state === 'alive' && t.hp < t.maxHp);
  const scared = nearDanger > 150 || curDanger > 600;
  for (const key of ['q', 'e']) {
    const spec = p.job[key];
    if (now < p[key === 'q' ? 'qAt' : 'eAt']) continue;
    let use = true;
    if (spec.type === 'heal') use = hurtAlly;
    else if (spec.type === 'guard' || spec.type === 'shield' || spec.type === 'barrier') use = scared;
    if (use) G.skill(party, p.id, key, ang, now);
  }
  // 궁극기: 직업마다 쓰기 좋은 타이밍에
  const u = p.job.ult;
  if (p.ult >= u.max) {
    let use = true;
    if (u.type === 'convert') use = party.bullets.length >= 25;
    else if (u.type === 'rally') use = party3.some((t) => t.state === 'respawning' || (t.state === 'alive' && t.hp <= t.maxHp - 3));
    else if (u.type === 'fortress') use = scared || party.bullets.length >= 40;
    if (use) G.skill(party, p.id, 'r', ang, now);
  }
}

function runGame(jobIds, teacherId, level) {
  let now = 1e9;
  const party = G.createParty('sim', teacherId, now);
  jobIds.forEach((j, i) => G.addPlayer(party, 'b' + i, 'bot' + i, j));
  G.start(party, now);
  const bots = jobIds.map(() => makeBot(level));
  const startAt = now;

  while (party.status === 'playing' && now - startAt < MAX_MS) {
    now += TICK_MS;
    let i = 0;
    for (const p of party.players.values()) botAct(party, p, bots[i++], now);
    G.update(party, now, DT);
    party.events = [];
  }

  const ps = [...party.players.values()];
  const livesLost = ps.reduce((s, p) => s + (G.C.MAX_LIVES - p.lives), 0);
  return {
    won: party.status === 'won',
    time: (now - startAt) / 1000,
    livesLost,
    score: party.score,
    rank: G.rankOf(G.rankValue(party)),
  };
}

function runMany(jobIds, teacherIds, level, n) {
  let wins = 0;
  let winTime = 0;
  let lives = 0;
  for (let i = 0; i < n; i++) {
    const t = teacherIds[i % teacherIds.length];
    const r = runGame(jobIds, t, level);
    if (r.won) {
      wins++;
      winTime += r.time;
    }
    lives += r.livesLost;
  }
  return {
    win: wins / n,
    time: wins ? winTime / wins : 0,
    lives: lives / n,
  };
}

// ---------- CLI ----------
function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

function combos(arr, k, from = 0, cur = [], out = []) {
  if (cur.length === k) {
    out.push(cur.slice());
    return out;
  }
  for (let i = from; i < arr.length; i++) {
    cur.push(arr[i]);
    combos(arr, k, i + 1, cur, out);
    cur.pop();
  }
  return out;
}

const name = (id) => G.jobOf(id).name;
const pct = (v) => `${Math.round(v * 100)}%`.padStart(4);
const row = (label, r) =>
  `${label.padEnd(28)} 승률 ${pct(r.win)}   클리어 ${r.time ? r.time.toFixed(0).padStart(3) + '초' : '  -  '}   잃은 목숨 ${r.lives.toFixed(1)}`;

if (require.main === module) {
  const level = arg('level', 'casual');
  if (!LEVELS[level]) {
    console.error('level 은 casual / mid / pro');
    process.exit(1);
  }
  const n = Number(arg('n', 100));
  const teacherArg = arg('teacher', '');
  const teacherIds = teacherArg ? teacherArg.split(',') : G.TEACHERS.map((t) => t.id);
  for (const t of teacherIds) {
    if (!G.teacherOf(t)) {
      console.error('없는 선생님: ' + t);
      process.exit(1);
    }
  }
  const allJobs = G.JOBS.map((j) => j.id);
  const jobsArg = arg('jobs', '');
  const matrix = Number(arg('matrix', 0));

  console.log(`[${level}] 선생님: ${teacherIds.join(', ')} / ${n}판씩`);

  if (jobsArg) {
    const ids = jobsArg.split(',');
    console.log(row(ids.map(name).join(' + '), runMany(ids, teacherIds, level, n)));
  } else if (matrix > 1) {
    for (const c of combos(allJobs, matrix)) console.log(row(c.map(name).join(' + '), runMany(c, teacherIds, level, n)));
  } else {
    for (const j of allJobs) console.log(row(name(j), runMany([j], teacherIds, level, n)));
  }
}

module.exports = { runGame, runMany, LEVELS };
