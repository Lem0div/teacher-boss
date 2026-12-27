// 히든 직업 빌더: 친 코드를 진짜로 실행한다. 문법과 해석기는 shared/builder.js, 여기는 명령어의 효과
const { INF, depth, GAP, type, parse, steps } = require('./shared/builder');
const STEP_MS = 60; // 명령 하나와 다음 명령 사이
const LOOP_MS = { laser: 200, bomb: 450, fire: 100 }; // repeat(∞): 하나가 끝나면 다음 것
const RUN_MS = 250; // 실행과 다음 실행 사이
const UNIT = { fire: 2, laser: 2.5, bomb: 3 }; // 숫자 1 의 데미지 (여기에 직업 배수 build 가 곱해진다)
const HEAL = { max: 5, cd: 4000 };
const SHIELD = { max: 4, cd: 8000 };
const PVP = { value: 20, repeat: 8, run: 1000 }; // 사람이 하는 보스 상대로는 숫자, 반복, 실행 간격을 제한
const NUMBER = 3; // 문제의 보기는 건드리지 않는다

module.exports = ({ C, SHOT, jobIndex, useSkill, hitMinion, dealDamage, vulnerable }) => {
  const MORE = require('./codeskill')({ C, SHOT, jobIndex, hitMinion, dealDamage, vulnerable, bomb });
  const reset = (p) => {
    p.drones = []; // 드론 묶음 { at, n, dmg, until }
    p.droneAt = 0;
    p.casts = []; // 코드 창 공격 중 오래 남는 것 (codeskill.js)
    p.line = []; // 지금 치는 줄
    p.lastLine = []; // 마지막에 실행한 줄 (빈 줄에서 엔터를 치면 다시 실행)
    p.env = { x: 1 };
    p.prog = null; // 실행 중인 코드
    p.loop = false; // 그 코드가 repeat(∞) 인지
    p.next = null; // 차례를 기다리는 줄
    p.stepAt = 0;
    p.runAt = 0;
    p.pressAt = 0;
    p.wordAt = {}; // heal, shield 쿨타임
    p.bombs = []; // 떨어지는 중인 폭탄 { at, dmg }
  };
  const say = (party, p, msg, bad) => party.events.push(['cmsg', p.id, msg, bad ? 1 : 0]);

  function bomb(party, p, dmg, now) {
    const b = party.boss;
    // 부숴야 하는 것이 있으면 그것부터, 없으면 선생님
    const m = party.minions.find((q) => !q.dead && q.kind === 2);
    const x = (m || b).x + (Math.random() - 0.5) * (m ? 10 : C.BOSS_R);
    const y = (m || b).y + (Math.random() - 0.5) * (m ? 10 : C.BOSS_R);
    party.events.push(['bz', Math.round(x), Math.round(y)]);
    party.bullets = party.bullets.filter((q) => Math.hypot(q.x - x, q.y - y) > 220);
    for (const q of party.minions) if (!q.dead && q.kind !== NUMBER && Math.hypot(q.x - x, q.y - y) < 130 + q.r) hitMinion(party, q, dmg, p, now);
    if (!m && vulnerable(party)) dealDamage(party, p, dmg, x, y, now);
  }

  // 명령어 하나 실행
  function exec(party, p, id, value, now) {
    if (id === 'repeat') return say(party, p, value < 1 ? `repeat(${value})은 0번 반복이에요. x 를 키워봐요!` : 'repeat(1)이라 한 번만 나가요. x 를 키워봐요!', true);
    if (id === 'let' || id === 'print') return party.events.push(['cx', p.id, id, value]);
    const v = Math.floor(party.pvp ? Math.min(PVP.value, value) : value);
    if (v < 1) return say(party, p, `${id}(${v})? 1보다 커야 해요`, true);
    // ∞ 로 때리면 보스의 보호(1초 제한, 버티기, 페이즈 전환 무적)를 끈다. PVP 는 위에서 숫자가 막힌다
    if (v >= INF && UNIT[id]) party.mod.guard = false;
    if (id === 'heal' || id === 'shield') {
      const left = (p.wordAt[id] || 0) - now;
      if (left > 0) return say(party, p, `${id} ${Math.ceil(left / 1000)}초 뒤에`, true);
      const spec = id === 'heal' ? HEAL : SHIELD;
      p.wordAt[id] = now + spec.cd;
      const n = Math.min(spec.max, v);
      useSkill(party, p, id === 'heal' ? { type: 'heal', amount: n } : { type: 'shield', dur: n * 1000 }, p.shootAngle, now);
    } else if (id === 'fire') {
      const a = p.shootAngle + (Math.random() - 0.5) * 0.8;
      party.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, dmg: v * UNIT.fire, r: 8, kind: SHOT.homing, breaker: false, homing: true, ji: jobIndex(p.job), owner: p.id });
    } else if (id === 'laser') useSkill(party, p, { type: 'laser', dmg: v * UNIT.laser, width: 14 }, p.shootAngle, now);
    else if (id === 'bomb') p.bombs.push({ at: now + 450, dmg: v * UNIT.bomb });
    party.events.push(['cx', p.id, id, v]);
  }

  // 빈 줄의 엔터(다시 실행)는 지금 것이 끝나면 이어서, 새로 친 코드는 하던 것을 멈추고 바로
  function enter(party, p, now) {
    const typed = p.line.length > 0;
    const line = typed ? p.line : p.lastLine;
    if (!line.length) {
      say(party, p, '코드를 먼저 쳐요!', true);
      return false;
    }
    if (!typed && p.prog && p.loop) {
      p.prog = null;
      p.next = null;
      say(party, p, '반복을 멈췄어요. V 를 또 누르면 다시 시작!');
      return true;
    }
    p.line = [];
    if (typed) p.prog = null;
    p.next = line; // update 가 차례가 되면 실행한다
    if (!p.prog && now >= p.runAt) run(party, p, now);
    return true;
  }

  function run(party, p, now) {
    const line = p.next;
    p.next = null;
    let prog;
    try {
      prog = parse(line);
    } catch (e) {
      say(party, p, `SyntaxError: ${e.message}`, true);
      return true;
    }
    p.lastLine = [...line, ...Array(depth(line)).fill(')')]; // 안 닫은 괄호를 닫아서 보여준다
    p.runAt = now + (party.pvp ? PVP.run : RUN_MS);
    p.prog = steps(prog, p.env, party.pvp ? PVP.repeat : undefined);
    p.stepAt = now;
    p.loop = false;
    party.events.push(['crun', p.id, Math.round(p.x), Math.round(p.y)]);
    return true;
  }

  function press(party, p, key, angle, now) {
    if (now - p.pressAt < GAP * 0.4) return false; // 화면이 지키는 간격보다 너그럽게 (인터넷이 흔들려도 글자가 안 빠지게)
    p.pressAt = now;
    p.shootAngle = angle;
    if (key === 'v') {
      const last = p.line[p.line.length - 1];
      if (last && last[0] === 'b' && last !== 'bomb') {
        say(party, p, 'Q(숫자)나 T(명령어)로 바꿔줘!', true);
        return false;
      }
      return enter(party, p, now);
    }
    const r = type(p.line, key);
    if (r.line) p.line = r.line;
    else say(party, p, r.hint, true);
    return !!r.line;
  }

  function update(party, now, dt = 0) {
    for (const p of party.players.values()) {
      if (!p.job.build) continue;
      if (p.state !== 'alive' || !party.boss) {
        p.prog = null;
        p.bombs = [];
        p.casts = [];
        p.drones = [];
        p.next = null;
        continue;
      }
      for (let i = 0; p.prog && now >= p.stepAt && i < 3; i++) {
        const s = p.prog.next();
        if (s.done) p.prog = null;
        else {
          const [id, v, loop] = s.value;
          if (loop && !p.loop) say(party, p, '계속 반복 중! V 를 누르면 멈춰요');
          p.loop = !!loop;
          // 끝없이 돌 때 쿨타임인 heal, shield 는 조용히 넘어간다
          if (!(loop && (p.wordAt[id] || 0) > now)) exec(party, p, id, v, now);
          p.stepAt += (loop && LOOP_MS[id]) || STEP_MS;
        }
      }
      if (p.next && !p.prog && now >= p.runAt) run(party, p, now);
      MORE.update(party, p, now, dt);
      const due = p.bombs.filter((q) => now >= q.at);
      if (due.length) p.bombs = p.bombs.filter((q) => now < q.at);
      for (const q of due) if (party.boss) bomb(party, p, q.dmg, now);
    }
  }

  // 화면에 보낼 것: 치는 줄, x, 마지막 줄, heal·shield 쿨타임(ms), 실행 중인지
  const cd = (p, id, now) => Math.max(0, (p.wordAt[id] || 0) - now);
  const view = (p, now) => [p.line.join(' '), p.env.x, p.lastLine.join(' '), cd(p, 'heal', now), cd(p, 'shield', now), p.prog ? (p.loop ? 2 : 1) : 0, MORE.count(p)];
  return { reset, press, update, view, exec, MORE };
};
