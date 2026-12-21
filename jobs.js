// 직업(공부 테마) 5종. 밸런스 숫자는 여기만 바꾸면 된다.
// 스킬 type
//   spread  : 부채꼴로 여러 발 (count, spread, dmg, speed, r)
//   breaker : 보스 탄을 지우며 날아가는 큰 탄 (dmg, speed, r)
//   big     : 큰 탄 (dmg, speed, r)
//   rapid   : dur(ms) 동안 기본 공격 연사 rate배
//   laser   : 즉시 관통 레이저 (dmg, width)
//   barrier : 내 주변 radius 안의 보스 탄 삭제
//   guard   : 나만 dur(ms) 무적
//   heal    : 살아있는 파티원 체력 +amount
//   shield  : 살아있는 파티원 전원 dur(ms) 무적
// ult(R 시간정지 성공 시 추가 효과) type
//   none / freezeDmg(정지 중 내 데미지 mul배) / resetCd(내 스킬·대시 쿨 초기화)
//   afterInv(정지가 끝나면 파티 dur ms 무적) / partyHeal(파티 +amount 회복, 부활 대기 동료 즉시 부활)
module.exports = [
  {
    id: 'model',
    name: '모범생',
    color: '#4fc3f7',
    hp: 10,
    move: 1.0,
    desc: '기본기에 충실한 만능형',
    basic: { name: '연필', cd: 250, dmg: 10, speed: 600, r: 4, count: 1, spread: 0 },
    q: { name: '산탄', type: 'spread', cd: 4000, count: 5, spread: 0.18, dmg: 8, speed: 650, r: 5 },
    e: { name: '형광펜', type: 'breaker', cd: 7000, dmg: 60, speed: 420, r: 14 },
    ult: { name: '추가 효과 없음', type: 'none' },
  },
  {
    id: 'cram',
    name: '벼락치기',
    color: '#ffb74d',
    hp: 8,
    move: 1.08,
    desc: '빠르고 공격적, 대신 몸이 약함',
    basic: { name: '샤프 연타', cd: 190, dmg: 6, speed: 700, r: 3, count: 1, spread: 0 },
    q: { name: '밤샘 모드', type: 'rapid', cd: 9000, dur: 3500, rate: 1.7 },
    e: { name: '마감 임박', type: 'laser', cd: 8000, dmg: 55, width: 10 },
    ult: { name: '정지 중 내 데미지 1.6배', type: 'freezeDmg', mul: 1.6 },
  },
  {
    id: 'notes',
    name: '필기왕',
    color: '#ba68c8',
    hp: 10,
    move: 1.0,
    desc: '탄을 지우고 스킬을 자주 쓰는 운영형',
    basic: { name: '포스트잇 3연발', cd: 340, dmg: 5, speed: 620, r: 4, count: 3, spread: 0.07 },
    q: { name: '노트 방벽', type: 'barrier', cd: 6000, radius: 110 },
    e: { name: '필기 폭주', type: 'spread', cd: 7000, count: 7, spread: 0.1, dmg: 9, speed: 650, r: 5 },
    ult: { name: '스킬·대시 쿨 초기화', type: 'resetCd' },
  },
  {
    id: 'honor',
    name: '개근왕',
    color: '#81c784',
    hp: 11,
    move: 0.88,
    desc: '느리지만 튼튼하고 한 방이 셈',
    basic: { name: '두꺼운 교과서', cd: 420, dmg: 18, speed: 480, r: 7, count: 1, spread: 0 },
    q: { name: '방어 태세', type: 'guard', cd: 8000, dur: 1200 },
    e: { name: '백과사전', type: 'big', cd: 7000, dmg: 75, speed: 360, r: 18 },
    ult: { name: '정지 후 파티 0.8초 무적', type: 'afterInv', dur: 800 },
  },
  {
    id: 'leader',
    name: '스터디장',
    color: '#f06292',
    hp: 8,
    move: 1.0,
    desc: '파티를 살리는 서포터',
    basic: { name: '힌트 쪽지', cd: 230, dmg: 10, speed: 600, r: 4, count: 1, spread: 0 },
    q: { name: '오답 노트', type: 'heal', cd: 12000, amount: 1 },
    e: { name: '스터디 그룹', type: 'shield', cd: 14000, dur: 1200 },
    ult: { name: '파티 +1 회복, 동료 즉시 부활', type: 'partyHeal', amount: 1 },
  },
];
