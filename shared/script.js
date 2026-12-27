// 빌더의 코드 창에서 쓰는 작은 파이썬. eval 을 쓰지 않고 직접 해석하고, 만질 수 있는 것은 devtool.js 가 넘겨준 것뿐이다.
//   parse(글) -> 문장 목록,  run(문장, 세계) -> 제너레이터 (yield 초 = 그만큼 쉬기),  complete(글, 목록) -> 자동추천
const INF = 1e15;
const NAME = /^[\p{L}_][\p{L}\p{N}_]*/u;
const KEYWORDS = ['if', 'elif', 'else', 'for', 'in', 'while', 'and', 'or', 'not', 'True', 'False', 'None', 'pass', 'break', 'continue', 'inf'];
const LATER = ['def', 'class', 'import', 'from', 'return', 'try', 'except', 'with', 'lambda', 'del', 'global', 'yield', 'raise', 'async'];
const OPS = ['**', '//', '+=', '-=', '*=', '/=', '==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '=', '<', '>', '(', ')', ',', ':', '.', ';'];

class ScriptError extends Error {
  constructor(kind, msg) {
    super(`${kind}: ${msg}`);
  }
}
const syntax = (msg) => {
  throw new ScriptError('SyntaxError', msg);
};

// 한 줄을 조각으로. soft 면 틀린 글자도 그냥 넘긴다 (색칠용)
function lex(src, soft) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    let m;
    if ((m = /^\s+/.exec(rest))) {
      if (soft) out.push(['ws', m[0]]);
    } else if ((m = /^#.*/.exec(rest))) {
      if (soft) out.push(['com', m[0]]);
    } else if ((m = /^(\d+\.?\d*|\.\d+)(e\d+)?/i.exec(rest))) out.push(['num', m[0]]);
    else if ((m = NAME.exec(rest))) out.push([KEYWORDS.includes(m[0]) || LATER.includes(m[0]) ? 'key' : 'name', m[0]]);
    else if ((m = /^("[^"]*"|'[^']*')/.exec(rest))) out.push(['str', m[0]]);
    else {
      const op = OPS.find((o) => rest.startsWith(o));
      if (op) m = [op];
      else if (soft) m = [/^["']/.test(rest) ? rest : rest[0]];
      else if (/^["']/.test(rest)) return syntax('따옴표가 안 닫혔어요');
      else return syntax(`'${rest[0]}' 는 쓸 수 없는 글자예요`);
      out.push([/^["']/.test(m[0]) ? 'str' : 'op', m[0]]);
    }
    i += m[0].length;
  }
  return out;
}

const split = (toks) => {
  const out = [[]];
  for (const t of toks) t[0] === 'op' && t[1] === ';' ? out.push([]) : out[out.length - 1].push(t);
  return out.filter((q) => q.length);
};
function parse(text) {
  const lines = [];
  for (const raw of text.replace(/\t/g, '    ').split('\n')) {
    const toks = lex(raw);
    const ind = /^ */.exec(raw)[0].length;
    // a = 1; b = 2 처럼 한 줄에 여러 개. if 나 for 로 시작하는 줄은 : 뒤에서 나눈다
    const list = toks.length && ['if', 'elif', 'else', 'for', 'while'].includes(toks[0][1]) ? [toks] : split(toks);
    for (const q of list) lines.push({ ind, toks: q });
  }
  let n = 0;
  let deep = 0;
  function block(ind) {
    const out = [];
    while (n < lines.length && lines[n].ind >= ind) {
      if (lines[n].ind > ind) syntax('들여쓰기가 이상해요');
      out.push(statement(lines[n++], ind));
    }
    return out;
  }
  function statement({ toks }, ind) {
    let i = 0;
    const at = (v) => i < toks.length && toks[i][0] !== 'str' && toks[i][1] === v;
    const eat = (v) => at(v) && ++i > 0;
    const need = (v, why) => eat(v) || syntax(why || `'${v}' 가 빠졌어요`);
    const end = () => i < toks.length && syntax(`'${toks[i][1]}' 자리가 이상해요`);
    // 이항 연산자들: 약한 것부터
    const chain = (next, ops) => () => {
      let a = next();
      while (i < toks.length && toks[i][0] !== 'str' && ops.includes(toks[i][1])) a = { k: 'bin', op: toks[i++][1], a, b: next() };
      return a;
    };
    const unary = () => {
      if (++deep > 60) syntax('너무 깊어요');
      try {
        if (eat('-')) return { k: 'neg', a: unary() };
        if (eat('+')) return unary();
        const a = atom();
        return eat('**') ? { k: 'bin', op: '**', a, b: unary() } : a;
      } finally {
        deep--;
      }
    };
    const sum = chain(chain(unary, ['*', '/', '//', '%']), ['+', '-']);
    const cmp = chain(sum, ['==', '!=', '<', '>', '<=', '>=']);
    const not = () => (eat('not') ? { k: 'not', a: not() } : cmp());
    const expr = chain(chain(not, ['and']), ['or']);
    function atom() {
      const t = toks[i++];
      if (!t) return syntax('뒤에 뭔가 더 있어야 해요');
      let e;
      if (t[0] === 'num') return { k: 'val', v: Math.min(INF, Number(t[1])) };
      if (t[0] === 'str') return { k: 'val', v: t[1].slice(1, -1) };
      if (t[1] === '(') {
        e = expr();
        need(')', ') 가 없어요');
      } else if (t[1] === 'True' || t[1] === 'False') return { k: 'val', v: t[1] === 'True' };
      else if (t[1] === 'None') return { k: 'val', v: null };
      else if (t[1] === 'inf') return { k: 'val', v: INF };
      else if (t[0] === 'name') e = { k: 'name', v: t[1] };
      else if (LATER.includes(t[1])) return syntax(`${t[1]} 은(는) 여기서 못 써요`);
      else return syntax(`'${t[1]}' 자리가 이상해요`);
      for (;;) {
        if (eat('.')) {
          const q = toks[i++];
          if (!q || (q[0] !== 'name' && q[0] !== 'key')) syntax('점(.) 뒤에 이름이 없어요');
          e = { k: 'attr', o: e, v: q[1] };
        } else if (eat('(')) {
          const args = [];
          if (!at(')'))
            do args.push(expr());
            while (eat(','));
          need(')', ') 가 없어요');
          e = { k: 'call', f: e, args };
        } else return e;
      }
    }
    // 콜론 뒤: 같은 줄에 이어 쓰거나, 다음 줄부터 들여쓰기
    const body = () => {
      need(':', '줄 끝에 : 가 없어요');
      if (i < toks.length) {
        const rest = split(toks.slice(i));
        i = toks.length;
        return rest.map((q) => statement({ toks: q }, ind));
      }
      if (n >= lines.length || lines[n].ind <= ind) syntax('다음 줄을 들여 써야 해요');
      if (++deep > 20) syntax('너무 깊어요');
      const b = block(lines[n].ind);
      deep--;
      return b;
    };
    if (eat('if')) {
      const s = { k: 'if', c: expr(), body: body(), other: [] };
      const nx = lines[n];
      if (nx && nx.ind === ind && (nx.toks[0][1] === 'elif' || nx.toks[0][1] === 'else')) {
        n++;
        if (nx.toks[0][1] === 'elif') s.other = [statement({ toks: [['key', 'if'], ...nx.toks.slice(1)] }, ind)];
        else s.other = statement({ toks: [['key', 'if'], ['key', 'True'], ...nx.toks.slice(1)] }, ind).body;
      }
      return s;
    }
    if (at('elif') || at('else')) return syntax(`${toks[0][1]} 앞에 if 가 없어요`);
    if (eat('while')) return { k: 'while', c: expr(), body: body() };
    if (eat('for')) {
      const v = toks[i++];
      if (!v || v[0] !== 'name') syntax('for 뒤에 이름이 없어요');
      need('in', "for 에 'in' 이 없어요");
      return { k: 'for', v: v[1], it: expr(), body: body() };
    }
    for (const w of ['pass', 'break', 'continue'])
      if (eat(w)) {
        end();
        return { k: w };
      }
    // delete enemy, del enemy: 괄호 없이도 된다
    if ((at('delete') || at('del')) && (!toks[1] || toks[1][0] === 'name' || toks[1][1] === '(')) {
      i++;
      const args = [];
      if (at('(') && toks[2] && toks[2][1] === ')') i += 2;
      else if (i < toks.length) args.push(expr());
      end();
      return { k: 'expr', e: { k: 'call', f: { k: 'name', v: 'delete' }, args } };
    }
    const e = expr();
    const op = ['=', '+=', '-=', '*=', '/='].find((o) => at(o));
    if (op) {
      i++;
      if (e.k !== 'name' && e.k !== 'attr') syntax('= 왼쪽에는 이름이 와야 해요');
      const s = { k: 'set', to: e, op, e: expr() };
      end();
      return s;
    }
    end();
    return { k: 'expr', e };
  }
  const prog = block(lines.length ? lines[0].ind : 0);
  if (n < lines.length) syntax('들여쓰기가 이상해요');
  return prog;
}

// ---------- 실행 ----------
// 세계 = { roots: 이름 -> 물건, vars: 사람이 만든 변수(Map), print(글) }
// 물건 = { name, attrs: { 이름: { d 설명, get, set, call, text 글자도 받음 } }, items() }
const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const isObj = (v) => !!v && typeof v === 'object';
const num = (v) => {
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v !== 'number') throw new ScriptError('TypeError', `${isObj(v) ? v.name : v === null ? 'None' : `'${v}'`} 은(는) 숫자가 아니에요`);
  return v;
};
const fix = (v) => (Number.isFinite(v) ? Math.max(-INF, Math.min(INF, v)) : v > 0 ? INF : v < 0 ? -INF : 0);
const show = (v) => (v === null || v === undefined ? 'None' : v === true ? 'True' : v === false ? 'False' : isObj(v) ? `<${v.name}>` : typeof v === 'number' ? (Math.abs(v) >= INF ? (v < 0 ? '-inf' : 'inf') : String(Math.round(v * 1000) / 1000)) : v);

// 비슷한 이름 찾기 (emery -> enemy)
function near(word, list) {
  const dist = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const w = word.slice(0, 40).toLowerCase();
  const best = list.map((s) => [dist(w, s.toLowerCase()), s]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(2, Math.floor(w.length / 3)) ? ` 혹시 ${best[1]}?` : '';
}

function* run(prog, world) {
  const fuel = { left: FUEL };
  const spend = (n) => (fuel.left -= n);
  const fns = {
    abs: (a) => Math.abs(num(a)),
    min: (...a) => Math.min(...a.map(num)),
    max: (...a) => Math.max(...a.map(num)),
    round: (a) => Math.round(num(a)),
    int: (a) => Math.trunc(num(a)),
    random: () => Math.random(),
    len: (a) => (typeof a === 'string' ? a.length : itemsOf(a).length),
    range: (a, b, c = 1) => {
      const [from, to] = b === undefined ? [0, num(a)] : [num(a), num(b)];
      if (!num(c)) throw new ScriptError('ValueError', 'range 간격은 0이면 안 돼요');
      return { name: 'range', range: [from, to, num(c)], attrs: {} };
    },
  };
  const itemsOf = (o) => {
    if (o && o.items) return o.items();
    if (o && o.range) return { length: Math.max(0, Math.ceil((o.range[1] - o.range[0]) / o.range[2])) };
    throw new ScriptError('TypeError', `${show(o)} 은(는) 하나씩 꺼낼 수 없어요`);
  };
  const attrOf = (o, name) => {
    if (!isObj(o)) throw new ScriptError('AttributeError', `${show(o)} 에는 .${name} 이(가) 없어요`);
    const a = own(o.attrs, name);
    if (!a && o.miss) throw new ScriptError('NameError', o.miss(name));
    if (!a) throw new ScriptError('AttributeError', `${o.name} 에 ${name} 이(가) 없어요.${near(name, Object.keys(o.attrs || {}).filter((k) => !o.attrs[k].hide))}`);
    return a;
  };
  function ev(e) {
    spend(1);
    switch (e.k) {
      case 'val':
        return e.v;
      case 'name': {
        if (world.vars.has(e.v)) return world.vars.get(e.v);
        const r = own(world.roots, e.v);
        if (r) return r.get ? r.get() : r;
        if (own(fns, e.v)) throw new ScriptError('TypeError', `${e.v}() 처럼 괄호를 붙여요`);
        throw new ScriptError('NameError', `${e.v} 이(가) 뭔지 몰라요.${near(e.v, [...Object.keys(world.roots), ...Object.keys(fns), ...world.vars.keys()])}`);
      }
      case 'attr': {
        const a = attrOf(ev(e.o), e.v);
        if (a.call) throw new ScriptError('TypeError', `${e.v}() 처럼 괄호를 붙여요`);
        return a.get ? a.get() : a;
      }
      case 'call': {
        const args = () => e.args.map(ev);
        if (e.f.k === 'name' && own(fns, e.f.v)) return fns[e.f.v](...args());
        const f = e.f.k === 'attr' ? attrOf(ev(e.f.o), e.f.v) : e.f.k === 'name' ? own(world.roots, e.f.v) || ev(e.f) : null;
        if (!f || !f.call) throw new ScriptError('TypeError', '부를 수 있는 것이 아니에요');
        spend(20);
        // summon(수학, ally) 처럼 따옴표를 빼먹어도 글자로 읽는다
        const v = f.call(...(f.words ? e.args.map((q) => (q.k === 'name' && !world.vars.has(q.v) ? q.v : ev(q))) : args()));
        return v === undefined ? null : v;
      }
      case 'neg':
        return -num(ev(e.a));
      case 'not':
        return !ev(e.a);
      default: {
        const a = ev(e.a);
        if (e.op === 'and') return a ? ev(e.b) : a;
        if (e.op === 'or') return a || ev(e.b);
        const b = ev(e.b);
        if (e.op === '==') return a === b;
        if (e.op === '!=') return a !== b;
        if (e.op === '+' && (typeof a === 'string' || typeof b === 'string')) return (show(a) + show(b)).slice(0, 200);
        const x = num(a);
        const y = num(b);
        if ((e.op === '/' || e.op === '//' || e.op === '%') && y === 0) throw new ScriptError('ZeroDivisionError', '0으로 나눌 수 없어요');
        const r = { '+': () => x + y, '-': () => x - y, '*': () => x * y, '/': () => x / y, '//': () => Math.floor(x / y), '%': () => x - y * Math.floor(x / y), '**': () => x ** y, '<': () => x < y, '>': () => x > y, '<=': () => x <= y, '>=': () => x >= y }[e.op]();
        return typeof r === 'number' ? fix(r) : r;
      }
    }
  }
  const assign = (to, v) => {
    if (to.k === 'attr') {
      const a = attrOf(ev(to.o), to.v);
      if (!a.set) throw new ScriptError('AttributeError', `${to.v} 은(는) 바꿀 수 없어요`);
      return a.set(typeof v === 'boolean' || (a.text && typeof v === 'string') ? v : num(v));
    }
    const r = own(world.roots, to.v);
    if (r && r.set) return r.set(num(v));
    if (r || own(fns, to.v)) throw new ScriptError('TypeError', `${to.v} 은(는) 이미 있는 이름이에요`);
    if (!world.vars.has(to.v) && world.vars.size >= 100) throw new ScriptError('MemoryError', '변수가 너무 많아요');
    world.vars.set(to.v, v);
  };
  // 돌려주는 값: 'break' | 'continue' | undefined
  function* exec(list) {
    for (const s of list) {
      spend(1);
      while (fuel.left <= 0) {
        yield 0; // 이번 틱은 여기까지
        fuel.left = FUEL;
      }
      if (s.k === 'expr') {
        // sleep(초) 는 문장으로만
        if (s.e.k === 'call' && s.e.f.k === 'name' && s.e.f.v === 'sleep') {
          yield Math.max(0, Math.min(600, num(s.e.args.length ? ev(s.e.args[0]) : 1)));
          fuel.left = FUEL;
          continue;
        }
        const v = ev(s.e);
        if (v !== null && s.e.k !== 'call') world.print(isObj(v) ? describe(v) : show(v));
        else if (v !== null) world.print(show(v));
      } else if (s.k === 'set') {
        const v = ev(s.e);
        assign(s.to, s.op === '=' ? v : ev({ k: 'bin', op: s.op[0], a: s.to, b: { k: 'val', v } }));
      } else if (s.k === 'if') {
        const r = yield* exec(ev(s.c) ? s.body : s.other);
        if (r) return r;
      } else if (s.k === 'while') {
        while (ev(s.c)) {
          const r = yield* exec(s.body);
          if (r === 'break') break;
          yield 0; // while 은 한 틱에 한 바퀴 (sleep 을 잊어도 게임이 안 멈춘다)
          fuel.left = FUEL;
        }
      } else if (s.k === 'for') {
        const o = ev(s.it);
        const list2 = itemsOf(o);
        for (let i = 0; i < list2.length; i++) {
          spend(1);
          while (fuel.left <= 0) {
            yield 0;
            fuel.left = FUEL;
          }
          assign({ k: 'name', v: s.v }, o.range ? o.range[0] + i * o.range[2] : list2[i]);
          const r = yield* exec(s.body);
          if (r === 'break') break;
        }
      } else if (s.k !== 'pass') return s.k;
    }
  }
  yield* exec(prog);
}
const FUEL = 1500; // 한 틱에 하는 일의 양
const describe = (o) =>
  `${o.name}  ` +
  Object.entries(o.attrs)
    .filter(([, a]) => !a.hide)
    .slice(0, 14)
    .map(([k, a]) => (a.call ? `${k}()` : a.get ? `${k}=${show(a.get())}` : k))
    .join('  ');

// ---------- 자동추천 ----------
// 목록(schema) = { 이름: { d 설명, v 지금 값, ro 못 바꿈, fn 함수, vals [추천 값], attrs, item } }. 화면에서 부른다
const SNIPS = [
  ['for i in range(10):', '10번 반복'],
  ['while True:', '계속 반복 (stop() 으로 끄기)'],
];
const FNS = { print: '글자 띄우기', sleep: '몇 초 쉬기', range: '숫자 줄 세우기', random: '0~1 아무 숫자', round: '반올림', min: '작은 쪽', max: '큰 쪽', abs: '음수를 양수로', len: '몇 개인지' };
function complete(text, schema) {
  const lines = text.split('\n');
  const line = lines[lines.length - 1];
  const toks = lex(line, true);
  const tail = toks[toks.length - 1];
  // 따옴표를 연 채로: 그 자리에 어울리는 글자 값
  const open = /([\p{L}_][\p{L}\p{N}_.]*)\s*(?:=|==|!=)\s*(["'][^"']*)$/u.exec(line);
  if (open && tail && tail[0] === 'str') {
    const q = open[1].split('.').reduce((o, k, i) => (i ? own(o?.attrs, k) : own(schema, k)), null);
    return (q?.vals || []).filter(([v]) => v[0] === '"' && v.slice(1).startsWith(open[2].slice(1))).map(([v, d]) => ({ r: 0, name: v, d, del: open[2].length, put: v }));
  }
  // 괄호 안에서 따옴표를 연 채로: summon("수
  const inCall = /([\p{L}_][\p{L}\p{N}_.]*)\(\s*(["'][^"']*)$/u.exec(line);
  if (inCall && tail && tail[0] === 'str') {
    const q = inCall[1].split('.').reduce((o, k, i) => (i ? own(o?.attrs, k) : own(schema, k)), null);
    return (q?.vals || []).filter(([v]) => v[0] === '"' && v.slice(1).startsWith(inCall[2].slice(1))).map(([v, d]) => ({ r: 0, name: v, d, del: inCall[2].length, put: `${v})` }));
  }
  if (tail && (tail[0] === 'com' || (tail[0] === 'str' && !/^(["']).*\1$/.test(tail[1])))) return [];
  // for b in bullets: 의 b 는 bullets 의 하나
  const roots = { ...schema };
  for (const m of text.matchAll(/for\s+([\p{L}_][\p{L}\p{N}_]*)\s+in\s+([\p{L}_][\p{L}\p{N}_]*)/gu)) roots[m[1]] = own(schema, m[2])?.item ? { d: `${m[2]} 하나`, attrs: schema[m[2]].item } : { d: '반복 변수' };
  for (const m of text.matchAll(/(?:^|\n)\s*([\p{L}_][\p{L}\p{N}_]*)\s*=[^=]/gu)) if (!own(roots, m[1])) roots[m[1]] = { d: '내가 만든 변수' };
  const find = (path) => path.reduce((o, k, i) => (i ? own(o?.attrs, k) : own(roots, k)), null);

  const path = (/[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}\p{N}_]*)*$/u.exec(line) || [''])[0];
  if (!path && /[\d)"']$/.test(line)) return [];
  const parts = path.split('.');
  const word = parts.pop();
  const before = line.slice(0, line.length - path.length);
  const start = !before.trim(); // 문장 맨 앞이면 '=' 까지 써 준다
  const rank = (name, d) => {
    const w = word.toLowerCase();
    const n = name.toLowerCase();
    return !w ? 1 : n.startsWith(w) ? 1 : n.includes(w) ? 2 : (d || '').includes(w) ? 3 : w.length > 2 && near(w, [n]) ? 4 : 0;
  };
  const out = [];
  const add = (name, q, fill) => {
    const r = rank(name, q.d);
    if (r) out.push({ r, name: q.fn ? `${name}( )` : name, d: q.d || '', v: q.v, del: word.length, put: fill });
  };
  const fillOf = (name, q) => name + (q.fn ? (q.noarg ? '()' : '(') : q.attrs ? '.' : start && !q.ro && q.v !== undefined ? ' = ' : '');

  // 점 뒤: 그 안에 있는 것들
  if (parts.length) {
    const o = find(parts);
    for (const [k, q] of Object.entries(o?.attrs || {})) add(k, q, fillOf(k, q));
  } else {
    // 값 자리: 무엇에 넣는지 보고 어울리는 값부터
    const m = /([\p{L}_][\p{L}\p{N}_.]*)\s*(=|\+=|-=|\*=|\/=|==|!=|<=|>=|<|>)\s*$/u.exec(before);
    const target = m && find(m[1].split('.'));
    if (target) for (const [v, d] of target.vals || []) if (!word || v.startsWith(word) || (v[0] === '"' && v.slice(1).startsWith(word))) out.push({ r: 0, name: v, d, del: word.length, put: v });
    const f = /([\p{L}_][\p{L}\p{N}_.]*)\(\s*$/u.exec(before);
    if (f) for (const [v, d] of find(f[1].split('.'))?.vals || []) if (!word || (v[0] === '"' && v.slice(1).startsWith(word))) out.push({ r: 0, name: v, d, del: word.length, put: `${v})` });
    if (/^\s*(delete|del)\s+$/.test(before)) for (const [v, d] of own(roots, 'delete')?.vals || []) if (v.startsWith(word)) out.push({ r: 0, name: v, d, del: word.length, put: v });
    if (word || start || out.length) for (const [k, q] of Object.entries(roots)) if (!(start && !word && q.fn && !q.top)) add(k, q, fillOf(k, q));
    if (word) for (const [k, d] of Object.entries(FNS)) add(k, { d, fn: true, noarg: k === 'random' }, k === 'random' ? 'random()' : k + '(');
    if (start) {
      const boss = Object.keys(schema.enemy?.attrs || {})[0];
      // '체력' 처럼 설명으로 찾으면 안쪽까지 뒤져서 me.hp, enemy.….hp 를 보여준다
      const dig = (attrs, path, deep) => {
        for (const [k, q] of Object.entries(attrs)) {
          if (path && !q.attrs && (q.d || '').includes(word)) out.push({ r: 2, name: path + k, d: q.d, v: q.v, del: word.length, put: path + fillOf(k, q) });
          if (q.attrs && deep < 2) dig(q.attrs, `${path}${k}.`, deep + 1);
        }
      };
      if (word && /[^\x00-\x7f]/.test(word)) dig(schema, '', 0);
      for (const [k, d] of [...SNIPS, ...(boss ? [[`if enemy.${boss}.hp < 1000:`, '체력이 적으면']] : [])]) add(k, { d }, k + '\n    ');
    }
  }
  return out.sort((a, b) => a.r - b.r).slice(0, 80);
}

module.exports = { INF, ScriptError, lex, parse, run, show, complete };
