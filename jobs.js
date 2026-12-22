// 직업 5종. 밸런스 숫자는 여기만 바꾸면 된다.
// role: 화면에 보여주는 역할, level: 조작 난이도(1~3)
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
//   timeStop : 퍼지는 파동이 보스에 닿으면 dur(ms) 동안 보스·탄·광역기가 멈춤
//   beam     : dur(ms) 동안 마우스 방향으로 굵은 레이저 (초당 dps, 닿는 보스 탄 삭제)
//   convert  : 화면의 보스 탄을 전부 지우고, 지운 탄을 보스를 쫓아가는 유도탄으로 바꿈 (dmgPer, maxShots)
//   fortress : 파티 전원 invDur(ms) 무적 + 나는 buffDur(ms) 동안 데미지 dmgMul배
//   rally    : 파티 전원 체력 +heal, 쓰러진/부활 대기 동료 즉시 부활, 전원 invDur(ms) 무적
// 기본 공격 speed: 탄 속도(px/초). hitscan: true 면 총처럼 쏘는 순간 맞음 (speed 안 씀)
module.exports = [
  {
    id: 'model',
    name: '모범생',
    role: '밸런스',
    level: 1,
    color: '#4cc9f0',
    hp: 10,
    move: 1.0,
    desc: '뭐든 무난하게 잘하는 기본형. 처음이라면 이 직업.',
    basic: { name: '연필', cd: 260, dmg: 8, speed: 1800, r: 4, count: 1, spread: 0 },
    q: { name: '산탄', type: 'spread', cd: 5000, count: 5, spread: 0.18, dmg: 6, speed: 1600, r: 5 },
    e: { name: '형광펜', type: 'breaker', cd: 8500, dmg: 45, speed: 1200, r: 14 },
    ult: { name: '시간 정지', desc: '파동이 보스에 닿으면 2.5초 동안 보스·탄·광역기가 멈춤', type: 'timeStop', max: 200, dur: 2500 },
  },
  {
    id: 'cram',
    name: '벼락치기',
    role: '딜러',
    level: 3,
    color: '#ff9f1c',
    hp: 10,
    move: 1.08,
    desc: '빠르고 세지만 공격을 피하는 실력이 중요하다.',
    basic: { name: '샤프 연타', cd: 200, dmg: 6, hitscan: true, speed: 0, r: 3, count: 1, spread: 0 },
    q: { name: '밤샘 모드', type: 'rapid', cd: 10000, dur: 3000, rate: 1.6 },
    e: { name: '마감 임박', type: 'laser', cd: 9000, dmg: 42, width: 10 },
    ult: { name: '올나이트', desc: '2.2초 동안 마우스 방향으로 굵은 레이저, 닿는 탄 삭제', type: 'beam', max: 200, dur: 2200, dps: 85, width: 18 },
  },
  {
    id: 'notes',
    name: '필기왕',
    role: '컨트롤',
    level: 2,
    color: '#b388ff',
    hp: 11,
    move: 1.0,
    desc: '탄을 지우고 판을 정리한다. 위기 때 파티를 구하는 직업.',
    basic: { name: '포스트잇 3연발', cd: 370, dmg: 4, speed: 1500, r: 4, count: 3, spread: 0.07 },
    q: { name: '노트 방벽', type: 'barrier', cd: 6000, radius: 100 },
    e: { name: '필기 폭주', type: 'spread', cd: 8000, count: 7, spread: 0.1, dmg: 8, speed: 1500, r: 5 },
    ult: { name: '요약 정리', desc: '화면의 탄을 전부 지우고 유도탄으로 바꿔 보스에게 돌려줌', type: 'convert', max: 200, dmgPer: 3, maxShots: 60 },
  },
  {
    id: 'honor',
    name: '개근왕',
    role: '탱커',
    level: 2,
    color: '#7cff6b',
    hp: 11,
    move: 0.88,
    desc: '느리지만 튼튼하고 한 방이 묵직하다. 앞장서서 버티는 역할.',
    basic: { name: '두꺼운 교과서', cd: 440, dmg: 14, speed: 1000, r: 7, count: 1, spread: 0 },
    q: { name: '방어 태세', type: 'guard', cd: 9000, dur: 1000 },
    e: { name: '백과사전', type: 'big', cd: 8000, dmg: 55, speed: 850, r: 18 },
    ult: { name: '개근상', desc: '파티 전원 2초 무적 + 4초 동안 내 데미지 1.35배', type: 'fortress', max: 200, invDur: 2000, buffDur: 4000, dmgMul: 1.35 },
  },
  {
    id: 'leader',
    name: '스터디장',
    role: '서포터',
    level: 2,
    color: '#ff6bd6',
    hp: 8,
    move: 1.0,
    desc: '파티를 살리는 서포터. 친구가 많을수록 빛난다.',
    basic: { name: '힌트 쪽지', cd: 250, dmg: 9, speed: 1500, r: 4, count: 1, spread: 0 },
    q: { name: '오답 노트', type: 'heal', cd: 18000, amount: 1 },
    e: { name: '스터디 그룹', type: 'shield', cd: 16000, dur: 1000 },
    ult: { name: '스터디 완주', desc: '파티 체력 +1, 쓰러진 동료 즉시 부활, 전원 1초 무적', type: 'rally', max: 220, heal: 1, invDur: 1000 },
  },
];
