// 코드 창에서 친 코드를 돌리는 부분. 전투(devtool.js)와 교실(homecode.js)이 같이 쓴다
//   world(ctx, p, now) -> { roots, vars, print },  ctx 는 파티나 교실
const { INF, ScriptError, parse, run } = require('./shared/script');
const MAX_TEXT = 3000;
const MAX_JOBS = 5; // 동시에 도는 코드 수 (스킬은 따로 센다)
const MAX_SKILLS = 8;
const TAKEN = { W: '이동', A: '이동', S: '이동', D: '이동', R: '코드 창' };

module.exports = ({ world, ready, push, awake }) => {
  const reset = (p) => Object.assign(p, { vars: new Map(), jobs: [], binds: new Map(), coding: false, codeAt: 0, codeN: 0 });

  // 한 틱에 너무 많이 찍으면 뒤는 버린다
  function say(ctx, p, msg, bad, now) {
    if (p.sayAt !== now) {
      p.sayAt = now;
      p.said = 0;
    }
    if (p.said++ < 25) push(ctx, ['cout', p.id, String(msg).slice(0, 300), bad ? 1 : 0]);
  }
  function step(ctx, p, job, now) {
    job.world.refresh = () => Object.assign(job.world, world(ctx, p, now), { stale: false });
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
    push(ctx, ['cast', p.id, s.fn.name.slice(0, 14)]);
    launch(ctx, p, [{ k: 'expr', e: { k: 'call', f: { k: 'val', v: s.fn }, args: [] } }], '\0' + k, now);
    return true;
  }
  const binds = (p, now) => (p.binds && p.binds.size ? [...p.binds].map(([k, s]) => [k, s.fn.name.slice(0, 14), Math.max(0, Math.round(s.at - now)), s.cd * 1000]) : undefined);

  function update(ctx, p, now) {
    if (!p.jobs.length) return;
    for (const j of [...p.jobs]) if (!j.dead && now >= j.at) step(ctx, p, j, now);
    p.jobs = p.jobs.filter((j) => !j.dead);
  }

  // 자동추천 목록 (지금 값 포함)
  function info(ctx, p, now) {
    if (!ready(ctx, p)) return null;
    const val = (v) => (typeof v === 'number' ? (Math.abs(v) >= INF ? 'inf' : Math.round(v * 100) / 100) : v);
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
    return { ...Object.fromEntries(mine), ...tree(roots) };
  }
  return { reset, say, code, press, binds, update, info, skillRoot };
};
