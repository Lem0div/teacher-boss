// 코드 창에서 친 코드를 돌리는 부분. 전투(devtool.js)와 교실(homecode.js)이 같이 쓴다
//   world(ctx, p, now) -> { roots, vars, print },  ctx 는 파티나 교실
const SHARE = require('./share');
const { INF, ScriptError, namesIn, parse, run, show, isList, packList, unpackList, LIST_HINT } = require('./shared/script');
const MAX_TEXT = 3000;
const MAX_JOBS = 5; // 동시에 도는 코드 수 (스킬은 따로 센다)
const MAX_SKILLS = 8;
const MAX_SHARE = 30000; // export 하나의 크기 (글자)
const TAKEN = { W: '이동', A: '이동', S: '이동', D: '이동', R: '코드 창' };

// freeze(대상, 초). find 는 이름만 썼을 때 찾는 것, all 은 freeze(game, 초), every 는 freeze(all, 초)
//   대상은 halt(초) 를 가진 것이거나 (선생님, 사람, 소환수, 공, 탄 하나), 여럿이면 items()
const EVERY = ['all', '전부', '모두', '전체'];
const freezeRoot = (vals, find, all, every) => ({
  d: '얼리기. freeze(enemy, 2) 는 2초 동안 멈춤. 0 이면 풀기', top: true, words: 'new', vals: [...vals, ['all, 5', '나까지 전부. 나는 고개만 돌릴 수 있음']],
  call: (o, s = 2) => {
    if (typeof o === 'number' || o === undefined || o === null) throw new ScriptError('TypeError', 'freeze(enemy, 2) 처럼 누구를 몇 초 얼릴지 써요. 그냥 기다리는 것은 wait(2)');
    if (typeof s !== 'number') throw new ScriptError('TypeError', '몇 초인지 숫자로 써요. freeze(enemy, 2)');
    const secs = Math.max(0, Math.min(600, s));
    if (EVERY.includes(o)) return void every(Math.min(30, secs));
    const t = typeof o === 'string' ? find(o) : o;
    if (t && t.name === 'game') return void all(secs);
    const list = t && t.items ? t.items() : [t];
    if (list.some((q) => !q || !q.halt)) throw new ScriptError('TypeError', `${t && t.name ? t.name : typeof o === 'string' ? o : '그것'} 은(는) ${t && t.miss ? t.miss('').replace(/^\s*은\(는\) /, '') : '못 얼려요. freeze(enemy, 2), freeze(team.철수, 2), freeze(bullets, 2) 처럼 써요'}`);
    for (const q of list) q.halt(secs);
  },
});
// 머리 위 글상자: me.text = "안녕". 지울 때까지 계속 떠 있고 언제든 바꿀 수 있다. 저장은 { v 글, c 색, s 크기 }
const COLORS = { 검정: '#2b2233', 빨강: '#e8475f', 주황: '#ff9f1c', 노랑: '#e0a800', 초록: '#2fa85c', 파랑: '#3d7bff', 하늘: '#2f9fe0', 보라: '#8a4dff', 분홍: '#ff5fa8', 회색: '#8a8494', black: '#2b2233', red: '#e8475f', orange: '#ff9f1c', yellow: '#e0a800', green: '#2fa85c', blue: '#3d7bff', sky: '#2f9fe0', purple: '#8a4dff', pink: '#ff5fa8', gray: '#8a8494' };
const tagAttrs = (get, set) => {
  const put = (more) => {
    const t = { v: '', c: '#2b2233', s: 1, ...get(), ...more };
    set(t);
  };
  return {
    text: {
      d: '머리 위 글상자. 계속 떠 있고, 다시 넣으면 바뀐다. 지우려면 ""', any: true, vals: [['"안녕!"', ''], ['me.hp', '지금 값'], ['""', '지우기']],
      get: () => (get() ? get().v : ''),
      set: (v) => put({ v: v === null || v === undefined ? '' : typeof v === 'number' ? v : show(v).slice(0, 60) }),
    },
    text_color: {
      d: '글상자 글자색', text: true, vals: ['빨강', '주황', '노랑', '초록', '파랑', '보라', '분홍', '검정'].map((k) => [`"${k}"`, '']).concat([['"#ff0000"', '색 번호']]),
      get: () => (get() ? get().c : COLORS.검정),
      set: (v) => {
        const c = Object.hasOwn(COLORS, String(v)) ? COLORS[v] : /^#[0-9a-f]{6}$/i.test(String(v)) ? v : null;
        if (!c) throw new ScriptError('ValueError', `그 색은 몰라요. ${Object.keys(COLORS).slice(0, 10).join(', ')} 이나 "#ff0000" 처럼 써요`);
        put({ c });
      },
    },
    text_size: { d: '글상자 크기 (배)', vals: [['1', '보통'], ['2', '크게'], ['4', '제일 크게']], get: () => (get() ? get().s : 1), set: (v) => put({ s: Math.max(0.5, Math.min(4, v)) }) },
  };
};
// 물들이기: who.color = "빨강". 지우려면 "" 나 "normal"
const tintAttr = (get, set) => ({
  color: {
    d: '물들이기. 지우려면 "normal"', text: true, vals: ['빨강', '파랑', '초록', '노랑', '보라', '검정'].map((k) => [`"${k}"`, '']).concat([['"#ff0000"', '색 번호'], ['"normal"', '원래대로']]),
    get: () => get() || 'normal',
    set: (v) => {
      if (v === '' || v === 'normal' || v === '원래대로') return set('');
      const c = Object.hasOwn(COLORS, String(v)) ? COLORS[v] : /^#[0-9a-f]{6}$/i.test(String(v)) ? v : null;
      if (!c) throw new ScriptError('ValueError', `그 색은 몰라요. ${Object.keys(COLORS).slice(0, 10).join(', ')} 이나 "#ff0000" 처럼 써요`);
      set(c);
    },
  },
});
// 마우스. 화면이 보내 준 자리와 클릭을 p.mouse 에 적어 둔다 { x, y, down, clicks }
const MAX_CLICKS = 20;
const setMouse = (p, x, y, down, click) => {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const m = p.mouse || (p.mouse = { clicks: [] });
  Object.assign(m, { x: Math.max(-200, Math.min(3000, x)), y: Math.max(-200, Math.min(3000, y)), down: !!down });
  if (click && m.clicks.length < MAX_CLICKS) m.clicks.push([m.x, m.y]);
};
//   foes() 는 고를 수 있는 적 [{ o 물건, r 반지름 }]
const mouseRoots = (p, foes) => {
  const at = () => p.mouse || { x: p.x, y: p.y, down: false, clicks: [] };
  const under = (x, y) => {
    let best = null;
    let near = 45; // 조금 빗나가도 봐준다
    for (const { o, r } of foes()) {
      const d = Math.hypot(o.pos.x - x, o.pos.y - y) - r;
      if (d < near) [near, best] = [d, o];
    }
    return best;
  };
  return {
    clicked: {
      soft: true,
      d: '마우스로 클릭한 적. 클릭이 없었으면 None', top: true, noarg: true,
      call: () => {
        const list = at().clicks;
        while (list.length) {
          const o = under(...list.shift());
          if (o) return o;
        }
        return null;
      },
    },
    mouse: {
      name: 'mouse', d: '마우스', soft: true, attrs: {
        x: { d: '가로 위치', get: () => Math.round(at().x) },
        y: { d: '세로 위치', get: () => Math.round(at().y) },
        down: { d: '누르고 있는지', get: () => at().down },
        target: { d: '마우스 밑에 있는 적 (없으면 None)', get: () => under(at().x, at().y) },
      },
    },
  };
};
// slash, damage(대상, 데미지) 의 대상을 하나씩. find 는 이름으로 찾기
const cutList = (o, find, how) => {
  const t = typeof o === 'string' ? find(o) : o;
  const list = t && t.items ? t.items() : [t];
  if (list.some((q) => !q || !q.pos)) throw new ScriptError('TypeError', `${t && t.name ? t.name : show(o)} 은(는) 안 돼요. ${how}(enemy, 100) 처럼 써요`);
  return list.slice(0, 30);
};
const tagView = (t) => (t && t.v !== '' ? [show(t.v), t.c, t.s] : undefined);
// effect(무엇, 몇 개, 어디, 크기). 보이기만 한다. 그리는 것은 lib/effects.ts
const EFFECTS = {
  star: '별', heart: '하트', fire: '불', water: '물', smoke: '연기', snow: '눈', note: '음표', flower: '꽃', bolt: '번개', ring: '고리', paper: '색종이', skull: '해골', boom: '폭발', spark: '반짝',
};
const EFFECT_ALIAS = { 불꽃: 'fire', 물방울: 'water', 꽃잎: 'flower', 전기: 'bolt', 원: 'ring', 펑: 'boom', 반짝이: 'spark', confetti: 'paper', lightning: 'bolt', explosion: 'boom', circle: 'ring', music: 'note', bomb: 'boom' };
const kindOf = (v) => Object.keys(EFFECTS).find((k) => k === v.toLowerCase() || EFFECTS[k] === v) || (Object.hasOwn(EFFECT_ALIAS, v.toLowerCase()) ? EFFECT_ALIAS[v.toLowerCase()] : [...v].slice(0, 10).join(''));
const xyOf = (o) => (o && o.pos ? [o.pos.x, o.pos.y] : o && o.attrs && o.attrs.x && o.attrs.x.get && o.attrs.y ? [o.attrs.x.get(), o.attrs.y.get()] : null);
//   me 는 '어디' 를 안 썼을 때의 자리, mid 는 화면 가운데, emit 은 이벤트 보내기
const effectRoot = ({ roots, find, me, mid, emit }) => ({
  d: '이펙트 (보이기만 해요). effect(무엇, 몇 개, 어디, 크기). 이모지나 글자도 돼요', top: true, words: 'new',
  vals: [['"별", 10, me, 1', '내 자리에 별 10개'], ['"하트", 10, enemy, 2', '선생님 자리에 큰 하트'], ['"불", 20, [500, 300], 1', '가로 500, 세로 300 에 불'], ['"😂", 10, me, 2', '이모지'], ...Object.values(EFFECTS).slice(2).map((k) => [`"${k}", 10, me, 1`, ''])],
  call: (what, n = 10, where, size = 1, ...more) => {
    const how = 'effect("별", 10, enemy, 2) 처럼 써요';
    let v = what;
    if (v && typeof v === 'object') v = v.fn ? v.name : Object.keys(roots).find((k) => roots[k] === v) || v.name; // effect(boom, ...) 처럼 따옴표를 뺐을 때
    if (typeof v === 'number') v = show(v);
    if (typeof v !== 'string' || !v.trim()) throw new ScriptError('TypeError', `무엇을 띄울지 써요. ${how}`);
    if (typeof n !== 'number') throw new ScriptError('TypeError', `두 번째는 몇 개인지 숫자로 써요. ${how}`);
    let at = where;
    if (typeof at === 'number' && typeof size === 'number' && more.length) {
      at = { list: [at, size] }; // effect("별", 10, 500, 300, 2)
      size = more[0];
    }
    if (typeof at === 'number') throw new ScriptError('TypeError', '자리는 [가로, 세로] 로 묶어요. effect("별", 10, [500, 300], 2) 처럼');
    if (typeof size !== 'number') throw new ScriptError('TypeError', `네 번째는 크기를 숫자로 써요 (1이 보통). ${how}`);
    if (typeof at === 'string') {
      const name = at;
      at = find(name);
      if (!at) throw new ScriptError('NameError', `${name.slice(0, 20)} 이(가) 어디인지 몰라요. ${how}`);
    }
    let spots;
    if (at === undefined || at === null) spots = [me];
    else if (at.name === 'game') spots = [mid];
    else if (at.list && at.list.length === 2 && at.list.every((q) => typeof q === 'number')) spots = [at.list];
    else if (at.items) spots = at.items().slice(0, 20).map(xyOf);
    else spots = [xyOf(at)];
    if (spots.some((q) => !q)) throw new ScriptError('TypeError', at.miss ? `${at.name} 은(는) ${at.miss('').replace(/^\s*은\(는\) /, '')}` : `그 자리는 못 찾아요. ${how}`);
    const count = Math.floor(Math.max(0, Math.min(200, n)));
    const big = Math.round(Math.max(0.2, Math.min(10, size)) * 100) / 100;
    if (count) for (const [x, y] of spots) emit(['fx', kindOf(v.trim()), count, Math.round(x), Math.round(y), big]);
  },
});
// 날아가는 탄: 속도를 적어 뒀다가 풀릴 때 돌려준다. t 는 지금 시각
const holdShot = (q, until) => {
  if (!q.hold) q.hold = { vx: q.vx, vy: q.vy };
  q.hold.until = until;
  q.vx = q.vy = 0;
};
const thaw = (list, t) => {
  for (const q of list)
    if (q.hold) {
      if (t >= q.hold.until) {
        [q.vx, q.vy] = [q.hold.vx, q.hold.vy];
        q.hold = null;
      } else q.vx = q.vy = 0;
    }
};

module.exports = ({ world, ready, push, awake }) => {
  const reset = (p) => Object.assign(p, { vars: new Map(), jobs: [], binds: new Map(), coding: false, codeAt: 0, codeN: 0, mouse: null });

  // 한 틱에 너무 많이 찍으면 뒤는 버린다
  function say(ctx, p, msg, bad, now) {
    if (p.sayAt !== now) {
      p.sayAt = now;
      p.said = 0;
    }
    if (p.said++ < 25) push(ctx, ['cout', p.id, String(msg).slice(0, 300), bad ? 1 : 0]);
  }
  function step(ctx, p, job, now) {
    job.world.refresh = () => Object.assign(job.world, world(ctx, p, now), { stale: false, share: (how, names, put) => share(p, job.world, how, names, put) });
    job.world.refresh(); // 보스나 탄이 바뀌었을 수 있으니 매번 새로
    p.again = job.ran; // 두 번째 틱부터
    job.ran = true;
    try {
      const r = job.it.next();
      if (r.done) job.dead = true;
      else job.at = now + r.value * 1000;
    } catch (e) {
      job.dead = true;
      say(ctx, p, e instanceof ScriptError ? e.message : 'RuntimeError: 실행하다가 멈췄어요', 1, now);
      if (!(e instanceof ScriptError)) console.error('코드 창 오류', e.message);
    }
  }
  // ---------- export / import ----------
  const plainValue = (v) => v === null || ['number', 'string', 'boolean'].includes(typeof v);
  // 함수 하나와 그 함수가 쓰는 내 함수, 변수까지
  function pack(p, name) {
    const vars = {};
    const todo = [name];
    while (todo.length) {
      const k = todo.pop();
      const v = p.vars.get(k);
      if (Object.hasOwn(vars, k) || v === undefined) continue;
      if (plainValue(v)) vars[k] = v;
      else if (isList(v)) {
        const l = packList(v);
        if (l) vars[k] = l;
      }
      else if (v.fn) {
        const bad = v.fn.params.find((q) => q.def !== undefined && !plainValue(q.def));
        if (bad) throw new ScriptError('TypeError', `${k}( ) 의 ${bad.v} 기본값이 숫자나 글자가 아니라서 못 올려요`);
        vars[k] = { fn: v.fn };
        todo.push(...namesIn(v.fn.body));
      }
    }
    return vars;
  }
  function share(p, w, how, names, put) {
    const list = SHARE.names();
    const none = (k) => new ScriptError('NameError', `올려 둔 것 중에 ${k} 이(가) 없어요. ${list.length ? `있는 것: ${list.slice(0, 20).join(', ')}` : '아직 아무것도 없어요. export 불꽃 으로 올려요'}`);
    if (how === 'export') {
      if (!names.length) throw new ScriptError('SyntaxError', 'export 불꽃 처럼 올릴 함수 이름을 써요');
      const all = names.some((q) => q.v === '*') ? [...p.vars].filter(([, v]) => v && v.fn).map(([k]) => k) : names.map((q) => q.v);
      for (const k of all) {
        const f = p.vars.get(k);
        if (!f || !f.fn) throw new ScriptError('NameError', `${k} 은(는) 내가 만든 함수가 아니에요. function ${k}(): 으로 먼저 만들어요`);
        if (!SHARE.has(k) && SHARE.size() >= SHARE.MAX) throw new ScriptError('MemoryError', `${SHARE.MAX}개까지만 올릴 수 있어요. unexport 로 지워요`);
        const text = JSON.stringify({ vars: pack(p, k) });
        if (text.length > MAX_SHARE) throw new ScriptError('MemoryError', `${k} 이(가) 너무 길어서 못 올려요`);
        const old = SHARE.has(k);
        SHARE.set(k, JSON.parse(text));
        w.print(`${k} ${old ? '새로 고침' : '올림'}! 다음 판에서도 import ${k} 로 받아요`);
      }
      return;
    }
    if (!names.length) return w.print(list.length ? `올려 둔 것: ${list.join(', ')}` : '아직 아무것도 없어요. export 불꽃 으로 올려요');
    if (how === 'unexport') {
      for (const { v } of names) {
        if (!SHARE.has(v)) throw none(v);
        SHARE.set(v, null);
        w.print(`${v} 을(를) 올린 곳에서 지웠어요`);
      }
      return;
    }
    for (const { v, as } of names.some((q) => q.v === '*') ? list.map((k) => ({ v: k, as: k })) : names) {
      const got = SHARE.get(v);
      if (!got) throw none(v);
      const more = [];
      for (const [k, x] of Object.entries(structuredClone(got.vars))) {
        const to = k === v ? as : k;
        const f = x && x.fn ? { name: to, attrs: {}, fn: x.fn } : unpackList(x);
        put(to, f);
        if (k === v && as !== v && namesIn(x.fn.body).has(v)) put(v, { ...f, name: v }); // 자기를 다시 부르는 함수
        if (k !== v) more.push(k);
      }
      // 키에는 넣지 않는다. 전에 올린 것에 key 가 남아 있어도 안 쓴다
      w.print(`${as} 받음! ${as}() 로 쓰거나 skill("F", ${as}) 로 키에 넣어요${more.length ? ` (같이 받은 것: ${more.join(', ')})` : ''}`);
    }
  }

  function launch(ctx, p, prog, text, now) {
    p.jobs = p.jobs.filter((j) => j.text !== text); // 똑같은 코드가 이미 돌고 있으면 새로 갈아 끼운다
    const w = {};
    const job = { text, world: w, it: run(prog, w), at: now };
    step(ctx, p, job, now);
    p.jobs = p.jobs.filter((j) => !j.dead);
    if (job.dead) return;
    if (text[0] !== '\0' && p.jobs.filter((j) => j.text[0] !== '\0').length >= MAX_JOBS) say(ctx, p, `한 번에 ${MAX_JOBS}개까지만 돌릴 수 있어요. stop() 으로 꺼요`, 1, now);
    else p.jobs.push(job);
  }

  function code(ctx, p, text, now) {
    if (!ready(ctx, p) || typeof text !== 'string' || text.length > MAX_TEXT) return false;
    // 1초에 20줄까지. 넘으면 버렸다고 알려준다
    if (now - p.codeAt > 1000) {
      p.codeAt = now;
      p.codeN = 0;
    }
    if (++p.codeN > 20) {
      if (p.codeN === 21) say(ctx, p, '너무 빨라요! 조금 있다가 다시 쳐요', 1, now);
      return false;
    }
    if (!awake(ctx, p)) say(ctx, p, '지금 쓰러져 있어서 스킬이나 소환은 안 나가요', 1, now);
    let prog;
    try {
      prog = parse(text.replace(/\0/g, ''));
    } catch (e) {
      say(ctx, p, e instanceof ScriptError ? e.message : 'SyntaxError: 읽을 수 없어요', 1, now);
      return true;
    }
    if (p.mouse) p.mouse.clicks = [];
    launch(ctx, p, prog, text.replace(/\0/g, ''), now);
    return true;
  }

  // ---------- 직접 만든 스킬 ----------
  const JAMO = { ㅂ: 'Q', ㄷ: 'E', ㅅ: 'T', ㅛ: 'Y', ㅕ: 'U', ㅑ: 'I', ㅐ: 'O', ㅔ: 'P', ㄹ: 'F', ㅎ: 'G', ㅗ: 'H', ㅓ: 'J', ㅏ: 'K', ㅣ: 'L', ㅋ: 'Z', ㅌ: 'X', ㅊ: 'C', ㅍ: 'V', ㅠ: 'B', ㅜ: 'N', ㅡ: 'M', ㅈ: 'W', ㅁ: 'A', ㄴ: 'S', ㅇ: 'D', ㄱ: 'R' }; // 한글 상태로 친 키
  const keyOf = (v) => {
    const k = JAMO[String(v).trim()] || String(v).trim().toUpperCase();
    if (TAKEN[k]) throw new ScriptError('ValueError', `${k} 은(는) ${TAKEN[k]} 키라서 안 돼요. F, G, Z, X, C, V, Q, E, 1~9 중에 골라요`);
    if (!/^[A-Z0-9]$/.test(k)) throw new ScriptError('ValueError', '키는 "F" 나 "1" 처럼 글자 하나로 써요');
    return k;
  };
  const skillRoot = (p, print) => ({
    words: 'skill',
    d: '만든 함수를 키에 넣기. skill("F", 불꽃, 3) 은 쿨타임 3초', top: true,
    vals: [['"F", 함수이름', '쿨타임 0.3초'], ['"F", 함수이름, 5', '쿨타임 5초'], ['"F", None', 'F 에서 빼기']],
    call: (k, f, cd = 0.3) => {
      const key = keyOf(k === undefined ? [...'FGZXCV'].find((q) => !p.binds.has(q)) || 'F' : k);
      if (f === null || f === undefined) {
        p.binds.delete(key);
        return void print(`${key} 스킬을 뺐어요`);
      }
      if (!f.fn) throw new ScriptError('TypeError', 'skill("F", 불꽃) 처럼 def 로 만든 함수 이름을 넣어요 (괄호는 빼고)');
      if (typeof cd !== 'number') throw new ScriptError('TypeError', '쿨타임은 숫자로 써요 (초)');
      if (!p.binds.has(key) && p.binds.size >= MAX_SKILLS) throw new ScriptError('MemoryError', `스킬은 ${MAX_SKILLS}개까지예요`);
      p.binds.set(key, { fn: f, cd: Math.max(0.1, Math.min(600, cd)), at: 0 });
      print(`${key} 를 누르면 ${f.name}!`);
    },
  });
  function press(ctx, p, k, now) {
    const s = ready(ctx, p) && awake(ctx, p) && typeof k === 'string' && p.binds.get(k);
    if (!s || now < s.at) return false;
    s.at = now + s.cd * 1000;
    if (p.mouse) p.mouse.clicks = []; // 스킬을 쓰기 전에 한 클릭은 세지 않는다
    push(ctx, ['cast', p.id, s.fn.name.slice(0, 14)]);
    launch(ctx, p, [{ k: 'expr', e: { k: 'call', f: { k: 'val', v: s.fn }, args: [] } }], '\0' + k, now);
    return true;
  }
  const binds = (p, now) => (p.binds && p.binds.size ? [...p.binds].map(([k, s]) => [k, s.fn.name.slice(0, 14), Math.max(0, Math.round(s.at - now)), s.cd * 1000]) : undefined);

  function update(ctx, p, now) {
    if (!p.jobs.length) return;
    for (const j of [...p.jobs]) if (!j.dead && now >= j.at - 5) step(ctx, p, j, now);
    p.jobs = p.jobs.filter((j) => !j.dead);
  }

  // 자동추천 목록 (지금 값 포함)
  function info(ctx, p, now) {
    if (!ready(ctx, p)) return null;
    const val = (v) => (v && typeof v === 'object' ? show(v) : typeof v === 'number' ? (Math.abs(v) >= INF ? 'inf' : Math.round(v * 100) / 100) : v);
    const tree = (attrs, blank) =>
      Object.fromEntries(
        Object.entries(attrs).filter(([, a]) => !a.hide).map(([k, a]) => {
          const e = { d: a.d };
          if (a.vals) e.vals = a.vals;
          if (a.call) Object.assign(e, { fn: true, noarg: a.noarg, top: a.top });
          if (a.get) Object.assign(e, { v: blank ? 0 : val(a.get()), ro: !a.set || undefined });
          if (a.attrs) e.attrs = tree(a.attrs);
          if (a.item) e.item = tree(a.item(a.probe || (k === 'team' ? p : {})).attrs, true);
          return [k, e];
        })
      );
    const { roots } = world(ctx, p, now);
    const mine = [...p.vars].filter(([k, v]) => v && v.fn && !Object.hasOwn(roots, k)).map(([k, v]) => [k, { d: '내가 만든 함수', fn: true, top: true, noarg: !v.fn.params.length }]);
    for (const [k, v] of p.vars) if (isList(v) && !Object.hasOwn(roots, k)) mine.push([k, { d: `내가 만든 리스트 (${v.list.length}개)`, attrs: LIST_HINT }]);
    const io = {
      export: { d: '함수 올려 두기. export 불꽃', word: true, vals: mine.filter(([, q]) => q.fn).map(([k]) => [k, '내가 만든 함수']) },
      import: { d: '올려 둔 함수 받기. import 불꽃', word: true, vals: SHARE.names().map((k) => [k, '올려 둔 함수']) },
      unexport: { d: '올려 둔 함수 지우기', word: true, vals: SHARE.names().map((k) => [k, '올려 둔 함수']) },
    };
    return { ...Object.fromEntries(mine), ...tree(roots), ...io };
  }
  return { reset, say, code, press, mouse: setMouse, binds, update, info, skillRoot };
};
Object.assign(module.exports, { tagAttrs, tagView, tintAttr, setMouse, mouseRoots, cutList, freezeRoot, effectRoot, thaw, holdShot });
