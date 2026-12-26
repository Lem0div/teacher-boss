// kk킬러 주사위: 서버(game.js)와 화면이 같이 쓰는 계산.
// 뽑은 배수는 사라지지 않고 계속 곱해진다 (3배 다음 2배 = 6배).
const MIN = 0.5; // 운이 나빠도 여기까지만 내려간다
const MAX = 99999;
const RATE_MAX = 27; // 1초에 쏠 수 있는 수. 넘치는 속도는 한 발의 데미지로 바뀐다

// 3승: 지금 배수를 세제곱 (배수가 낮을 때도 27배는 보장)
const stack = (now, r) => Math.max(MIN, Math.min(MAX, r.cube ? now * Math.max(27 / now, now * now) : now * r.mul));

// 배수가 적용된 기본 공격 (basic: 직업 기본 공격)
function shot(basic, dmg, rate) {
  const want = (1000 / basic.cd) * rate;
  const real = Math.min(RATE_MAX, want);
  return { ...basic, cd: 1000 / real, dmg: basic.dmg * dmg * (want / real), r: basic.r * Math.max(0.8, Math.min(3.5, dmg ** 0.3)) };
}
// 속도 배수의 절반은 스킬에도 (최대 5배)
const skillRate = (rate) => Math.min(5, 1 + (rate - 1) * 0.5);

module.exports = { MAX, stack, shot, skillRate };
