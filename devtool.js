// 빌더의 궁극기: 코드 창. 여기 적힌 것만 읽고 바꿀 수 있다. 말은 shared/script.js 가 해석한다
const { INF, ScriptError, parse, run, show } = require('./shared/script');
const Gun = require('./shared/gun');
const MAX_TEXT = 3000;
const MAX_JOBS = 5; // 동시에 도는 코드 수
const MAX_SHOTS = 300;

module.exports = ({ C, exec, killCheck, surviving, shownName, clearShow }) => {
  const reset = (p) => {
    p.mod = { damage: 1, speed: 1 };
    p.gun = null;
    p.vars = new Map();
    p.jobs = []; // 도는 중인 코드 { it, at }
    p.coding = false; // 창을 연 동안은 무적 (움직일 수가 없어서)
    p.codeAt = 0;
    p.codeN = 0;
  };
  const resetParty = (party) => (party.mod = { damage: 1, speed: 1, attack: true, guard: true, bulletSpeed: 1, bulletSize: 1 });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const id = (name) => (String(name).trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || '이름없음').replace(/^(\d)/, '_$1');

  // 숫자 하나: o[k] 를 [a, b] 안에서 바꾼다
  const field = (d, o, k, a, b, vals, after) => ({ d, vals, get: () => o[k], set: (v) => { o[k] = clamp(Number(v), a, b); after && after(o[k]); } });
  const read = (d, get) => ({ d, get });
  const HPS = [['1', '한 대만 치면 끝'], ['100', ''], ['99999', '엄청 단단하게'], ['inf', '무한']];
  const MULS = [['1', '원래대로'], ['2', '2배'], ['10', '10배'], ['1000', '1000배'], ['0', '없애기']];
  const SECS = [['3', '3초'], ['10', '10초'], ['999', '아주 오래'], ['0', '바로 끝']];

  function world(party, p, now) {
    const b = party.boss;
    const m = party.mod;
    const player = (q, name) => ({
      name,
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
        x: { d: '가로 위치 (0~1600)', vals: [['800', '가운데']], get: () => q.x, set: (v) => tele(q, v, q.y) },
        y: { d: '세로 위치 (0~1200)', vals: [['600', '가운데']], get: () => q.y, set: (v) => tele(q, q.x, v) },
      },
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
    const boss = {
      name: bossName,
      attrs: {
        hp: { d: '체력', vals: [['1', '한 대만 치면 끝'], ['0', '바로 이기기'], [`enemy.${bossName}.max_hp / 2`, '절반'], ['inf', '무한']], get: () => b.hp, set: (v) => { if (surviving(party) && v > 0) throw new ScriptError('ValueError', '이 상대는 버티기라서 time_left 를 바꿔요 (0은 돼요)'); b.hp = clamp(v, 0, INF); b.maxHp = Math.max(b.maxHp, b.hp); } },
        max_hp: field('최대 체력', b, 'maxHp', 1, INF, HPS, (v) => (b.hp = Math.min(b.hp, v))),
        damage: field('주는 데미지 (배, 탄과 광역기 모두)', m, 'damage', 0, 1000, [['0', '안 아프게'], ['1', '원래대로'], ['2', '2배']]),
        speed: field('움직이는 속도 (배)', m, 'speed', 0, 5, [['0', '멈추기'], ['1', '원래대로'], ['3', '3배']]),
        attack: { d: '공격할지 (True, False)', vals: [['False', '공격 안 함'], ['True', '공격함']], get: () => m.attack, set: (v) => (m.attack = !!v) },
        guard: { d: '한 방에 안 죽게 보호 (True, False)', vals: [['False', 'inf 데미지면 한 방'], ['True', '보호함']], get: () => m.guard, set: (v) => (m.guard = !!v) },
        stun: { d: '기절 (초)', vals: SECS, get: () => Math.max(0, b.stun - party.bt), set: (v) => (b.stun = party.bt + clamp(v, 0, 1e6)) },
        x: { d: '가로 위치 (0~1600)', vals: [['800', '가운데'], ['me.x', '내 자리']], get: () => b.x, set: (v) => { b.x = b.tx = clamp(v, C.BOSS_R, C.W - C.BOSS_R); } },
        y: { d: '세로 위치 (0~1200)', vals: [['600', '가운데'], ['me.y', '내 자리']], get: () => b.y, set: (v) => { b.y = b.ty = clamp(v, C.BOSS_R, C.H - C.BOSS_R); } },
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
      attrs: { x: field('가로 위치', q, 'x', -50, C.W + 50), y: field('세로 위치', q, 'y', -50, C.H + 50), vx: field('가로 속도', q, 'vx', -3000, 3000), vy: field('세로 속도', q, 'vy', -3000, 3000), damage: field('데미지', q, 'dmg', 0, INF), size: field('크기', q, 'r', 1, 200) },
    });
    const minion = (q) => ({ name: 'minion', attrs: { hp: field('체력', q, 'hp', 1, INF), x: field('가로 위치', q, 'x', 0, C.W), y: field('세로 위치', q, 'y', 0, C.H), size: field('크기', q, 'r', 4, 200) } });
    const live = () => party.minions.filter((q) => !q.dead && q.kind !== 3);

    const roots = {
      me: { d: '나', ...player(p, 'me') },
      enemy: { name: 'enemy', d: '적 (선생님)', attrs: { [bossName]: { d: '지금 싸우는 상대', ...boss } } },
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
        },
      },
      minions: { name: 'minions', d: '선생님이 부른 것들', items: () => live().map(minion), item: minion, attrs: { count: read('지금 몇 개', () => live().length), clear: { d: '전부 없애기', noarg: true, call: () => { for (const q of live()) q.dead = true; } } } },
      team: { name: 'team', d: '우리 팀', items: () => [...party.players.values()].map((q) => player(q, id(shownName(q.name)))), item: (q) => player(q, 'player'), attrs: {} },
      game: {
        name: 'game', d: '게임 전체',
        attrs: {
          score: field('점수', party, 'score', 0, 1e9, [['99999', '']]),
          freeze: { d: '시간 정지 (초)', vals: SECS, get: () => Math.max(0, (party.freezeUntil - now) / 1000), set: (v) => (party.freezeUntil = now + clamp(v, 0, 1e6) * 1000) },
          time: read('싸운 시간 (초)', () => Math.round((now - party.startedAt) / 100) / 10),
        },
      },
      x: { d: '빠른 코드의 변수 x', vals: [['100', ''], ['inf', '무한']], get: () => p.env.x, set: (v) => (p.env.x = v) },
      print: { d: '글자 띄우기', call: (...a) => print(a.map(show).join(' ')) },
      stop: { d: '돌고 있는 코드 다 끄기', noarg: true, call: () => { for (const j of p.jobs) j.dead = true; print('다 껐어요'); } },
      help: { d: '쓸 수 있는 것 보기', noarg: true, call: () => { for (const [k, r] of Object.entries(roots)) if (r.d) print(`${k}${r.call ? '( )' : ''}  ${r.d}`); } },
    };
    [...party.players.values()].forEach((q) => {
      let k = id(shownName(q.name));
      while (Object.hasOwn(roots.team.attrs, k)) k += '_2';
      roots.team.attrs[k] = { d: q === p ? '나' : '친구', ...player(q, k) };
    });
    for (const [k, d] of [['fire', '유도탄 쏘기'], ['laser', '레이저 쏘기'], ['bomb', '폭탄 떨어뜨리기'], ['heal', '모두 회복 (최대 5)'], ['shield', '모두 무적 (최대 4초)']])
      roots[k] = {
        d, vals: k === 'heal' || k === 'shield' ? [['4', '']] : [['100', ''], ['x', '변수 x 만큼'], ['inf', '무한']],
        call: (v = 1) => {
          if (typeof v !== 'number') throw new ScriptError('TypeError', `${k}( ) 안에는 숫자를 넣어요`);
          if (k !== 'heal' && k !== 'shield') pierce(v);
          if (p.state === 'alive' && party.shots.length < MAX_SHOTS && p.bombs.length < 60) exec(party, p, k, v, now);
        },
      };
    const print = (msg) => say(party, p, String(msg).slice(0, 300), 0);
    return { roots, vars: p.vars, print };
  }

  // 한 틱에 너무 많이 찍으면 뒤는 버린다
  function say(party, p, msg, bad) {
    if (p.sayAt !== party.now) {
      p.sayAt = party.now;
      p.said = 0;
    }
    if (p.said++ < 25) party.events.push(['cout', p.id, msg, bad ? 1 : 0]);
  }

  function step(party, p, job, now) {
    Object.assign(job.world, world(party, p, now)); // 보스나 탄이 바뀌었을 수 있으니 매번 새로
    try {
      const r = job.it.next();
      if (r.done) job.dead = true;
      else job.at = now + r.value * 1000;
    } catch (e) {
      job.dead = true;
      say(party, p, e instanceof ScriptError ? e.message : 'RuntimeError: 실행하다가 멈췄어요', 1);
      if (!(e instanceof ScriptError)) console.error('코드 창 오류', e.message);
    }
  }

  const ready = (party, p) => !!p && !!p.job.build && !party.pvp && party.status === 'playing' && !!party.boss && !(party.boss.intro > 0);

  function code(party, p, text, now) {
    if (!ready(party, p) || typeof text !== 'string' || text.length > MAX_TEXT) return false;
    // 1초에 20줄까지. 넘으면 버렸다고 알려준다
    if (now - p.codeAt > 1000) {
      p.codeAt = now;
      p.codeN = 0;
    }
    if (++p.codeN > 20) {
      if (p.codeN === 21) say(party, p, '너무 빨라요! 조금 있다가 다시 쳐요', 1);
      return false;
    }
    let prog;
    try {
      prog = parse(text);
    } catch (e) {
      say(party, p, e instanceof ScriptError ? e.message : 'SyntaxError: 읽을 수 없어요', 1);
      return true;
    }
    // 똑같은 코드가 이미 돌고 있으면 새로 갈아 끼운다
    p.jobs = p.jobs.filter((j) => j.text !== text);
    const w = {};
    const job = { text, world: w, it: run(prog, w), at: now };
    step(party, p, job, now);
    p.jobs = p.jobs.filter((j) => !j.dead);
    if (job.dead) return true;
    if (p.jobs.length >= MAX_JOBS) say(party, p, `한 번에 ${MAX_JOBS}개까지만 돌릴 수 있어요. stop() 으로 꺼요`, 1);
    else p.jobs.push(job);
    return true;
  }

  function update(party, now) {
    for (const p of party.players.values()) {
      if (!p.job.build) continue;
      if (p.coding && p.state === 'alive') p.invUntil = Math.max(p.invUntil, now + 120);
      if (!p.jobs.length) continue;
      for (const j of [...p.jobs]) if (!j.dead && now >= j.at && party.boss) step(party, p, j, now);
      p.jobs = p.jobs.filter((j) => !j.dead);
    }
  }

  // 자동추천 목록 (지금 값 포함)
  function info(party, p, now) {
    if (!ready(party, p)) return null;
    const val = (v) => (typeof v === 'number' ? (Math.abs(v) >= INF ? 'inf' : Math.round(v * 100) / 100) : v);
    const tree = (attrs, blank) =>
      Object.fromEntries(
        Object.entries(attrs).map(([k, a]) => {
          const e = { d: a.d };
          if (a.vals) e.vals = a.vals;
          if (a.call) Object.assign(e, { fn: true, noarg: a.noarg });
          if (a.get) Object.assign(e, { v: blank ? 0 : val(a.get()), ro: !a.set || undefined });
          if (a.attrs) e.attrs = tree(a.attrs);
          if (a.item) e.item = tree(a.item(k === 'team' ? p : {}).attrs, true);
          return [k, e];
        })
      );
    return tree(world(party, p, now).roots);
  }
  const open = (party, p, on) => (p.coding = !!on && ready(party, p));
  return { reset, resetParty, code, update, info, open };
};
