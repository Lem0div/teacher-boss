// PVP서버: 플레이어끼리 싸우는 방 하나 (id 'pvp'). 항상 열려 있고 아무 때나 들어오고 나갈 수 있다.
// 직업·기본 공격·이동은 보스전과 같은 코드를 쓰고, 여기에는 PVP에서 달라지는 규칙만 있다.
module.exports = (G) => {
  const { C, M, SHOT } = G;
  const P = {
    MAX: 8,
    ROUND_S: 180, // 한 판
    BREAK_S: 8, // 결과 보여주는 시간
    RESPAWN_MS: 2500,
    SPAWN_INV_MS: 1500,
    BODY: 14, // 맞는 크기 (보스전보다 크다)
    LAG_MAX: 0.15, // 쏜 사람 화면 기준으로 맞았는지 볼 때 최대 되감기(초)
    KILL_HEAL: 0.3, // 처치하면 최대 체력의 30% 회복
    ULT_GAIN: 0.5,
    HP: { model: 150, cram: 135, sports: 158, notes: 160, honor: 215, leader: 130 },
    HEAL_Q: 30,
    HEAL_ULT: 60,
    BEAM_MUL: 0.7,
    WHIRL_MS: 10000,
    ICE_R: 380,
    ICE_MS: 1300,
    CONVERT_DMG: 5,
    CONVERT_MAX: 20,
  };
  const COLORS = ['#4cc9f0', '#ff9f1c', '#b388ff', '#7cff6b', '#ff6bd6', '#ffe14d', '#ff7a6b', '#4c9bff', '#9fe0c8'];
  // 엄폐물(책장): 총알과 레이저를 막는다. 좌우 대칭
  const WALLS = [[600, 450], [300, 270], [900, 270], [300, 630], [900, 630], [600, 170], [600, 730]].map(([x, y], i) => ({ id: i + 1, x, y, w: C.WALL_W, h: C.WALL_H, on: 0 }));
  const SPAWNS = [[110, 110], [1090, 110], [110, 790], [1090, 790], [450, 110], [750, 790], [110, 450], [1090, 450]];

  const others = (party, p) => [...party.players.values()].filter((q) => q !== p && q.state === 'alive');
  const ev = (party, kind, p, ...rest) => party.events.push([kind, p.id, Math.round(p.x), Math.round(p.y), ...rest]);

  function place(party, p, now) {
    // 상대에게서 제일 먼 자리
    const foes = others(party, p);
    let best = null;
    for (const [x, y] of SPAWNS) {
      const d = Math.min(9999, ...foes.map((q) => Math.hypot(q.x - x, q.y - y))) + Math.random() * 60;
      if (!best || d > best.d) best = { d, x, y };
    }
    p.x = best.x;
    p.y = best.y;
    p.maxHp = P.HP[p.job.id] || 180;
    p.hp = p.maxHp;
    p.state = 'alive';
    p.invUntil = now + P.SPAWN_INV_MS;
    p.dashLeft = 0;
    p.moveT = 0;
    p.iceUntil = 0;
    p.trail = [];
  }
  function fresh(party, p, now) {
    G.resetPlayer(p, 0, 1);
    p.lives = 0;
    p.kills = p.deaths = p.streak = 0;
    place(party, p, now);
  }

  function create(now) {
    const party = { id: 'pvp', pvp: true, teacher: null, diff: G.DIFFS[0], hostId: null, players: new Map(), createdAt: now };
    G.resetToWaiting(party);
    party.status = 'playing';
    party.walls = WALLS;
    party.left = P.ROUND_S;
    party.over = 0;
    return party;
  }

  function join(party, id, name, jobId, now) {
    if (!party.players.has(id) && party.players.size >= P.MAX) return { error: `PVP서버가 꽉 찼어 (최대 ${P.MAX}명)` };
    const used = new Set([...party.players.values()].filter((p) => p.id !== id).map((p) => p.color));
    const job = G.jobOf(jobId);
    const p = { id, name: String(name || '익명').slice(0, 12), job, color: used.has(job.color) ? COLORS.find((c) => !used.has(c)) || job.color : job.color, input: G.sanitizeInput(null) };
    party.players.set(id, p);
    fresh(party, p, now);
    return { ok: true };
  }

  // ---------- 피해 ----------
  function damage(party, owner, v, dmg, now) {
    if (party.over > 0 || v.state !== 'alive' || now < v.invUntil || now < v.dinvUntil) return;
    if (now < owner.buffUntil) dmg *= owner.job.ult.dmgMul;
    dmg = Math.max(1, Math.round(dmg));
    dmg = Math.min(dmg, v.hp);
    v.hp -= dmg;
    owner.dealt += dmg;
    if (now >= owner.beamUntil && now >= owner.whirlUntil) owner.ult = Math.min(owner.job.ult.max, owner.ult + dmg * P.ULT_GAIN);
    ev(party, 'pvh', v, dmg, owner.id);
    if (v.hp > 0) return;
    v.state = 'respawning';
    v.respawnAt = now + P.RESPAWN_MS;
    v.deaths++;
    v.streak = 0;
    v.shooting = false;
    v.beamUntil = v.whirlUntil = v.rapidUntil = v.buffUntil = v.hasteUntil = 0;
    owner.kills++;
    owner.streak++;
    ev(party, 'pk', v, owner.id, owner.streak);
    if (owner.state === 'alive') heal(party, owner, owner.maxHp * P.KILL_HEAL);
  }
  function heal(party, p, n) {
    n = Math.round(Math.min(n, p.maxHp - p.hp));
    if (n <= 0) return;
    p.hp += n;
    ev(party, 'hl', p, n);
  }
  // 레이저가 책장에 막히는 거리
  function rayLen(party, p, ang) {
    const h = G.wallBetween(party.walls, p.x, p.y, p.x + Math.cos(ang) * 1600, p.y + Math.sin(ang) * 1600, 0);
    return h ? Math.hypot(h.x - p.x, h.y - p.y) : 1600;
  }
  function ray(party, p, ang, width, dmg, now) {
    const len = rayLen(party, p, ang);
    for (const v of others(party, p)) {
      const q = past(party, v, p.lag);
      if (G.segDist(q.x, q.y, p.x, p.y, p.x + Math.cos(ang) * len, p.y + Math.sin(ang) * len) < P.BODY + width) damage(party, p, v, dmg, now);
    }
    return len;
  }
  function past(party, v, lag) {
    const want = party.bt - Math.min(P.LAG_MAX, lag || 0);
    for (let i = v.trail.length - 1; i >= 0; i--) if (v.trail[i].bt <= want) return v.trail[i];
    return v;
  }
  const clearShots = (party, p, r) => {
    const n = party.shots.length;
    party.shots = party.shots.filter((s) => s.owner === p.id || Math.hypot(s.x - p.x, s.y - p.y) > r + s.r);
    return n - party.shots.length;
  };

  // ---------- 스킬 (PVP에서 달라지는 것만 처리하고 true) ----------
  function skill(party, p, spec, angle, now) {
    switch (spec.type) {
      case 'laser':
        ev(party, 'lz', p, Number(angle.toFixed(3)), Math.round(ray(party, p, angle, spec.width, spec.dmg, now)));
        return true;
      case 'barrier':
        clearShots(party, p, spec.radius);
        ev(party, 'br', p, spec.radius);
        return true;
      case 'heal':
        heal(party, p, P.HEAL_Q);
        ev(party, 'sk', p, 'heal');
        return true;
      case 'haste':
        p.hasteUntil = now + spec.dur;
        p.haste = spec.move;
        p.invUntil = Math.max(p.invUntil, now + spec.inv);
        ev(party, 'hs', p);
        return true;
    }
    return false;
  }
  function ult(party, p, u, angle, now) {
    switch (u.type) {
      case 'timeStop':
        for (const v of others(party, p))
          if (now >= v.invUntil && now >= v.dinvUntil && Math.hypot(v.x - p.x, v.y - p.y) < P.ICE_R) v.iceUntil = now + P.ICE_MS;
        party.events.push(['fz', Math.round(p.x), Math.round(p.y)]);
        break;
      case 'beam':
        p.beamUntil = now + u.dur;
        p.beamAcc = 0;
        p.shootAngle = angle;
        break;
      case 'whirl':
        p.whirlUntil = now + P.WHIRL_MS;
        p.balling = true;
        break;
      case 'convert': {
        // 상대 총알을 전부 지우고 유도탄으로 돌려준다
        const got = clearShots(party, p, 9999);
        const n = Math.min(P.CONVERT_MAX, 10 + got);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          party.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, dmg: P.CONVERT_DMG, r: 5, kind: SHOT.homing, homing: true, until: party.bt + 4, ji: G.JOBS.indexOf(p.job), owner: p.id });
        }
        ev(party, 'cv', p, got);
        break;
      }
      case 'fortress':
        p.invUntil = Math.max(p.invUntil, now + u.invDur);
        p.buffUntil = now + u.buffDur;
        ev(party, 'gd', p, u.invDur);
        break;
      case 'rally':
        heal(party, p, P.HEAL_ULT);
        p.invUntil = Math.max(p.invUntil, now + u.invDur);
        break;
    }
  }

  // ---------- 한 틱 ----------
  function update(party, now, dt) {
    party.bt += dt;
    for (const p of party.players.values()) {
      if (p.state === 'respawning' && now >= p.respawnAt) place(party, p, now);
      p.iced = p.state === 'alive' && now < p.iceUntil;
      if (p.iced) p.dashLeft = 0;
      if (p.state === 'alive') M.step(p, p.input, dt, G.moveMul(p, now), party.walls, null);
      p.tapUp = false;
      p.trail.push({ bt: party.bt, x: p.x, y: p.y });
      while (p.trail[0].bt < party.bt - P.LAG_MAX - 0.1) p.trail.shift();
    }

    if (party.over > 0) {
      party.over -= dt;
      party.shots = [];
      if (party.over <= 0) {
        party.over = 0;
        party.left = P.ROUND_S;
        for (const p of party.players.values()) p.state = 'out'; // 서로 피해서 다시 배치
        for (const p of party.players.values()) fresh(party, p, now);
      }
      return;
    }
    if (party.players.size >= 2) party.left -= dt; // 혼자면 시계가 멈춤
    if (party.left <= 0) {
      party.left = 0;
      party.over = P.BREAK_S;
      for (const p of party.players.values()) p.beamUntil = p.whirlUntil = 0;
      return;
    }

    G.autoFire(party, now);
    for (const p of party.players.values()) {
      p.balling = p.state === 'alive' && now < p.whirlUntil;
      if (p.state !== 'alive' || p.iced || now >= p.beamUntil) continue;
      p.beamAcc += dt;
      if (p.beamAcc >= 0.1) {
        p.beamAcc -= 0.1;
        ray(party, p, p.shootAngle, p.job.ult.width, p.job.ult.dps * 0.1 * P.BEAM_MUL, now);
      }
    }
    moveShots(party, now, dt);
  }

  function moveShots(party, now, dt) {
    for (const s of party.shots) {
      const p = party.players.get(s.owner);
      if (s.ball) {
        if (!p || !p.balling) {
          if (s.kind === SHOT.ball) s.dead = true;
          s.ball = false;
        } else if (s.orb) G.stepOrbit(party, s, p, dt);
      }
      if (s.homing && p) {
        let t = null;
        for (const v of others(party, p)) {
          const d = Math.hypot(v.x - s.x, v.y - s.y);
          if (!t || d < t.d) t = { d, v };
        }
        if (t) {
          const a = Math.atan2(t.v.y - s.y, t.v.x - s.x);
          const k = Math.min(1, dt * 3);
          s.vx += (Math.cos(a) * 430 - s.vx) * k;
          s.vy += (Math.sin(a) * 430 - s.vy) * k;
        }
      }
      s.px = s.x;
      s.py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    // 형광펜과 공전하는 공은 상대 총알을 막는다
    for (const s of party.shots) {
      if (s.dead || !(s.breaker || s.orb)) continue;
      for (const q of party.shots) if (q.owner !== s.owner && !q.breaker && !q.orb && G.segDist(q.x, q.y, s.px, s.py, s.x, s.y) < s.r + q.r) q.dead = true;
    }
    party.shots = party.shots.filter((s) => {
      const p = party.players.get(s.owner);
      if (s.dead || !p || (s.until && party.bt > s.until)) return false;
      const wall = s.orb ? null : G.wallBetween(party.walls, s.px, s.py, s.x, s.y, 0);
      if (wall) {
        s.x = wall.x;
        s.y = wall.y;
      }
      for (const v of others(party, p)) {
        if (now < v.dinvUntil || (s.hit && s.hit.has(v.id))) continue; // 대시 중이면 그냥 지나감
        const q = past(party, v, s.homing || s.kind === SHOT.ball ? 0 : p.lag);
        if (G.segDist(q.x, q.y, s.px, s.py, s.x, s.y) >= P.BODY + s.r) continue;
        damage(party, p, v, s.dmg, now);
        if (!s.breaker && !s.ball) return false;
        (s.hit = s.hit || new Set()).add(v.id);
      }
      if (s.orb) return true;
      const off = s.x < 0 || s.x > C.W || s.y < 0 || s.y > C.H;
      if (wall || off) {
        if (!s.ball) return false;
        // 왕복 공은 벽에 닿으면 되돌아온다
        s.x = s.px;
        s.y = s.py;
        s.left = 0.01;
      }
      if (s.left) {
        s.left -= Math.max(0.02, Math.hypot(s.x - s.px, s.y - s.py));
        if (s.left <= 0) {
          if (!s.ball) return false;
          G.turnBall(party, s, p);
        }
      }
      return true;
    });
  }

  function snapshot(party, now) {
    return {
      status: 'playing', hostId: '', diff: '', coop: false, score: 0, bonus: 0, rank: 'E',
      time: Math.round(party.bt), freeze: 0, wave: null, boss: null, show: null, seal: null, santa: null,
      hazards: [], gifts: [], minions: [], bullets: [],
      players: [...party.players.values()].map((p) => ({ ...G.playerView(p, now), k: p.kills, d: p.deaths, ice: Math.max(0, p.iceUntil - now) })),
      walls: party.walls.map((q) => [q.id, q.x, q.y, q.w, q.h, 1]),
      shots: party.shots.map(G.shotView),
      ev: party.events,
      bt: Math.round(party.bt * 10) / 10,
      pvp: { left: Math.ceil(party.left), over: Math.ceil(party.over), alone: party.players.size < 2 },
    };
  }

  return { P, create, join, update, snapshot, skill, ult };
};
