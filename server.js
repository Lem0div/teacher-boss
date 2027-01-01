// 소켓 / 파티 / 로비 처리만 하는 얇은 파일. 게임 규칙은 전부 game.js 에 있다.
const { createServer } = require('http');
const next = require('next');
const { Server } = require('socket.io');
const G = require('./game');
const LB = require('./leaderboard');

const dev = process.env.NODE_ENV !== 'production';
const port = process.env.PORT || 3000;
const app = next({ dev });
const handle = app.getRequestHandler();

const TICK_MS = 1000 / 30;
const DT = TICK_MS / 1000;

app.prepare().then(() => {
  // 순위표에도 히든 이름은 "개발자" 로
  const leaders = () => LB.all().map((e) => ({ ...e, players: e.players.map((p) => ({ ...p, name: G.shownName(p.name) })) }));
  require('./share').load(); // 코드 창에서 export 한 함수
  LB.load(); // 기다리지 않음: DB 가 느려도 게임은 바로 켜진다
  const httpServer = createServer((req, res) => handle(req, res));
  const io = new Server(httpServer);

  const lobby = new Map();
  const HOME_CD = { q: 1500, e: 2500, r: 6000 }; // lib/homeFx.ts 와 같은 값
  const parties = new Map();
  const pvp = G.createPvp(Date.now()); // 홈 교실에서 걸어 들어가는 PVP서버
  parties.set(pvp.id, pvp);

  const partiesList = () =>
    [...parties.values()].filter((p) => !p.pvp).map((p) => ({
      id: p.id,
      teacherName: p.teacher.name,
      teacherId: p.teacher.id,
      color: p.teacher.color,
      diff: p.diff.id,
      diffName: p.diff.name,
      count: p.players.size,
      max: G.C.MAX_PLAYERS,
      status: p.status,
    }));

  const makePartyId = () => {
    let id;
    do id = Math.random().toString(36).slice(2, 7);
    while (parties.has(id));
    return id;
  };

  const meta = () => ({
    teachers: G.TEACHERS.map(G.publicTeacher),
    jobs: G.JOBS.map(G.publicJob),
    diffs: G.DIFFS.map(G.publicDiff),
    config: G.clientConfig(),
  });

  const Room = require('./shared/room');
  const Home = require('./home')(G);
  const leaveParty = (socket, drop) => {
    const partyId = socket.data.partyId;
    if (!partyId) return;
    socket.data.partyId = null;
    socket.leave(partyId);
    const party = parties.get(partyId);
    if (!party) return;
    G.removePlayer(party, socket.id, drop);
    if (G.shouldDelete(party, Date.now())) parties.delete(partyId);
  };

  const partyOf = (socket) => parties.get(socket.data.partyId);

  io.on('connection', (socket) => {
    socket.emit('meta', meta());

    // ---------- 로비 ----------
    socket.on('enterLobby', ({ name, job } = {}) => {
      const j = G.jobFor(job, name);
      const me = {
        id: socket.id,
        name: G.freeName(name, [...lobby.values()].filter((p) => p.id !== socket.id).map((p) => p.name)),
        job: j.id,
        color: j.color,
        x: 100 + Math.random() * (Room.W - 480), // 오른쪽 벽의 PVP 문에서 떨어진 곳
        y: Room.TOP + 40 + Math.random() * (Room.H - Room.TOP - 160),
        cds: {},
      };
      Home.join(me);
      lobby.set(socket.id, me);
      socket.join('lobby');
      socket.emit('parties', partiesList());
      socket.emit('leaderboard', leaders());
    });

    socket.on('lobbyJob', (job) => {
      const p = lobby.get(socket.id);
      if (!p) return;
      const j = G.jobFor(job, p.name);
      p.job = j.id;
      p.color = j.color;
    });

    // 홈 교실은 구경하는 곳이라 각자 화면의 위치를 그대로 쓴다
    socket.on('lobbyAt', (x, y, ep) => {
      const p = lobby.get(socket.id);
      if (!p || p.dead || p.ctl || (ep || 0) !== p.ep || !Number.isFinite(x) || !Number.isFinite(y)) return;
      p.x = Math.max(10, Math.min(Room.W - 10, x));
      p.y = Math.max(Room.TOP, Math.min(Room.H - 10, y));
    });
    // PVP 상태일 때 겨누는 방향 (자동 공격)
    socket.on('lobbyAim', (ang) => {
      const p = lobby.get(socket.id);
      if (p) p.aim = Number.isFinite(ang) ? ang : null;
    });
    // 교실의 코드 창: 조종할 때 쓰는 방향키, 돌진(dash), 끝내기(stop)
    socket.on('lobbyKeys', (keys) => {
      const p = lobby.get(socket.id);
      if (p) Home.input(p, keys);
    });
    socket.on('lobbyDrive', (k) => {
      const p = lobby.get(socket.id);
      if (p) Home.drive(lobby, p, k, Date.now());
    });
    // 빌더의 R 메뉴
    socket.on('homeCmd', (cmd, arg) => Home.command(lobby, socket.id, String(cmd), String(arg || ''), Date.now()));
    // 홈에서 쓰는 스킬: 이펙트를 같이 보여준다. 피해는 PVP 상태일 때만 (home.js)
    socket.on('lobbySkill', (key, ang) => {
      const p = lobby.get(socket.id);
      const now = Date.now();
      if (!p || !Object.hasOwn(HOME_CD, key) || !Number.isFinite(ang) || now < (p.cds[key] || 0)) return;
      if (p.dead || (key === 'r' && Home.canUse(p))) return;
      p.cds[key] = now + HOME_CD[key] * 0.8; // 전송이 들쭉날쭉해도 막히지 않게 조금 여유
      socket.to('lobby').emit('lobbyFx', p.id, key, ang, p.x, p.y, p.job);
      Home.skill(lobby, p, key, ang, now);
    });

    // ---------- 파티 ----------
    socket.on('createParty', ({ teacherId, diff } = {}, cb) => {
      const me = lobby.get(socket.id);
      if (!G.canPick(teacherId, me && me.name)) return cb && cb({ error: '선생님을 골라줘' });
      const id = makePartyId();
      const party = G.createParty(id, teacherId, diff, Date.now());
      if (!party) return cb && cb({ error: '선생님을 골라줘' });
      parties.set(id, party);
      io.to('lobby').emit('parties', partiesList());
      cb && cb({ id });
    });

    socket.on('joinParty', ({ partyId, name, job, perk, key } = {}, cb) => {
      const party = parties.get(partyId);
      if (!party) return cb && cb({ error: '없는 파티야' });
      const res = G.addPlayer(party, socket.id, name, job, perk, key);
      if (res.error) return cb && cb({ error: res.error });

      socket.leave('lobby');
      lobby.delete(socket.id);
      socket.join(partyId);
      socket.data.partyId = partyId;

      cb && cb({ ok: true, teacher: party.pvp ? undefined : G.publicTeacher(party.teacher), diff: G.publicDiff(party.diff), skills: party.pvp ? G.PVP.publicSkills : undefined, ...meta() });
    });

    socket.on('partyInput', (input) => G.setInput(partyOf(socket), socket.id, input));
    socket.on('at', (seq, ep, x, y) => G.moveTo(partyOf(socket), socket.id, seq, ep, x, y, Date.now()));
    socket.on('shoot', ({ angle } = {}) => G.shoot(partyOf(socket), socket.id, angle));
    socket.on('stopShoot', () => G.stopShoot(partyOf(socket), socket.id));
    socket.on('dash', () => {
      const party = partyOf(socket);
      if (party) G.dash(party, socket.id, Date.now());
    });
    socket.on('skill', ({ key, angle } = {}) => {
      const party = partyOf(socket);
      if (party && typeof key === 'string' && /^[qertzxcv]$/.test(key)) G.skill(party, socket.id, key, angle, Date.now());
    });

    // 빌더의 코드 창. 할 수 있는 일은 devtool.js 에 적힌 것뿐이다
    socket.on('bug', () => G.bug(partyOf(socket), socket.id, Date.now())); // PVP: 특수 보스를 막는 기술
    socket.on('codeOpen', (on) => {
      const p = lobby.get(socket.id);
      if (p) p.coding = !!on && Home.canUse(p);
      else G.codeOpen(partyOf(socket), socket.id, !!on);
    });
    // 코드에서 쓰는 마우스: 맵 위치, 누르고 있는지, 방금 눌렀는지
    socket.on('codeMouse', (x, y, down, click) => {
      const p = lobby.get(socket.id);
      if (p) Home.CODE.mouse(p, x, y, down, click);
      else G.codeMouse(partyOf(socket), socket.id, x, y, down, click);
    });
    // 직접 만든 스킬의 키
    socket.on('codeKey', (k) => {
      const p = lobby.get(socket.id);
      if (p) Home.CODE.press(lobby, p, k, Date.now());
      else G.codeKey(partyOf(socket), socket.id, k, Date.now());
    });
    socket.on('code', (text) => {
      const p = lobby.get(socket.id);
      if (p) Home.CODE.code(lobby, p, text, Date.now());
      else G.code(partyOf(socket), socket.id, text, Date.now());
    });
    socket.on('codeInfo', (cb) => {
      if (typeof cb !== 'function' || Date.now() - (socket.data.infoAt || 0) < 150) return;
      socket.data.infoAt = Date.now();
      const p = lobby.get(socket.id);
      cb(p ? Home.CODE.info(lobby, p, Date.now()) : G.codeInfo(partyOf(socket), socket.id, Date.now()));
    });

    // PVP: 보스 하기, 보스 꾸미기(선생님 모습, 스킬 6개), 보스 조준과 스킬
    const pvpOf = () => (partyOf(socket) === pvp ? pvp : null);
    socket.on('bossPower', (key) => pvpOf() && G.bossPower(pvp, socket.id, key));
    socket.on('pvpBoss', (on) => pvpOf() && G.PVP.claim(pvp, socket.id, !!on));
    socket.on('pvpSet', (o) => pvpOf() && G.PVP.choose(pvp, socket.id, o || {}));
    socket.on('bossAim', (x, y) => pvpOf() && G.PVP.aim(pvp, socket.id, x, y));
    socket.on('bossSkill', (i, x, y) => pvpOf() && G.PVP.press(pvp, socket.id, i, x, y));

    // Spelling Bee: 키보드로 친 글자 하나
    socket.on('type', (ch) => G.typeKey(partyOf(socket), socket.id, ch));

    socket.on('startParty', (cb) => {
      const party = partyOf(socket);
      if (!party || party.hostId !== socket.id || party.status !== 'waiting') return;
      const res = G.start(party, Date.now());
      if (typeof cb === 'function') cb(res);
    });

    socket.on('restartParty', () => {
      const party = partyOf(socket);
      if (party && party.hostId === socket.id) G.restart(party);
    });

    socket.on('leaveParty', () => leaveParty(socket));

    // 왕복 지연 측정용
    // rtt: 클라이언트가 잰 왕복 시간(ms). 피격을 그 사람 화면 기준으로 판정하는 데 쓴다
    socket.on('png', (rtt, cb) => {
      G.setLag(partyOf(socket), socket.id, rtt);
      if (typeof cb === 'function') cb();
    });

    socket.on('disconnect', () => {
      lobby.delete(socket.id);
      leaveParty(socket, true);
    });
  });

  // ---------- 서버 틱 ----------
  let tickCount = 0;
  setInterval(() => {
    tickCount++;
    const now = Date.now();

    Home.update(lobby, now, DT);
    const world = Home.view();
    if (world) io.to('lobby').emit('home', world);
    io.to('lobby').emit(
      'lobbyState',
      [...lobby.values()].map((p) => ({ id: p.id, name: G.shownName(p.name), dev: G.isDev(p.name) || undefined, x: p.x, y: p.y, color: p.color, job: p.job, ...Home.extra(p, now) }))
    );

    let removed = false;
    for (const party of parties.values()) {
      if (G.shouldDelete(party, now)) {
        parties.delete(party.id);
        removed = true;
        continue;
      }
      const was = party.status;
      G.update(party, now, DT);
      if (was === 'playing' && party.status !== 'playing' && !party.pvp && !party.teacher.dummy && ![...party.players.values()].some((p) => p.job.hidden) && LB.add(G.result(party, now))) io.to('lobby').emit('leaderboard', leaders());
      io.to(party.id).emit('partyState', G.snapshot(party, now));
      party.events = [];
    }

    if (removed || tickCount % 30 === 0) io.to('lobby').emit('parties', partiesList());
    if (tickCount % 30 === 0) io.to('lobby').emit('pvpCount', G.PVP.size(pvp));
  }, TICK_MS);

  httpServer.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
