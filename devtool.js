// 빌더의 코드 창 (R, 언제나). 여기 적힌 것만 읽고 바꿀 수 있다. 말은 shared/script.js 가 해석한다
const { INF, ScriptError, show } = require('./shared/script');
const Gun = require('./shared/gun');
const TRICK = require('./trick');
const MAX_SHOTS = 300;
// PVP 에서 도전자 팀이 같이 쓰는 막는 기술: 빌더는 버그발생, 네크로맨서는 해골 무효화, kk킬러는 룰렛 부수기. 특수 보스는 평소 tough 배, 버그 중에는 weak 배로 아프다
const BUG = { first: 10, secs: 8, cd: 20, tough: { builder: 0.25, necro: 0.4, kk: 0.4 }, weak: 3 };
const CTL = { ms: 2500, rest: 5000 }; // 코드 보스가 도전자를 조종하는 시간과 그 뒤 못 하는 시간

module.exports = ({ SUMMON, C, exec, MORE, KK, NECRO, killCheck, surviving, shownName, clearShow, pvp }) => {
  const reset = (p) => {
    p.mod = { damage: 1, speed: 1 };
    p.gun = null;
    RUN.reset(p);
    p.ctl = null; // PVP 코드 보스가 조종하는 중 { mode, until }
    TRICK.resetPlayer(p);
    p.ctlFree = 0; // 이때까지는 다시 조종 못 한다
  };
  const fresh = () => ({ damage: 1, speed: 1, cooldown: 1, attack: true, guard: true, bulletSpeed: 1, bulletSize: 1 });
  const resetParty = (party) => {
    party.mod = fresh();
    party.trick = TRICK.fresh();
    party.bug = { on: false, until: 0, at: BUG.first };
    party.cap = Infinity; // 코드 보스가 코드로 회복할 수 있는 한계
  };

  // ---------- 상대의 움직임 ----------
  const MOVES = [['"stop"', '제자리에 세우기'], ['"follow"', '나를 따라오기'], ['"away"', '나한테서 도망가기'], ['"circle"', '내 둘레를 빙글빙글'], ['"shake"', '좌우로 왔다 갔다'], ['"left"', '왼쪽으로만'], ['"right"', '오른쪽으로만'], ['"up"', '위로만'], ['"down"', '아래로만']];
  const NAMES = MOVES.map((v) => v[0].slice(1, -1));
  const modeOf = (v, more = []) => {
    const all = ['normal', ...NAMES, ...more];
    if (!all.includes(v)) throw new ScriptError('ValueError', `움직임은 ${all.map((k) => `"${k}"`).join(', ')} 중에 골라요`);
    return v;
  };
  const { goal } = TRICK;
  // 보스가 갈 곳 (b.mv = { mode, id } 또는 { x, y })
  function path(party) {
    const b = party.boss;
    const { mode, id: who, x, y } = b.mv;
    if (mode) {
      const me = party.players.get(who);
      return me ? goal(mode, b, me, party.bt) : [b.x, b.y];
    }
    if (Math.hypot(b.x - x, b.y - y) < 6) b.mv = null;
    return [x, y];
  }
  // 조종당하는 도전자의 방향키. 조종이 아니면 null
  function steer(party, p, now) {
    if (!p.ctl) return null;
    if (p.ctl.mode === 'drive') {
      // 빌더의 control: 내 몸은 가만히 있고, 조종당하는 친구는 빌더의 방향키로 움직인다
      const by = party.players.get(p.ctl.by);
      if (!by || !by.drive || !party.boss || party.show || party.status !== 'playing') {
        if (by && by.drive) TRICK.release(party, by);
        else {
          p.ctl = null;
          p.ep++;
        }
        return null;
      }
      p.autoAt = 0;
      return by === p ? {} : by.input;
    }
    if (now >= p.ctl.until || !party.boss || party.show || bugged(party)) {
      p.ctl = null;
      p.ep++; // 화면이 서버의 위치에서 다시 시작하게
      return null;
    }
    p.autoAt = 0;
    const i = p.input;
    if (p.ctl.mode === 'reverse') return { up: i.down, down: i.up, left: i.right, right: i.left };
    const [x, y] = goal(p.ctl.mode, p, party.boss, party.bt);
    return { left: x < p.x - 8, right: x > p.x + 8, up: y < p.y - 8, down: y > p.y + 8 };
  }

  // ---------- PVP 버그발생 ----------
  const bugged = (party) => !!party.bug && party.bug.on;
  const wound = (party) => (!party.pvp || !party.kind ? 1 : bugged(party) ? BUG.weak : BUG.tough[party.kind]);
  function bug(party, p, now) {
    if (!party || !party.pvp || !party.kind || !party.bossP || party.status !== 'playing' || !party.boss || party.boss.intro > 0) return false;
    if (!p || p.state !== 'alive' || party.bug.on || party.bt < party.bug.at) return false;
    const b = party.boss;
    const boss = party.bossP;
    const from = Math.max(party.bt, b.trans); // 페이즈가 바뀌는 무적 시간은 빼고 센다
    party.bug = { on: true, until: from + BUG.secs, at: from + BUG.secs + BUG.cd };
    party.mod = fresh();
    boss.jobs = [];
    boss.coding = false;
    for (const q of party.players.values()) q.mod.speed = 1;
    if (party.show) clearShow(party);
    party.events.push(['bug', Math.round(b.x), Math.round(b.y), shownName(p.name), BUG.secs]);
    pvp().broken(party);
    if (party.kind === 'builder') say(party, boss, `BugError: ${shownName(p.name)} 이(가) 버그를 냈어요. ${BUG.secs}초 동안 코드를 못 써요`, 1);
    return true;
  }
  // [버그가 끝날 때까지, 다시 쓸 때까지] 초
  const bugView = (party) => [party.bug.on ? Math.max(0.1, Math.round((party.bug.until - party.bt) * 10) / 10) : 0, Math.max(0, Math.round((party.bug.at - party.bt) * 10) / 10)];
  const { tagAttrs, tintAttr, mouseRoots, cutList, freezeRoot, effectRoot, holdShot } = require('./runner');
  // 사람을 얼리기. 움직임과 대시만 막는다
  const haltPlayer = (party, q, s, now) => {
    if (q.state !== 'alive') return;
    if (q.drive) TRICK.release(party, q);
    const by = q.ctl && q.ctl.mode === 'drive' && party.players.get(q.ctl.by);
    if (by && by.drive) TRICK.release(party, by);
    q.dashLeft = 0;
    q.ctl = { mode: 'stop', until: now + Math.min(30, s) * 1000 };
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // 최대 체력. 줄이면 지금 체력도 거기까지 준다
  const maxOf = (o, k, base) => ({ d: '최대 체력', vals: [['100', ''], ['99999', '엄청 단단하게']], get: () => o[k] ?? base ?? o.hp, set: (v) => { o[k] = clamp(v, 1, 1e15); o.hp = Math.min(o.hp, o[k]); } });
  const id = (name) => (String(name).trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || '이름없음').replace(/^(\d)/, '_$1');

  // 숫자 하나: o[k] 를 [a, b] 안에서 바꾼다
  const field = (d, o, k, a, b, vals, after) => ({ d, vals, get: () => o[k], set: (v) => { o[k] = clamp(Number(v), a, b); after && after(o[k]); } });
  const read = (d, get) => ({ d, get });
  const HPS = [['1', '한 대만 치면 끝'], ['100', ''], ['99999', '엄청 단단하게'], ['inf', '무한']];
  const MULS = [['1', '원래대로'], ['2', '2배'], ['10', '10배'], ['1000', '1000배'], ['0', '없애기']];
  const SECS = [['3', '3초'], ['10', '10초'], ['999', '아주 오래'], ['0', '바로 끝']];

  // PVP 코드 보스가 만질 수 있는 것. 도전자를 바로 쓰러뜨릴 수는 없고, 바꾼 것은 버그가 나면 전부 풀린다
  function bossWorld(party, p, now) {
    const b = party.boss;
    const m = party.mod;
    const print = (msg) => say(party, p, String(msg).slice(0, 300), 0);
    const no = (why) => {
      if (p.again) return; // while 로 도는 중에는 조용히
      say(party, p, why, 1);
    };
    // 조종: 한 번에 2.5초, 끝나고 5초는 못 한다
    const control = (q, fn) => {
      if (q.state !== 'alive') return no(`${shownName(q.name)} 은(는) 지금 쓰러져 있어요`);
      if (now < q.ctlFree && q.ctlTick !== now) return no(`${shownName(q.name)} 은(는) ${Math.ceil((q.ctlFree - now) / 1000)}초 뒤에 다시 조종할 수 있어요`);
      if (party.show) return no('특별 능력 중에는 조종할 수 없어요');
      q.ctlTick = now; // 같은 순간의 x, y 는 같이 바꿀 수 있게
      fn();
    };
    const drag = (q, x, y) => control(q, () => {
      q.x = clamp(x, 20, C.W - 20);
      q.y = clamp(y, 20, C.H - 20);
      q.ep++;
      q.bud = 0;
      q.ctlFree = now + CTL.rest;
      q.invUntil = Math.max(q.invUntil, now + 500);
    });
    const foe = (q, name) => ({
      name,
      attrs: {
        move: {
          d: '움직임 (2.5초 동안)', text: true, vals: [['"reverse"', '방향키 반대로'], ...MOVES], get: () => (q.ctl ? q.ctl.mode : 'normal'),
          set: (v) => {
            modeOf(v, ['reverse']);
            if (v === 'normal') return void (q.ctl && (q.ctl.until = 0));
            control(q, () => {
              q.ctl = { mode: v, until: now + CTL.ms };
              q.ctlFree = now + CTL.ms + CTL.rest;
              q.dashLeft = 0;
              party.events.push(['ctl', q.id, v]);
            });
          },
        },
        speed: field('이동 속도 (0.6~1.5배)', q.mod, 'speed', 0.6, 1.5, [['0.6', '제일 느리게'], ['1', '원래대로']]),
        x: { d: '가로 위치 (0~1600)', vals: [['800', '가운데'], ['me.x', '내 자리']], get: () => q.x, set: (v) => drag(q, v, q.y) },
        y: { d: '세로 위치 (0~1200)', vals: [['600', '가운데'], ['me.y', '내 자리']], get: () => q.y, set: (v) => drag(q, q.x, v) },
        hp: read('체력 (보기만)', () => q.hp),
      },
    });
    const jump = (x, y) => {
      if (party.bt < p.teleAt && p.teleTick !== now) return no(`순간 이동은 ${Math.ceil(p.teleAt - party.bt)}초 뒤에 할 수 있어요`);
      if (b.act || party.show) return no('기술을 쓰는 중에는 순간 이동을 못 해요');
      p.teleTick = now;
      p.teleAt = party.bt + 4;
      b.x = clamp(x, C.BOSS_R + 8, C.W - C.BOSS_R - 8);
      b.y = clamp(y, C.BOSS_R + 8, C.H - C.BOSS_R - 8);
      p.ep++;
      p.bud = 0;
    };
    const bulk = (d, k, a, z, vals, on) => ({ d, vals, get: () => m[k], set: (v) => { const n = clamp(v, a, z); on(n / m[k]); m[k] = n; } });
    const roots = {
      me: {
        name: 'me', d: '나 (보스)',
        attrs: {
          hp: { d: '체력 (버그 때 다친 만큼은 회복 안 됨)', vals: [['me.max_hp', '끝까지 회복']], get: () => b.hp, set: (v) => (b.hp = clamp(v, 1, Math.max(b.hp, Math.min(b.maxHp, party.cap)))) },
          max_hp: read('최대 체력', () => b.maxHp),
          damage: field('주는 데미지 (0.5~2배)', m, 'damage', 0.5, 2, [['2', '제일 세게'], ['1', '원래대로']]),
          speed: field('이동 속도 (0.5~2배)', m, 'speed', 0.5, 2, [['2', '제일 빠르게'], ['1', '원래대로']]),
          cooldown: field('1~6번 스킬 쿨타임 (0.5~1배)', m, 'cooldown', 0.5, 1, [['0.5', '절반'], ['1', '원래대로']]),
          x: { d: '가로 위치 (0~1600, 4초에 한 번)', vals: [['800', '가운데']], get: () => b.x, set: (v) => jump(v, b.y) },
          y: { d: '세로 위치 (0~1200, 4초에 한 번)', vals: [['600', '가운데']], get: () => b.y, set: (v) => jump(b.x, v) },
          phase: read('지금 페이즈', () => b.phase + 1),
        },
      },
      enemy: { name: 'enemy', d: '도전자들', probe: p, items: () => [...party.players.values()].map((q) => foe(q, id(shownName(q.name)))), item: (q) => foe(q, 'enemy'), attrs: {} },
      bullets: {
        name: 'bullets', d: '내가 쏜 탄',
        attrs: {
          speed: bulk('탄 속도 (0.5~1.6배)', 'bulletSpeed', 0.5, 1.6, [['1.6', '제일 빠르게'], ['1', '원래대로']], (k) => party.bullets.forEach((q) => { q.vx *= k; q.vy *= k; })),
          size: bulk('탄 크기 (0.5~2배)', 'bulletSize', 0.5, 2, [['2', '제일 크게'], ['1', '원래대로']], (k) => party.bullets.forEach((q) => (q.r = Math.max(1, Math.round(q.r * k))))),
          count: read('지금 몇 개', () => party.bullets.length),
        },
      },
      print: { d: '글자 띄우기', call: (...a) => print(a.map(show).join(' ')) },
      stop: { d: '돌고 있는 코드 다 끄기', noarg: true, call: () => { for (const j of p.jobs) j.dead = true; print('다 껐어요'); } },
      help: { d: '쓸 수 있는 것 보기', noarg: true, call: () => { for (const [k, r] of Object.entries(roots)) print(`${k}${r.call ? '( )' : ''}  ${r.d}`); } },
    };
    for (const q of party.players.values()) {
      let k = id(shownName(q.name));
      while (Object.hasOwn(roots.enemy.attrs, k)) k += '_2';
      roots.enemy.attrs[k] = { d: '도전자', ...foe(q, k) };
    }
    const wheel = (key, d) => ({ d, noarg: true, call: () => { const why = pvp().spin(party, key); if (why) no(why); } });
    roots.kk = { name: 'kk', d: 'kk킬러의 룰렛', attrs: { damage: wheel('q', '데미지 룰렛 (최고 2.5배, 2.5초에 한 번)'), speed: wheel('e', '이동 속도와 쿨타임 룰렛 (2.5초에 한 번)') } };
    for (const w of pvp().WORDS)
      roots[w.id] = {
        d: w.d, noarg: true, top: true,
        call: (x, y) => {
          if ([x, y].some((v) => v !== undefined && typeof v !== 'number')) throw new ScriptError('TypeError', `${w.id}(가로, 세로) 에는 숫자를 넣어요`);
          const why = pvp().word(party, w.skill, x, y);
          if (why) no(why);
        },
      };
    return { roots, vars: p.vars, print };
  }

  const short = (k) => k.name.replace(' 선생님', '').replace('악몽 ', '');
  function world(party, p, now) {
    if (party.pvp) return bossWorld(party, p, now);
    const b = party.boss;
    const m = party.mod;
    const player = (q, name) => ({
      name,
      halt: (s) => haltPlayer(party, q, s, party.now ?? now),
      pos: q,
      put: (x, y) => tele(q, x, y),
      drive: { k: 'p', o: q, name: q === p ? '나' : shownName(q.name) },
      attrs: {
        hp: {
          d: '체력', vals: HPS, get: () => q.hp,
          set: (v) => {
            if (q.state !== 'alive') throw new ScriptError('ValueError', `${name} 은(는) 지금 쓰러져 있어요`);
            q.hp = clamp(v, q === p ? 0 : 1, INF); // 친구를 0으로 만들 수는 없다
            q.maxHp = Math.max(q.maxHp, q.hp);
            killCheck(party, q, now);
          },
        },
        max_hp: field('최대 체력', q, 'maxHp', 1, INF, HPS, (v) => (q.hp = Math.min(q.hp, v))),
        lives: field('목숨', q, 'lives', 1, 99, [['3', ''], ['99', '아주 많이']]),
        damage: field('주는 데미지 (배)', q.mod, 'damage', 0, INF, [...MULS, ['inf', '무한 (한 방)']], (v) => pierce(v)),
        speed: field('이동 속도 (배)', q.mod, 'speed', 0.1, 6, [['1', '원래대로'], ['2', '2배'], ['6', '제일 빠르게']]),
        invincible: { d: '무적 (초)', vals: SECS, get: () => Math.max(0, (q.invUntil - now) / 1000), set: (v) => (q.invUntil = now + clamp(v, 0, 1e6) * 1000) },
        angle: read('마우스 쪽 각도 (0~360)', () => ((((q.shootAngle ?? 0) * 180) / Math.PI) + 360) % 360),
        x: { d: '가로 위치 (0~1600)', vals: [['800', '가운데']], get: () => q.x, set: (v) => tele(q, v, q.y) },
        y: { d: '세로 위치 (0~1200)', vals: [['600', '가운데']], get: () => q.y, set: (v) => tele(q, q.x, v) },
        size: field('크기 (배). 맞는 범위도 같이', q, 'size', 0.3, 6, SIZES),
        look: lookOf(() => q.look, (v) => (q.look = v)),
        say: sayOf('p', () => q.id),
        ...tagAttrs(() => q.tag, (t) => (q.tag = t)),
        ...tintAttr(() => q.tint, (c) => (q.tint = c)),
      },
    });
    const SIZES = [['0.4', '꼬마'], ['1', '원래대로'], ['3', '거인']];
    const LOOKS = [...SUMMON.KINDS.filter((k) => k.look).map((k) => [`"${short(k)}"`, `${k.name} 모습으로`]), ['"normal"', '원래대로']];
    const lookOf = (get, set) => ({
      d: '변신 (모습만 바뀜)', text: true, vals: LOOKS, get: () => get() || 'normal',
      set: (v) => {
        const k = v === 'normal' || v === '' ? null : SUMMON.find(v);
        if (k !== null && !(k && k.look)) throw new ScriptError('ValueError', `그런 모습은 없어요. "수학", "해골", "로봇", "normal" 처럼 써요`);
        set(k ? k.look : '');
      },
    });
    const sayOf = (kind, who) => ({
      d: '말풍선 띄우기', vals: [['"숙제 없다!"', ''], ['"살려줘"', '']],
      call: (v = '') => void (party.events.filter((e) => e[0] === 'bub').length < 12 && party.events.push(['bub', kind, who(), show(v).slice(0, 30)])),
    });
    const tele = (q, x, y) => {
      q.x = clamp(x, 20, C.W - 20);
      q.y = clamp(y, 20, C.H - 20);
      q.ep++;
      q.bud = 0;
    };

    // inf 데미지를 쓰면 보스의 보호(1초에 깎이는 양 제한, 버티기, 페이즈 전환 무적)를 끈다. 안 끄면 inf 가 안 먹힌다
    const pierce = (v) => {
      if (v < INF || !m.guard) return;
      m.guard = false;
      say(party, p, `inf 라서 enemy.${bossName}.guard 를 False 로 바꿨어요. 이제 한 방!`, 0);
    };
    const bossName = id(party.teacher.name);
    // delete 가 하는 일. del 이 있는 것만 지울 수 있다
    const gone = (x, y, what, big) => party.events.push(['del', Math.round(x), Math.round(y), what, big ? 1 : 0]);
    const wipe = () => { gone(b.x, b.y, bossName, true); b.hp = 0; };
    const boss = {
      name: bossName,
      del: wipe,
      // 하던 기술(점프, 돌진)도 끊기고 새 공격도 안 한다
      halt: (s) => {
        b.stun = party.bt + s;
        if (!s) return;
        if (b.act) {
          b.act = null;
          b.air = 0;
          party.hazards = party.hazards.filter((h) => h.k !== 'land' && h.k !== 'dash');
        }
        b.vx = b.vy = 0;
      },
      pos: b,
      put: (x, y) => { boss.attrs.x.set(x); boss.attrs.y.set(y); },
      drive: { k: 'b', o: b, name: party.teacher.name },
      attrs: {
        hp: { d: '체력', vals: [['1', '한 대만 치면 끝'], ['0', '바로 이기기'], [`enemy.${bossName}.max_hp / 2`, '절반'], ['inf', '무한']], get: () => b.hp, set: (v) => { if (surviving(party) && v > 0) throw new ScriptError('ValueError', '이 상대는 버티기라서 time_left 를 바꿔요 (0은 돼요)'); b.hp = clamp(v, 0, INF); b.maxHp = Math.max(b.maxHp, b.hp); } },
        max_hp: field('최대 체력', b, 'maxHp', 1, INF, HPS, (v) => (b.hp = Math.min(b.hp, v))),
        damage: field('주는 데미지 (배, 탄과 광역기 모두)', m, 'damage', 0, 1000, [['0', '안 아프게'], ['1', '원래대로'], ['2', '2배']]),
        speed: field('움직이는 속도 (배)', m, 'speed', 0, 5, [['0', '멈추기'], ['1', '원래대로'], ['3', '3배']]),
        attack: { d: '공격할지 (True, False)', vals: [['False', '공격 안 함'], ['True', '공격함']], get: () => m.attack, set: (v) => (m.attack = !!v) },
        guard: { d: '한 방에 안 죽게 보호 (True, False)', vals: [['False', 'inf 데미지면 한 방'], ['True', '보호함']], get: () => m.guard, set: (v) => (m.guard = !!v) },
        stun: { d: '기절 (초)', vals: SECS, get: () => Math.max(0, b.stun - party.bt), set: (v) => (b.stun = party.bt + clamp(v, 0, 1e6)) },
        move: { d: '움직임', text: true, vals: [...MOVES, ['"normal"', '원래대로']], get: () => (b.mv ? b.mv.mode || 'go' : 'normal'), set: (v) => (b.mv = modeOf(v) === 'normal' ? null : { mode: v, id: p.id }) },
        go: {
          d: '그 자리로 걸어가게 하기 go(가로, 세로)', vals: [['800, 600', '가운데'], ['me.x, me.y', '내 자리']],
          call: (x, y) => {
            if (typeof x !== 'number' || typeof y !== 'number') throw new ScriptError('TypeError', 'go(800, 600) 처럼 숫자 두 개를 넣어요');
            b.mv = { x: clamp(x, C.BOSS_R + 8, C.W - C.BOSS_R - 8), y: clamp(y, C.BOSS_R + 8, C.H - C.BOSS_R - 8) };
          },
        },
        x: { d: '가로 위치 (0~1600)', vals: [['800', '가운데'], ['me.x', '내 자리']], get: () => b.x, set: (v) => { b.x = b.tx = clamp(v, C.BOSS_R, C.W - C.BOSS_R); } },
        y: { d: '세로 위치 (0~1200)', vals: [['600', '가운데'], ['me.y', '내 자리']], get: () => b.y, set: (v) => { b.y = b.ty = clamp(v, C.BOSS_R, C.H - C.BOSS_R); } },
        size: field('크기 (배). 맞는 범위도 같이', party.trick, 'size', 0.3, 3, SIZES),
        look: lookOf(() => party.trick.look, (v) => (party.trick.look = v)),
        say: sayOf('b', () => 0),
        ...tagAttrs(() => party.trick.tag, (t) => (party.trick.tag = t)),
        ...tintAttr(() => party.trick.tint, (c) => (party.trick.tint = c)),
        phase: read('지금 페이즈', () => b.phase + 1),
      },
    };
    if (surviving(party)) boss.attrs.time_left = { d: '버텨야 하는 남은 시간 (초)', vals: [['1', '거의 끝']], get: () => b.left ?? party.teacher.survive, set: (v) => (b.left = clamp(v, 0, 999)) };

    const gunOf = () => p.gun || (p.gun = Gun.of(p.job.basic));
    const orig = Gun.of(p.job.basic);
    const part = (d, k, vals) => ({ d, vals: [...vals, [String(orig[k]), '원래대로']], get: () => (p.gun || Gun.of(p.job.basic))[k], set: (v) => { gunOf()[k] = clamp(v, ...Gun.LIMIT[k]); if (k === 'dmg') pierce(v); } });
    const scale = (d, k, a, z, vals, on) => ({ d, vals, get: () => m[k], set: (v) => { const n = clamp(v, a, z); on(n / (m[k] || 0.0001), n); m[k] = n; } });
    const bullet = (q) => ({
      name: 'bullet',
      halt: (s) => holdShot(q, party.bt + s),
      del: () => { party.bullets = party.bullets.filter((o) => o !== q); },
      attrs: { x: field('가로 위치', q, 'x', -50, C.W + 50), y: field('세로 위치', q, 'y', -50, C.H + 50), vx: field('가로 속도', q, 'vx', -3000, 3000), vy: field('세로 속도', q, 'vy', -3000, 3000), damage: field('데미지', q, 'dmg', 0, INF), size: field('크기', q, 'r', 1, 200) },
    });
    const minion = (q) => ({ name: 'minion', pos: q, put: (x, y) => Object.assign(q, { x: clamp(x, 0, C.W), y: clamp(y, 0, C.H) }), halt: (s) => (q.halt = party.bt + s), del: () => { if (!q.dead) gone(q.x, q.y, 'minion'); q.dead = true; }, attrs: { hp: field('체력', q, 'hp', 1, INF, undefined, () => { if (q.maxHp) q.maxHp = Math.max(q.maxHp, q.hp); }), max_hp: maxOf(q, 'maxHp'), x: field('가로 위치', q, 'x', 0, C.W), y: field('세로 위치', q, 'y', 0, C.H), size: field('크기', q, 'r', 4, 200), ...tintAttr(() => q.tint, (c) => (q.tint = c)) } });
    const live = () => party.minions.filter((q) => !q.dead && q.kind !== 3);

    const hidden = (attrs) => Object.fromEntries(Object.entries(attrs).map(([k, a]) => [k, { ...a, hide: true }])); // enemy.x 처럼 짧게 써도 된다
    const flag = (d, k) => ({ d: `${d} (True, False)`, vals: [['True', '켜기'], ['False', '끄기']], get: () => party.trick[k], set: (v) => (party.trick[k] = !!v) });
    const roots = {
      me: { d: '나', ...player(p, 'me'), del: () => { if (p.state === 'alive') { gone(p.x, p.y, 'me'); p.hp = 0; killCheck(party, p, now); } } },
      enemy: { name: 'enemy', d: '적 (선생님)', halt: boss.halt, del: wipe, pos: b, put: boss.put, drive: boss.drive, attrs: { ...hidden(boss.attrs), [bossName]: { d: '지금 싸우는 상대', ...boss } } },
      weapon: {
        name: 'weapon', d: '내 기본 공격',
        attrs: {
          damage: part('한 발 데미지', 'dmg', [['100', ''], ['9999', '아주 세게'], ['inf', '무한']]),
          cooldown: part('쏘는 간격 (초)', 'cd', [['0.03', '제일 빠르게'], ['0.1', '빠르게']]),
          count: part('한 번에 몇 발', 'count', [['3', ''], ['10', ''], ['30', '제일 많이']]),
          spread: part('퍼지는 정도', 'spread', [['0.1', '좁게'], ['0.21', '사방으로 (30발일 때)']]),
          speed: part('총알 속도', 'speed', [['2000', '빠르게']]),
          size: part('총알 크기', 'r', [['30', '크게'], ['60', '제일 크게']]),
        },
      },
      attacks: {
        name: 'attacks', d: '선생님의 공격 전부 (탄, 바닥, 돌진, 특기)',
        attrs: {
          count: read('지금 몇 개', () => party.bullets.length + party.hazards.length + (b.act ? 1 : 0) + (party.show ? 1 : 0)),
          clear: {
            d: '전부 지우기', noarg: true,
            call: () => {
              party.bullets = [];
              party.hazards = [];
              party.late = [];
              b.streams = [];
              b.act = null;
              b.air = 0;
              if (party.show) clearShow(party);
            },
          },
        },
      },
      bullets: {
        name: 'bullets', d: '선생님이 쏜 탄 (바닥 공격은 attacks)', items: () => party.bullets.slice(0, 500).map(bullet), item: bullet,
        attrs: {
          speed: scale('탄 속도 (배)', 'bulletSpeed', 0.05, 5, [['0.1', '아주 느리게'], ['0.5', '절반'], ['1', '원래대로']], (k) => party.bullets.forEach((q) => { q.vx *= k; q.vy *= k; })),
          size: scale('탄 크기 (배)', 'bulletSize', 0.2, 10, [['0.2', '아주 작게'], ['1', '원래대로'], ['3', '크게']], (k) => party.bullets.forEach((q) => (q.r = Math.max(1, Math.round(q.r * k))))),
          count: read('지금 몇 개', () => party.bullets.length),
          clear: { d: '전부 지우기', noarg: true, call: () => { party.bullets = []; } },
          go: {
            d: '날아가던 탄의 방향 바꾸기', vals: [['"back"', '선생님에게 되돌리기 (아프지는 않음)'], ['"away"', '나한테서 멀어지게'], ['"follow"', '나한테 오게... 진짜?'], ['"circle"', '내 둘레를 돌게'], ['"stop"', '그 자리에 멈추기']],
            call: (v) => {
              if (!['back', 'away', 'follow', 'circle', 'stop'].includes(v)) throw new ScriptError('ValueError', 'bullets.go("back") 처럼 back, away, follow, circle, stop 중에 골라요');
              for (const q of party.bullets) {
                const sp = Math.max(120, Math.hypot(q.vx, q.vy));
                const o = v === 'back' ? b : p;
                const a = Math.atan2(o.y - q.y, o.x - q.x) + (v === 'away' ? Math.PI : v === 'circle' ? Math.PI / 2 : 0);
                [q.vx, q.vy] = v === 'stop' ? [0, 0] : [Math.cos(a) * sp, Math.sin(a) * sp];
              }
            },
          },
        },
      },
      minions: { name: 'minions', d: '선생님이 부른 것들', items: () => live().map(minion), item: minion, attrs: { count: read('지금 몇 개', () => live().length), clear: { d: '전부 없애기', noarg: true, call: () => { for (const q of live()) q.dead = true; } } } },
      team: { name: 'team', d: '우리 팀', items: () => [...party.players.values()].map((q) => player(q, id(shownName(q.name)))), item: (q) => player(q, 'player'), attrs: {} },
      game: {
        name: 'game', d: '게임 전체',
        attrs: {
          score: field('점수', party, 'score', 0, 1e9, [['99999', '']]),
          freeze: { d: '시간 정지 (초)', vals: SECS, get: () => Math.max(0, (party.freezeUntil - now) / 1000), set: (v) => (party.freezeUntil = now + clamp(v, 0, 1e6) * 1000) },
          speed: field('게임 빠르기 (배). 사람은 그대로', party.trick, 'speed', 0.1, 3, [['0.3', '느린 화면'], ['1', '원래대로'], ['2', '2배']]),
          flip: flag('화면 거꾸로 뒤집기', 'flip'),
          dark: flag('불 끄기 (둘레만 보임)', 'dark'),
          ice: flag('빙판 바닥 (모두 미끄러짐)', 'ice'),
          zoom: field('화면 확대 (배)', party.trick, 'zoom', 0.5, 2.5, [['0.6', '멀리서'], ['1', '원래대로'], ['2', '가까이']]),
          time: read('싸운 시간 (초)', () => Math.round((now - party.startedAt) / 100) / 10),
        },
      },
      print: { d: '글자 띄우기', call: (...a) => print(a.map(show).join(' ')) },
      stop: { d: '돌고 있는 코드 다 끄기', noarg: true, call: () => { for (const j of p.jobs) j.dead = true; print('다 껐어요'); } },
      help: { d: '쓸 수 있는 것 보기', noarg: true, call: () => { for (const [k, r] of Object.entries(roots)) if (r.d) print(`${k}${r.call ? '( )' : ''}  ${r.d}`); } },
    };
    [...party.players.values()].forEach((q) => {
      let k = id(shownName(q.name));
      for (let i = 2, base = k; Object.hasOwn(roots.team.attrs, k); i++) k = `${base}_${i}`;
      roots.team.attrs[k] = { d: q === p ? '나' : '친구', ...player(q, k) };
    });
    for (const [k, d] of [['fire', '유도탄 쏘기'], ['laser', '레이저 쏘기'], ['bomb', '폭탄 떨어뜨리기'], ['heal', '모두 회복 (최대 5)'], ['shield', '모두 무적 (최대 4초)']])
      roots[k] = {
        d, top: true, vals: k === 'heal' || k === 'shield' ? [['4', '']] : [['100', ''], ['inf', '무한']],
        call: (v = 1) => {
          if (typeof v !== 'number') throw new ScriptError('TypeError', `${k}( ) 안에는 숫자를 넣어요`);
          if (k !== 'heal' && k !== 'shield') pierce(v);
          if (p.state === 'alive' && party.shots.length < MAX_SHOTS && p.bombs.length < 60) {
            const why = exec(party, p, k, v, now);
            if (why && !p.again) say(party, p, why, 1);
          }
        },
      };
    // 소환: 이름, 편, 수. 순서는 상관없다
    roots.summon = {
      d: '뭐든지 소환. summon("수학", "ally", 3)', top: true, words: true, vals: SUMMON.VALS,
      call: (...a) => {
        let name = '';
        let side = 'ally';
        let n = 1;
        for (const v of a) {
          if (typeof v === 'number') n = v;
          else if (typeof v !== 'string') throw new ScriptError('TypeError', 'summon("수학", "ally") 처럼 이름과 편을 써요');
          else if (SUMMON.sideOf(v)) side = SUMMON.sideOf(v);
          else name = v;
        }
        if (!name) throw new ScriptError('TypeError', '누구를 부를지 써요. summon("수학", "ally") 처럼');
        if (name !== 'all' && name !== '전부' && !SUMMON.find(name)) throw new ScriptError('NameError', `"${name.slice(0, 20)}" 은(는) 없어요. ${SUMMON.KINDS.map((k) => k.name.replace(' 선생님', '')).join(', ')}, all 중에 골라요`);
        if (n < 1) return;
        if (side === 'ally') pierce(n);
        if (p.state === 'alive') SUMMON.summon(party, p, name, side, Math.min(INF, Math.floor(n)), now);
      },
    };
    const sideOf = (v) => {
      const s = typeof v === 'string' ? SUMMON.sideOf(v) : '';
      if (!s) throw new ScriptError('ValueError', '편은 "ally"(아군) 나 "enemy"(적) 로 써요');
      return s;
    };
    const SIDE = [['"ally"', '아군으로'], ['"enemy"', '적으로']];
    const summoned = (u) => ({
      name: 'summon',
      halt: (s) => (u.halt = party.bt + s),
      pos: u,
      put: (x, y) => Object.assign(u, { x: clamp(x, 0, C.W), y: clamp(y, 0, C.H) }),
      drive: { k: 'u', get o() { return u; }, get name() { return u.s.name; } },
      del: () => { if (!u.dead) gone(u.x, u.y, u.s.name); SUMMON.remove(party, u); },
      attrs: {
        name: read('누구인지', () => u.s.name),
        side: { d: '편 (ally 아군, enemy 적)', text: true, vals: SIDE, get: () => (u.kind === SUMMON.FOE ? 'enemy' : 'ally'), set: (v) => (u = SUMMON.turn(party, u, sideOf(v), p)) },
        hp: { d: '체력 (적일 때만 닳음)', vals: HPS, get: () => u.hp, set: (v) => { u.hp = clamp(v, 1, INF); u.maxHp = Math.max(u.maxHp, u.hp); } },
        max_hp: maxOf(u, 'maxHp'),
        damage: { d: '데미지 (배)', vals: MULS, get: () => u.power, set: (v) => { if (u.kind !== SUMMON.FOE) pierce(v); SUMMON.setPower(u, clamp(v, 0, INF)); } },
        x: field('가로 위치', u, 'x', 0, C.W),
        y: field('세로 위치', u, 'y', 0, C.H),
        size: field('크기 (숫자. 보통 18, 큰 녀석은 40)', u, 'r', 6, 200, [['18', '작게'], ['40', '보통 선생님'], ['120', '거인']]),
        move: { d: '움직임', text: true, vals: [...MOVES, ['"normal"', '원래대로']], get: () => (u.mv ? u.mv.mode || 'go' : 'normal'), set: (v) => (u.mv = modeOf(v) === 'normal' ? null : { mode: v, id: p.id }) },
        go: {
          d: '그 자리로 가서 서 있기 go(가로, 세로)', vals: [['800, 600', '가운데'], ['me.x, me.y', '내 자리']],
          call: (x, y) => {
            if (typeof x !== 'number' || typeof y !== 'number') throw new ScriptError('TypeError', 'go(800, 600) 처럼 숫자 두 개를 넣어요');
            u.mv = { x: clamp(x, 20, C.W - 20), y: clamp(y, 20, C.H - 20) };
          },
        },
        say: sayOf('u', () => `${u.kind === SUMMON.FOE ? 'm' : 'a'}${u.id}`),
        ...tagAttrs(() => u.tag, (t) => (u.tag = t)),
        ...tintAttr(() => u.tint, (c) => (u.tint = c)),
      },
    });
    // 여럿을 한 번에: 읽으면 첫 번째 것, 바꾸면 전부. summons.x = 800, summon.수학.x += 100
    const group = (name, d, list) => {
      const all = list.map(summoned);
      const one = all[0] || summoned({ s: {} });
      const attrs = {};
      for (const [k, a] of Object.entries(one.attrs)) {
        attrs[k] = { ...a };
        if (a.get) attrs[k].get = () => (all.length ? one.attrs[k].get() : a.text || k === 'name' ? 'None' : 0);
        if (a.set) attrs[k].set = (v) => { for (const o of all) o.attrs[k].set(v); };
        if (a.call) attrs[k].call = (...v) => { for (const o of all) o.attrs[k].call(...v); };
      }
      return { name, d, attrs, del: () => { for (const o of all) o.del(); }, items: () => all, item: summoned, ...(all.length ? { pos: one.pos, put: one.put, drive: one.drive } : {}) };
    };
    const byKind = new Map();
    for (const u of SUMMON.all(party)) byKind.set(u.s, [...(byKind.get(u.s) || []), u]);
    const named = {};
    for (const [s, list] of byKind) {
      const k = id(short(s));
      named[k] = group(k, `소환한 ${s.name}${list.length > 1 ? ` 전부 (${list.length})` : ''}`, list);
      named[s.id] = { ...named[k], hide: true };
      if (list.length > 1) list.slice(0, 12).forEach((u, i) => (named[`${k}_${i + 1}`] = group(`${k}_${i + 1}`, `${i + 1}번째 ${s.name}`, [u])));
    }
    const miss = (k) => {
      const s = SUMMON.find(k.replace(/_\d+$/, ''));
      return s ? `${k} 은(는) 아직 안 불렀어요. summon("${short(s)}") 부터 해요` : `소환한 것 중에 ${k} 이(가) 없어요. ${Object.keys(named).filter((n) => !named[n].hide).slice(0, 8).join(', ') || 'summon("수학") 처럼 먼저 불러요'}`;
    };
    Object.assign(roots.summon, { name: 'summon', attrs: named, miss });
    const every = group('summons', '', SUMMON.all(party));
    roots.summons = {
      ...every,
      d: '내가 소환한 것들',
      attrs: {
        ...every.attrs,
        ...Object.fromEntries(Object.entries(named).map(([k, o]) => [k, { ...o, hide: true }])),
        count: read('지금 몇 명', () => SUMMON.all(party).reduce((n, u) => Math.min(INF, n + u.n), 0)),
        side: { d: '전부 편 바꾸기', text: true, vals: SIDE, get: () => SUMMON.all(party).map((u) => (u.kind === SUMMON.FOE ? 'enemy' : 'ally')).filter((v, i, l) => l.indexOf(v) === i).join(', ') || 'None', set: (v) => { const s = sideOf(v); for (const u of SUMMON.all(party)) SUMMON.turn(party, u, s, p); } },
        clear: { d: '전부 돌려보내기', noarg: true, call: () => { for (const u of SUMMON.all(party)) SUMMON.remove(party, u); } },
      },
    };
    const clears = { attacks: 1, bullets: 1, minions: 1, summons: 1 };
    for (const k of Object.keys(clears)) roots[k].del = roots[k].attrs.clear.call;
    roots.delete = {
      d: '지우기. delete enemy 하면 선생님이 사라져요', top: true,
      vals: [['enemy', '선생님 (바로 이기기)'], ['attacks', '선생님의 공격 전부'], ['bullets', '탄 전부'], ['minions', '부른 것들 전부'], ['summons', '내가 소환한 것 전부'], ['me', '나... 진짜?']],
      call: (o = roots.enemy) => {
        if (!o || !o.del) throw new ScriptError('TypeError', `${o && o.name ? o.name : show(o)} 은(는) 못 지워요. delete enemy 처럼 써요`);
        o.del();
        if (clears[o.name] && !p.again) print(`${o.name} 삭제됨`);
      },
    };
    // ---------- 스킬 재료: 직접 만든 스킬에서 쓰기 좋은 것 ----------
    roots.skill = skillRoot(p, (t) => print(t));
    roots.shoot = {
      d: '총알 한 발. shoot(각도, 데미지, 속도, 크기). 0도가 마우스 쪽', top: true, vals: [['0', '마우스 쪽으로'], ['30, 5', '30도 옆으로, 데미지 5'], ['0, 10, 900, 20', '크고 빠르게']],
      call: (deg = 0, dmg = 2, speed = 600, r = 9) => {
        if (![deg, dmg, speed, r].every((v) => typeof v === 'number')) throw new ScriptError('TypeError', 'shoot(30, 5) 처럼 숫자를 넣어요');
        if (p.state !== 'alive' || party.shots.length >= MAX_SHOTS) return;
        pierce(dmg);
        const a = (p.shootAngle ?? -Math.PI / 2) + (deg * Math.PI) / 180;
        const v = clamp(speed, 50, 3000);
        SUMMON.shot(party, p, p.x, p.y, a, clamp(dmg, 0, INF), v, clamp(r, 2, 60));
      },
    };
    roots.boom = {
      d: '폭발 일으키기. boom(가로, 세로, 데미지, 크기)', top: true, vals: [['enemy.x, enemy.y', '선생님 자리'], ['me.x, me.y, 5, 200', '내 둘레']],
      call: (x = b.x, y = b.y, dmg = 5, r = 120) => {
        if (![x, y, dmg, r].every((v) => typeof v === 'number')) throw new ScriptError('TypeError', 'boom(enemy.x, enemy.y, 5) 처럼 숫자를 넣어요');
        if (p.state !== 'alive') return;
        pierce(dmg);
        const size = clamp(r, 20, 500);
        party.bullets = party.bullets.filter((q) => Math.hypot(q.x - x, q.y - y) > size + q.r);
        MORE.area(party, p, x, y, size, clamp(dmg, 0, INF), now);
        party.events.push(['cboom', Math.round(x), Math.round(y), Math.round(size)]);
      },
    };
    roots.blink = {
      d: '마우스 쪽으로 순간 이동. blink(거리)', top: true, vals: [['200', ''], ['500', '멀리'], ['-200', '뒤로']],
      call: (n = 200) => {
        if (typeof n !== 'number') throw new ScriptError('TypeError', 'blink(200) 처럼 거리를 넣어요');
        if (p.state !== 'alive') return;
        const [x, y, a] = [p.x, p.y, p.shootAngle ?? -Math.PI / 2];
        tele(p, x + Math.cos(a) * n, y + Math.sin(a) * n);
        party.events.push(['warp', Math.round(x), Math.round(y), Math.round(p.x), Math.round(p.y)]);
      },
    };
    roots.title = { d: '화면 가운데 큰 글자', top: true, vals: [['"불꽃!"', '']], call: (v = '') => void (party.events.filter((e) => e[0] === 'ctitle').length < 3 && party.events.push(['ctitle', show(v).slice(0, 20)])) };
    const named2 = (o) => {
      const k = SUMMON.find(o);
      return named[id(o)] || (k && named[k.id]) || roots.team.attrs[id(o)] || (k && k.name === party.teacher.name ? boss : null);
    };
    roots.effect = effectRoot({ roots, find: named2, me: [p.x, p.y], mid: [C.W / 2, C.H / 2], emit: (e) => void (party.events.filter((q) => q[0] === 'fx').length < 40 && party.events.push(e)) });
    roots.freeze = freezeRoot(
      [['enemy, 2', '선생님을 2초'], ['bullets, 2', '날아오는 탄'], ['minions, 2', '선생님이 부른 것들'], ['summons, 2', '내가 소환한 것 전부'], ...Object.keys(roots.team.attrs).filter((k) => roots.team.attrs[k].pos !== p).map((k) => [`team.${k}, 2`, '친구']), ['game, 2', '사람 빼고 전부']],
      named2,
      (s) => (party.freezeUntil = now + s * 1000),
      // freeze(all, 초): 선생님과 탄은 시간 정지로, 사람은 하나씩, 우리 탄과 소환수는 still 로
      (s) => {
        party.freezeUntil = party.trick.still = now + s * 1000;
        for (const q of party.players.values()) haltPlayer(party, q, s, now);
      }
    );
    Object.assign(roots, mouseRoots(p, () => [
      { o: boss, r: C.BOSS_R * party.trick.size },
      ...live().map((q) => ({ o: q.kind === SUMMON.FOE ? summoned(q) : minion(q), r: q.r })),
    ]));
    // ---------- 장난 ----------
    const thing = (o, how) => {
      if (!o || !o.pos) throw new ScriptError('TypeError', `${o && o.name ? o.name : show(o === undefined ? null : o)} 은(는) 안 돼요. ${how} 처럼 써요`);
      return o;
    };
    roots.control = {
      d: '직접 조종하기. 끝내려면 Q 나 control()', top: true, words: 'new',
      vals: [['enemy', '선생님을 조종'], ...Object.keys(roots.team.attrs).filter((k) => roots.team.attrs[k].pos !== p).map((k) => [`team.${k}`, '친구를 조종 (30초)']), ...Object.keys(named).filter((k) => !named[k].hide).map((k) => [`summon.${k}`, named[k].d])],
      call: (o) => {
        if (o === undefined || o === null || (o.pos && o.pos === p)) return void TRICK.release(party, p);
        if (typeof o === 'string') {
          // control(수학), control("철수") 처럼 이름만 써도 찾는다
          const at = named2(o);
          if (!at) throw new ScriptError('NameError', `${o} 이(가) 없어요. control(enemy), control(summon.수학), control(team.철수) 처럼 써요`);
          o = at;
        }
        thing(o, 'control(enemy)');
        if (p.state !== 'alive') return;
        if (party.show) throw new ScriptError('RuntimeError', '선생님의 특별 능력이 끝난 다음에 해요');
        const d = o.drive;
        if (d.k === 'p' && (d.o.state !== 'alive' || d.o.away)) throw new ScriptError('ValueError', `${d.name} 은(는) 지금 쓰러져 있어요`);
        if (d.k === 'p' && (d.o.drive || (d.o.ctl && d.o.ctl.by !== p.id))) throw new ScriptError('ValueError', `${d.name} 은(는) 지금 조종할 수 없어요`);
        TRICK.drive(party, p, { k: d.k, o: d.o, name: d.name }, now);
        print(`${d.name} 조종 시작! WASD 로 움직이고 SPACE 로 돌진, Q 로 끝`);
      },
    };
    roots.swap = {
      d: '둘의 자리 바꾸기. swap(me, enemy)', top: true, vals: [['me, enemy', '나와 선생님'], ...Object.keys(roots.team.attrs).filter((k) => roots.team.attrs[k].pos !== p).map((k) => [`me, team.${k}`, '나와 친구'])],
      call: (a, c) => {
        const [o, q] = [thing(a, 'swap(me, enemy)'), thing(c, 'swap(me, enemy)')];
        const [x, y, x2, y2] = [o.pos.x, o.pos.y, q.pos.x, q.pos.y];
        o.put(x2, y2);
        q.put(x, y);
        // 겹쳐서 다치지 않게 잠깐 무적
        for (const t of [o.pos, q.pos]) if (t.invUntil != null) t.invUntil = Math.max(t.invUntil, now + 800);
        party.events.push(['warp', Math.round(x), Math.round(y), Math.round(x2), Math.round(y2)]);
      },
    };
    roots.rewind = {
      d: '모두의 자리와 체력을 몇 초 전으로 (최대 10)', top: true, vals: [['3', '3초 전'], ['10', '10초 전']],
      call: (v = 3) => {
        if (typeof v !== 'number') throw new ScriptError('TypeError', 'rewind(3) 처럼 몇 초인지 숫자를 넣어요');
        const s = TRICK.rewind(party, clamp(v, 0.3, 10), surviving(party));
        party.events.push(['rew']);
        if (!p.again) print(`${Math.round(s * 10) / 10}초 전으로!`);
      },
    };
    roots.dance = { d: '선생님까지 다 같이 춤추기 (초)', top: true, vals: [['5', ''], ['20', '']], call: (v = 5) => { party.trick.dance = party.bt + clamp(typeof v === 'number' ? v : 5, 0, 60); } };
    // 로봇 부하: 네크로맨서의 해골처럼 안 죽고 수 제한이 없다
    for (const [k, d, big] of [['robot', '로봇 부하 부르기. 숫자만큼 (안 죽고, 몇 대든)', false], ['titan', '대왕 로봇 부르기. 숫자만큼 (몇 대든)', true]])
      roots[k] = {
        d, top: true, vals: [['1', '한 대'], ['100', '백 대'], ['inf', '무한']],
        call: (v = 1) => {
          if (typeof v !== 'number') throw new ScriptError('TypeError', `${k}( ) 안에는 몇 대인지 숫자를 넣어요`);
          pierce(v);
          if (p.state === 'alive' && v >= 1) NECRO.robots(party, p, Math.min(INF, Math.floor(v)), big, now);
        },
      };
    roots.explode = { d: '로봇을 전부 돌격시켜 터뜨리기', noarg: true, top: true, call: () => p.state === 'alive' && NECRO.burst(party, p, { dmg: NECRO.CFG.ROBOT.rush, bigDmg: NECRO.CFG.ROBOT.bigRush }, now) };
    // kk킬러의 능력. 숫자를 넣으면 그만큼 돌린다
    const kk = {};
    for (const [k, name] of Object.entries(KK.names))
      kk[k] = {
        d: `${name} 룰렛 돌리기 (계속 곱해짐)`, vals: [['1', '한 번'], ['10', '열 번'], ['inf', '만랩까지']],
        call: (n = 1) => {
          if (typeof n !== 'number') throw new ScriptError('TypeError', `kk.${k}( ) 안에는 돌릴 횟수를 넣어요`);
          if (p.state !== 'alive') return;
          const [was, now2, r] = KK.spin(party, p, k, clamp(Math.floor(n), 1, 500), now);
          if (p.again) return;
          const f = (v) => 'x' + (Math.round(v * 100) / 100).toLocaleString('en-US');
          print(was >= KK.MAX ? `${name} 은(는) 이미 만랩이에요` : `${name} ${n > 1 ? '' : (KK.dice[r].cube ? '3승!! ' : `x${KK.dice[r].mul}! `)}${f(was)} → ${f(now2)}${now2 >= KK.MAX ? ' 만랩!!' : ''}`);
        },
      };
    kk.santa = {
      d: '산타 돌격 (3번 돌진, 탄 지움)', vals: [['10', ''], ['100', ''], ['inf', '무한']],
      call: (v = 1) => {
        if (typeof v !== 'number' || v <= 0) throw new ScriptError('ValueError', 'kk.santa( ) 에는 0보다 큰 숫자를 넣어요');
        pierce(v);
        if (p.state === 'alive') KK.santa(party, p, v * 4);
      },
    };
    roots.kk = { name: 'kk', d: 'kk킬러의 능력 (룰렛, 산타)', attrs: kk };
    for (const [k, s] of Object.entries(MORE.LIST))
      roots[k] = {
        d: s.d, top: true, vals: [['10', ''], ['100', ''], ['inf', '무한']],
        call: (v = 1) => {
          if (typeof v !== 'number') throw new ScriptError('TypeError', `${k}( ) 안에는 숫자를 넣어요`);
          if (v <= 0) throw new ScriptError('ValueError', `${k}( ) 에는 0보다 큰 숫자를 넣어요`);
          pierce(v);
          if (p.state === 'alive') MORE.cast(party, p, k, v, now);
        },
      };
    // slash(대상, 데미지): 그 적만 벤다. 쓴 데미지가 그대로 들어간다 (보호나 특별 능력 중에도)
    const strike = (o, dmg, how, seen) => {
      if (typeof dmg !== 'number' || dmg < 0) throw new ScriptError('TypeError', `${how}(enemy, 100) 처럼 데미지를 숫자로 써요`);
      const list = cutList(o, named2, how);
      if (p.state !== 'alive') return;
      for (const { pos: q } of list) {
        if ((q !== b && q.s && q.kind !== SUMMON.FOE) || q.job) {
          if (list.length > 1) continue; // 여럿이면 적만
          throw new ScriptError('ValueError', `우리 편은 안 돼요. ${how}(enemy, 100) 처럼 적을 써요`);
        }
        if (q === b ? b.hp <= 0 : q.dead || !party.minions.includes(q)) continue;
        if (seen) seen(q);
        MORE.cut(party, p, q, Math.round(dmg), now);
      }
    };
    roots.damage = { d: '데미지만 주기. damage(대상, 데미지)', top: true, soft: true, words: 'new', vals: [['enemy, 100', '선생님에게 100'], ['minions, 50', '부른 것들 전부']], call: (o = boss, dmg = 10) => strike(o, dmg, 'damage') };
    const wide = roots.slash.call;
    Object.assign(roots.slash, {
      d: '베기. slash(대상, 데미지) 는 그 적만, slash(10) 은 앞을 크게', words: 'new', vals: [['enemy, 100', '선생님만 베기'], ...roots.slash.vals],
      call: (o, dmg = 10) => {
        if (o === undefined || typeof o === 'number') return wide(o);
        strike(o, dmg, 'slash', (q) => party.events.push(['cut', Math.round(q.x), Math.round(q.y), Math.round(Math.atan2(q.y - p.y, q.x - p.x) * 100) / 100, Math.round(q === b ? C.BOSS_R * party.trick.size : q.r)]));
      },
    });
    const print = (msg) => say(party, p, String(msg).slice(0, 300), 0);
    for (const k of ['summon', 'robot', 'titan', 'explode', 'delete']) if (roots[k]) roots[k].renew = true;
    return { roots, vars: p.vars, print };
  }

  const ready = (party, p) => !!p && (party.pvp ? party.kind === 'builder' && p === party.bossP && !bugged(party) : !!p.job.build) && party.status === 'playing' && !!party.boss && !(party.boss.intro > 0);
  const RUN = require('./runner')({ world, ready, push: (party, e) => party.events.push(e), awake: (party, p) => !!party.pvp || p.state === 'alive' });
  const { code, info, press, binds, skillRoot } = RUN;
  const say = (party, p, msg, bad) => RUN.say(party, p, msg, bad, party.now);

  function update(party, now) {
    if (party.bug.on && party.bt >= party.bug.until && party.boss) {
      party.bug.on = false;
      party.cap = party.boss.hp; // 버그 때 입은 상처는 남는다
      party.events.push(['bugend']);
    }
    for (const p of party.pvp ? (party.kind === 'builder' && party.bossP ? [party.bossP] : []) : party.players.values()) {
      if (!party.pvp && !p.job.build) continue;
      if (p.coding && !party.pvp && p.state === 'alive') p.invUntil = Math.max(p.invUntil, now + 120);
      if (party.boss) RUN.update(party, p, now);
    }
  }

  const open = (party, p, on) => (p.coding = !!on && ready(party, p));
  return { reset, resetParty, code, press, binds, update, info, open, path, steer, bug, bugged, bugView, wound };
};
