// 빌더의 코드 창에서 쓰는 작은 파이썬. eval 을 쓰지 않고 직접 해석하고, 만질 수 있는 것은 devtool.js 가 넘겨준 것뿐이다.
//   parse(글) -> 문장 목록,  run(문장, 세계) -> 제너레이터 (yield 초 = 그만큼 쉬기),  complete(글, 목록) -> 자동추천
const INF = 1e15;
const NAME = /^[\p{L}_][\p{L}\p{N}_]*/u;
const KEYWORDS = ['if', 'elif', 'else', 'for', 'in', 'while', 'and', 'or', 'not', 'True', 'False', 'None', 'pass', 'break', 'continue', 'inf', 'def', 'function', 'return', 'global', 'export', 'import', 'unexport'];
const LATER = ['class', 'from', 'try', 'except', 'with', 'lambda', 'del', 'yield', 'raise', 'async'];
const OPS = ['**', '//', '+=', '-=', '*=', '/=', '==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '=', '<', '>', '(', ')', ',', ':', '.', ';', '[', ']'];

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
// function 불꽃() { nova(1); } 처럼 중괄호로 쓴 것을 들여쓰기로 바꾼다
function braces(text) {
  if (!/[{}]/.test(text.replace(/"[^"\n]*"|'[^'\n]*'|#.*/g, ''))) return text;
  const lines = [];
  let line = '';
  let depth = 0;
  const flush = () => {
    if (line.trim()) lines.push('    '.repeat(depth) + line.trim());
    line = '';
  };
  for (const [m] of text.matchAll(/"[^"\n]*"|'[^'\n]*'|#.*|[\s\S]/g)) {
    if (m === '{') {
      line = line.replace(/[\s:]*$/, ':');
      flush();
      depth++;
    } else if (m === '}') {
      flush();
      if (/:$/.test(lines[lines.length - 1] || '')) lines.push('    '.repeat(depth) + 'pass');
      if (--depth < 0) syntax('} 가 하나 더 많아요');
    } else if (m === '\n' || (m === ';' && depth)) flush();
    else line += m[0] === '#' ? '' : m;
  }
  if (depth) syntax('} 로 닫아야 해요');
  flush();
  return lines.join('\n');
}
// 리스트를 여러 줄에 걸쳐 써도 된다: [ ] 안의 줄바꿈은 없는 셈
function joined(text) {
  let depth = 0;
  return text.replace(/"[^"\n]*"|'[^'\n]*'|#.*|[\[\]\n]/g, (m) => {
    if (m === '[') depth++;
    else if (m === ']') depth = Math.max(0, depth - 1);
    else if (depth && (m === '\n' || m[0] === '#')) return ' ';
    return m;
  });
}
function parse(source) {
  // import { 불꽃 } from "아무거나" 와 from 아무거나 import 불꽃 도 import 불꽃 으로 읽는다
  const plain = joined(source)
    .replace(/^([ \t]*)(import|export)[ \t]*\{([^{}]*)\}/gm, (_, a, w, names) => `${a}${w} ${names.replace(/\s+/g, ' ').replace(/,\s*$/, '').trim()}`)
    .replace(/^([ \t]*)from +\S+ +import\b/gm, '$1import')
    .replace(/^([ \t]*import\b[^\n;]*?) +from +("[^"\n]*"|'[^'\n]*'|\S+)/gm, '$1')
    .replace(/^([ \t]*export) +default\b/gm, '$1');
  const text = braces(plain)
    .replace(/^( *)(?:let|const|var) +(?=\S)/gm, '$1')
    .replace(/^( *)else +if\b/gm, '$1elif')
    .replace(/^( *)([\p{L}_][\p{L}\p{N}_]*) *= *function *\(/gmu, '$1function $2(');
  const lines = [];
  for (const raw of text.replace(/\t/g, '    ').split('\n')) {
    const toks = lex(raw);
    const ind = /^ */.exec(raw)[0].length;
    // a = 1; b = 2 처럼 한 줄에 여러 개. if 나 for 로 시작하는 줄은 : 뒤에서 나눈다
    const makes = (q) => !!q && (['def', 'function'].includes(q[1]) || q[1] === 'skill');
    const whole = (q) => ['if', 'elif', 'else', 'for', 'while', 'def', 'function'].includes(q[0][1]) || (q[0][1] === 'skill' && q[1] && q[1][1] !== '(') || (q[0][1] === 'export' && makes(q[1]));
    const list = [];
    for (const q of split(toks)) {
      // me.hp = 9; while True: a(); wait(1) 의 while 은 줄 끝까지 가져간다
      const last = list[list.length - 1];
      if (last && whole(last)) last.push(['op', ';'], ...q);
      else list.push(q);
    }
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
    const cmp0 = chain(sum, ['==', '!=', '<', '>', '<=', '>=', 'in']);
    const cmp = () => {
      const a = cmp0();
      if (!at('not') || !toks[i + 1] || toks[i + 1][1] !== 'in') return a;
      i += 2;
      return { k: 'not', a: { k: 'bin', op: 'in', a, b: sum() } };
    };
    const not = () => (eat('not') ? { k: 'not', a: not() } : cmp());
    const expr = chain(chain(not, ['and']), ['or']);
    function atom() {
      const t = toks[i++];
      if (!t) return syntax('뒤에 뭔가 더 있어야 해요');
      let e;
      if (t[0] === 'num') return { k: 'val', v: Math.min(INF, Number(t[1])) };
      if (t[0] === 'str') e = { k: 'val', v: t[1].slice(1, -1) };
      else if (t[1] === '(') {
        e = expr();
        need(')', ') 가 없어요');
      } else if (t[1] === '[') {
        const items = [];
        while (!at(']')) {
          items.push(expr());
          if (!eat(',')) break;
        }
        need(']', '리스트가 ] 로 안 닫혔어요. [1, 2, 3] 처럼 써요');
        e = { k: 'list', items };
      } else if (t[1] === 'True' || t[1] === 'False') return { k: 'val', v: t[1] === 'True' };
      else if (t[1] === 'None') return { k: 'val', v: null };
      else if (t[1] === 'inf') return { k: 'val', v: INF };
      else if (t[1] === 'range' && toks[i] && (toks[i][0] === 'num' || toks[i][0] === 'name')) {
        // range 150 처럼 괄호를 빼먹어도 읽는다
        const args = [];
        do args.push(sum());
        while (eat(','));
        e = { k: 'call', f: { k: 'name', v: 'range' }, args };
      } else if (t[0] === 'name') e = { k: 'name', v: t[1] };
      else if (LATER.includes(t[1])) return syntax(`${t[1]} 은(는) 여기서 못 써요`);
      else return syntax(`'${t[1]}' 자리가 이상해요`);
      for (;;) {
        if (eat('.')) {
          const q = toks[i++];
          if (!q || (q[0] !== 'name' && q[0] !== 'key')) syntax('점(.) 뒤에 이름이 없어요');
          e = { k: 'attr', o: e, v: q[1] };
        } else if (eat('[')) {
          const from = at(':') ? null : expr();
          if (eat(':')) e = { k: 'cut', o: e, a: from, b: at(']') ? null : expr() };
          else e = { k: 'index', o: e, i: from };
          need(']', '] 가 없어요. a[0] 처럼 써요');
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
    const body = (loose) => {
      const colon = eat(':');
      const more = n < lines.length && i >= toks.length;
      if (!colon && !(more && lines[n].ind > ind)) syntax('줄 끝에 : 가 없어요'); // 다음 줄이 들여 써 있으면 : 는 빠져도 된다
      if (loose && more && lines[n].ind === ind) return block(ind); // 함수 다음 줄을 안 들여 썼으면 나머지를 전부 함수로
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
    // def 불꽃(n=3): 과 function 불꽃(n=3):
    if (eat('def') || eat('function')) {
      if (at('skill') && toks[i + 1] && toks[i + 1][0] === 'name') i++; // function skill 불꽃():
      const v = toks[i++];
      if (!v || v[0] !== 'name') syntax('def 뒤에 함수 이름이 없어요');
      if (at('-')) syntax(`이름에는 - 를 못 써요. ${v[1]}_${(toks[i + 1] || [])[1] || ''} 처럼 _ 를 써요`);
      const open = eat('(');
      const params = [];
      while (open && !at(')')) {
        const q = toks[i++];
        if (!q || q[0] !== 'name') syntax('괄호 안에는 이름을 써요');
        params.push({ v: q[1], e: eat('=') ? expr() : null });
        if (!eat(',')) break;
      }
      if (open) need(')', ') 가 없어요');
      return { k: 'def', v: v[1], params, body: body(true) };
    }
    // skill 불꽃("F", 3): 은 함수를 만들어서 바로 키에 넣는다
    if (at('skill') && toks[1] && (toks[1][0] === 'name' || toks[1][1] === 'def' || toks[1][1] === 'function')) {
      i++;
      if (!eat('def')) eat('function');
      const v = toks[i++];
      if (!v || v[0] !== 'name') syntax('skill 불꽃("F"): 처럼 스킬 이름을 써요');
      if (at('-')) syntax(`이름에는 - 를 못 써요. ${v[1]}_${(toks[i + 1] || [])[1] || ''} 처럼 _ 를 써요`);
      const open = eat('(');
      const args = [];
      if (open && !at(')'))
        do args.push(expr());
        while (eat(','));
      if (open) need(')', ') 가 없어요');
      return { k: 'skill', v: v[1], args, body: body(true) }; // 키를 안 쓰면 빈 키에 알아서
    }
    // export 불꽃 / export function 불꽃(): / import 불꽃 as 폭죽 / unexport 불꽃
    if (at('export') && toks[1] && ['def', 'function', 'skill'].includes(toks[1][1]) && toks[1][0] !== 'str') {
      const made = statement({ toks: toks.slice(1) }, ind);
      if (made.k !== 'def' && made.k !== 'skill') syntax('export function 불꽃(): 처럼 써요');
      return { k: 'share', how: 'export', made, names: [{ v: made.v, as: made.v }] };
    }
    for (const how of ['export', 'import', 'unexport'])
      if (eat(how)) {
        const open = eat('(');
        const names = [];
        while (i < toks.length && !at(')')) {
          const q = toks[i++];
          if (q[0] !== 'name' && q[0] !== 'str' && q[1] !== '*') syntax(`${how} 뒤에는 함수 이름을 써요`);
          const v = q[0] === 'str' ? q[1].slice(1, -1) : q[1];
          const item = { v, as: v };
          if (eat('(')) need(')', `${how} ${v} 처럼 이름만 써요`);
          if (toks[i] && toks[i][1] === 'as') {
            const to = toks[i + 1];
            if (how !== 'import' || !to || to[0] !== 'name') syntax('import 불꽃 as 폭죽 처럼 써요');
            item.as = to[1];
            i += 2;
          }
          names.push(item);
          if (!eat(',')) break;
        }
        if (open) need(')', ') 가 없어요');
        end();
        return { k: 'share', how, names };
      }
    if (eat('return')) {
      const s = { k: 'return', e: i < toks.length ? expr() : null };
      end();
      return s;
    }
    if (eat('global')) {
      const vs = [];
      do {
        const q = toks[i++];
        if (!q || q[0] !== 'name') syntax('global 뒤에 이름이 없어요');
        vs.push(q[1]);
      } while (eat(','));
      end();
      return { k: 'global', vs };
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
      const e = { k: 'call', f: { k: 'name', v: 'delete' }, args };
      return { k: 'expr', e: args[0] && args[0].k === 'index' ? { k: 'drop', o: args[0].o, i: args[0].i, e } : e }; // del a[0]
    }
    const e = expr();
    const op = ['=', '+=', '-=', '*=', '/='].find((o) => at(o));
    if (op) {
      i++;
      if (e.k !== 'name' && e.k !== 'attr' && e.k !== 'index') syntax('= 왼쪽에는 이름이 와야 해요');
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
// ---------- 리스트 ----------
const MAX_LIST = 1000;
const isList = (v) => isObj(v) && Array.isArray(v.list);
const truth = (v) => (isList(v) ? v.list.length > 0 : !!v);
const showList = (v) => {
  let left = 60; // 길거나 겹겹이 들어 있어도 여기까지만
  const go = (o, deep) => {
    if (!isList(o)) return typeof o === 'string' ? `"${o}"` : show(o);
    if (deep > 5) return '[...]';
    const out = [];
    for (const q of o.list) {
      if (left-- <= 0) {
        out.push('...');
        break;
      }
      out.push(go(q, deep + 1));
    }
    return `[${out.join(', ')}]`;
  };
  return go(v, 0);
};
const same = (a, b, deep = 0) => {
  if (isList(a) && isList(b)) return a === b || (deep < 5 && a.list.length === b.list.length && a.list.every((q, i) => same(q, b.list[i], deep + 1)));
  return a === b || (isObj(a) && isObj(b) && !!a.pos && a.pos === b.pos); // team.철수 는 꺼낼 때마다 새로 만들어진다
};
const downOf = (v) => {
  if (v === undefined || v === false || v === null) return false;
  if (v === true || ['desc', 'down', 'big', '큰순', '내림차순', '거꾸로'].includes(v)) return true;
  if (['asc', 'up', 'small', '작은순', '오름차순'].includes(v)) return false;
  return null;
};
// 정렬: 작은 것부터. 순서("desc")와 기준("hp")은 아무 순서로나. 원래 배열을 바꾼다
function sortList(l, opts) {
  let down = false;
  let key = null;
  for (const o of opts) {
    const d = downOf(o);
    if (d !== null) down = d;
    else if (typeof o === 'string') key = o;
    else throw new ScriptError('TypeError', 'arrange(a), arrange(a, "desc"), arrange(team, "hp") 처럼 써요');
  }
  const vals = l.map((q) => {
    let v = q;
    if (isObj(q) && !isList(q)) {
      const k = key || 'hp';
      const a = own(q.attrs, k);
      if (!a || !a.get) throw new ScriptError('TypeError', `${q.name} 은(는) ${key ? `${key} 로` : '무엇으로'} 줄 세울지 몰라요. arrange(team, "hp") 처럼 써요`);
      v = a.get();
    }
    if (typeof v === 'boolean') v = v ? 1 : 0;
    if (typeof v !== 'number' && typeof v !== 'string') throw new ScriptError('TypeError', `${show(v)} 은(는) 줄 세울 수 없어요. 숫자나 글자만 돼요`);
    return [v, q];
  });
  // 숫자가 먼저, 글자는 가나다순
  vals.sort(([a], [b]) => (typeof a !== typeof b ? (typeof a === 'number' ? -1 : 1) : typeof a === 'number' ? a - b : a.localeCompare(b, 'ko')) * (down ? -1 : 1));
  vals.forEach(([, q], i) => (l[i] = q));
}
const shuffled = (l) => {
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
};
const spot = (l, i, extra = 0) => {
  const n = Math.trunc(num(i));
  const at = n < 0 ? n + l.length : n;
  if (at < 0 || at >= l.length + extra) throw new ScriptError('IndexError', l.length ? `${n}번은 없어요. ${l.length}개라서 0부터 ${l.length - 1}까지예요` : '비어 있어요');
  return at;
};
const roomFor = (n) => {
  if (n > MAX_LIST) throw new ScriptError('MemoryError', `리스트에는 ${MAX_LIST}개까지만 넣어요`);
};
const LIST = {
  append: { d: '맨 뒤에 넣기. a.append(5)', call: (l, ...v) => (roomFor(l.length + v.length), void l.push(...v)) },
  arrange: { d: '작은 것부터 줄 세우기. a.arrange("desc") 는 큰 것부터', call: (l, ...o) => sortList(l, o) },
  pop: { d: '맨 뒤 것을 꺼내기. a.pop(0) 은 맨 앞', call: (l, i = -1) => l.splice(spot(l, i), 1)[0] },
  remove: {
    d: '그 값을 하나 지우기. a.remove(5)',
    call: (l, v) => {
      const i = l.findIndex((q) => same(q, v));
      if (i < 0) throw new ScriptError('ValueError', `리스트에 ${show(v)} 이(가) 없어요`);
      l.splice(i, 1);
    },
  },
  insert: { d: '그 자리에 끼워 넣기. a.insert(0, 5)', call: (l, i, v) => (roomFor(l.length + 1), void l.splice(spot(l, i, 1), 0, v === undefined ? null : v)) },
  index: { d: '몇 번째에 있는지. 없으면 -1', call: (l, v) => l.findIndex((q) => same(q, v)) },
  count: { d: '그 값이 몇 개인지', call: (l, v) => l.filter((q) => same(q, v)).length },
  reverse: { d: '순서 뒤집기', noarg: true, call: (l) => void l.reverse() },
  shuffle: { d: '마구 섞기', noarg: true, call: (l) => shuffled(l) },
  clear: { d: '비우기', noarg: true, call: (l) => void (l.length = 0) },
  length: { d: '몇 개인지', get: (l) => l.length },
};
for (const [k, of] of [['sort', 'arrange'], ['push', 'append'], ['add', 'append']]) LIST[k] = { ...LIST[of], hide: true };
class List {
  constructor(list) {
    roomFor(list.length);
    this.name = '리스트';
    this.list = list;
  }
  get attrs() {
    return Object.fromEntries(Object.entries(LIST).map(([k, a]) => [k, { d: a.d, noarg: a.noarg, hide: a.hide, ...(a.call && { call: (...v) => a.call(this.list, ...v) }), ...(a.get && { get: () => a.get(this.list) }) }]));
  }
  items() {
    return this.list.slice();
  }
}
const LIST_HINT = Object.fromEntries(Object.entries(LIST).filter(([, a]) => !a.hide).map(([k, a]) => [k, a.call ? { d: a.d, fn: true, noarg: a.noarg } : { d: a.d, v: 0, ro: true }]));
// export 용: 숫자와 글자만 든 리스트를 그냥 배열로. 다른 것이 들어 있으면 undefined
const packList = (v, deep = 0) => {
  if (deep > 5) return undefined;
  const out = v.list.map((q) => (isList(q) ? packList(q, deep + 1) : isObj(q) ? undefined : q));
  return out.includes(undefined) ? undefined : { $list: out };
};
const unpackList = (v) => (v && Array.isArray(v.$list) ? new List(v.$list.map(unpackList)) : v);

const show = (v) => (isList(v) ? showList(v) : v === null || v === undefined ? 'None' : v === true ? 'True' : v === false ? 'False' : isObj(v) ? `<${v.name}>` : typeof v === 'number' ? (Math.abs(v) >= INF ? (v < 0 ? '-inf' : 'inf') : String(Math.round(v * 1000) / 1000)) : v);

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
  // 방금 부르거나 지운 것이 같은 줄에서 바로 보이게
  const rootOf = (k) => {
    if (world.stale && world.refresh) world.refresh();
    return own(world.roots, k);
  };
  let scope = null; // 함수 안에서 만든 변수 { vars, globals }
  let deep = 0;
  let slept = false; // while 이 이번 바퀴에 wait 을 했는지
  const varsOf = (k) => (scope && scope.vars.has(k) ? scope.vars : world.vars.has(k) ? world.vars : null);
  const spend = (n) => (fuel.left -= n);
  // min(1, 2) 도 min([1, 2]) 도 된다
  const many = (a, name) => {
    const l = a.length === 1 && isObj(a[0]) ? arr(a[0]) : a;
    if (!l.length) throw new ScriptError('ValueError', `${name}( ) 에 아무것도 없어요`);
    return l.map(num);
  };
  // 하나씩 꺼낼 수 있는 것을 배열로
  const arr = (o) => {
    if (typeof o === 'string') return [...o];
    const l = itemsOf(o);
    roomFor(l.length);
    spend(l.length / 10);
    return o.range ? Array.from(l, (_, i) => o.range[0] + i * o.range[2]) : [...l];
  };
  const fns = {
    list: (a) => new List(a === undefined ? [] : arr(a)),
    // 내 리스트면 그 리스트를 바로 줄 세우고, team 같은 것이면 줄 세운 새 리스트를 준다
    arrange: (a, ...o) => {
      const l = isList(a) ? a : new List(arr(a));
      spend(l.list.length / 10);
      sortList(l.list, o);
      return l;
    },
    sorted: (a, ...o) => fns.arrange(new List(arr(a)), ...o), // 원래 것은 그대로
    shuffle: (a) => {
      const l = isList(a) ? a : new List(arr(a));
      shuffled(l.list);
      return l;
    },
    pick: (a) => {
      const l = arr(a);
      if (!l.length) throw new ScriptError('ValueError', '비어 있어서 고를 수 없어요');
      return l[Math.floor(Math.random() * l.length)];
    },
    sum: (a) => fix(arr(a).reduce((n, v) => n + num(v), 0)),
    abs: (a) => Math.abs(num(a)),
    min: (...a) => Math.min(...many(a, 'min')),
    max: (...a) => Math.max(...many(a, 'max')),
    round: (a) => Math.round(num(a)),
    int: (a) => Math.trunc(num(a)),
    random: (a, b) => (a === undefined ? Math.random() : b === undefined ? Math.random() * num(a) : num(a) + Math.random() * (num(b) - num(a))),
    // 정수 난수. 양쪽 끝도 나온다. randint(6) 은 1~6
    randint: (a = 100, b) => {
      const [x, y] = b === undefined ? [1, num(a)] : [num(a), num(b)];
      const [lo, hi] = [Math.ceil(Math.min(x, y)), Math.floor(Math.max(x, y))];
      if (lo > hi) throw new ScriptError('ValueError', `${show(x)} 와 ${show(y)} 사이에는 정수가 없어요`);
      return lo + Math.floor(Math.random() * (hi - lo + 1));
    },
    sin: (a) => Math.sin((num(a) * Math.PI) / 180), // 각도는 도(0~360)로
    cos: (a) => Math.cos((num(a) * Math.PI) / 180),
    tan: (a) => {
      const d = ((num(a) % 180) + 180) % 180;
      if (Math.abs(d - 90) < 1e-9) throw new ScriptError('ValueError', 'tan(90) 은 값이 없어요');
      return Math.tan((d * Math.PI) / 180);
    },
    // a 에서 b 를 보는 각도 (0~360). 0 은 오른쪽, 90 은 아래
    angle: (a, b) => {
      const at = (o) => (isObj(o) && o.pos ? [o.pos.x, o.pos.y] : isList(o) && o.list.length === 2 ? o.list.map(num) : isObj(o) && own(o.attrs, 'x') && own(o.attrs, 'y') ? [o.attrs.x.get(), o.attrs.y.get()] : null);
      const [p, q] = [at(a), at(b)];
      if (!p || !q) throw new ScriptError('TypeError', 'angle(me, enemy) 처럼 둘을 써요. 마우스 쪽 각도는 me.angle');
      return ((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI + 360) % 360;
    },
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
  // 만든 함수 부르기. 줄 하나로 부르면 안에서 sleep 도 된다
  const fnOf = (f) => {
    const v = f.k === 'val' ? f.v : f.k === 'name' && varsOf(f.v) ? varsOf(f.v).get(f.v) : null;
    return v && v.fn ? v : null;
  };
  function* callFn(f, args) {
    if (deep >= 30) throw new ScriptError('RecursionError', `${f.name} 이(가) 자기를 너무 많이 불러요`);
    const { params, body } = f.fn;
    if (args.length > params.length) throw new ScriptError('TypeError', `${f.name}( ) 에는 ${params.length}개까지만 넣어요`);
    const vars = new Map();
    params.forEach((q, i) => {
      if (i >= args.length && q.def === undefined) throw new ScriptError('TypeError', `${f.name}( ) 에 ${q.v} 이(가) 빠졌어요`);
      vars.set(q.v, i < args.length ? args[i] : q.def);
    });
    const old = scope;
    scope = { vars, globals: new Set() };
    deep++;
    try {
      const r = yield* exec(body);
      return isObj(r) ? r.ret : null;
    } finally {
      scope = old;
      deep--;
    }
  }
  // 계산 중간에 부른 함수는 기다릴 수 없다
  function callNow(f, args) {
    const it = callFn(f, args);
    for (let i = 0; i < 40; i++) {
      const r = it.next();
      if (r.done) return r.value;
      if (r.value > 0) {
        it.return();
        throw new ScriptError('RuntimeError', `wait 이 있는 함수는 ${f.name}() 처럼 한 줄에 따로 불러요`);
      }
    }
    it.return();
    throw new ScriptError('RuntimeError', `${f.name}( ) 이(가) 너무 오래 걸려요`);
  }
  // skill("F", 여기): 함수 이름, 불꽃(), "불꽃", nova, nova(5) 다 된다
  const asFn = (q) => {
    const mine = fnOf(q.k === 'call' ? q.f : q.k === 'val' && typeof q.v === 'string' ? { k: 'name', v: q.v } : q);
    if (mine && !(q.k === 'call' && q.args.length)) return mine;
    const call = q.k === 'call' ? q : q.k === 'name' && (rootOf(q.v) || {}).call ? { k: 'call', f: q, args: [] } : null;
    if (!call) return ev(q);
    return { name: call.f.k === 'name' ? call.f.v : call.f.v || '스킬', attrs: {}, fn: { params: [], body: [{ k: 'expr', e: call }] } };
  };
  function ev(e) {
    spend(1);
    switch (e.k) {
      case 'val':
        return e.v;
      case 'name': {
        if (varsOf(e.v)) return varsOf(e.v).get(e.v);
        const r = rootOf(e.v);
        if (r) return r.get ? r.get() : r;
        if (own(fns, e.v)) throw new ScriptError('TypeError', `${e.v}() 처럼 괄호를 붙여요`);
        throw new ScriptError('NameError', `${e.v} 이(가) 뭔지 몰라요.${near(e.v, [...Object.keys(world.roots), ...Object.keys(fns), ...world.vars.keys()])}`);
      }
      case 'list':
        return new List(e.items.map(ev));
      case 'index': {
        const o = ev(e.o);
        const i = ev(e.i);
        if (typeof i === 'string') return attrOf(o, i); // team["철수"]
        const l = isList(o) ? o.list : arr(o);
        return l[spot(l, i)];
      }
      case 'cut': {
        const o = ev(e.o);
        const l = arr(o).slice(e.a ? num(ev(e.a)) : 0, e.b ? num(ev(e.b)) : undefined);
        return typeof o === 'string' ? l.join('') : new List(l);
      }
      case 'drop': {
        const o = ev(e.o);
        if (!isList(o)) return ev(e.e);
        o.list.splice(spot(o.list, ev(e.i)), 1);
        return null;
      }
      case 'attr': {
        const a = attrOf(ev(e.o), e.v);
        if (a.call) throw new ScriptError('TypeError', `${e.v}() 처럼 괄호를 붙여요`);
        return a.get ? a.get() : a;
      }
      case 'call': {
        const args = () => e.args.map(ev);
        const mine = fnOf(e.f);
        if (mine) return callNow(mine, args());
        if (e.f.k === 'name' && own(fns, e.f.v)) return fns[e.f.v](...args());
        const f = e.f.k === 'attr' ? attrOf(ev(e.f.o), e.f.v) : e.f.k === 'name' ? rootOf(e.f.v) || ev(e.f) : null;
        if (!f || !f.call) throw new ScriptError('TypeError', '부를 수 있는 것이 아니에요');
        spend(20);
        // summon(수학, ally) 처럼 따옴표를 빼먹어도 글자로 읽는다
        const v = f.call(...(f.words === 'skill' ? e.args.map((q, n) => (n === 1 ? asFn(q) : q.k === 'name' && !varsOf(q.v) ? q.v : ev(q))) : f.words ? e.args.map((q) => (q.k === 'name' && !varsOf(q.v) && !(f.words === 'new' && rootOf(q.v)) ? q.v : ev(q))) : args()));
        if (f.renew) world.stale = true;
        return v === undefined ? null : v;
      }
      case 'neg':
        return -num(ev(e.a));
      case 'not':
        return !truth(ev(e.a));
      default: {
        const a = ev(e.a);
        if (e.op === 'and') return truth(a) ? ev(e.b) : a;
        if (e.op === 'or') return truth(a) ? a : ev(e.b);
        const b = ev(e.b);
        if (e.op === '==') return same(a, b);
        if (e.op === '!=') return !same(a, b);
        if (e.op === 'in') return typeof b === 'string' ? b.includes(show(a)) : arr(b).some((q) => same(q, a));
        if (e.op === '+' && isList(a) && isList(b)) return new List([...a.list, ...b.list]);
        if (e.op === '+' && (isList(a) || isList(b)) && typeof a !== 'string' && typeof b !== 'string') throw new ScriptError('TypeError', '리스트에 하나 넣을 때는 a.append(5) 처럼 써요');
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
    if (to.k === 'index') {
      const o = ev(to.o);
      if (!isList(o)) throw new ScriptError('TypeError', `${show(o)} 은(는) [ ] 로 못 바꿔요. 내가 만든 리스트만 돼요`);
      o.list[spot(o.list, ev(to.i))] = v;
      return;
    }
    if (to.k === 'attr') {
      const a = attrOf(ev(to.o), to.v);
      if (!a.set) throw new ScriptError('AttributeError', `${to.v} 은(는) 바꿀 수 없어요`);
      if (a.renew) world.stale = true;
      if (a.any) return a.set(v);
      return a.set(typeof v === 'boolean' || (a.text && typeof v === 'string') ? v : num(v));
    }
    const r = rootOf(to.v);
    if (r && r.set) return r.set(num(v));
    if ((r && !r.soft) || (own(fns, to.v) && !SOFT.includes(to.v))) throw new ScriptError('TypeError', `${to.v} 은(는) 이미 있는 이름이에요. 다른 이름으로 지어요`);
    const vars = scope && !scope.globals.has(to.v) ? scope.vars : world.vars;
    if (!vars.has(to.v) && vars.size >= 100) throw new ScriptError('MemoryError', '변수가 너무 많아요');
    vars.set(to.v, v);
  };
  const make = (s) => {
    const f = { name: s.v, attrs: {}, fn: { params: (s.params || []).map((q) => ({ v: q.v, def: q.e ? ev(q.e) : undefined })), body: s.body } };
    assign({ k: 'name', v: s.v }, f);
    return f;
  };
  // 돌려주는 값: 'break' | 'continue' | { ret } | undefined
  function* exec(list) {
    for (const s of list) {
      spend(1);
      while (fuel.left <= 0) {
        yield 0; // 이번 틱은 여기까지
        fuel.left = FUEL;
      }
      if (s.k === 'expr') {
        // sleep(초) 는 문장으로만
        if (s.e.k === 'call' && s.e.f.k === 'name' && (s.e.f.v === 'wait' || s.e.f.v === 'sleep')) {
          slept = true;
          yield Math.max(0, Math.min(600, num(s.e.args.length ? ev(s.e.args[0]) : 1)));
          fuel.left = FUEL;
          continue;
        }
        const f = s.e.k === 'call' && fnOf(s.e.f);
        const v = f ? yield* callFn(f, s.e.args.map(ev)) : ev(s.e);
        if (v !== null && s.e.k !== 'call') world.print(isObj(v) && !isList(v) ? describe(v) : show(v));
        else if (v !== null && !(scope && isList(v))) world.print(show(v)); // 함수 안의 arrange(a) 는 조용히
      } else if (s.k === 'set') {
        const v = ev(s.e);
        // a[randint(0, 2)] += 1 의 자리는 한 번만 정한다
        const to = s.op !== '=' && s.to.k === 'index' ? { k: 'index', o: { k: 'val', v: ev(s.to.o) }, i: { k: 'val', v: ev(s.to.i) } } : s.to;
        assign(to, s.op === '=' ? v : ev({ k: 'bin', op: s.op[0], a: to, b: { k: 'val', v } }));
      } else if (s.k === 'if') {
        const r = yield* exec(truth(ev(s.c)) ? s.body : s.other);
        if (r) return r;
      } else if (s.k === 'while') {
        while (truth(ev(s.c))) {
          slept = false;
          const r = yield* exec(s.body);
          if (isObj(r)) return r;
          if (r === 'break') break;
          if (!slept) yield 0; // while 은 한 틱에 한 바퀴 (sleep 을 잊어도 게임이 안 멈춘다)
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
          if (isObj(r)) return r;
          if (r === 'break') break;
        }
      } else if (s.k === 'share') {
        if (s.made) yield* exec([s.made]);
        if (!world.share) throw new ScriptError('NameError', `여기서는 ${s.how} 를 못 써요`);
        // 받은 것은 함수 안에서 import 해도 바깥에 둔다
        const old = scope;
        scope = null;
        try {
          world.share(s.how, s.names, (v, x) => assign({ k: 'name', v }, x));
        } finally {
          scope = old;
        }
      } else if (s.k === 'def') {
        make(s);
        if (!scope && world.print) world.print(`${s.v} 저장! ${s.v}() 로 부르거나 skill("F", ${s.v}) 로 키에 넣어요`);
      }
      else if (s.k === 'skill') {
        const root = rootOf('skill');
        if (!root) throw new ScriptError('NameError', '여기서는 skill 을 못 써요');
        const [key, cd] = s.args.map((q) => (q.k === 'name' && !varsOf(q.v) ? q.v : ev(q)));
        root.call(key, make(s), cd === undefined ? undefined : cd);
      } else if (s.k === 'global') s.vs.forEach((v) => scope && scope.globals.add(v));
      else if (s.k === 'return') return { ret: s.e ? ev(s.e) : null };
      else if (s.k !== 'pass') return s.k;
    }
  }
  yield* exec(prog);
}
const SOFT = ['randint', 'angle', 'tan', 'list', 'sum', 'pick', 'arrange', 'sorted', 'shuffle']; // 변수 이름으로 써도 되는 것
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
  ['skill 불꽃("F", 3):', 'F 를 누르면 나가는 스킬 만들기 (쿨타임 3초)'],
  ['def 불꽃():', '함수 만들기. 불꽃() 으로 부른다'],
  ['function 불꽃():', '함수 만들기 (def 와 같다)'],
  ['for i in range(10):', '10번 반복'],
  ['a = [1, 2, 3]', '리스트 만들기. a[0] 은 첫 번째'],
  ['while True:', '계속 반복 (stop() 으로 끄기)'],
];
const FNS = { print: '글자 띄우기', wait: '몇 초 기다리기. wait(2) 는 2초 뒤에 다음 줄', sleep: 'wait 와 같다', range: '숫자 줄 세우기', random: '아무 숫자 (소수). random(1, 10)', randint: '아무 정수. randint(1, 6) 은 주사위', sin: '사인 (각도는 0~360)', cos: '코사인 (각도는 0~360)', tan: '탄젠트 (각도는 0~360)', angle: 'a 에서 b 쪽 각도. angle(me, enemy)', round: '반올림', min: '작은 쪽', max: '큰 쪽', abs: '음수를 양수로', len: '몇 개인지', list: '리스트로 만들기. list(range(5))', arrange: '작은 것부터 줄 세우기. arrange(a, "desc") 는 큰 것부터, arrange(team, "hp") 는 체력순', sorted: '줄 세운 새 리스트 (원래 것은 그대로)', shuffle: '마구 섞기', pick: '아무거나 하나 고르기', sum: '전부 더하기' };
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
  for (const m of text.matchAll(/(?:^|\n)\s*([\p{L}_][\p{L}\p{N}_]*)\s*=\s*(?:\[|(?:list|arrange|sorted|shuffle)\()/gu)) if (!own(schema, m[1])) roots[m[1]] = { d: '내가 만든 리스트', attrs: LIST_HINT };
  const find = (path) => path.reduce((o, k, i) => (i ? own(o?.attrs, k) : own(roots, k)), null);

  const path = (/[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}\p{N}_]*)*$/u.exec(line) || [''])[0];
  if (!path && /[\d)\]"']$/.test(line)) return [];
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
  const fillOf = (name, q) => name + (q.word ? ' ' : q.fn ? (q.noarg ? '()' : '(') : q.attrs ? '.' : start && !q.ro && q.v !== undefined ? ' = ' : '');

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
    const io = /^\s*(export|import|unexport)\s+(?:.*,\s*)?$/.exec(before);
    if (io) return (own(roots, io[1])?.vals || []).filter(([v]) => v.startsWith(word)).map(([v, d]) => ({ r: 0, name: v, d, del: word.length, put: v }));
    if (/^\s*(delete|del)\s+$/.test(before)) for (const [v, d] of own(roots, 'delete')?.vals || []) if (v.startsWith(word)) out.push({ r: 0, name: v, d, del: word.length, put: v });
    if (word || start || out.length) for (const [k, q] of Object.entries(roots)) if (!(start && !word && q.fn && !q.top)) add(k, q, fillOf(k, q));
    if (word) for (const [k, d] of Object.entries(FNS)) add(k, { d, fn: true, noarg: false }, k + '(');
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
      for (const [k, d] of [...SNIPS, ...(boss ? [[`if enemy.${boss}.hp < 1000:`, '체력이 적으면']] : [])]) add(k, { d }, k.endsWith(':') ? k + '\n    ' : k);
    }
  }
  return out.sort((a, b) => a.r - b.r).slice(0, 80);
}

// 문장 안에 나오는 이름 전부
function namesIn(o, out = new Set()) {
  if (Array.isArray(o)) for (const q of o) namesIn(q, out);
  else if (o && typeof o === 'object') {
    if (o.k === 'name') out.add(o.v);
    for (const q of Object.values(o)) if (q && typeof q === 'object') namesIn(q, out);
  }
  return out;
}

module.exports = { isList, packList, unpackList, LIST_HINT, namesIn, INF, ScriptError, lex, parse, run, show, complete };
