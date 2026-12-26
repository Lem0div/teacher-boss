// 직업 6종. 밸런스 숫자는 여기만 바꾸면 된다.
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
//   haste   : 살아있는 파티원 전원 dur(ms) 동안 이동 속도 move배 + 쓰는 순간 inv(ms) 무적
//   empower : dur(ms) 동안 내 해골의 데미지 mul 배. 해골 less 마리마다 쿨타임 1초 감소(min 까지), always 마리부터는 항상 켜짐 (히든 직업)
//   giant   : 대왕 해골 하나 소환, 0.5초마다 dmg
// 궁극기 type (R, 게이지 max 를 채우면 사용. cd(ms)가 있으면 때려서 채우지 않고 시간으로 참)
//   timeStop : 퍼지는 파동이 보스에 닿으면 dur(ms) 동안 보스·탄·광역기가 멈춤
//   beam     : dur(ms) 동안 마우스 방향으로 굵은 레이저 (초당 dps, 닿는 보스 탄 삭제)
//   convert  : 화면의 보스 탄을 전부 지우고, 지운 탄을 보스를 쫓아가는 유도탄으로 바꿈 (dmgPer, maxShots)
//   fortress : 파티 전원 invDur(ms) 무적 + 나는 buffDur(ms) 동안 데미지 dmgMul배
//   whirl    : dur(ms) 동안 던진 공(스킬 포함)이 돌아와 내 주변 궤도 3개 중 하나를 돎. 궤도는 game.js 의 ORBITS
//              dmg: 돌면서 맞힐 때 데미지 { 0: 기본 공격, 4: Q 여러 발, 2: E 큰 공 }
//   rally    : 파티 전원 체력 +heal, 쓰러진/부활 대기 동료 즉시 부활, 전원 invDur(ms) 무적
//   corpse   : 지금까지 소환한 해골이 모두 달려가 터짐, 한 마리당 dmg (대왕 해골은 bigDmg)
// basic 의 off: true 면 기본 공격이 없음 (해골만 싸움)
// passive: { every(초), fast, dmg } 가만히 있어도 해골이 every 초마다 하나씩 끝없이 나옴. E 가 자동 소환이 되면 fast 초마다 (necro.js)
//   roll    : 주사위. 기본 공격의 stat(dmg 데미지 / rate 연사 속도)에 0.5·1·2·3배나 3승이 계속 곱해져 쌓임 (확률은 game.js 의 ROLL, 계산은 shared/roll.js)
//   sled    : 산타가 우리 편이 되어 보스에게 passes 번 돌진, 한 번에 dmg
// hidden: 이 이름인 사람만 쓸 수 있는 히든 직업 (소문자로 적기. 대소문자는 상관없음)
// 기본 공격 speed: 탄 속도(px/초)
// range: 사거리(px). 있으면 그만큼만 날아가고 사라진다 (없으면 화면 끝까지)
const { BLOCKS } = require('./shared/builder');
module.exports = [
  {
    id: 'model',
    name: '모범생',
    role: '밸런스',
    level: 1,
    color: '#4cc9f0',
    hp: 11,
    move: 1.0,
    desc: '뭐든 무난하게 잘하는 기본형. 처음이라면 이 직업.',
    basic: { name: '연필', cd: 245, dmg: 9, speed: 850, r: 4, count: 1, spread: 0 },
    q: { name: '산탄', type: 'spread', cd: 5000, count: 5, spread: 0.18, dmg: 6, speed: 850, r: 5 },
    e: { name: '형광펜', type: 'breaker', cd: 8500, dmg: 45, speed: 700, r: 14 },
    ult: { name: '시간 정지', desc: '파동이 보스에 닿으면 2.5초 동안 보스·탄·광역기가 멈춤', type: 'timeStop', max: 200, dur: 2500 },
  },
  {
    id: 'cram',
    name: '벼락치기',
    role: '딜러',
    level: 3,
    color: '#ff9f1c',
    hp: 11,
    move: 1.08,
    desc: '빠르고 세지만 공격을 피하는 실력이 중요하다.',
    basic: { name: '샤프 연타', cd: 200, dmg: 7, speed: 950, r: 3, count: 1, spread: 0 },
    q: { name: '밤샘 모드', type: 'rapid', cd: 10000, dur: 3000, rate: 1.6 },
    e: { name: '마감 임박', type: 'laser', cd: 9000, dmg: 42, width: 10 },
    ult: { name: '올나이트', desc: '2.2초 동안 마우스 방향으로 굵은 레이저, 닿는 탄 삭제', type: 'beam', max: 200, dur: 2200, dps: 85, width: 18 },
  },
  {
    id: 'sports',
    name: '체육부장',
    role: '중거리',
    level: 2,
    color: '#ff7a6b',
    hp: 11,
    move: 1.06,
    desc: '피구공은 멀리 못 가지만 아주 세다. 선생님에게 조금 다가가서 싸우는 직업.',
    basic: { name: '피구공', cd: 320, dmg: 12, speed: 760, r: 7, count: 1, spread: 0, range: 400 },
    q: { name: '연속 패스', type: 'spread', cd: 5500, count: 5, spread: 0.2, dmg: 10, speed: 760, r: 7, range: 400 },
    e: { name: '강스파이크', type: 'big', cd: 8000, dmg: 60, speed: 800, r: 16, range: 480 },
    ult: { name: '체육대회', desc: '20초 동안 던진 공과 스킬 공이 돌아와 내 주변 궤도 3개를 돎. 도는 공은 탄을 막아줌', type: 'whirl', max: 260, dur: 20000, dmg: { 0: 8, 4: 9, 2: 20 } },
  },
  {
    id: 'notes',
    name: '필기왕',
    role: '컨트롤',
    level: 2,
    color: '#b388ff',
    hp: 12,
    move: 1.0,
    desc: '탄을 지우고 판을 정리한다. 위기 때 파티를 구하는 직업.',
    basic: { name: '포스트잇 3연발', cd: 310, dmg: 4, speed: 820, r: 4, count: 3, spread: 0.07 },
    q: { name: '노트 방벽', type: 'barrier', cd: 5000, radius: 165 },
    e: { name: '필기 폭주', type: 'spread', cd: 8000, count: 7, spread: 0.1, dmg: 8, speed: 820, r: 5 },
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
    basic: { name: '두꺼운 교과서', cd: 440, dmg: 14, speed: 650, r: 7, count: 1, spread: 0 },
    q: { name: '방어 태세', type: 'guard', cd: 9000, dur: 1000 },
    e: { name: '백과사전', type: 'big', cd: 8000, dmg: 55, speed: 550, r: 18 },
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
    basic: { name: '힌트 쪽지', cd: 250, dmg: 9, speed: 800, r: 4, count: 1, spread: 0 },
    q: { name: '오답 노트', type: 'heal', cd: 18000, amount: 1 },
    e: { name: '쉬는 시간 종', type: 'haste', cd: 13000, dur: 5000, move: 1.35, inv: 800 },
    ult: { name: '스터디 완주', desc: '파티 체력 +1, 쓰러진 동료 즉시 부활, 전원 1초 무적', type: 'rally', max: 220, heal: 1, invDur: 1000 },
  },
  {
    id: 'necro',
    name: '네크로맨서',
    role: '???',
    level: 1,
    color: '#8a63d2',
    hp: 13,
    move: 1.06,
    hidden: 'tester',
    desc: '히든 캐릭터! 가만히 있어도 절대 안 죽는 해골 부하가 끝없이 나와서 대신 싸우고 탄도 막아준다. 많이 모을수록 쿨타임이 줄고, 200마리부터는 대왕 해골도 저절로, 자동 소환은 0.1초마다! 해골 강화는 10초 동안 데미지 10배, 1000마리부터는 항상!',
    passive: { every: 0.35, fast: 0.1, dmg: 0.3 },
    basic: { name: '자동 소환', off: true, cd: 240 },
    q: { name: '해골 강화', type: 'empower', cd: 20000, min: 10000, less: 100, dur: 10000, mul: 10, always: 1000 },
    e: { name: '대왕 해골', type: 'giant', cd: 4000, dmg: 1, less: 50 },
    ult: { name: '전부 폭발', desc: '지금까지 소환한 해골이 전부 달려가 터진다. 많이 모을수록 엄청나게 세다', type: 'corpse', max: 260, dmg: 100, bigDmg: 500 },
  },
  {
    id: 'kk',
    name: 'kk킬러',
    role: '도박',
    level: 3,
    color: '#4a4458',
    hp: 12,
    move: 1.08,
    hidden: 'kk킬러',
    desc: '히든 캐릭터! 룰렛에서 뽑은 배수가 계속 곱해진다. 속도 만랩이면 궁극기가 무제한!',
    basic: { name: 'KK', cd: 333, dmg: 10, speed: 850, r: 7, count: 1, spread: 0 },
    q: { name: 'kk의 발표 룰렛', type: 'roll', stat: 'perk', cd: 1000 },
    e: { name: 'kk의 발표 룰렛', type: 'roll', stat: 'rate', cd: 1000 },
    ult: { name: '산타 돌격', desc: '우리 편 산타가 3번 돌진하며 탄을 지움 (쿨 20초, 속도 만랩이면 무제한)', type: 'sled', max: 100, cd: 20000, dmg: 150, passes: 3 },
  },
  {
    id: 'builder',
    name: '빌더',
    role: '개발자',
    level: 3,
    color: '#ffb020',
    hp: 15,
    move: 1.15,
    hidden: 'developer',
    build: 5, // 모든 데미지 배수 (PVP 는 0.25). 있으면 스킬이 Q E R 이 아니라 블록 8개 (shared/builder.js)
    desc: '히든 캐릭터! 블록 스킬이 Q E R T Z X C V 8개. 순서대로 누르면 조합 스킬 17개가 터진다. 같은 블록 3번이면 그 블록의 큰 기술, 8개를 차례로 다 누르면 작품 완성!',
    basic: { name: '블록 던지기', cd: 170, dmg: 14, speed: 850, r: 6, count: 1, spread: 0 },
    q: BLOCKS[0],
    e: BLOCKS[1],
    // dps·width: 용의 숨결, dmgMul: 무적 별, dmg: 블록 태풍의 도는 블록
    ult: { name: '작품 완성!', desc: 'Q E R T Z X C V 를 차례로', type: 'build', max: 100, dps: 420, width: 30, dmgMul: 3, dmg: { 0: 25, 4: 25, 2: 80 } },
  },
];
