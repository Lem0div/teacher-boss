// 직업(공부 테마) 5종. 밸런스 숫자는 여기만 바꾸면 된다.
// 스킬 type (Q / E)
//   spread  : 부채꼴로 여러 발 (count, spread, dmg, speed, r)
//   breaker : 보스 탄을 지우며 날아가는 큰 탄 (dmg, speed, r)
//   big     : 큰 탄 (dmg, speed, r)
//   rapid   : dur(ms) 동안 기본 공격 연사 rate배
//   laser   : 즉시 관통 레이저 (dmg, width)
//   barrier : 내 주변 radius 안의 보스 탄 삭제
//   guard   : 나만 dur(ms) 무적
//   heal    : 살아있는 파티원 체력 +amount
//   shield  : 살아있는 파티원 전원 dur(ms) 무적
// 궁극기 type (R, 게이지 max 를 채우면 사용)
//   timeStop : 퍼지는 파동이 보스에 닿으면 dur(ms) 동안 보스와 탄이 멈춤
//   beam     : dur(ms) 동안 마우스 방향으로 굵은 레이저 (초당 dps, 닿는 보스 탄 삭제)
//   convert  : 화면의 보스 탄을 전부 지우고, 지운 탄을 보스를 쫓아가는 유도탄으로 바꿈 (dmgPer, maxShots)
//   fortress : 파티 전원 invDur(ms) 무적 + 나는 buffDur(ms) 동안 데미지 dmgMul배
//   rally    : 파티 전원 체력 +heal, 부활 대기 동료 즉시 부활, 전원 invDur(ms) 무적
module.exports = [
  {
    id: 'model',
    name: '모범생',
    icon: '✏️',
    color: '#4fc3f7',
    hp: 10,
    move: 1.0,
    desc: '기본기에 충실한 만능형',
    basic: { name: '연필', cd: 250, dmg: 10, speed: 600, r: 4, count: 1, spread: 0 },
    q: { name: '산탄', type: 'spread', cd: 4000, count: 5, spread: 0.18, dmg: 8, speed: 650, r: 5 },
    e: { name: '형광펜', type: 'breaker', cd: 7000, dmg: 60, speed: 420, r: 14 },
    ult: { name: '시간 정지', desc: '파동이 보스에 닿으면 3초 동안 보스와 탄이 멈춤', type: 'timeStop', max: 200, dur: 3000 },
  },
  {
    id: 'cram',
    name: '벼락치기',
    icon: '⚡',
    color: '#ffb74d',
    hp: 8,
    move: 1.08,
    desc: '빠르고 공격적, 대신 몸이 약함',
    basic: { name: '샤프 연타', cd: 190, dmg: 6, speed: 700, r: 3, count: 1, spread: 0 },
    q: { name: '밤샘 모드', type: 'rapid', cd: 9000, dur: 3500, rate: 1.7 },
    e: { name: '마감 임박', type: 'laser', cd: 8000, dmg: 55, width: 10 },
    ult: { name: '올나이트', desc: '2.5초 동안 마우스 방향으로 굵은 레이저, 닿는 탄 삭제', type: 'beam', max: 200, dur: 2500, dps: 110, width: 18 },
  },
  {
    id: 'notes',
    name: '필기왕',
    icon: '📝',
    color: '#ba68c8',
    hp: 10,
    move: 1.0,
    desc: '탄을 지우고 스킬을 자주 쓰는 운영형',
    basic: { name: '포스트잇 3연발', cd: 340, dmg: 5, speed: 620, r: 4, count: 3, spread: 0.07 },
    q: { name: '노트 방벽', type: 'barrier', cd: 6000, radius: 110 },
    e: { name: '필기 폭주', type: 'spread', cd: 7000, count: 7, spread: 0.1, dmg: 9, speed: 650, r: 5 },
    ult: { name: '요약 정리', desc: '화면의 탄을 전부 지우고 유도탄으로 바꿔 보스에게 돌려줌', type: 'convert', max: 200, dmgPer: 4, maxShots: 70 },
  },
  {
    id: 'honor',
    name: '개근왕',
    icon: '📚',
    color: '#81c784',
    hp: 11,
    move: 0.88,
    desc: '느리지만 튼튼하고 한 방이 셈',
    basic: { name: '두꺼운 교과서', cd: 420, dmg: 18, speed: 480, r: 7, count: 1, spread: 0 },
    q: { name: '방어 태세', type: 'guard', cd: 8000, dur: 1200 },
    e: { name: '백과사전', type: 'big', cd: 7000, dmg: 75, speed: 360, r: 18 },
    ult: { name: '개근상', desc: '파티 전원 2.5초 무적 + 5초 동안 내 데미지 1.5배', type: 'fortress', max: 200, invDur: 2500, buffDur: 5000, dmgMul: 1.5 },
  },
  {
    id: 'leader',
    name: '스터디장',
    icon: '⭐',
    color: '#f06292',
    hp: 8,
    move: 1.0,
    desc: '파티를 살리는 서포터',
    basic: { name: '힌트 쪽지', cd: 230, dmg: 10, speed: 600, r: 4, count: 1, spread: 0 },
    q: { name: '오답 노트', type: 'heal', cd: 12000, amount: 1 },
    e: { name: '스터디 그룹', type: 'shield', cd: 14000, dur: 1200 },
    ult: { name: '스터디 완주', desc: '파티 체력 +3, 부활 대기 동료 즉시 부활, 전원 1초 무적', type: 'rally', max: 220, heal: 3, invDur: 1000 },
  },
];
