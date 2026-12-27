// 교실의 코드 창 (빌더 R 메뉴 → 코드). 전투의 devtool.js 와 같은 말을 쓰고, 교실에서 되는 것만 있다
const { INF, ScriptError, show } = require('./shared/script');
const { W, H, TOP, BOARD } = require('./shared/room');
const TRICK = require('./trick');
const Gun = require('./shared/gun');
const { tagAttrs, tintAttr, setMouse, mouseRoots, cutList, freezeRoot, effectRoot, holdShot } = require('./runner');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 최대 체력. 줄이면 지금 체력도 거기까지 준다
const maxOf = (o, k, base) => ({ d: '최대 체력', vals: [['100', ''], ['99999', '엄청 단단하게']], get: () => o[k] ?? base ?? o.hp, set: (v) => { o[k] = clamp(v, 1, 1e15); o.hp = Math.min(o.hp, o[k]); } });
const id = (name) => (String(name).trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || '이름없음').replace(/^(\d)/, '_$1');
const GUN = { dmg: 1, cd: 420, count: 1, spread: 0.1, speed: 520, r: 7 };
const SIDE = [['"ally"', '내 편으로'], ['"enemy"', '모두의 적으로']];
const MOVES = [['"stop"', '제자리에 세우기'], ['"follow"', '나를 따라오기'], ['"away"', '도망가기'], ['"circle"', '내 둘레를 빙글빙글'], ['"shake"', '좌우로 왔다 갔다'], ['"left"', '왼쪽으로만'], ['"right"', '오른쪽으로만'], ['"up"', '위로만'], ['"down"', '아래로만'], ['"normal"', '원래대로']];
const MODES = MOVES.map((v) => v[0].slice(1, -1));

// H = home.js 가 넘겨주는 것: { w() 교실 상태, lobby, command, damage... }
module.exports = ({ SUMMON, shownName, teacherOf, api }) => {
  const push = (_, e) => api.w().ev.push(e);
  const short = (k) => k.name.replace(' 선생님', '').replace('악몽 ', '');
  const field = (d, o, k, a, b, vals, after) => ({ d, vals, get: () => o[k], set: (v) => { o[k] = clamp(Number(v), a, b); after && after(o[k]); } });
  const read = (d, get) => ({ d, get });
  const nums = (list, how) => {
    if (!list.every((v) => typeof v === 'number')) throw new ScriptError('TypeError', `${how} 처럼 숫자를 넣어요`);
  };
  const xy = (o, put) => ({
    x: { d: `가로 위치 (0~${W})`, vals: [[String(W / 2), '가운데'], ['me.x', '내 자리']], get: () => o.x, set: (v) => put(v, o.y) },
    y: { d: `세로 위치 (${TOP}~${H})`, vals: [['600', '가운데'], ['me.y', '내 자리']], get: () => o.y, set: (v) => put(o.x, v) },
  });
  const inside = (x, y, r = 10) => [clamp(x, r, W - r), clamp(y, TOP, H - r)];
  const SIZES = [['0.4', '꼬마'], ['1', '원래대로'], ['3', '거인']];

  function world(lobby, p, now) {
    const w = api.w();
    const print = (msg) => RUN.say(lobby, p, msg, 0, now);
    const LOOKS = [...SUMMON.KINDS.filter((k) => k.look).map((k) => [`"${short(k)}"`, `${k.name} 모습으로`]), ['"normal"', '원래대로']];
    const lookOf = (o) => ({
      d: '변신 (모습만 바뀜)', text: true, vals: LOOKS, get: () => o.look || 'normal',
      set: (v) => {
        const k = v === 'normal' || v === '' ? null : SUMMON.find(v);
        if (k !== null && !(k && k.look)) throw new ScriptError('ValueError', '그런 모습은 없어요. "수학", "해골", "로봇", "normal" 처럼 써요');
        o.look = k ? k.look : '';
      },
    });
    const sayOf = (key) => ({ d: '말풍선 띄우기', vals: [['"숙제 없다!"', ''], ['"살려줘"', '']], call: (v = '') => void (w.ev.filter((e) => e[0] === 'bub').length < 12 && w.ev.push(['bub', key(), show(v).slice(0, 30)])) });
    const moveOf = (o, extra = 60) => ({
      move: {
        d: '움직임', text: true, vals: MOVES, get: () => (o.mv ? o.mv.mode || 'go' : 'normal'),
        set: (v) => {
          if (!MODES.includes(v)) throw new ScriptError('ValueError', `움직임은 ${MODES.map((k) => `"${k}"`).join(', ')} 중에 골라요`);
          o.mv = v === 'normal' ? null : { mode: v, id: p.id };
        },
      },
      go: { d: '그 자리로 걸어가기 go(가로, 세로)', vals: [['640, 600', '가운데'], ['me.x, me.y', '내 자리']], call: (x, y) => { nums([x, y], 'go(640, 600)'); const [a, b] = inside(x, y, extra); o.mv = { x: a, y: b }; } },
    });

    // ---------- 사람 ----------
    const player = (q, name) => {
      const put = (x, y) => { [q.x, q.y] = inside(x, y); q.ep++; };
      return {
        name, halt: (s) => api.halt(lobby, q, s, w.now), pos: q, put, drive: { k: 'p', o: q, name: q === p ? '나' : shownName(q.name) },
        attrs: {
          hp: { d: '체력 (PVP 상태에서)', vals: [['5', ''], ['100', ''], ['inf', '무한']], get: () => q.hp, set: (v) => { if (q.dead) throw new ScriptError('ValueError', `${name} 은(는) 지금 쓰러져 있어요`); q.hp = clamp(v, 1, INF); q.max = Math.max(q.max || api.HP, q.hp); } },
          max_hp: maxOf(q, 'max', api.HP),
          damage: field('주는 데미지 (배)', q, 'power', 0, INF, [['1', '원래대로'], ['2', '2배'], ['inf', '한 방']]),
          speed: field('이동 속도 (배)', q, 'spd', 0.1, 6, [['1', '원래대로'], ['2', '2배'], ['6', '제일 빠르게']]),
          invincible: { d: '무적 (초)', vals: [['10', ''], ['999', '아주 오래'], ['0', '바로 끝']], get: () => Math.max(0, (q.inv - now) / 1000), set: (v) => (q.inv = now + clamp(v, 0, 1e6) * 1000) },
          kills: read('쓰러뜨린 수', () => q.kills),
          angle: read('마우스 쪽 각도 (0~360)', () => ((((q.aim ?? 0) * 180) / Math.PI) + 360) % 360),
          ...xy(q, put),
          size: field('크기 (배). 맞는 범위도 같이', q, 'size', 0.3, 6, SIZES),
          look: lookOf(q),
          say: sayOf(() => `p:${q.id}`),
          ...tagAttrs(() => w.tags[`p:${q.id}`], (t) => (w.tags[`p:${q.id}`] = t)), ...tintAttr(() => w.tints[`p:${q.id}`], (c) => (w.tints[`p:${q.id}`] = c)),
        },
      };
    };
    const team = {};
    for (const q of lobby.values()) {
      const base = id(shownName(q.name));
      let k = base;
      for (let i = 2; Object.hasOwn(team, k); i++) k = `${base}_${i}`;
      team[k] = { d: q === p ? '나' : '친구', ...player(q, k) };
    }

    // ---------- 선생님 ----------
    const b = w.boss;
    const boss = b && {
      name: id(b.name), halt: (s) => (b.halt = w.now + s * 1000), pos: b, drive: { k: 'b', o: b, name: b.name },
      del: () => { w.ev.push(['del', Math.round(b.x), Math.round(b.y)]); w.boss = null; },
      put: (x, y) => { [b.x, b.y] = inside(x, y, 70); [b.tx, b.ty] = [b.x, b.y]; },
      attrs: {
        hp: { d: '체력', vals: [['1', '한 대만 치면 끝'], ['99999', '엄청 단단하게']], get: () => b.hp, set: (v) => { b.hp = clamp(v, 0, INF); b.max = Math.max(b.max, b.hp); if (b.hp <= 0) boss.del(); } },
        max_hp: maxOf(b, 'max'),
        damage: field('주는 데미지 (배)', b, 'power', 0, INF, [['0', '안 아프게'], ['1', '원래대로'], ['5', '한 방']]),
        speed: field('움직이는 속도 (배)', b, 'spd', 0, 8, [['0', '멈추기'], ['1', '원래대로'], ['4', '4배']]),
        attack: { d: '공격할지 (PVP 상태에서)', vals: [['False', '공격 안 함'], ['True', '공격함']], get: () => b.attack, set: (v) => (b.attack = !!v) },
        ...xy(b, (x, y) => boss.put(x, y)),
        size: field('크기 (배). 맞는 범위도 같이', b, 'size', 0.3, 4, SIZES),
        ...moveOf(b, 70),
        look: lookOf(b),
        say: sayOf(() => 'b'),
        ...tagAttrs(() => b.tag, (t) => (b.tag = t)), ...tintAttr(() => b.tint, (c) => (b.tint = c)),
      },
    };
    const hide = (attrs) => Object.fromEntries(Object.entries(attrs).map(([k, a]) => [k, { ...a, hide: true }]));

    // ---------- 소환한 것 ----------
    const sideOf = (v) => {
      const s = typeof v === 'string' ? SUMMON.sideOf(v) : '';
      if (!s) throw new ScriptError('ValueError', '편은 "ally"(아군) 나 "enemy"(적) 로 써요');
      return s;
    };
    const unit = (u) => {
      const put = (x, y) => ([u.x, u.y] = inside(x, y, 20));
      return {
        name: 'summon', halt: (s) => (u.halt = w.now + s * 1000), pos: u, put, drive: { k: 'u', o: u, get name() { return u.s.name; } },
        del: () => { w.ev.push(['del', Math.round(u.x), Math.round(u.y)]); u.dead = true; },
        attrs: {
          name: read('누구인지', () => u.s.name),
          side: { d: '편 (ally 아군, enemy 적)', text: true, vals: SIDE, get: () => u.side, set: (v) => { u.side = sideOf(v); u.owner = p.id; } },
          hp: { d: '체력 (적일 때만 닳음)', vals: [['1', ''], ['999', '']], get: () => u.hp, set: (v) => { u.hp = clamp(v, 1, INF); u.max = Math.max(u.max, u.hp); } },
          max_hp: maxOf(u, 'max'),
          damage: field('데미지 (배)', u, 'power', 0, INF, [['1', '원래대로'], ['5', '한 방']]),
          speed: field('빠르기 (배)', u, 'spd', 0, 8, [['1', '원래대로'], ['3', '3배']]),
          ...xy(u, put),
          size: field('크기 (배)', u, 'size', 0.3, 6, SIZES),
          ...moveOf(u, 20),
          say: sayOf(() => `u:${u.id}`),
          ...tagAttrs(() => u.tag, (t) => (u.tag = t)), ...tintAttr(() => u.tint, (c) => (u.tint = c)),
        },
      };
    };
    // 여럿을 한 번에: 읽으면 첫 번째 것, 바꾸면 전부
    const group = (name, d, list) => {
      const all = list.map(unit);
      const one = all[0] || unit({ s: {} });
      const attrs = {};
      for (const [k, a] of Object.entries(one.attrs)) {
        attrs[k] = { ...a };
        if (a.get) attrs[k].get = () => (all.length ? one.attrs[k].get() : a.text || k === 'name' ? 'None' : 0);
        if (a.set) attrs[k].set = (v) => { for (const o of all) o.attrs[k].set(v); };
        if (a.call) attrs[k].call = (...v) => { for (const o of all) o.attrs[k].call(...v); };
      }
      return { name, d, attrs, del: () => { for (const o of all) o.del(); }, items: () => all, item: unit, ...(all.length ? { pos: one.pos, put: one.put, drive: one.drive } : {}) };
    };
    const live = () => w.units.filter((u) => !u.dead);
    const byKind = new Map();
    for (const u of live()) byKind.set(u.s, [...(byKind.get(u.s) || []), u]);
    const named = {};
    for (const [s, list] of byKind) {
      const k = id(short(s));
      named[k] = group(k, `소환한 ${s.name}${list.length > 1 ? ` 전부 (${list.length})` : ''}`, list);
      named[s.id] = { ...named[k], hide: true };
      if (list.length > 1) list.slice(0, 12).forEach((u, i) => (named[`${k}_${i + 1}`] = group(`${k}_${i + 1}`, `${i + 1}번째 ${s.name}`, [u])));
    }
    const every = group('summons', '', live());

    // ---------- 축구공 ----------
    const ball = w.ball && {
      name: 'ball', halt: (s) => holdShot(w.ball, w.now + s * 1000), pos: w.ball, drive: { k: 'u', o: w.ball, name: '축구공' },
      put: (x, y) => Object.assign(w.ball, { x: clamp(x, 26, W - 26), y: clamp(y, BOARD + 26, H - 26) }),
      attrs: { ...xy(w.ball, (x, y) => ball.put(x, y)), vx: field('가로 속도', w.ball, 'vx', -900, 900), vy: field('세로 속도', w.ball, 'vy', -900, 900) },
    };

    const missing = (name, how) => ({ name, attrs: {}, miss: () => `아직 없어요. ${how} 부터 해요` });
    const flag = (d, k) => ({ d: `${d} (True, False)`, vals: [['True', '켜기'], ['False', '끄기']], get: () => w[k], set: (v) => (w[k] = !!v) });
    const run = (cmd, arg) => { p.menuAt = 0; const ok = api.command(lobby, p.id, cmd, arg, now); p.menuAt = 0; return ok; };
    const GAMES = Object.entries(api.GAMES).map(([k, g]) => [k, g.name]);
    const gunOf = () => p.gun || (p.gun = { ...GUN });
    const part = (d, k, vals, mul = 1) => ({ d, vals, get: () => (p.gun || GUN)[k] / mul, set: (v) => (gunOf()[k] = clamp(v, ...Gun.LIMIT[k]) * mul) });
    const bullet = (q) => ({ name: 'bullet', halt: (s) => holdShot(q, w.now + s * 1000), del: () => { q.life = 0; }, attrs: { x: field('가로 위치', q, 'x', 0, W), y: field('세로 위치', q, 'y', 0, H), vx: field('가로 속도', q, 'vx', -3000, 3000), vy: field('세로 속도', q, 'vy', -3000, 3000), size: field('크기', q, 'r', 1, 200) } });

    const roots = {
      skill: RUN.skillRoot(p, print),
      me: { d: '나', ...player(p, 'me') },
      team: { name: 'team', d: '교실에 있는 사람들', items: () => [...lobby.values()].map((q) => player(q, id(shownName(q.name)))), item: (q) => player(q, 'player'), attrs: team },
      enemy: boss ? { ...boss, name: 'enemy', d: '교실의 선생님', attrs: { ...hide(boss.attrs), [boss.name]: { d: b.name, ...boss } } } : { d: '교실의 선생님 (boss 로 먼저 부르기)', ...missing('enemy', 'boss("수학")') },
      boss: {
        d: '교실에 선생님 부르기', top: true, words: true, vals: SUMMON.KINDS.filter((k) => k.type === 'teacher' && !k.still).map((k) => [`"${short(k)}"`, k.name]),
        call: (v = '수학') => {
          const k = SUMMON.find(v);
          if (!k || k.type !== 'teacher' || !run('boss', k.id)) throw new ScriptError('NameError', `${show(v)} 선생님은 없어요. boss("수학") 처럼 써요`);
        },
      },
      summon: {
        name: 'summon', d: '뭐든지 소환. summon("수학", "ally", 3)', top: true, words: true, vals: SUMMON.VALS.filter(([v]) => !/산타|숙제/.test(v)), attrs: named,
        miss: (k) => (SUMMON.find(k.replace(/_\d+$/, '')) ? `${k} 은(는) 아직 안 불렀어요. summon("${k.replace(/_\d+$/, '')}") 부터 해요` : `소환한 것 중에 ${k} 이(가) 없어요`),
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
          const list = name === 'all' || name === '전부' ? SUMMON.KINDS.filter((k) => k.look) : [SUMMON.find(name)];
          if (!list[0] || !list[0].look) throw new ScriptError('NameError', name ? `"${name.slice(0, 20)}" 은(는) 여기 없어요. ${SUMMON.KINDS.filter((k) => k.look).map(short).join(', ')}, all 중에 골라요` : '누구를 부를지 써요. summon("수학") 처럼');
          for (const s of list) api.spawn(p, s, side, Math.floor(n));
        },
      },
      summons: { ...every, d: '소환한 것들', attrs: { ...every.attrs, count: read('지금 몇 명', () => live().reduce((n, u) => Math.min(INF, n + u.n), 0)), clear: { d: '전부 돌려보내기', noarg: true, call: every.del }, ...hide(named) } },
      ball: ball ? { d: '축구공', ...ball } : { d: '축구공 (game.ball = True 로 켜기)', ...missing('ball', 'game.ball = True') },
      weapon: {
        name: 'weapon', d: '내 기본 공격 (PVP 상태에서)',
        attrs: {
          damage: part('한 발 데미지', 'dmg', [['1', '원래대로'], ['5', '한 방']]), cooldown: part('쏘는 간격 (초)', 'cd', [['0.05', '아주 빠르게'], ['0.42', '원래대로']], 1000), count: part('한 번에 몇 발', 'count', [['3', ''], ['20', '']]),
          spread: part('퍼지는 정도', 'spread', [['0.1', '좁게'], ['0.31', '사방으로 (20발일 때)']]), speed: part('총알 속도', 'speed', [['520', '원래대로'], ['1200', '빠르게']]), size: part('총알 크기', 'r', [['7', '원래대로'], ['30', '크게']]),
        },
      },
      bullets: {
        name: 'bullets', d: '날아다니는 것 전부', items: () => w.shots.slice(0, 300).map(bullet), item: bullet, del: () => { w.shots = []; },
        attrs: {
          count: read('지금 몇 개', () => w.shots.length),
          clear: { d: '전부 지우기', noarg: true, call: () => { w.shots = []; } },
          go: {
            d: '날아가던 방향 바꾸기', vals: [['"away"', '나한테서 멀어지게'], ['"follow"', '나한테 오게'], ['"circle"', '내 둘레를 돌게'], ['"stop"', '멈추기']],
            call: (v) => {
              if (!['away', 'follow', 'circle', 'stop'].includes(v)) throw new ScriptError('ValueError', 'bullets.go("away") 처럼 away, follow, circle, stop 중에 골라요');
              for (const q of w.shots) {
                const sp = Math.max(150, Math.hypot(q.vx, q.vy));
                const a = Math.atan2(p.y - q.y, p.x - q.x) + (v === 'away' ? Math.PI : v === 'circle' ? Math.PI / 2 : 0);
                [q.vx, q.vy] = v === 'stop' ? [0, 0] : [Math.cos(a) * sp, Math.sin(a) * sp];
              }
            },
          },
        },
      },
      game: {
        name: 'game', d: '교실 전체',
        attrs: {
          pvp: { d: 'PVP 상태 (True, False)', vals: [['True', '서로 싸우기'], ['False', '평화롭게']], get: () => w.pvp, set: (v) => { if (!!v !== w.pvp) run('pvp'); } },
          ball: { d: '축구 (True, False)', vals: [['True', '켜기'], ['False', '끄기']], get: () => !!w.ball, set: (v) => { if (!!v !== !!w.ball) run('ball'); } },
          play: { d: '미니게임 시작', vals: GAMES.map(([k, n]) => [`"${k}"`, n]), call: (v) => { const g = GAMES.find(([k, n]) => k === v || n === v || id(n) === v); if (!g) throw new ScriptError('NameError', `game.play("stars") 처럼 ${GAMES.map((q) => q[0]).join(', ')} 중에 골라요`); run('game', g[0]); } },
          dark: flag('불 끄기', 'dark'),
          ice: flag('빙판 바닥', 'ice'),
          flip: flag('교실 거꾸로 뒤집기', 'flip'),
          speed: field('총알과 소환수 빠르기 (배)', w, 'speed', 0.1, 4, [['0.3', '느린 화면'], ['1', '원래대로'], ['2', '2배']]),
          freeze: { d: '시간 정지 (초). 사람은 움직인다', vals: [['3', ''], ['10', '']], get: () => Math.max(0, (w.freeze - now) / 1000), set: (v) => (w.freeze = w.now + clamp(v, 0, 1e5) * 1000) },
        },
      },
      print: { d: '글자 띄우기', call: (...a) => print(a.map(show).join(' ')) },
      stop: { d: '돌고 있는 코드 다 끄기', noarg: true, call: () => { for (const j of p.jobs) j.dead = true; print('다 껐어요'); } },
      help: { d: '쓸 수 있는 것 보기', noarg: true, call: () => { const l = Object.entries(roots).filter(([, r]) => r.d).map(([k, r]) => `${k}${r.call ? '( )' : ''}  ${r.d}`); for (let i = 0; i < l.length; i += 4) print(l.slice(i, i + 4).join('\n')); } },
    };

    // ---------- 스킬 재료. 피해는 PVP 상태일 때만 ----------
    const awake = () => !p.dead;
    const aim = () => p.aim ?? -Math.PI / 2;
    const ev = (...e) => w.ev.length < 120 && w.ev.push(e);
    const boom = (x, y, dmg, r) => { ev('cboom', Math.round(x), Math.round(y), Math.round(r)); api.area(lobby, p, x, y, r, dmg, now); };
    const ray = (deg, dmg, width) => { const a = aim() + (deg * Math.PI) / 180; ev('ray', Math.round(p.x), Math.round(p.y), Math.round(a * 100) / 100, width); api.ray(lobby, p, a, dmg, width, now); };
    const later = (s, fn) => w.later.length < 300 && w.later.push({ at: now + s * 1000, fn });
    const near = () => api.near(lobby, p) || { x: p.x + Math.cos(aim()) * 260, y: p.y + Math.sin(aim()) * 260 };
    const act = (d, vals, how, call) => ({ d, top: true, vals, call: (...a) => { nums(a, how); if (awake()) call(...a); } });
    const V = [['1', ''], ['5', '한 방']];
    Object.assign(roots, {
      shoot: act('총알 한 발. shoot(각도, 데미지, 속도, 크기). 0도가 마우스 쪽', [['0', '마우스 쪽으로'], ['30, 1', '30도 옆으로'], ['0, 2, 900, 20', '크고 빠르게']], 'shoot(30, 1)', (deg = 0, dmg = 1, speed = 520, r = 7) => api.shoot(p.id, p.x, p.y, aim() + (deg * Math.PI) / 180, { job: p.job, dmg: clamp(dmg, 0, INF), speed: clamp(speed, 50, 3000), r: clamp(r, 2, 60) })),
      boom: act('폭발. boom(가로, 세로, 데미지, 크기)', [['me.x, me.y, 1, 200', '내 둘레']], 'boom(640, 600, 1)', (x = near().x, y = near().y, dmg = 1, r = 120) => boom(x, y, dmg, clamp(r, 20, 500))),
      blink: act('마우스 쪽으로 순간 이동. blink(거리)', [['200', ''], ['500', '멀리'], ['-200', '뒤로']], 'blink(200)', (n = 200) => { const [x, y] = [p.x, p.y]; [p.x, p.y] = inside(x + Math.cos(aim()) * n, y + Math.sin(aim()) * n); p.ep++; ev('warp', Math.round(x), Math.round(y), Math.round(p.x), Math.round(p.y)); }),
      fire: act('유도탄 쏘기', V, 'fire(1)', (v = 1) => api.shoot(p.id, p.x, p.y, aim(), { job: p.job, dmg: v, r: 10, home: true, life: 4 })),
      laser: act('레이저 쏘기', V, 'laser(1)', (v = 1) => ray(0, v, 14)),
      beam: act('굵은 레이저를 2초 동안 (마우스 쪽)', V, 'beam(1)', (v = 1) => { for (let i = 0; i < 14; i++) later(i * 0.14, () => { if (awake()) ray(0, i % 4 ? 0 : v, 26); }); }),
      cross: act('여덟 방향 레이저', V, 'cross(1)', (v = 1) => { for (let i = 0; i < 8; i++) ray(i * 45, v, 12); }),
      nova: act('사방으로 총알 24발', V, 'nova(1)', (v = 1) => { for (let i = 0; i < 24; i++) api.shoot(p.id, p.x, p.y, (i / 24) * Math.PI * 2, { job: p.job, dmg: v }); }),
      missile: act('유도 미사일 8발', V, 'missile(1)', (v = 1) => { for (let i = 0; i < 8; i++) api.shoot(p.id, p.x, p.y, aim() + i * 0.78, { job: p.job, dmg: v, r: 9, home: true, life: 4 }); }),
      bomb: act('가까운 상대에게 폭탄', V, 'bomb(1)', (v = 1) => { const t = near(); boom(t.x, t.y, v, 110); }),
      sky: act('가까운 상대에게 아주 큰 폭발', V, 'sky(1)', (v = 1) => { const t = near(); boom(t.x, t.y, v, 230); }),
      meteor: act('운석 8개 떨어뜨리기', V, 'meteor(1)', (v = 1) => { for (let i = 0; i < 8; i++) later(i * 0.22, () => boom(60 + Math.random() * (W - 120), TOP + 40 + Math.random() * (H - TOP - 100), v, 120)); }),
      slash: act('앞을 크게 베기', V, 'slash(1)', (v = 1) => boom(p.x + Math.cos(aim()) * 110, p.y + Math.sin(aim()) * 110, v, 120)),
      heal: act('모두 회복', [['5', '']], 'heal(5)', (v = 5) => { for (const q of lobby.values()) if (!q.dead) q.hp = clamp(q.hp + v, 1, Math.max(q.max || api.HP, q.hp)); ev('cboom', Math.round(p.x), Math.round(p.y), 90, 1); }),
      shield: act('모두 무적 (초)', [['4', '']], 'shield(4)', (v = 4) => { for (const q of lobby.values()) q.inv = Math.max(q.inv, now + clamp(v, 0, 60) * 1000); }),
      robot: act('로봇 부르기. 숫자만큼', [['1', ''], ['20', '']], 'robot(3)', (n = 1) => api.spawn(p, SUMMON.find('robot'), 'ally', Math.floor(n))),
      titan: act('대왕 로봇 부르기', [['1', '']], 'titan(1)', (n = 1) => api.spawn(p, SUMMON.find('titan'), 'ally', Math.floor(n))),
      explode: { d: '소환한 내 편을 전부 터뜨리기', noarg: true, top: true, call: () => { for (const u of live()) if (u.side === 'ally' && u.owner === p.id) { u.dead = true; boom(u.x, u.y, 2 * u.power, 130); } } },
      party: { d: '폭죽 파티', noarg: true, top: true, call: () => void (w.party = 7) },
      title: { d: '화면 가운데 큰 글자', top: true, vals: [['"불꽃!"', '']], call: (v = '', sub = '') => void (w.ev.filter((e) => e[0] === 'say').length < 3 && w.ev.push(['say', show(v).slice(0, 20), show(sub).slice(0, 30), '#4dff9a'])) },
      dance: { d: '다 같이 춤추기 (초)', top: true, vals: [['5', ''], ['20', '']], call: (v = 5) => { w.dance = now + clamp(typeof v === 'number' ? v : 5, 0, 60) * 1000; } },
    });

    const named2 = (o) => {
      const k = SUMMON.find(o);
      return named[id(o)] || (k && named[k.id]) || team[id(o)] || (k && b && k.id === b.id ? boss : null);
    };
    roots.effect = effectRoot({ roots, find: named2, me: [p.x, p.y], mid: [W / 2, H / 2], emit: (e) => void (w.ev.filter((q) => q[0] === 'fx').length < 40 && ev(...e)) });
    roots.freeze = freezeRoot(
      [['enemy, 2', '교실의 선생님을 2초'], ['team, 2', '모두'], ...Object.keys(team).filter((k) => team[k].pos !== p).map((k) => [`team.${k}, 2`, '친구']), ['summons, 2', '소환한 것 전부'], ['bullets, 2', '날아다니는 탄'], ['ball, 2', '축구공'], ['game, 2', '사람 빼고 전부']],
      named2,
      (s) => (w.freeze = w.now + s * 1000),
      (s) => {
        w.freeze = w.now + s * 1000;
        for (const q of lobby.values()) api.halt(lobby, q, s, w.now);
      }
    );
    // 마우스로 고를 수 있는 것: 선생님, 적, 그리고 PVP 상태면 다른 사람
    Object.assign(roots, mouseRoots(p, () => [
      ...(boss ? [{ o: boss, r: api.bossR * b.size }] : []),
      ...live().filter((u) => u.side === 'enemy').map((u) => ({ o: unit(u), r: u.r * u.size })),
      ...(w.pvp ? Object.values(team).filter((q) => q.pos !== p && !q.pos.dead).map((q) => ({ o: q, r: api.radius(q.pos) })) : []),
    ]));
    // slash(대상, 데미지) 는 그 상대만 벤다
    const strike = (o, dmg, how, seen) => {
      if (typeof dmg !== 'number' || dmg < 0) throw new ScriptError('TypeError', `${how}(enemy, 10) 처럼 데미지를 숫자로 써요`);
      const list = cutList(o, named2, how);
      if (!awake()) return;
      for (const { pos: q } of list) {
        if (q === p || q.side === 'ally') {
          if (list.length > 1) continue; // 여럿이면 상대만
          throw new ScriptError('ValueError', `우리 편은 안 돼요. ${how}(enemy, 10) 처럼 상대를 써요`);
        }
        const friend = lobby.get(q.id) === q;
        if (!friend && q !== w.boss && !w.units.includes(q)) continue; // 때리는 도중에 이미 죽었다
        if (friend && !w.pvp) throw new ScriptError('RuntimeError', '친구는 PVP 상태일 때만 돼요. game.pvp = True 를 먼저 해요');
        if (q.dead || (q === b && w.boss !== b)) continue;
        if (seen) seen(q);
        api.cut(lobby, p, q, dmg, now);
      }
    };
    roots.damage = { d: '데미지만 주기. damage(대상, 데미지)', top: true, soft: true, words: 'new', vals: [['enemy, 10', '선생님에게 10'], ['summons, 5', '소환한 적 전부']], call: (o = roots.enemy, dmg = 1) => strike(o, dmg, 'damage') };
    const wide = roots.slash.call;
    Object.assign(roots.slash, {
      d: '베기. slash(대상, 데미지) 는 그 상대만, slash(1) 은 앞을 크게', words: 'new', vals: [['enemy, 10', '선생님만 베기'], ...roots.slash.vals],
      call: (o, dmg = 1) => {
        if (o === undefined || typeof o === 'number') return wide(o);
        strike(o, dmg, 'slash', (q) => ev('cut', Math.round(q.x), Math.round(q.y), Math.round(Math.atan2(q.y - p.y, q.x - p.x) * 100) / 100, Math.round(q === b ? api.bossR * b.size : q.s ? q.r * q.size : api.radius(q))));
      },
    });
    // ---------- 장난 ----------
    const thing = (o, how) => {
      if (!o || !o.pos) throw new ScriptError('TypeError', `${o && o.name ? o.name : show(o === undefined ? null : o)} 은(는) ${o && o.miss ? '아직 없어요' : '안 돼요'}. ${how} 처럼 써요`);
      return o;
    };
    const friends = Object.keys(team).filter((k) => team[k].pos !== p);
    roots.control = {
      d: '직접 조종하기. 끝내려면 Q 나 control()', top: true, words: 'new',
      vals: [['enemy', '교실의 선생님을 조종'], ['ball', '축구공을 조종'], ...friends.map((k) => [`team.${k}`, '친구를 조종 (30초)']), ...Object.keys(named).filter((k) => !named[k].hide).map((k) => [`summon.${k}`, named[k].d])],
      call: (o) => {
        if (o === undefined || o === null || (o.pos && o.pos === p)) return void TRICK.release(api.stage(lobby), p);
        if (typeof o === 'string') {
          const at = named2(o);
          if (!at) throw new ScriptError('NameError', `${o} 이(가) 없어요. control(enemy), control(summon.수학), control(team.철수) 처럼 써요`);
          o = at;
        }
        thing(o, 'boss("수학") 을 하고 control(enemy)');
        if (!awake()) return;
        const d = o.drive;
        if (d.k === 'p' && (d.o.dead || d.o.drive || (d.o.ctl && d.o.ctl.by !== p.id))) throw new ScriptError('ValueError', `${d.name} 은(는) 지금 조종할 수 없어요`);
        TRICK.drive(api.stage(lobby), p, { k: d.k, o: d.o, name: d.name }, now);
        print(`${d.name} 조종 시작! WASD 로 움직이고 SPACE 로 돌진, Q 로 끝`);
      },
    };
    roots.swap = {
      d: '둘의 자리 바꾸기. swap(me, enemy)', top: true, vals: [['me, enemy', '나와 선생님'], ...friends.map((k) => [`me, team.${k}`, '나와 친구'])],
      call: (a, c) => {
        const [o, q] = [thing(a, 'swap(me, team.철수)'), thing(c, 'swap(me, team.철수)')];
        const [x, y, x2, y2] = [o.pos.x, o.pos.y, q.pos.x, q.pos.y].map(Math.round);
        o.put(x2, y2);
        q.put(x, y);
        ev('warp', x, y, x2, y2);
      },
    };
    roots.rewind = { d: '모두의 자리와 체력을 몇 초 전으로 (최대 10)', top: true, vals: [['3', '3초 전'], ['10', '10초 전']], call: (v = 3) => { nums([v], 'rewind(3)'); api.rewind(lobby, clamp(v, 0.3, 10), now); ev('rew'); } };
    roots.delete = {
      d: '지우기. delete enemy 하면 선생님이 사라져요', top: true, vals: [['enemy', '선생님'], ['summons', '소환한 것 전부'], ['bullets', '날아다니는 것 전부'], ['game', '켜진 것 전부 (메뉴의 딜리트)']],
      call: (o = roots.game) => {
        if (o === roots.game) return void run('delete');
        if (!o || !o.del) throw new ScriptError('TypeError', `${o && o.name ? o.name : show(o)} 은(는) 못 지워요. delete enemy 처럼 써요`);
        o.del();
      },
    };
    for (const k of ['boss', 'summon', 'robot', 'titan', 'explode', 'delete']) roots[k].renew = true;
    for (const k of ['pvp', 'ball', 'play']) roots.game.attrs[k].renew = true;
    return { roots, vars: p.vars, print };
  }
  const RUN = require('./runner')({ world, ready: (_, p) => api.canUse(p), push, awake: (_, p) => !p.dead });
  return RUN;
};
