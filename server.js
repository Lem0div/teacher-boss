const { createServer } = require('http');
const next = require('next');
const { Server } = require('socket.io');
const TEACHERS = require('./teachers');

const dev = process.env.NODE_ENV !== 'production';
const port = process.env.PORT || 3000;
const app = next({ dev });
const handle = app.getRequestHandler();

const W = 800;
const H = 600;
const TICK_MS = 1000 / 30;
const DT = TICK_MS / 1000;

// ---------- 플레이어 ----------
const PLAYER_SPEED = 220;
const PLAYER_R = 10;
const PLAYER_MAX_HP = 10;
const MAX_LIVES = 3;
const RESPAWN_MS = 3000;
const HIT_INV_MS = 700;
const RESPAWN_INV_MS = 2000;
const MAX_PLAYERS = 3;
const COLORS = ['#4fc3f7', '#81c784', '#ffb74d', '#ba68c8', '#f06292', '#fff176'];

// ---------- 대시 (Space) ----------
const DASH_MS = 160;
const DASH_SPEED = 720;
const DASH_CD = 2000;
const DASH_INV_MS = 280;

// ---------- 시간정지 (R) ----------
const TIME_STOP_MS = 3000;
const WAVE_SPEED = 750;
const WAVE_MAX = 1100;
const ULT_INV_MS = 600;

// ---------- 보스 체력 ----------
const BOSS_R = 40;
const BOSS_HP_UNIT = 10;
const BOSS_HP_PER_EXTRA = 0.6;

// ---------- 플레이어 공격 기술 ----------
const SKILL = {
  basic: { cd: 250, dmg: 10, speed: 600, r: 4 },
  s1: { cd: 4000, dmg: 8, count: 5, spread: 0.18, speed: 650, r: 5 },
  s2: { cd: 7000, dmg: 60, speed: 420, r: 14 },
  ult: { max: 200, gain: 0.4 },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const publicTeacher = ({ id, name, subject, color, hp, desc }) => ({ id, name, subject, color, hp, desc });
const emptyInput = () => ({ up: false, down: false, left: false, right: false });
const initialSpawn = (i) => ({ x: clamp(W / 2 + (i - 1) * 80, 40, W - 40), y: H - 60 });
const respawnPoint = () => ({ x: W / 2 + (Math.random() - 0.5) * 60, y: H - 60 });
const bossMaxHp = (teacher, n) =>
  Math.round(teacher.hp * BOSS_HP_UNIT * (1 + BOSS_HP_PER_EXTRA * (Math.max(1, n) - 1)));

// ---------- 파티 체력 비율 ----------
function healthRatio(party) {
  const ps = [...party.players.values()];
  if (!ps.length) return 0;

  let pool = 0;

  for (const p of ps) {
    if (p.state === 'out') continue;

    const hp = p.state === 'respawning' ? PLAYER_MAX_HP : p.hp;
    pool += (p.lives - 1) * PLAYER_MAX_HP + hp;
  }

  return Math.max(0, pool / (ps.length * MAX_LIVES * PLAYER_MAX_HP));
}

const rankOf = (r) => (r >= 0.8 ? 'A' : r >= 0.6 ? 'B' : r >= 0.4 ? 'C' : r >= 0.2 ? 'D' : 'E');

// ---------- 플레이어 이동 ----------
function movePlayer(p, now) {
  if (p.dashUntil && now < p.dashUntil) {
    p.x = clamp(p.x + p.dashDx * DASH_SPEED * DT, PLAYER_R, W - PLAYER_R);
    p.y = clamp(p.y + p.dashDy * DASH_SPEED * DT, PLAYER_R, H - PLAYER_R);
    return;
  }

  const dx = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);
  const dy = (p.input.down ? 1 : 0) - (p.input.up ? 1 : 0);
  const len = Math.hypot(dx, dy) || 1;

  p.x = clamp(p.x + (dx / len) * PLAYER_SPEED * DT, PLAYER_R, W - PLAYER_R);
  p.y = clamp(p.y + (dy / len) * PLAYER_SPEED * DT, PLAYER_R, H - PLAYER_R);
}

function sanitizeInput(i) {
  return {
    up: !!(i && i.up),
    down: !!(i && i.down),
    left: !!(i && i.left),
    right: !!(i && i.right),
  };
}

// ---------- 플레이어 초기화 ----------
function resetPlayer(p, i) {
  const s = initialSpawn(i);

  p.x = s.x;
  p.y = s.y;
  p.hp = PLAYER_MAX_HP;
  p.lives = MAX_LIVES;
  p.state = 'alive';
  p.respawnAt = 0;
  p.invUntil = 0;

  p.lastShot = 0;
  p.shooting = false;
  p.shootAngle = 0;

  p.cd1At = 0;
  p.cd2At = 0;
  p.ult = 0;

  p.dashUntil = 0;
  p.dashCdAt = 0;
  p.dashDx = 0;
  p.dashDy = 0;

  p.dealt = 0;
}

// ---------- 서버 시작 ----------
app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));
  const io = new Server(httpServer);

  const lobby = new Map();
  const parties = new Map();

  const partiesList = () =>
    [...parties.values()].map((p) => ({
      id: p.id,
      teacherName: p.teacher.name,
      color: p.teacher.color,
      count: p.players.size,
      status: p.status,
    }));

  const makePartyId = () => {
    let id;

    do {
      id = Math.random().toString(36).slice(2, 7);
    } while (parties.has(id));

    return id;
  };

  // ---------- 파티 초기화 ----------
  const resetPartyToWaiting = (party) => {
    party.status = 'waiting';
    party.bullets = [];
    party.shots = [];
    party.boss = null;
    party.wave = null;
    party.freezeUntil = 0;
    party.score = 0;
    party.bonus = 0;
    party.events = [];

    let i = 0;

    for (const p of party.players.values()) {
      resetPlayer(p, i);
      i++;
    }
  };

  // ---------- 게임 시작 ----------
  const startParty = (party) => {
    resetPartyToWaiting(party);

    const maxHp = bossMaxHp(party.teacher, party.players.size);

    party.status = 'playing';

    party.boss = {
      x: W / 2,
      y: 90,
      hp: maxHp,
      maxHp,
      t: 0,
      cd: 2,
      idx: 0,
      spiral: null,
    };
  };

  // ---------- 파티 나가기 ----------
  const leaveParty = (socket) => {
    const partyId = socket.data.partyId;

    if (!partyId) return;

    const party = parties.get(partyId);
    socket.data.partyId = null;

    if (!party) return;

    party.players.delete(socket.id);
    socket.leave(partyId);

    if (party.players.size === 0) {
      parties.delete(partyId);
      return;
    }

    if (party.hostId === socket.id) {
      party.hostId = party.players.keys().next().value;
    }
  };

  // ---------- 플레이어 탄환 생성 ----------
  const addShot = (party, p, angle, spec, breaker) => {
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
  };

  // ---------- 소켓 연결 ----------
  io.on('connection', (socket) => {
    socket.emit('teachers', TEACHERS.map(publicTeacher));

    // ---------- 로비 ----------
    socket.on('enterLobby', ({ name } = {}) => {
      lobby.set(socket.id, {
        id: socket.id,
        name: String(name || '익명').slice(0, 12),
        x: 100 + Math.random() * 600,
        y: 100 + Math.random() * 400,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        input: emptyInput(),
      });

      socket.join('lobby');
      socket.emit('parties', partiesList());
    });

    socket.on('lobbyInput', (input) => {
      const p = lobby.get(socket.id);
      if (p) p.input = sanitizeInput(input);
    });

    // ---------- 파티 생성 ----------
    socket.on('createParty', ({ teacherId } = {}, cb) => {
      const teacher = TEACHERS.find((t) => t.id === teacherId);

      if (!teacher) return cb && cb({ error: '선생님을 골라줘' });

      const id = makePartyId();

      parties.set(id, {
        id,
        teacher,
        status: 'waiting',
        hostId: null,
        players: new Map(),
        boss: null,
        bullets: [],
        shots: [],
        wave: null,
        freezeUntil: 0,
        score: 0,
        bonus: 0,
        events: [],
      });

      io.to('lobby').emit('parties', partiesList());
      cb && cb({ id });
    });

    // ---------- 파티 참가 ----------
    socket.on('joinParty', ({ partyId, name } = {}, cb) => {
      const party = parties.get(partyId);

      if (!party) return cb && cb({ error: '없는 파티야' });

      if (!party.players.has(socket.id)) {
        if (party.status !== 'waiting') {
          return cb && cb({ error: '이미 시작된 파티야' });
        }

        if (party.players.size >= MAX_PLAYERS) {
          return cb && cb({ error: `파티가 꽉 찼어 (최대 ${MAX_PLAYERS}명)` });
        }
      }

      socket.leave('lobby');
      lobby.delete(socket.id);
      socket.join(partyId);
      socket.data.partyId = partyId;

      const used = new Set([...party.players.values()].map((p) => p.color));
      const color = COLORS.find((c) => !used.has(c)) || COLORS[0];

      const player = {
        id: socket.id,
        name: String(name || '익명').slice(0, 12),
        color,
        input: emptyInput(),
      };

      resetPlayer(player, party.players.size);
      party.players.set(socket.id, player);

      if (!party.hostId) party.hostId = socket.id;

      cb && cb({ ok: true, teacher: publicTeacher(party.teacher), W, H });
    });

    socket.on('partyInput', (input) => {
      const party = parties.get(socket.data.partyId);
      const p = party && party.players.get(socket.id);

      if (p) p.input = sanitizeInput(input);
    });

    // ---------- 기본 공격 자동 연사 ----------
    socket.on('shoot', ({ angle } = {}) => {
      const party = parties.get(socket.data.partyId);
      const p = party && party.players.get(socket.id);

      if (!party || !p || party.status !== 'playing' || p.state !== 'alive') return;
      if (typeof angle !== 'number' || !isFinite(angle)) return;

      p.shooting = true;
      p.shootAngle = angle;
    });

    // ---------- 기본 공격 중지 ----------
    socket.on('stopShoot', () => {
      const party = parties.get(socket.data.partyId);
      const p = party && party.players.get(socket.id);

      if (p) p.shooting = false;
    });

    // ---------- 대시 ----------
    socket.on('dash', () => {
      const party = parties.get(socket.data.partyId);
      const p = party && party.players.get(socket.id);

      if (!party || !p || party.status !== 'playing' || p.state !== 'alive') return;

      const now = Date.now();

      if (now < p.dashCdAt) return;

      const dx = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);
      const dy = (p.input.down ? 1 : 0) - (p.input.up ? 1 : 0);

      if (!dx && !dy) return;

      const len = Math.hypot(dx, dy);

      p.dashDx = dx / len;
      p.dashDy = dy / len;
      p.dashUntil = now + DASH_MS;
      p.dashCdAt = now + DASH_CD;
      p.invUntil = Math.max(p.invUntil, now + DASH_INV_MS);

      party.events.push(['dash', p.id, Math.round(p.x), Math.round(p.y)]);
    });

    // ---------- 스킬 1 / 스킬 2 / 궁극기 ----------
    socket.on('skill', ({ id, angle } = {}) => {
      const party = parties.get(socket.data.partyId);
      const p = party && party.players.get(socket.id);

      if (!party || !p || party.status !== 'playing' || p.state !== 'alive') return;
      if (typeof angle !== 'number' || !isFinite(angle)) return;

      const now = Date.now();

      if (id === 1) {
        if (now < p.cd1At) return;

        p.cd1At = now + SKILL.s1.cd;

        const c = SKILL.s1.count;

        for (let i = 0; i < c; i++) {
          addShot(
            party,
            p,
            angle + (i - (c - 1) / 2) * SKILL.s1.spread,
            SKILL.s1,
            false
          );
        }

      } else if (id === 2) {
        if (now < p.cd2At) return;

        p.cd2At = now + SKILL.s2.cd;
        addShot(party, p, angle, SKILL.s2, true);

      } else if (id === 3) {
        if (
          p.ult < SKILL.ult.max ||
          !party.boss ||
          party.wave ||
          now < party.freezeUntil
        ) return;

        p.ult = 0;
        party.wave = { x: p.x, y: p.y, r: 0 };
        p.invUntil = Math.max(p.invUntil, now + ULT_INV_MS);

        party.events.push(['wv', Math.round(p.x), Math.round(p.y)]);
      }
    });

    // ---------- 게임 시작 ----------
    socket.on('startParty', () => {
      const party = parties.get(socket.data.partyId);

      if (party && party.hostId === socket.id && party.status === 'waiting') {
        startParty(party);
      }
    });

    // ---------- 게임 재시작 ----------
    socket.on('restartParty', () => {
      const party = parties.get(socket.data.partyId);

      if (
        party &&
        party.hostId === socket.id &&
        (party.status === 'won' || party.status === 'lost')
      ) {
        resetPartyToWaiting(party);
      }
    });

    // ---------- 연결 해제 ----------
    socket.on('disconnect', () => {
      lobby.delete(socket.id);
      leaveParty(socket);
    });
  });

  // ---------- 보스 패턴 ----------
  function firePattern(party, pat, mult) {
    const b = party.boss;
    const alive = [...party.players.values()].filter((p) => p.state === 'alive');

    const sp = pat.speed * mult.bullet;
    const r = pat.r || 6;
    const dmg = pat.dmg || 1;

    const push = (x, y, ang, s) =>
      party.bullets.push({
        x,
        y,
        vx: Math.cos(ang) * s,
        vy: Math.sin(ang) * s,
        r,
        dmg,
      });

    switch (pat.type) {
      case 'ring': {
        const off = Math.random() * Math.PI * 2;

        for (let i = 0; i < pat.n; i++) {
          push(b.x, b.y, off + (i / pat.n) * Math.PI * 2, sp);
        }

        break;
      }

      case 'aim': {
        if (!alive.length) break;

        const t = alive[Math.floor(Math.random() * alive.length)];
        const base = Math.atan2(t.y - b.y, t.x - b.x);

        for (let i = 0; i < pat.count; i++) {
          push(
            b.x,
            b.y,
            base + (i - (pat.count - 1) / 2) * pat.spread,
            sp
          );
        }

        break;
      }

      case 'fan': {
        for (let i = 0; i < pat.n; i++) {
          push(
            b.x,
            b.y,
            Math.PI / 2 + (i - (pat.n - 1) / 2) * pat.spread,
            sp
          );
        }

        break;
      }

      case 'rain': {
        for (let i = 0; i < pat.n; i++) {
          push(
            Math.random() * W,
            -10,
            Math.PI / 2 + (Math.random() - 0.5) * 0.2,
            sp
          );
        }

        break;
      }

      case 'spiral': {
        b.spiral = {
          left: pat.count || 40,
          timer: 0,
          ang: Math.random() * Math.PI * 2,
          speed: sp,
          r,
          dmg,
        };

        break;
      }
    }
  }

  // ---------- 게임 업데이트 ----------
  function updateParty(party) {
    const now = Date.now();

    for (const p of party.players.values()) {
      // 부활
      if (
        party.status === 'playing' &&
        p.state === 'respawning' &&
        now >= p.respawnAt
      ) {
        const s = respawnPoint();

        p.x = s.x;
        p.y = s.y;
        p.hp = PLAYER_MAX_HP;
        p.state = 'alive';
        p.invUntil = now + RESPAWN_INV_MS;
        p.dashUntil = 0;
      }

      if (p.state === 'alive') {
        movePlayer(p, now);
      }
    }

    if (party.status !== 'playing') return;

    // ---------- 기본 공격 자동 연사 ----------
    for (const p of party.players.values()) {
      if (p.state !== 'alive' || !p.shooting) continue;
      if (now - p.lastShot < SKILL.basic.cd) continue;

      p.lastShot = now;
      addShot(party, p, p.shootAngle, SKILL.basic, false);
    }

    const b = party.boss;
    const teacher = party.teacher;

    // ---------- 시간정지 파동 ----------
    if (party.wave) {
      const w = party.wave;

      w.r += WAVE_SPEED * DT;

      if (Math.hypot(b.x - w.x, b.y - w.y) <= w.r + BOSS_R) {
        party.freezeUntil = now + TIME_STOP_MS;
        party.wave = null;

        party.events.push(['fz', Math.round(b.x), Math.round(b.y)]);

      } else if (w.r > WAVE_MAX) {
        party.wave = null;
      }
    }

    const frozen = now < party.freezeUntil;

    const mult =
      b.hp < b.maxHp / 2
        ? { cd: 0.7, bullet: 1.2 }
        : { cd: 1, bullet: 1 };

    if (!frozen) {
      // 보스 이동
      b.t += DT;
      b.x = W / 2 + Math.sin(b.t * 0.6 * teacher.speed) * 250;
      b.y = 90 + Math.sin(b.t * 1.1) * 20;

      // 패턴 발사
      b.cd -= DT;

      if (b.cd <= 0) {
        const pat = teacher.patterns[b.idx % teacher.patterns.length];

        firePattern(party, pat, mult);

        b.idx++;
        b.cd = pat.cooldown * mult.cd;
      }

      // 회오리
      if (b.spiral && b.spiral.left > 0) {
        const s = b.spiral;

        s.timer -= DT;

        if (s.timer <= 0) {
          s.timer = 0.06;

          for (let k = 0; k < 2; k++) {
            const a = s.ang + k * Math.PI;

            party.bullets.push({
              x: b.x,
              y: b.y,
              vx: Math.cos(a) * s.speed,
              vy: Math.sin(a) * s.speed,
              r: s.r,
              dmg: s.dmg,
            });
          }

          s.ang += 0.35;
          s.left--;
        }
      }

      // 보스 탄 이동
      for (const bl of party.bullets) {
        bl.x += bl.vx * DT;
        bl.y += bl.vy * DT;
      }

      party.bullets = party.bullets.filter(
        (bl) =>
          bl.x > -40 &&
          bl.x < W + 40 &&
          bl.y > -40 &&
          bl.y < H + 40
      );

      // ---------- 플레이어 피격 ----------
      for (const p of party.players.values()) {
        // 대시 중에는 피격되지 않음
        if (
          p.state !== 'alive' ||
          now < p.invUntil ||
          now < p.dashUntil
        ) continue;

        for (let i = 0; i < party.bullets.length; i++) {
          const bl = party.bullets[i];

          if (Math.hypot(bl.x - p.x, bl.y - p.y) < bl.r + PLAYER_R) {
            const dmg = bl.dmg || 1;

            p.hp -= dmg;
            p.invUntil = now + HIT_INV_MS;

            party.bullets.splice(i, 1);

            party.events.push([
              'ph',
              p.id,
              Math.round(p.x),
              Math.round(p.y),
              dmg,
            ]);

            if (p.hp <= 0) {
              p.hp = 0;
              p.lives--;

              party.events.push([
                'pd',
                p.id,
                Math.round(p.x),
                Math.round(p.y),
              ]);

              if (p.lives > 0) {
                p.state = 'respawning';
                p.respawnAt = now + RESPAWN_MS;
              } else {
                p.state = 'out';
              }
            }

            break;
          }
        }
      }
    }

    // ---------- 플레이어 공격 이동 + 보스 피격 ----------
    for (const s of party.shots) {
      s.x += s.vx * DT;
      s.y += s.vy * DT;
    }

    party.shots = party.shots.filter((s) => {
      if (
        s.x < -30 ||
        s.x > W + 30 ||
        s.y < -30 ||
        s.y > H + 30
      ) return false;

      // 파괴탄은 보스 탄환 제거
      if (s.breaker) {
        party.bullets = party.bullets.filter(
          (bl) => Math.hypot(bl.x - s.x, bl.y - s.y) > s.r + bl.r
        );
      }

      // 보스 피격
      if (Math.hypot(s.x - b.x, s.y - b.y) < BOSS_R + s.r) {
        b.hp -= s.dmg;
        party.score += s.dmg;

        const owner = party.players.get(s.owner);

        if (owner) {
          owner.dealt += s.dmg;
          owner.ult = Math.min(
            SKILL.ult.max,
            owner.ult + s.dmg * SKILL.ult.gain
          );
        }

        party.events.push([
          'bh',
          Math.round(s.x),
          Math.round(s.y),
          s.dmg,
        ]);

        return false;
      }

      return true;
    });

    // ---------- 승패 판정 ----------
    if (b.hp <= 0) {
      b.hp = 0;
      party.status = 'won';
      party.bonus = Math.round(healthRatio(party) * 1000);
      party.score += party.bonus;

      party.bullets = [];
      party.shots = [];
      party.wave = null;

    } else if (![...party.players.values()].some((p) => p.state !== 'out')) {
      party.status = 'lost';

      party.bullets = [];
      party.shots = [];
      party.wave = null;
    }
  }

  // ---------- 서버 틱 ----------
  let tickCount = 0;

  setInterval(() => {
    tickCount++;

    const now = Date.now();

    // 로비
    for (const p of lobby.values()) {
      movePlayer(p, now);
    }

    io.to('lobby').emit(
      'lobbyState',
      [...lobby.values()].map((p) => ({
        id: p.id,
        name: p.name,
        x: p.x,
        y: p.y,
        color: p.color,
      }))
    );

    if (tickCount % 30 === 0) {
      io.to('lobby').emit('parties', partiesList());
    }

    // 파티
    for (const party of parties.values()) {
      updateParty(party);

      const ratio = healthRatio(party);

      io.to(party.id).emit('partyState', {
        status: party.status,
        hostId: party.hostId,
        score: party.score,
        bonus: party.bonus,
        rank: rankOf(ratio),

        freeze: Math.max(0, party.freezeUntil - now),

        wave: party.wave
          ? [
              Math.round(party.wave.x),
              Math.round(party.wave.y),
              Math.round(party.wave.r),
            ]
          : null,

        players: [...party.players.values()].map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          x: p.x,
          y: p.y,
          hp: p.hp,
          lives: p.lives,
          state: p.state,
          inv: now < p.invUntil,
          cd1: Math.max(0, p.cd1At - now),
          cd2: Math.max(0, p.cd2At - now),
          dash: Math.max(0, p.dashCdAt - now),
          ult: Math.floor(p.ult),
          respawn:
            p.state === 'respawning'
              ? Math.max(0, p.respawnAt - now)
              : 0,
          dealt: Math.round(p.dealt),
        })),

        boss: party.boss && {
          x: party.boss.x,
          y: party.boss.y,
          hp: party.boss.hp,
          maxHp: party.boss.maxHp,
        },

        bullets: party.bullets.map((bl) => [
          Math.round(bl.x),
          Math.round(bl.y),
          bl.r,
          Math.round(bl.vx),
          Math.round(bl.vy),
        ]),

        shots: party.shots.map((s) => [
          Math.round(s.x),
          Math.round(s.y),
          s.r,
          s.breaker ? 1 : 0,
          Math.round(s.vx),
          Math.round(s.vy),
        ]),

        ev: party.events,
      });

      party.events = [];
    }
  }, TICK_MS);

  httpServer.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});