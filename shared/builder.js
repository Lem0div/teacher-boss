// 히든 직업 "빌더" 의 진짜 코딩. 키 8개로 코드를 쳐서 실행한다. 서버와 화면이 같이 쓴다. (명령어의 효과는 builder.js)
// eval 을 쓰지 않고 아래 parse/steps 가 직접 해석하니, 여기 있는 명령어 말고는 아무것도 실행되지 않는다.
const KEYS = [
  { key: 'q', name: '10진수로', icon: 'blk:q', color: '#ff5d4a' }, // 친 이진수 -> 숫자
  { key: 'e', name: '0', icon: 'blk:e', color: '#3dbf6e' },
  { key: 'r', name: '1', icon: 'blk:r', color: '#3dbf6e' },
  { key: 't', name: '명령어로', icon: 'blk:t', color: '#ff8f3a' }, // 친 이진수 -> 명령어
  { key: 'z', name: '괄호', icon: 'blk:z', color: '#7d8bff' },
  { key: 'x', name: '연산자', icon: 'blk:x', color: '#ff6fa8' },
  { key: 'c', name: '지우기', icon: 'blk:c', color: '#8b93a5' },
  { key: 'v', name: '실행', icon: 'blk:v', color: '#a45bff' },
];
// 번호(이진수)가 곧 자리
const WORDS = [
  { id: 'x', text: 'x', desc: '변수', color: '#ffd84d' },
  { id: 'fire', text: 'fire', desc: '유도탄', color: '#ff8f3a' },
  { id: 'laser', text: 'laser', desc: '레이저', color: '#ff8f3a' },
  { id: 'bomb', text: 'bomb', desc: '폭탄, 탄 지움', color: '#ff8f3a' },
  { id: 'repeat', text: 'repeat', desc: '뒤를 반복', color: '#d59bff' },
  { id: 'heal', text: 'heal', desc: '모두 회복', color: '#ff8fc0' },
  { id: 'shield', text: 'shield', desc: '모두 무적(초)', color: '#7fc4ff' },
  { id: 'let', text: 'x =', desc: 'x 에 넣기', color: '#ffd84d' },
];
const OPS = ['+', '*', '-'];
const CALLS = ['fire', 'laser', 'bomb', 'heal', 'shield'];
const GAP = 40; // 키 사이 최소 간격(ms)
const BITS = 8; // 한 번에 치는 이진수 길이 (255까지)
const LINE = 40; // 한 줄 길이
const STEPS = 64; // 한 번 실행에 명령 몇 개까지
const INF = 1e15; // 이 이상은 ∞
const clamp = (v) => Math.max(-INF, Math.min(INF, v));

const isOp = (t) => OPS.includes(t);
const isValue = (t) => !!t && (t[0] === 'n' || t === 'x' || t === ')');
const depth = (line) => line.reduce((n, t) => n + (t === '(' ? 1 : t === ')' ? -1 : 0), 0);

// 키 하나를 줄에 반영한다. { line } 또는 { hint } (못 넣는 이유). 엔터(v)는 여기서 다루지 않는다
function type(line, key) {
  const last = line[line.length - 1];
  const bits = last && last[0] === 'b' && last !== 'bomb' ? last.slice(1) : '';
  const swap = (t) => ({ line: [...line.slice(0, -1), t] });
  if (key === 'c') return bits.length > 1 ? swap('b' + bits.slice(0, -1)) : { line: line.slice(0, -1) };
  if (key === 'e' || key === 'r') {
    const d = key === 'e' ? '0' : '1';
    if (bits) return bits.length < BITS ? swap('b' + bits + d) : { hint: `이진수는 ${BITS}자리까지!` };
    return line.length < LINE ? { line: [...line, 'b' + d] } : { hint: '줄이 너무 길어!' };
  }
  if (key === 'q') return bits ? swap('n' + parseInt(bits, 2)) : { hint: '0과 1을 먼저 쳐요 (E, R)' };
  if (key === 't') {
    if (!bits) return { hint: '0과 1을 먼저 쳐요 (E, R)' };
    const w = WORDS[parseInt(bits, 2)];
    return w ? swap(w.id) : { hint: `${bits}번 명령어는 없어!` };
  }
  if (bits) return { hint: 'Q(숫자)나 T(명령어)로 바꿔줘!' };
  if (key === 'x' && isOp(last)) return swap(OPS[(OPS.indexOf(last) + 1) % OPS.length]);
  if (line.length >= LINE) return { hint: '줄이 너무 길어!' };
  if (key === 'x') return isValue(last) ? { line: [...line, '+'] } : { hint: '연산자 앞에 숫자가 있어야 해!' };
  if (key === 'z') {
    if (!isValue(last)) return { line: [...line, '('] };
    return depth(line) > 0 ? { line: [...line, ')'] } : { hint: '닫을 괄호가 없어!' };
  }
  return { hint: '' };
}

// 줄 -> 문장 목록. 틀리면 SyntaxError 를 던진다. 마지막에 안 닫은 괄호는 알아서 닫는다
function parse(line) {
  let i = 0;
  const fail = (m) => {
    throw new SyntaxError(m);
  };
  const atom = () => {
    const t = line[i++];
    if (!t) return fail('뒤에 숫자가 없어요');
    if (t[0] === 'n') return { n: Number(t.slice(1)) };
    if (t === 'x') return { x: 1 };
    if (t === '(') return group();
    if (t[0] === 'b' && t !== 'bomb') return fail('이진수를 Q나 T로 바꿔요');
    return fail(`'${show(t)}' 자리가 이상해요`);
  };
  const group = () => {
    const e = sum();
    if (i < line.length && line[i++] !== ')') fail(') 가 없어요');
    return e;
  };
  const chain = (next, ops) => {
    let a = next();
    while (ops.includes(line[i])) a = { op: line[i++], a, b: next() };
    return a;
  };
  const mul = () => chain(atom, ['*']);
  const sum = () => chain(mul, ['+', '-']);
  const arg = (t) => {
    if (line[i++] !== '(') fail(`${t} 뒤에 괄호가 없어요`);
    return group();
  };
  const block = () => {
    const out = [];
    while (i < line.length) {
      const t = line[i];
      if (t === 'let') {
        i++;
        out.push({ do: 'let', e: sum() });
      } else if (t === 'repeat') {
        i++;
        const e = arg(t);
        const body = block(); // 뒤에 오는 것 전부
        if (!body.length) fail('반복할 코드가 없어요');
        out.push({ do: 'repeat', e, body });
      } else if (CALLS.includes(t)) {
        i++;
        out.push({ do: t, e: arg(t) });
      } else out.push({ do: 'print', e: sum() });
    }
    return out;
  };
  const prog = block();
  if (!prog.length) fail('코드가 없어요');
  return prog;
}

const evaluate = (e, env) => {
  if ('n' in e) return e.n;
  if (e.x) return env.x;
  const a = evaluate(e.a, env);
  const b = evaluate(e.b, env);
  return clamp(e.op === '+' ? a + b : e.op === '-' ? a - b : a * b);
};
// 한 번에 명령 하나씩 꺼내 주는 실행기. env.x 는 실행하면서 바뀐다.
// repeat(∞) 는 끝없이 돈다 (그때부터 나오는 명령에는 세 번째 값 true). 멈추는 것은 부르는 쪽이 한다
function* steps(prog, env, max = STEPS) {
  let left = STEPS;
  let forever = false;
  let spins = 1000; // 속이 빈 반복을 겹쳐서 서버를 멈추지 못하게
  function* run(list) {
    for (const s of list) {
      const v = evaluate(s.e, env);
      if (s.do === 'repeat') {
        if (v < 2 && left-- > 0) yield ['repeat', v, forever]; // 거의 안 도는 반복은 화면에 이유를 알려준다
        if (v >= INF && max === STEPS) {
          forever = true;
          for (let did = true; did; ) {
            left = STEPS;
            spins = 1000;
            did = false; // 한 바퀴에 아무것도 안 하면 그만 (서버가 멈추지 않게)
            for (const q of run(s.body)) {
              did = true;
              yield q;
            }
          }
          return;
        }
        for (let k = 0; k < Math.min(max, Math.floor(v)) && left > 0 && spins-- > 0; k++) yield* run(s.body);
        continue;
      }
      if (left-- <= 0) return;
      if (s.do === 'let') env.x = v;
      yield [s.do, v, forever];
    }
  }
  yield* run(prog);
}

const wordOf = (t) => WORDS.find((w) => w.id === t);
const show = (t) => (wordOf(t) ? wordOf(t).text : t[0] === 'n' || t[0] === 'b' ? t.slice(1) : t === '*' ? '×' : t);
// 화면에 그릴 글자와 색
const paint = (t) => {
  const w = wordOf(t);
  if (w) return [w.text + (w.id === 'let' ? ' ' : ''), w.color];
  if (t[0] === 'b') return [t.slice(1), '#4dff9a'];
  if (t[0] === 'n') return [t.slice(1), '#ffffff'];
  if (isOp(t)) return [` ${show(t)} `, '#ff8fc0'];
  return [t === ')' ? ') ' : t, '#b9c2ff'];
};

module.exports = { KEYS, WORDS, depth, GAP, STEPS, INF, type, parse, steps, paint };
