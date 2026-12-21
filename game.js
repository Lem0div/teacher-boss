// 게임 로직 전부. server.js(실제 게임)와 sim.js(봇 시뮬레이터)가 같이 사용한다.
// 시간은 Date.now()를 직접 쓰지 않고 항상 now(ms) 인자로 받는다.
const M = require('./shared/movement');
const JOBS = require('./jobs');
const TEACHERS = require('./teachers');

const C = {
  W: M.W,
  H: M.H,
  PLAYER_R: M.PLAYER_R,
  HIT_R: 6, // 피격 판정은 몸통(10px)보다 작게
  MAX_LIVES: 3,
  RESPAWN_MS: 3000,
  HIT_INV_MS: 700,
  RESPAWN_INV_MS: 2000,
  MAX_PLAYERS: 3,

  // R 시간정지
  ULT_MAX: 200,
  ULT_GAIN: 0.25, // 보스에게 준 데미지 x 0.25 만큼 충전
  TIME_STOP_MS: 3000,
  WAVE_SPEED: 750,
  WAVE_MAX: 1100,
  ULT_INV_MS: 600,

  // 보스
  BOSS_R: 40,
  BOSS_HP_UNIT: 10,
  BOSS_HP_PER_EXTRA: 0.9, // 인원 1명 늘 때마다 체력 +90%
  BOSS_RATE_PER_EXTRA: 0.3, // 인원 1명 늘 때마다 탄 발사 빈도 +30%

  EMPTY_PARTY_MS: 60000, // 아무도 안 들어온 파티는 60초 뒤 삭제
};

const COLORS = ['#4fc3f7', '#81c784', '#ffb74d', '#ba68c8', '#f06292', '#fff176'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const jobOf = (id) => JOBS.find((j) => j.id === id) || JOBS[0];
const teacherOf = (id) => TEACHERS.find((t) => t.id === id);

const publicTeacher = ({ id, name, subject, color, hp, desc }) => ({ id, name, subject, color, hp, desc });
const publicJob = (j) => ({
  id: j.id,
  name: j.name,
  color: j.color,
  hp: j.hp,
  move: j.move,
  desc: j.desc,
  basic: { name: j.basic.name, cd: j.basic.cd },
  q: { name: j.q.name, cd: j.q.cd, type: j.q.type },
  e: { name: j.e.name, cd: j.e.cd, type: j.e.type },
  ult: { name: j.ult.name },
});

const clientConfig = () => ({
  W: C.W,
  H: C.H,
  PLAYER_R: C.PLAYER_R,
  HIT_R: C.HIT_R,
  MAX_LIVES: C.MAX_LIVES,
  MAX_PLAYERS: C.MAX_PLAYERS,
  ULT_MAX: C.ULT_MAX,
  TIME_STOP_MS: C.TIME_STOP_MS,
  DASH_CD: M.DASH_CD,
  BOSS_R: C.BOSS_R,
});

const bossMaxHp = (teacher, n) =>
  Math.round(teacher.hp * C.BOSS_HP_UNIT * (1 + C.BOSS_HP_PER_EXTRA * (Math.max(1, n) - 1)));
const fireRate = (n) => 1 + C.BOSS_RATE_PER_EXTRA * (Math.max(1, n) - 1);

// ---------- 파티 전체 남은 체력 비율 (목숨 포함) ----------
function healthRatio(party) {
  const ps = [...party.players.values()];
  if (!ps.length) return 0;
  let pool = 0;
  let total = 0;
  for (const p of ps) {
    total += C.MAX_LIVES * p.maxHp;
    if (p.state === 'out') continue;
    const hp = p.state === 'respawning' ? p.maxHp : p.hp;
    pool += (p.lives - 1) * p.maxHp + hp;
  }
  return Math.max(0, pool / total);
}

// 등급 점수: 보스를 깎은 진행도 x 파티 남은 체력. 전투 시작 E → 보스를 깎을수록 A 쪽으로 올라가고,
// 맞을수록 올라갈 수 있는 최대 등급이 낮아진다. 승리 시(진행도 1)에는 남은 체력 비율과 같다.
function rankValue(party) {
  const b = party.boss;
  if (!b) return 0;
  const progress = party.status === 'won' ? 1 : clamp(1 - b.hp / b.maxHp, 0, 1);
  return progress * healthRatio(party);
}

const rankOf = (r) => (r >= 0.8 ? 'A' : r >= 0.6 ? 'B' : r >= 0.4 ? 'C' : r >= 0.2 ? 'D' : 'E');

const emptyInput = () => ({ up: false, down: false, left: false, right: false });
const sanitizeInput = (i) => ({
  up: !!(i && i.up),
  down: !!(i && i.down),
  left: !!(i && i.left),
  right: !!(i && i.right),
});
const initialSpawn = (i) => ({ x: clamp(C.W / 2 + (i - 1) * 80, 40, C.W - 40), y: C.H - 60 });
const respawnPoint = () => ({ x: C.W / 2 + (Math.random() - 0.5) * 60, y: C.H - 60 });

// ---------- 파티 ----------
function createParty(id, teacherId, now) {
  const teacher = teacherOf(teacherId);
  if (!teacher) return null;
  const party = {
    id,
    teacher,
    status: 'waiting',
    hostId: null,
    players: new Map(),
    createdAt: now,
  };
  resetToWaiting(party);
  return party;
}

function resetPlayer(p, i) {
  const s = initialSpawn(i);
  p.x = s.x;
  p.y = s.y;
  p.moveT = 0;
  p.dashLeft = 0;
  p.dashDx = 0;
  p.dashDy = 0;
  p.maxHp = p.job.hp;
  p.hp = p.maxHp;
  p.lives = C.MAX_LIVES;
  p.state = 'alive';
  p.respawnAt = 0;
  p.invUntil = 0; // 피격/부활/스킬 무적 (깜빡임)
  p.dinvUntil = 0; // 대시 무적 (깜빡임 없음)
  p.shooting = false;
  p.shootAngle = -Math.PI / 2;
  p.lastShot = 0;
  p.qAt = 0;
  p.eAt = 0;
  p.dashCdAt = 0;
  p.rapidUntil = 0;
  p.ult = 0;
  p.dealt = 0;
}

function resetToWaiting(party) {
  party.status = 'waiting';
  party.boss = null;
  party.bullets = [];
  party.shots = [];
  party.wave = null;
  party.freezeUntil = 0;
  party.afterFreezeInv = 0;
  party.score = 0;
  party.bonus = 0;
  party.events = [];
  party.startedAt = 0;
  party.endedAt = 0;
  let i = 0;
  for (const p of party.players.values()) resetPlayer(p, i++);
}

function addPlayer(party, id, name, jobId) {
  if (!party.players.has(id)) {
    if (party.status !== 'waiting') return { error: '이미 시작된 파티야' };
    if (party.players.size >= C.MAX_PLAYERS) return { error: `파티가 꽉 찼어 (최대 ${C.MAX_PLAYERS}명)` };
  }
  const used = new Set([...party.players.values()].filter((p) => p.id !== id).map((p) => p.color));
  const job = jobOf(jobId);
  const color = used.has(job.color) ? COLORS.find((c) => !used.has(c)) || job.color : job.color;
  const player = {
    id,
    name: String(name || '익명').slice(0, 12),
    color,
    job,
    input: emptyInput(),
  };
  resetPlayer(player, party.players.has(id) ? [...party.players.keys()].indexOf(id) : party.players.size);
  party.players.set(id, player);
  party.hadPlayers = true;
  if (!party.hostId) party.hostId = id;
  return { player };
}

function removePlayer(party, id) {
  party.players.delete(id);
  if (party.hostId === id) {
    party.hostId = party.players.size ? party.players.keys().next().value : null;
  }
}

// 아무도 없는 파티: 한 번이라도 누가 들어왔다 다 나갔으면 바로, 아무도 안 들어왔으면 60초 뒤 삭제
function shouldDelete(party, now) {
  if (party.players.size > 0) return false;
  if (party.hadPlayers) return true;
  return now - party.createdAt > C.EMPTY_PARTY_MS;
}

function start(party, now) {
  resetToWaiting(party);
  const maxHp = bossMaxHp(party.teacher, party.players.size);
  party.status = 'playing';
  party.startedAt = now;
  party.boss = { x: C.W / 2, y: 90, hp: maxHp, maxHp, t: 0, cd: 2, idx: 0, spiral: null };
}

function restart(party) {
  if (party.status === 'won' || party.status === 'lost') resetToWaiting(party);
}

// ---------- 입력 ----------
const getP = (party, id) => party && party.players.get(id);
const canAct = (party, p) => !!party && !!p && party.status === 'playing' && p.state === 'alive';

function setInput(party, id, input) {
  const p = getP(party, id);
  if (p) p.input = sanitizeInput(input);
}

// 기본 공격: 누르고 있는 동안 서버가 자동 연사. 각도가 바뀌면 shoot을 다시 보내면 된다.
function shoot(party, id, angle) {
  const p = getP(party, id);
  if (!p || typeof angle !== 'number' || !isFinite(angle)) return;
  p.shooting = true;
  p.shootAngle = angle;
}

function stopShoot(party, id) {
  const p = getP(party, id);
  if (p) p.shooting = false;
}

function dash(party, id, now) {
  const p = getP(party, id);
  if (!canAct(party, p) || now < p.dashCdAt || p.dashLeft > 0) return false;
  if (!M.startDash(p, p.input)) return false;
  p.dashCdAt = now + M.DASH_CD;
  p.dinvUntil = Math.max(p.dinvUntil, now + M.DASH_INV);
  party.events.push(['dash', p.id, Math.round(p.x), Math.round(p.y)]);
  return true;
}

// key: 'q' | 'e' | 'r'
function skill(party, id, key, angle, now) {
  const p = getP(party, id);
  if (!canAct(party, p)) return false;
  if (typeof angle !== 'number' || !isFinite(angle)) angle = -Math.PI / 2;

  if (key === 'q' || key === 'e') {
    const at = key === 'q' ? 'qAt' : 'eAt';
    if (now < p[at]) return false;
    const spec = p.job[key];
    p[at] = now + spec.cd;
    useSkill(party, p, spec, angle, now);
    return true;
  }

  if (key === 'r') {
    if (p.ult < C.ULT_MAX || !party.boss || party.wave || now < party.freezeUntil) return false;
    p.ult = 0;
    party.wave = { x: p.x, y: p.y, r: 0, owner: p.id };
    p.invUntil = Math.max(p.invUntil, now + C.ULT_INV_MS);
    party.events.push(['wv', Math.round(p.x), Math.round(p.y)]);
    return true;
  }
  return false;
}

function addShot(party, p, angle, spec, breaker) {
  party.shots.push({
    x: p.x,
    y: p.y,
    vx: Math.cos(angle) * spec.speed,
    vy: Math.sin(angle) * spec.speed,
    dmg: spec.dmg,
    r: spec.r,
    breaker: !!breaker,
    owner: p.id,
  });
}

function fan(party, p, angle, spec) {
  const c = spec.count || 1;
  const sp = spec.spread || 0;
  for (let i = 0; i < c; i++) addShot(party, p, angle + (i - (c - 1) / 2) * sp, spec, false);
}

const alivePlayers = (party) => [...party.players.values()].filter((p) => p.state === 'alive');

function useSkill(party, p, spec, angle, now) {
  const ev = (kind, ...rest) => party.events.push([kind, p.id, Math.round(p.x), Math.round(p.y), ...rest]);
  switch (spec.type) {
    case 'spread':
      fan(party, p, angle, spec);
      ev('sk', 'spread');
      break;
    case 'breaker':
      addShot(party, p, angle, spec, true);
      ev('sk', 'breaker');
      break;
    case 'big':
      addShot(party, p, angle, spec, false);
      ev('sk', 'big');
      break;
    case 'rapid':
      p.rapidUntil = now + spec.dur;
      ev('sk', 'rapid');
      break;
    case 'laser': {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const b = party.boss;
      const len = 1000;
      ev('lz', Number(angle.toFixed(3)), len);
      if (b) {
        const bx = b.x - p.x;
        const by = b.y - p.y;
        const proj = bx * dx + by * dy;
        const perp = Math.abs(bx * dy - by * dx);
        if (proj > 0 && perp < C.BOSS_R + spec.width) {
          dealDamage(party, p, spec.dmg, p.x + dx * (proj - C.BOSS_R * 0.6), p.y + dy * (proj - C.BOSS_R * 0.6), now);
        }
      }
      break;
    }
    case 'barrier': {
      const rr = spec.radius;
      party.bullets = party.bullets.filter((bl) => Math.hypot(bl.x - p.x, bl.y - p.y) > rr + bl.r);
      ev('br', rr);
      break;
    }
    case 'guard':
      p.invUntil = Math.max(p.invUntil, now + spec.dur);
      ev('gd', spec.dur);
      break;
    case 'heal':
      for (const t of alivePlayers(party)) {
        if (t.hp < t.maxHp) {
          t.hp = Math.min(t.maxHp, t.hp + spec.amount);
          party.events.push(['hl', t.id, Math.round(t.x), Math.round(t.y), spec.amount]);
        }
      }
      ev('sk', 'heal');
      break;
    case 'shield':
      for (const t of alivePlayers(party)) {
        t.invUntil = Math.max(t.invUntil, now + spec.dur);
        party.events.push(['gd', t.id, Math.round(t.x), Math.round(t.y), spec.dur]);
      }
      break;
  }
}

// 시간정지 파동이 보스에 닿았을 때: 직업별 추가 효과
function onFreeze(party, owner, now) {
  if (!owner) return;
  const u = owner.job.ult;
  switch (u.type) {
    case 'resetCd':
      owner.qAt = 0;
      owner.eAt = 0;
      owner.dashCdAt = 0;
      party.events.push(['sk', owner.id, Math.round(owner.x), Math.round(owner.y), 'reset']);
      break;
    case 'afterInv':
      party.afterFreezeInv = u.dur;
      break;
    case 'partyHeal':
      for (const t of party.players.values()) {
        if (t.state === 'alive' && t.hp < t.maxHp) {
          t.hp = Math.min(t.maxHp, t.hp + u.amount);
          party.events.push(['hl', t.id, Math.round(t.x), Math.round(t.y), u.amount]);
        } else if (t.state === 'respawning') {
          t.respawnAt = now; // 다음 틱에 즉시 부활
          party.events.push(['rv', t.id]);
        }
      }
      break;
    // freezeDmg 는 dealDamage 에서 처리, none 은 효과 없음
  }
}

function dealDamage(party, owner, baseDmg, x, y, now) {
  const b = party.boss;
  if (!b) return;
  let dmg = baseDmg;
  if (owner && owner.job.ult.type === 'freezeDmg' && now < party.freezeUntil) dmg = Math.round(dmg * owner.job.ult.mul);
  b.hp -= dmg;
  party.score += dmg;
  if (owner) {
    owner.dealt += dmg;
    owner.ult = Math.min(C.ULT_MAX, owner.ult + dmg * C.ULT_GAIN);
  }
  party.events.push(['bh', Math.round(x), Math.round(y), dmg]);
}

// ---------- 보스 패턴 ----------
function firePattern(party, pat, mult) {
  const b = party.boss;
  const alive = alivePlayers(party);
  const sp = pat.speed * mult.bullet;
  const r = pat.r || 6;
  const dmg = pat.dmg || 1;
  const push = (x, y, ang) =>
    party.bullets.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r, dmg });

  switch (pat.type) {
    case 'ring': {
      const off = Math.random() * Math.PI * 2;
      for (let i = 0; i < pat.n; i++) push(b.x, b.y, off + (i / pat.n) * Math.PI * 2);
      break;
    }
    case 'aim': {
      if (!alive.length) break;
      const t = alive[Math.floor(Math.random() * alive.length)];
      const base = Math.atan2(t.y - b.y, t.x - b.x);
      for (let i = 0; i < pat.count; i++) push(b.x, b.y, base + (i - (pat.count - 1) / 2) * pat.spread);
      break;
    }
    case 'fan':
      for (let i = 0; i < pat.n; i++) push(b.x, b.y, Math.PI / 2 + (i - (pat.n - 1) / 2) * pat.spread);
      break;
    case 'rain':
      for (let i = 0; i < pat.n; i++) push(Math.random() * C.W, -10, Math.PI / 2 + (Math.random() - 0.5) * 0.2);
      break;
    case 'spiral':
      b.spiral = { left: pat.count || 40, timer: 0, ang: Math.random() * Math.PI * 2, speed: sp, r, dmg };
      break;
  }
}

function killCheck(party, p, now) {
  if (p.hp > 0) return;
  p.hp = 0;
  p.lives--;
  p.shooting = false;
  p.dashLeft = 0;
  party.events.push(['pd', p.id, Math.round(p.x), Math.round(p.y)]);
  if (p.lives > 0) {
    p.state = 'respawning';
    p.respawnAt = now + C.RESPAWN_MS;
  } else {
    p.state = 'out';
  }
}

// ---------- 한 틱 ----------
function update(party, now, dt) {
  // 부활 + 이동
  for (const p of party.players.values()) {
    if (party.status === 'playing' && p.state === 'respawning' && now >= p.respawnAt) {
      const s = respawnPoint();
      p.x = s.x;
      p.y = s.y;
      p.hp = p.maxHp;
      p.state = 'alive';
      p.invUntil = now + C.RESPAWN_INV_MS;
      p.dashLeft = 0;
      p.moveT = 0;
    }
    if (p.state === 'alive') M.step(p, p.input, dt, p.job.move);
  }

  if (party.status !== 'playing') return;
  const b = party.boss;
  const teacher = party.teacher;

  // 정지가 끝난 순간 파티 무적 (개근왕)
  if (party.afterFreezeInv && now >= party.freezeUntil) {
    for (const p of alivePlayers(party)) {
      p.invUntil = Math.max(p.invUntil, now + party.afterFreezeInv);
      party.events.push(['gd', p.id, Math.round(p.x), Math.round(p.y), party.afterFreezeInv]);
    }
    party.afterFreezeInv = 0;
  }

  // 기본 공격 자동 연사
  for (const p of party.players.values()) {
    if (p.state !== 'alive' || !p.shooting) continue;
    const basic = p.job.basic;
    const cd = basic.cd / (now < p.rapidUntil ? p.job.q.rate || 1 : 1);
    const since = now - p.lastShot;
    if (since < cd) continue;
    // 틱 간격(33ms) 때문에 연사 속도가 깎이지 않도록 쿨타임 단위로 누적
    p.lastShot = since < cd * 2 ? p.lastShot + cd : now;
    fan(party, p, p.shootAngle, basic);
  }

  // 시간정지 파동
  if (party.wave) {
    const w = party.wave;
    w.r += C.WAVE_SPEED * dt;
    if (Math.hypot(b.x - w.x, b.y - w.y) <= w.r + C.BOSS_R) {
      party.freezeUntil = now + C.TIME_STOP_MS;
      party.wave = null;
      party.events.push(['fz', Math.round(b.x), Math.round(b.y)]);
      onFreeze(party, party.players.get(w.owner), now);
    } else if (w.r > C.WAVE_MAX) {
      party.wave = null;
    }
  }

  const frozen = now < party.freezeUntil;
  const phase2 = b.hp < b.maxHp / 2;
  const mult = phase2 ? { cd: 0.7, bullet: 1.2 } : { cd: 1, bullet: 1 };
  const rate = fireRate(party.players.size);

  if (!frozen) {
    // 보스 이동
    b.t += dt;
    b.x = C.W / 2 + Math.sin(b.t * 0.6 * teacher.speed) * 250;
    b.y = 90 + Math.sin(b.t * 1.1) * 20;

    // 패턴
    b.cd -= dt;
    if (b.cd <= 0) {
      const pat = teacher.patterns[b.idx % teacher.patterns.length];
      firePattern(party, pat, mult);
      b.idx++;
      b.cd = (pat.cooldown * mult.cd) / rate;
    }

    // 회오리
    if (b.spiral && b.spiral.left > 0) {
      const s = b.spiral;
      s.timer -= dt;
      if (s.timer <= 0) {
        s.timer = 0.06;
        for (let k = 0; k < 2; k++) {
          const a = s.ang + k * Math.PI;
          party.bullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, r: s.r, dmg: s.dmg });
        }
        s.ang += 0.35;
        s.left--;
      }
    }

    // 보스 탄 이동
    for (const bl of party.bullets) {
      bl.x += bl.vx * dt;
      bl.y += bl.vy * dt;
    }
    party.bullets = party.bullets.filter((bl) => bl.x > -40 && bl.x < C.W + 40 && bl.y > -40 && bl.y < C.H + 40);

    // 플레이어 피격
    for (const p of party.players.values()) {
      if (p.state !== 'alive' || now < p.invUntil || now < p.dinvUntil) continue;
      for (let i = 0; i < party.bullets.length; i++) {
        const bl = party.bullets[i];
        if (Math.hypot(bl.x - p.x, bl.y - p.y) < bl.r + C.HIT_R) {
          const dmg = bl.dmg || 1;
          p.hp -= dmg;
          p.invUntil = now + C.HIT_INV_MS;
          party.bullets.splice(i, 1);
          party.events.push(['ph', p.id, Math.round(p.x), Math.round(p.y), dmg]);
          killCheck(party, p, now);
          break;
        }
      }
    }
  }

  // 플레이어 공격 이동 + 보스 피격
  for (const s of party.shots) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  party.shots = party.shots.filter((s) => {
    if (s.x < -30 || s.x > C.W + 30 || s.y < -30 || s.y > C.H + 30) return false;
    if (s.breaker) party.bullets = party.bullets.filter((bl) => Math.hypot(bl.x - s.x, bl.y - s.y) > s.r + bl.r);
    if (Math.hypot(s.x - b.x, s.y - b.y) < C.BOSS_R + s.r) {
      dealDamage(party, party.players.get(s.owner), s.dmg, s.x, s.y, now);
      return false;
    }
    return true;
  });

  // 승패
  if (b.hp <= 0) {
    b.hp = 0;
    party.status = 'won';
    party.bonus = Math.round(healthRatio(party) * 1000);
    party.score += party.bonus;
    endBattle(party, now);
  } else if (![...party.players.values()].some((p) => p.state !== 'out')) {
    party.status = 'lost';
    endBattle(party, now);
  }
}

function endBattle(party, now) {
  party.endedAt = now;
  party.bullets = [];
  party.shots = [];
  party.wave = null;
  party.freezeUntil = 0;
  for (const p of party.players.values()) p.shooting = false;
}

// ---------- 클라이언트로 보내는 상태 ----------
function snapshot(party, now) {
  return {
    status: party.status,
    hostId: party.hostId,
    score: party.score,
    bonus: party.bonus,
    rank: rankOf(rankValue(party)),
    time: party.startedAt ? Math.round(((party.endedAt || now) - party.startedAt) / 100) / 10 : 0,
    freeze: Math.max(0, party.freezeUntil - now),
    wave: party.wave ? [Math.round(party.wave.x), Math.round(party.wave.y), Math.round(party.wave.r)] : null,
    players: [...party.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      job: p.job.id,
      x: p.x,
      y: p.y,
      hp: p.hp,
      maxHp: p.maxHp,
      lives: p.lives,
      state: p.state,
      inv: now < p.invUntil,
      dinv: now < p.dinvUntil,
      dashing: p.dashLeft > 0,
      cdQ: Math.max(0, p.qAt - now),
      cdE: Math.max(0, p.eAt - now),
      dash: Math.max(0, p.dashCdAt - now),
      rapid: Math.max(0, p.rapidUntil - now),
      ult: Math.floor(p.ult),
      respawn: p.state === 'respawning' ? Math.max(0, p.respawnAt - now) : 0,
      dealt: Math.round(p.dealt),
    })),
    boss: party.boss && { x: party.boss.x, y: party.boss.y, hp: party.boss.hp, maxHp: party.boss.maxHp },
    bullets: party.bullets.map((bl) => [Math.round(bl.x), Math.round(bl.y), bl.r, Math.round(bl.vx), Math.round(bl.vy), bl.dmg]),
    shots: party.shots.map((s) => [Math.round(s.x), Math.round(s.y), s.r, s.breaker ? 1 : 0, Math.round(s.vx), Math.round(s.vy)]),
    ev: party.events,
  };
}

module.exports = {
  C,
  JOBS,
  TEACHERS,
  COLORS,
  jobOf,
  teacherOf,
  publicTeacher,
  publicJob,
  clientConfig,
  bossMaxHp,
  healthRatio,
  rankValue,
  rankOf,
  sanitizeInput,
  createParty,
  addPlayer,
  removePlayer,
  shouldDelete,
  start,
  restart,
  setInput,
  shoot,
  stopShoot,
  dash,
  skill,
  update,
  snapshot,
};
