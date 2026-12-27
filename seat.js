// 자리 지키기: 싸우는 중에 새로고침하거나 인터넷이 잠깐 끊겨도 같은 자리로 돌아온다.
// 화면이 탭마다 만든 열쇠(key)를 들고 있고, 같은 열쇠로 다시 오면 그 자리의 접속 번호(id)만 새것으로 바꾼다
const HOLD_MS = 60000; // 이 시간 안에 돌아와야 한다
const HOLD_PVP_MS = 20000;
const EMPTY_MS = 15000; // 대기실에서 새로고침: 빈 파티를 이만큼 남겨 둔다
const BACK_INV_MS = 2500;

// 값이 옛 id 인 곳을 전부 새 id 로 (총알, 부하의 주인 등)
function swap(o, from, to, depth = 0) {
  if (depth > 5 || !o || typeof o !== 'object') return;
  if (o instanceof Map) {
    if (o.has(from)) {
      const list = [...o].map(([k, v]) => [k === from ? to : k, v]); // 순서를 지키려고 통째로
      o.clear();
      for (const [k, v] of list) o.set(k, v);
    }
    for (const v of o.values()) swap(v, from, to, depth + 1);
  } else if (o instanceof Set) {
    if (o.delete(from)) o.add(to);
  } else
    for (const k of Object.keys(o)) {
      if (k === 'teacher' || k === 'diff' || k === 'job') continue;
      if (o[k] === from) o[k] = to;
      else swap(o[k], from, to, depth + 1);
    }
}
const everyone = (party) => [...party.players.values(), ...(party.bossP ? [party.bossP] : [])];
const seatOf = (party, key) => (key ? everyone(party).find((p) => p.key === key) : null);

function rejoin(party, key, id, now) {
  const p = seatOf(party, key);
  if (!p) return null;
  if (p.id !== id) swap(party, p.id, id);
  p.away = 0;
  if (!everyone(party).some((q) => q.id === party.hostId && !q.away)) party.hostId = p.id;
  p.ep = (p.ep || 0) + 1;
  p.invUntil = Math.max(p.invUntil || 0, now + BACK_INV_MS);
  return p;
}
// 연결이 끊김. 자리를 남겨 두면 true
function drop(party, id, now) {
  const p = everyone(party).find((q) => q.id === id);
  if (!p || !p.key || party.status !== 'playing') return false;
  p.away = now;
  p.shooting = false;
  p.input = { up: false, down: false, left: false, right: false };
  if (party.hostId === id) party.hostId = (everyone(party).find((q) => !q.away) || p).id;
  return true;
}
// 돌아오지 않은 사람의 id
const gone = (party, now) => everyone(party).filter((p) => p.away && now - p.away > (party.pvp ? HOLD_PVP_MS : HOLD_MS)).map((p) => p.id);
// 모두 끊겼으면 싸움을 멈춰 둔다
const paused = (party) => !party.pvp && party.status === 'playing' && party.players.size > 0 && [...party.players.values()].every((p) => p.away);

module.exports = { EMPTY_MS, rejoin, drop, gone, paused };
