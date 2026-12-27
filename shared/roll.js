// kk의 발표 룰렛: 서버(game.js)와 화면이 같이 쓰는 계산.
// 뽑은 배수는 사라지지 않고 계속 곱해진다 (3배 다음 2배 = 6배). 만랩(x1,048,576)을 찍으면 그대로 고정.
const M = require('./movement');

const MIN = 0.5; // 운이 나빠도 여기까지만 내려간다
const MAX = 1048576; // 만랩 (2를 20번 곱한 값)
const RATE_MAX = 9; // 연사는 9배(1초 27발)까지만. 그 위로는 스킬·궁극기 쿨타임과 만랩까지의 진행에 쓰인다
const PERKS = ['dmg', 'move', 'dash', 'hp']; // 로비에서 하나 고르는 능력
const PERK_NAME = { dmg: '데미지', move: '이동속도', dash: '대시', hp: '체력' };

// 3승: 지금 배수를 세제곱 (배수가 낮을 때도 27배는 보장)
const stack = (now, r) => (now >= MAX ? MAX : Math.max(MIN, Math.min(MAX, r.cube ? Math.max(27, now ** 3) : now * r.mul)));
// 만랩까지 얼마나 왔나 0~1. 배수가 두 배 될 때마다 1/20 씩 (1배보다 낮으면 살짝 마이너스)
const prog = (m) => Math.log(m) / Math.log(MAX);

const shot = (basic, rate) => ({ ...basic, cd: basic.cd / Math.min(RATE_MAX, rate) });
// 속도는 스킬과 궁극기 쿨타임, 대시 충전에도 (만랩이면 5배)
const skillRate = (rate) => 1 + prog(rate) * 4;

// 고른 능력의 실제 효과 (만랩: 데미지는 뽑은 배수의 제곱근으로 1,024배, 이동속도 2.2배, 체력은 뽑은 배수 그대로 최대 1,048,576배, 대시 무제한)
// pvp 에서는 10배까지만
const dmg = (perk, m, pvp) => (perk === 'dmg' ? (pvp ? Math.max(0.5, 1 + prog(m) * 9) : Math.sqrt(m)) : 1);
const move = (perk, m) => (perk === 'move' ? 1 + prog(m) * 1.2 : 1);
// pvp 에서는 상대가 사람이라 9배까지만
const hp = (perk, m, base, pvp) => (perk === 'hp' ? Math.round(base * (pvp ? 1 + prog(m) * 8 : m)) : base);
// 대시: 모아 두는 칸 수와 한 칸이 차는 시간(ms). 만랩이면 무제한
function dash(perk, m, rate) {
  if (perk !== 'dash') return { max: M.DASH_MAX, cd: M.DASH_CD, free: false };
  if (m >= MAX) return { max: 999, cd: 1, free: true };
  return { max: Math.max(1, Math.round(M.DASH_MAX + prog(m) * 24)), cd: M.DASH_CD / skillRate(rate), free: false };
}

// 네크로맨서: 해골이 많으면 전체 데미지가 커진다. 1500마리 2배, 2000마리 3배, 그 뒤로 500마리마다 +1배
const horde = (pets) => Math.max(1, Math.floor((pets || 0) / 500) - 1);
module.exports = { horde, MAX, PERKS, PERK_NAME, stack, prog, shot, skillRate, dmg, move, hp, dash };
