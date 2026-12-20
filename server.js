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

const PLAYER_SPEED = 220;
const PLAYER_R = 10;
const MAX_LIVES = 3;
const INVINCIBLE_MS = 1500;
const SHOT_COOLDOWN = 250;
const SHOT_SPEED = 600;
const BOSS_R = 40;
const MAX_PLAYERS = 6;
const COLORS = ['#4fc3f7', '#81c784', '#ffb74d', '#ba68c8', '#f06292', '#fff176'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const publicTeacher = ({ id, name, subject, color, hp, desc }) => ({ id, name, subject, color, hp, desc });
const emptyInput = () => ({ up: false, down: false, left: false, right: false });

function movePlayer(p) {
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

app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));
  const io = new Server(httpServer);

  const lobby = new Map(); // socketId -> player
  const parties = new Map(); // partyId -> party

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

  const resetPartyToWaiting = (party) => {
    party.status = 'waiting';
    party.bullets = [];
    party.shots = [];
    party.boss = null;
    let i = 0;
    for (const p of party.players.values()) {
      p.lives = MAX_LIVES;
      p.invUntil = 0;
      p.x = 150 + i * 100;
      p.y = H - 80;
      i++;
    }
  };

  const startParty = (party) => {
    resetPartyToWaiting(party);
    const n = party.players.size;
    const maxHp = Math.round(party.teacher.hp * (1 + 0.5 * (n - 1)));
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
    if (party.hostId === socket.id) party.hostId = party.players.keys().next().value;
  };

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
      });
      io.to('lobby').emit('parties', partiesList());
      cb && cb({ id });
    });

    // ---------- 파티 ----------
    socket.on('joinParty', ({ partyId, name } = {}, cb) => {
      const party = parties.get(partyId);
      if (!party) return cb && cb({ error: '없는 파티야' });
      if (!party.players.has(socket.id)) {
        if (party.status !== 'waiting') return cb && cb({ error: '이미 시작된 파티야' });
        if (party.players.size >= MAX_PLAYERS) return cb && cb({ error: '파티가 꽉 찼어' });
      }
      socket.leave('lobby');
      lobby.delete(socket.id);
      socket.join(partyId);
      socket.data.partyId = partyId;

      const used = new Set([...party.players.values()].map((p) => p.color));
      const color = COLORS.find((c) => !used.has(c)) || COLORS[0];
      party.players.set(socket.id, {
        id: socket.id,
        name: String(name || '익명').slice(0, 12),
        color,
        x: 150 + party.players.size * 100,
        y: H - 80,
        lives: MAX_LIVES,
        invUntil: 0,
        lastShot: 0,
        input: emptyInput(),
      });
      if (!party.hostId) party.hostId = socket.id;
      cb && cb({ ok: true, teacher: publicTeacher(party.teacher), W, H });
    });

    socket.on('partyInput', (input) => {
      const party = parties.get(socket.data.partyId);
      const p = party && party.players.get(socket.id);
      if (p) p.input = sanitizeInput(input);
    });

    socket.on('shoot', ({ angle } = {}) => {
      const party = parties.get(socket.data.partyId);
      const p = party && party.players.get(socket.id);
      if (!party || !p || party.status !== 'playing' || p.lives <= 0) return;
      if (typeof angle !== 'number' || !isFinite(angle)) return;
      const now = Date.now();
      if (now - p.lastShot < SHOT_COOLDOWN) return;
      p.lastShot = now;
      party.shots.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * SHOT_SPEED,
        vy: Math.sin(angle) * SHOT_SPEED,
      });
    });

    socket.on('startParty', () => {
      const party = parties.get(socket.data.partyId);
      if (party && party.hostId === socket.id && party.status === 'waiting') startParty(party);
    });

    socket.on('restartParty', () => {
      const party = parties.get(socket.data.partyId);
      if (party && party.hostId === socket.id && (party.status === 'won' || party.status === 'lost')) {
        resetPartyToWaiting(party);
      }
    });

    socket.on('disconnect', () => {
      lobby.delete(socket.id);
      leaveParty(socket);
    });
  });

  // ---------- 보스 패턴 ----------
  function firePattern(party, pat, mult) {
    const b = party.boss;
    const alive = [...party.players.values()].filter((p) => p.lives > 0);
    const sp = pat.speed * mult.bullet;
    const r = pat.r || 6;
    const push = (x, y, ang, s) =>
      party.bullets.push({ x, y, vx: Math.cos(ang) * s, vy: Math.sin(ang) * s, r });

    switch (pat.type) {
      case 'ring': {
        const off = Math.random() * Math.PI * 2;
        for (let i = 0; i < pat.n; i++) push(b.x, b.y, off + (i / pat.n) * Math.PI * 2, sp);
        break;
      }
      case 'aim': {
        if (!alive.length) break;
        const t = alive[Math.floor(Math.random() * alive.length)];
        const base = Math.atan2(t.y - b.y, t.x - b.x);
        for (let i = 0; i < pat.count; i++) {
          push(b.x, b.y, base + (i - (pat.count - 1) / 2) * pat.spread, sp);
        }
        break;
      }
      case 'fan': {
        for (let i = 0; i < pat.n; i++) {
          push(b.x, b.y, Math.PI / 2 + (i - (pat.n - 1) / 2) * pat.spread, sp);
        }
        break;
      }
      case 'rain': {
        for (let i = 0; i < pat.n; i++) {
          push(Math.random() * W, -10, Math.PI / 2 + (Math.random() - 0.5) * 0.2, sp);
        }
        break;
      }
      case 'spiral': {
        b.spiral = { left: pat.count || 40, timer: 0, ang: Math.random() * Math.PI * 2, speed: sp, r };
        break;
      }
    }
  }

  function updateParty(party) {
    for (const p of party.players.values()) {
      if (p.lives > 0) movePlayer(p);
    }
    if (party.status !== 'playing') return;

    const b = party.boss;
    const teacher = party.teacher;
    const mult = b.hp < b.maxHp / 2 ? { cd: 0.7, bullet: 1.2 } : { cd: 1, bullet: 1 };

    b.t += DT;
    b.x = W / 2 + Math.sin(b.t * 0.6 * teacher.speed) * 250;
    b.y = 90 + Math.sin(b.t * 1.1) * 20;

    b.cd -= DT;
    if (b.cd <= 0) {
      const pat = teacher.patterns[b.idx % teacher.patterns.length];
      firePattern(party, pat, mult);
      b.idx++;
      b.cd = pat.cooldown * mult.cd;
    }

    if (b.spiral && b.spiral.left > 0) {
      const s = b.spiral;
      s.timer -= DT;
      if (s.timer <= 0) {
        s.timer = 0.06;
        for (let k = 0; k < 2; k++) {
          const a = s.ang + k * Math.PI;
          party.bullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, r: s.r });
        }
        s.ang += 0.35;
        s.left--;
      }
    }

    for (const bl of party.bullets) {
      bl.x += bl.vx * DT;
      bl.y += bl.vy * DT;
    }
    party.bullets = party.bullets.filter(
      (bl) => bl.x > -40 && bl.x < W + 40 && bl.y > -40 && bl.y < H + 40
    );

    const now = Date.now();
    for (const p of party.players.values()) {
      if (p.lives <= 0 || now < p.invUntil) continue;
      for (let i = 0; i < party.bullets.length; i++) {
        const bl = party.bullets[i];
        if (Math.hypot(bl.x - p.x, bl.y - p.y) < bl.r + PLAYER_R) {
          p.lives--;
          p.invUntil = now + INVINCIBLE_MS;
          party.bullets.splice(i, 1);
          break;
        }
      }
    }

    for (const s of party.shots) {
      s.x += s.vx * DT;
      s.y += s.vy * DT;
    }
    party.shots = party.shots.filter((s) => {
      if (s.x < -20 || s.x > W + 20 || s.y < -20 || s.y > H + 20) return false;
      if (Math.hypot(s.x - b.x, s.y - b.y) < BOSS_R) {
        b.hp -= 1;
        return false;
      }
      return true;
    });

    if (b.hp <= 0) {
      b.hp = 0;
      party.status = 'won';
      party.bullets = [];
      party.shots = [];
    } else if (![...party.players.values()].some((p) => p.lives > 0)) {
      party.status = 'lost';
      party.bullets = [];
      party.shots = [];
    }
  }

  let tickCount = 0;
  setInterval(() => {
    tickCount++;

    for (const p of lobby.values()) movePlayer(p);
    io.to('lobby').emit(
      'lobbyState',
      [...lobby.values()].map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, color: p.color }))
    );
    if (tickCount % 30 === 0) io.to('lobby').emit('parties', partiesList());

    const now = Date.now();
    for (const party of parties.values()) {
      updateParty(party);
      io.to(party.id).emit('partyState', {
        status: party.status,
        hostId: party.hostId,
        players: [...party.players.values()].map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          x: p.x,
          y: p.y,
          lives: p.lives,
          inv: now < p.invUntil,
        })),
        boss: party.boss && {
          x: party.boss.x,
          y: party.boss.y,
          hp: party.boss.hp,
          maxHp: party.boss.maxHp,
        },
        bullets: party.bullets.map((b) => [Math.round(b.x), Math.round(b.y), b.r]),
        shots: party.shots.map((s) => [Math.round(s.x), Math.round(s.y)]),
      });
    }
  }, TICK_MS);

  httpServer.listen(port, () => console.log(`> Ready on http://localhost:${port}`));
});
