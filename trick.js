// 코드 창의 장난: 직접 조종, 자리 바꾸기, 되감기, 크기, 변신, 말풍선, 화면 효과. 데미지와는 상관없는 것들 (말은 devtool.js 가 정한다)
const M = require('./shared/movement');
const HOLD = 30000; // 친구를 한 번에 조종할 수 있는 시간(ms)
const PAST = { every: 0.25, max: 10 }; // 되감기: 몇 초마다 적어 두고 몇 초까지 기억하는지

// o 를 mode 대로 움직일 때 갈 곳. me 는 코드를 쓴 사람
function goal(mode, o, me, t) {
  if (mode === 'drive') {
    const d = M.inputDir(me.input);
    return d ? [o.x + d.x * 400, o.y + d.y * 400] : [o.x, o.y];
  }
  if (mode === 'stop') return [o.x, o.y];
  if (mode === 'follow') return [me.x, me.y];
  if (mode === 'away') return [o.x * 2 - me.x + 1, o.y * 2 - me.y];
  if (mode === 'circle') {
    const a = Math.atan2(o.y - me.y, o.x - me.x) + 0.7;
    return [me.x + Math.cos(a) * 260, me.y + Math.sin(a) * 260];
  }
  if (mode === 'shake') return [o.x + (Math.floor(t * 1.4) % 2 ? 400 : -400), o.y];
  return [o.x + (mode === 'left' ? -400 : mode === 'right' ? 400 : 0), o.y + (mode === 'up' ? -400 : mode === 'down' ? 400 : 0)];
}
// 소환한 것이 갈 곳. u.mv = { mode, id } 또는 { x, y }. 정해진 움직임이 없으면 null
function unitGoal(party, u) {
  if (!u.mv) return null;
  if (!u.mv.mode) return [u.mv.x, u.mv.y];
  const me = party.players.get(u.mv.id);
  return me ? goal(u.mv.mode, u, me, party.bt) : null;
}

const fresh = () => ({ flip: false, dark: false, ice: false, zoom: 1, speed: 1, size: 1, look: '', tag: null, tint: '', still: 0, dance: 0, past: [], pastAt: 0 });
const resetPlayer = (p) => Object.assign(p, { size: 1, look: '', tag: null, tint: '', drive: null });

// ---------- 직접 조종 ----------
// 대상 = { k: 'p' 사람 | 'b' 선생님 | 'u' 소환한 것, o }
function drive(party, p, to, now) {
  release(party, p);
  p.drive = { ...to, until: to.k === 'p' ? now + HOLD : Infinity, dashAt: 0 };
  p.ctl = { mode: 'drive', by: p.id, until: Infinity }; // 내 몸은 가만히
  if (to.k === 'p') to.o.ctl = { mode: 'drive', by: p.id, until: now + HOLD };
  else to.o.mv = { mode: 'drive', id: p.id };
  party.events.push(['drv', p.id, to.name]);
}
function release(party, p) {
  const d = p.drive;
  if (!d) return;
  p.drive = null;
  for (const q of d.k === 'p' ? [p, d.o] : [p])
    if (q.ctl && q.ctl.mode === 'drive' && q.ctl.by === p.id) {
      q.ctl = null;
      q.autoAt = 0;
      q.ep++; // 화면이 서버의 위치에서 다시 시작하게
    }
  if (d.k !== 'p' && d.o.mv && d.o.mv.mode === 'drive') d.o.mv = null;
}
// 조종하는 동안 SPACE: 그쪽으로 확 튀어 나간다
function lunge(party, p, now) {
  const d = p.drive;
  const dir = M.inputDir(p.input);
  if (!d || !dir || now < d.dashAt) return false;
  d.dashAt = now + 700;
  if (d.k === 'p') {
    if (!M.startDash(d.o, p.input)) return false;
    d.o.dinvUntil = Math.max(d.o.dinvUntil, now + M.DASH_INV);
    party.events.push(['dash', d.o.id, Math.round(d.o.x), Math.round(d.o.y)]);
  } else {
    d.o.vx += dir.x * 1100;
    d.o.vy += dir.y * 1100;
  }
  return true;
}
const driven = (party) => !!party.boss && !!party.boss.mv && party.boss.mv.mode === 'drive';

// ---------- 되감기 ----------
function remember(party) {
  const t = party.trick;
  if (party.bt < t.pastAt) return;
  t.pastAt = party.bt + PAST.every;
  t.past.push({ bt: party.bt, b: [party.boss.x, party.boss.y, party.boss.hp, party.boss.phase], p: [...party.players.values()].map((p) => [p.id, p.x, p.y, p.hp]) });
  if (t.past.length > PAST.max / PAST.every) t.past.shift();
}
// 선생님과 사람들을 s 초 전의 자리와 체력으로. 쓰러진 사람은 그대로 둔다
function rewind(party, s, keepHp) {
  const { past } = party.trick;
  const at = past.findLast((q) => q.bt <= party.bt - s) || past[0];
  if (!at) return 0;
  const b = party.boss;
  [b.x, b.y] = [b.tx, b.ty] = at.b;
  b.vx = b.vy = 0;
  if (!keepHp && at.b[3] === b.phase) b.hp = at.b[2];
  for (const [id, x, y, hp] of at.p) {
    const p = party.players.get(id);
    if (!p || p.state !== 'alive') continue;
    Object.assign(p, { x, y, hp: Math.min(p.maxHp, Math.max(1, hp)), bud: 0 });
    p.ep++;
  }
  const ago = party.bt - at.bt;
  party.bullets = [];
  party.trick.past = past.filter((q) => q.bt <= at.bt);
  return ago;
}

function update(party, now) {
  remember(party);
  for (const p of party.players.values()) {
    const d = p.drive;
    if (!d) continue;
    if (p.state === 'alive') p.invUntil = Math.max(p.invUntil, now + 120); // 몸이 못 움직이는 동안은 안 다친다
    const lost = d.k === 'p' ? d.o.state !== 'alive' || !party.players.has(d.o.id) || !d.o.ctl : d.k === 'u' ? d.o.dead : d.o !== party.boss;
    if (lost || p.state !== 'alive' || p.away || now >= d.until || !p.ctl) release(party, p);
    else if (d.k !== 'p') d.o.mv = { mode: 'drive', id: p.id };
  }
}
// 화면에 알려줄 것
const view = (party) => {
  const t = party.trick;
  const on = t.flip || t.dark || t.ice || t.zoom !== 1 || t.size !== 1 || t.speed !== 1 || t.look || party.bt < t.dance;
  return on ? { flip: t.flip || undefined, dark: t.dark || undefined, ice: t.ice || undefined, zoom: t.zoom, size: t.size, speed: t.speed, look: t.look || undefined, dance: party.bt < t.dance || undefined } : undefined;
};
const driveView = (p) => p.drive && [p.drive.k, p.drive.k === 'p' || p.drive.k === 'u' ? p.drive.o.id : 0, p.drive.name, p.drive.k === 'u' && p.drive.o.kind != null ? 1 : 0];

module.exports = { goal, unitGoal, fresh, resetPlayer, drive, release, lunge, driven, rewind, update, view, driveView };
