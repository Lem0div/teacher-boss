// 선생님마다 하나씩 있는 특별 능력. 페이즈가 끝나고 선생님이 무적인 동안 나온다.
// 싸움 규칙이 통째로 바뀐다 (선생님은 이 동안 공격하지 않음).
//   collect 국어 받아쓰기   : 흩어진 글자를 순서대로 밟는다
//   solve   수학 암산 사격  : 정답이 적힌 숫자만 쏴서 터뜨린다
//   land    사회 땅따먹기   : 돌아다니며 땅을 칠한다. 말이 땅을 지우고 다닌다
//   gravity 과학 중력 실험  : 옆에서 본 화면이 된다. 떨어지고, W 로 점프해서 플라스크를 피한다
//   type    영어 Spelling Bee: 키보드로 영어 단어를 친다 (움직일 수 없음)
// 성공하면 선생님이 STUN 초 기절, 실패하면 FAIL_DMG 피해.
const M = require('./shared/movement');

const INTRO = 1.8; // 규칙을 읽는 시간
const STUN = 3.5;
const FAIL_DMG = 2;
const TIME = { collect: 20, solve: 16, land: 17, gravity: 11, type: 13 };

// 레벨 0 = 첫 번째 전환, 1 = 두 번째 전환 (기말고사만)
const WORDS = [
  ['무지개', '도서관', '운동장', '고양이', '개나리', '떡볶이'],
  ['여름방학', '보물찾기', '가을소풍', '크레파스', '종이접기'],
];
const DECOY = '가나다라마바사아자차카타파하'.split('');
const SPELL = [
  [['CAT', '고양이'], ['DOG', '강아지'], ['SUN', '해'], ['MILK', '우유'], ['BOOK', '책'], ['STAR', '별'], ['FISH', '물고기'], ['TREE', '나무']],
  [['APPLE', '사과'], ['SCHOOL', '학교'], ['WATER', '물'], ['FRIEND', '친구'], ['HAPPY', '행복한'], ['MUSIC', '음악'], ['SMILE', '웃다']],
];

const ITEM_R = 42;
const CELL = 160;
const COLS = 10;
const ROWS = 6;
const LAND_Y = 240;
const FLOOR = 940; // 중력 실험의 바닥 (플레이어 가운데 높이)

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const shuffle = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
const alive = (party) => [...party.players.values()].filter((p) => p.state === 'alive');
const is = (party, k) => !!party.show && party.show.k === k;

function start(party) {
  const def = party.teacher.show;
  if (!def) return;
  const lv = party.boss.phase >= 2 ? 1 : 0;
  const t0 = party.bt + INTRO;
  const time = TIME[def.type] * (0.7 + 0.3 * party.diff.warn);
  const s = (party.show = { k: def.type, name: def.name, how: def.how, lv, t0, t1: t0 + time, time });
  const n = Math.max(1, alive(party).length);

  if (s.k === 'collect') {
    s.word = pick(WORDS[lv]);
    s.got = 0;
    s.items = [];
    const decoys = shuffle(DECOY.filter((c) => !s.word.includes(c))).slice(0, 2);
    for (const ch of shuffle([...s.word, ...decoys])) {
      let q = null;
      for (let i = 0; i < 60; i++) {
        q = { x: Math.round(rand(100, M.W - 100)), y: Math.round(rand(490, 980)), ch, hit: false, touch: new Set() };
        const near = 230 - i; // 자리가 없으면 조금씩 좁게
        if (s.items.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > near) && alive(party).every((p) => Math.hypot(p.x - q.x, p.y - q.y) > 90)) break;
      }
      s.items.push(q);
    }
  }
  if (s.k === 'solve') {
    s.done = 0;
    s.need = 2 + lv;
    s.nextAt = t0;
    s.hpMul = 1 + 0.4 * (party.players.size - 1);
  }
  if (s.k === 'land') {
    s.cells = Array(COLS * ROWS).fill(0);
    s.goal = Math.min(46, 13 + lv * 3 + 7 * (n - 1));
    s.pawn = { x: M.W / 2, y: LAND_Y + CELL };
  }
  if (s.k === 'gravity') {
    s.obs = [];
    s.nextAt = t0;
    s.hits = 0;
    s.side = Math.random() < 0.5 ? 1 : -1;
    s.oid = 0;
  }
  if (s.k === 'type') {
    s.words = shuffle(SPELL[lv]).slice(0, 2 + lv);
    s.pos = new Map(); // 플레이어 id → 지금까지 친 글자 수 (단어들을 이어 붙인 것 기준)
    s.text = s.words.map((w) => w[0]).join('');
    for (const p of alive(party)) s.pos.set(p.id, 0);
  }
  party.events.push(['show', s.k, s.name, s.how]);
}

function clear(party) {
  party.minions = party.minions.filter((m) => m.kind !== 3);
  party.show = null;
}

// ok: 성공 여부, losers: 실패했을 때 다치는 사람 (없으면 전원)
function finish(party, ok, H, now, losers) {
  clear(party);
  const b = party.boss;
  if (ok) {
    party.score += Math.round(150 * party.diff.score * H.SCORE_MUL);
    b.stun = party.bt + STUN;
  }
  party.events.push([ok ? 'showok' : 'showno', Math.round(b.x), Math.round(b.y)]);
  if (!ok) for (const p of losers || alive(party)) H.hurt(party, p, FAIL_DMG, now, 'fail');
  b.cd = 1;
}

function newProblem(party, s) {
  let q;
  let a;
  if (s.lv === 0) {
    if (Math.random() < 0.5) {
      const x = 3 + Math.floor(Math.random() * 7);
      const y = 3 + Math.floor(Math.random() * 7);
      a = x + y;
      q = `${x} + ${y} = ?`;
    } else {
      const x = 2 + Math.floor(Math.random() * 6);
      const y = 2 + Math.floor(Math.random() * 6);
      a = x * y;
      q = `${x} × ${y} = ?`;
    }
  } else {
    const k = 2 + Math.floor(Math.random() * 5);
    a = 2 + Math.floor(Math.random() * 7);
    q = `${k}x = ${k * a},  x = ?`;
  }
  s.q = q;
  s.a = String(a);
  const wrong = shuffle([a - 2, a - 1, a + 1, a + 2, a + 3].filter((v) => v > 0)).slice(0, 2);
  shuffle([a, ...wrong]).forEach((v, i) => {
    const hp = Math.round(30 * s.hpMul);
    const x = 360 + i * 440;
    party.minions.push({ id: ++party.hid, x, y: 575, bx: x, vx: 0, vy: 0, sp: 0, hp, maxHp: hp, r: 56, kind: 3, look: String(v), until: Infinity, dmg: 0 });
  });
}

// 숫자가 터졌을 때 (game.js 의 hitMinion 이 부름)
function answer(party, m, owner, H, now) {
  const s = party.show;
  for (const o of party.minions) if (o.kind === 3) o.dead = true;
  if (!s || s.k !== 'solve') return;
  s.q = '';
  s.nextAt = party.bt + 0.5;
  const right = m.look === s.a;
  if (right) s.done++;
  else if (owner) H.hurt(party, owner, 1, now, 'show');
  party.events.push(['ans', Math.round(m.x), Math.round(m.y), right ? 1 : 0]);
}

const cellAt = (x, y) => {
  const c = Math.floor(x / CELL);
  const r = Math.floor((y - LAND_Y) / CELL);
  return c < 0 || c >= COLS || r < 0 || r >= ROWS ? -1 : r * COLS + c;
};
const cellPos = (i) => ({ x: ((i % COLS) + 0.5) * CELL, y: LAND_Y + (Math.floor(i / COLS) + 0.5) * CELL });
const nearestCell = (s, v, x, y) => {
  let best = null;
  s.cells.forEach((c, i) => {
    if (c !== v) return;
    const q = cellPos(i);
    const d = Math.hypot(q.x - x, q.y - y);
    if (!best || d < best.d) best = { ...q, d };
  });
  return best;
};

function type(party, id, ch) {
  const s = party && party.show;
  const p = party && party.players.get(id);
  if (!s || s.k !== 'type' || party.bt < s.t0 || !p || p.state !== 'alive' || typeof ch !== 'string') return;
  const i = s.pos.get(id) || 0;
  if (i >= s.text.length) return;
  const ok = s.text[i] === ch.toUpperCase();
  if (ok) s.pos.set(id, i + 1);
  party.events.push(['ty', id, ok ? 1 : 0]);
}

function update(party, dt, H, now) {
  const s = party.show;
  if (!s || party.bt < s.t0) return;
  const bt = party.bt;
  const ps = alive(party);
  const over = bt >= s.t1;

  if (s.k === 'collect') {
    for (const q of s.items) {
      for (const p of ps) {
        // 맞는 글자는 넉넉하게, 틀린 글자는 빡빡하게
        const on = Math.hypot(p.x - q.x, p.y - q.y) < M.PLAYER_R + (q.ch === s.word[s.got] ? ITEM_R + 6 : ITEM_R - 6);
        if (!on) q.touch.delete(p.id);
        else if (!q.touch.has(p.id) && !q.hit && !(p.dashLeft > 0)) {
          q.touch.add(p.id);
          if (q.ch === s.word[s.got]) {
            q.hit = true;
            s.got++;
            party.events.push(['ans', q.x, q.y, 1]);
          } else {
            party.events.push(['ans', q.x, q.y, 0]);
            H.hurt(party, p, 1, now, 'show');
          }
        }
      }
    }
    if (s.got >= s.word.length) return finish(party, true, H, now);
  }

  if (s.k === 'solve') {
    if (s.done >= s.need) return finish(party, true, H, now);
    if (!s.q && bt >= s.nextAt) newProblem(party, s);
    for (const m of party.minions) if (m.kind === 3) m.vx = Math.cos((bt - s.t0) * 1.6 + m.bx) * 60;
  }

  if (s.k === 'land') {
    for (const p of ps) {
      const i = cellAt(p.x, p.y);
      if (i >= 0) s.cells[i] = 1;
    }
    const w = s.pawn;
    const t = nearestCell(s, 1, w.x, w.y);
    if (t && t.d > 1) {
      const k = Math.min(1, ((100 + 30 * s.lv) * dt) / t.d);
      w.x += (t.x - w.x) * k;
      w.y += (t.y - w.y) * k;
    }
    const i = cellAt(w.x, w.y);
    if (i >= 0 && t && t.d < 8 && !ps.some((p) => cellAt(p.x, p.y) === i)) s.cells[i] = 0;
    if (s.cells.reduce((a, c) => a + c, 0) >= s.goal) return finish(party, true, H, now);
  }

  if (s.k === 'gravity') {
    if (bt >= s.nextAt && bt < s.t1 - 2.5) {
      const high = Math.random() < 0.25;
      s.nextAt = bt + rand(1.15, 1.6) - 0.15 * s.lv;
      s.side = Math.random() < 0.6 ? -s.side : s.side;
      const r = 26;
      s.obs.push({ id: ++s.oid, x: s.side > 0 ? -20 : M.W + 20, y: high ? FLOOR - 125 : FLOOR + M.PLAYER_R - r, vx: s.side * (320 + 45 * s.lv), r, high, hit: new Set() });
    }
    for (const o of s.obs) {
      o.x += o.vx * dt;
      for (const p of ps) {
        // 그 사람 화면에 보이는 위치로 판정
        if (o.hit.has(p.id) || Math.hypot(o.x - o.vx * p.lag - p.x, o.y - p.y) >= o.r + H.HIT_R) continue;
        if (H.hurt(party, p, 1, now, 'show')) {
          o.hit.add(p.id);
          s.hits++;
        }
      }
    }
    s.obs = s.obs.filter((o) => o.x > -40 && o.x < M.W + 40);
    if (over) return finish(party, s.hits <= party.players.size, H, now, []);
  }

  if (s.k === 'type') {
    const late = ps.filter((p) => s.pos.has(p.id) && s.pos.get(p.id) < s.text.length);
    if (ps.length && !late.length && ps.some((p) => s.pos.has(p.id))) return finish(party, true, H, now);
    if (over) return finish(party, false, H, now, late);
  }

  if (over) finish(party, false, H, now);
}

const r1 = (v) => Math.round(v * 10) / 10;
function view(party) {
  const s = party.show;
  if (!s) return null;
  const o = { k: s.k, name: s.name, how: s.how, wait: r1(Math.max(0, s.t0 - party.bt)), left: r1(Math.max(0, Math.min(s.time, s.t1 - party.bt))), time: r1(s.time) };
  if (s.k === 'collect') Object.assign(o, { word: s.word, got: s.got, items: s.items.map((q) => [q.x, q.y, q.ch, q.hit ? 1 : 0]) });
  if (s.k === 'solve') Object.assign(o, { q: s.q || '', got: s.done, goal: s.need });
  if (s.k === 'land') Object.assign(o, { cells: s.cells.join(''), got: s.cells.reduce((a, c) => a + c, 0), goal: s.goal, pawn: [Math.round(s.pawn.x), Math.round(s.pawn.y)] });
  if (s.k === 'gravity') Object.assign(o, { floor: FLOOR, got: s.hits, goal: party.players.size, obs: s.obs.map((q) => [Math.round(q.x), Math.round(q.y), q.r, Math.round(q.vx), q.id]) });
  if (s.k === 'type') Object.assign(o, { words: s.words, pos: Object.fromEntries(s.pos) });
  return o;
}

module.exports = { start, clear, update, answer, type, view, is, nearestCell, FLOOR };
