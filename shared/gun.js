// 코드 창에서 바꾼 기본 공격. 서버와 화면이 같이 쓴다. 값: { dmg, cd(초), count, spread, speed, r }
const LIMIT = { dmg: [0, 1e15], cd: [0.03, 10], count: [1, 30], spread: [0, 1], speed: [50, 3000], r: [2, 60] };
const of = (b) => ({ dmg: b.dmg, cd: b.cd / 1000, count: b.count || 1, spread: b.spread || 0.1, speed: b.speed, r: b.r });
const shot = (basic, gun) => (gun ? { ...basic, ...gun, cd: gun.cd * 1000, count: Math.floor(gun.count) } : basic);
module.exports = { LIMIT, of, shot };
