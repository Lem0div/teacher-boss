// kk의 발표 룰렛: 서버(game.js)와 화면이 같이 쓰는 계산.
// 뽑은 배수는 사라지지 않고 계속 곱해진다 (3배 다음 2배 = 6배). 만랩(x9)을 찍으면 그대로 고정.
const M = require('./movement');

const MIN = 0.5; // 운이 나빠도 여기까지만 내려간다
const MAX = 9; // 만랩 (속도는 1초에 27발)
const PERKS = ['move', 'dash', 'hp']; // 로비에서 하나 고르는 능력
const PERK_NAME = { move: '이동속도', dash: '대시', hp: '체력' };

// 3승은 바로 만랩
const stack = (now, r) => (now >= MAX || r.cube ? MAX : Math.max(MIN, Math.min(MAX, now * r.mul)));

const shot = (basic, rate) => ({ ...basic, cd: basic.cd / rate });
// 속도 배수의 절반은 스킬과 궁극기, 대시 충전에도 (최대 5배)
const skillRate = (rate) => 1 + (rate - 1) * 0.5;

// 이동속도는 9배면 조종이 안 되니까 만랩일 때 2.2배
const move = (perk, m) => (perk === 'move' ? 1 + (m - 1) * 0.15 : 1);
const hp = (perk, m, base) => (perk === 'hp' ? Math.round(base * m) : base);
// 대시: 모아 두는 칸 수와 한 칸이 차는 시간(ms). 만랩이면 무제한
function dash(perk, m, rate) {
  if (perk !== 'dash') return { max: M.DASH_MAX, cd: M.DASH_CD, free: false };
  if (m >= MAX) return { max: 999, cd: 1, free: true };
  return { max: Math.max(1, Math.round(M.DASH_MAX * m)), cd: M.DASH_CD / skillRate(rate), free: false };
}

module.exports = { MAX, PERKS, PERK_NAME, stack, shot, skillRate, move, hp, dash };
