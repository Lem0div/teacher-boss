// 선생님(보스) 데이터. 특징을 알려주면 여기만 수정하면 됨.
// phases[0] = 1페이즈, phases[1] = 2페이즈, phases[2] = 3페이즈(기말고사 난이도에서만)
// 각 페이즈의 actions 중에서 보스가 섞어서 골라 쓴다. cd 는 다음 행동까지 기다리는 시간(초).
//
// 탄막 type
//   ring(원형) aim(조준) fan(아래 부채꼴) rain(위에서 비) flower(빠르고 느린 탄이 섞인 원형)
//   spiral(회오리, arms 갈래) burst(여러 겹 원형이 돌면서) cross(회전하는 n갈래 줄기)
//   homing(따라오는 탄) wall(위에서 내려오는 벽, 빈틈으로 피해야 함)
// 광역기 type (바닥에 빨간 경고가 먼저 뜨고 warn 초 뒤 터짐)
//   slam(플레이어 위치 + extra 개 원형 폭발) line(직선 레이저, mode: aim/grid)
//   shockwave(보스에서 퍼지는 충격파 고리 — 빈틈(gaps 개)으로 빠지거나 대시 무적으로 통과) quiz(안전지대 밖 전부 폭발)
//   charge(플레이어 쪽으로 돌진) jump(플레이어 위치로 점프해서 착지)
//   sweep(보스에서 뻗은 레이저 arms 줄이 rot 속도로 dur초 동안 빙글 돌며 쓸기)
//   pool(warn초 뒤 생겨서 life초 동안 남는 웅덩이, 밟으면 아픔)
//   summon(부하 count마리 소환. kind: chase=쫓아옴(부딪히면 터짐) / bounce=벽에 튕겨 다님. 때려서 없앨 수 있음)
//   slam 에 obj 를 넣으면 하늘에서 그 물건이 떨어지는 모양으로 보임 (book / ball / globe). summon 의 look: note / num / abc / flask / compass / ball
// 탄 모양 shape: 0 구슬, 1 쌀알(길쭉), 2 별, 3 큰 구슬, 4 마름모
// 탄 색 color: 0 빨강, 1 노랑, 2 하늘, 3 보라, 4 초록, 5 주황, 6 하양, 7 분홍
// dmg: 1발 피해 (기본 1)
module.exports = [
  {
    id: 'korean',
    name: '국어 선생님',
    subject: '국어',
    color: '#ff6b8a',
    hp: 230,
    speed: 0.95,
    desc: '받아쓰기 틀리면 빨간 펜이 날아와요! 깜짝 퀴즈는 초록 정답 칸으로.',
    phases: [
      {
        name: '받아쓰기 시작',
        actions: [
          { type: 'ring', n: 12, speed: 135, r: 6, shape: 0, color: 0, cd: 1.8 },
          { type: 'aim', count: 3, speed: 220, spread: 0.18, r: 6, shape: 1, color: 1, cd: 1.6 },
          { type: 'slam', name: '국어사전 쿵!', obj: 'book', r: 58, warn: 1.4, dmg: 1, extra: 1, cd: 2.4 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 2, hp: 30, speed: 80, life: 8, r: 12, dmg: 1, cd: 2.6 },
        ],
      },
      {
        name: '빨간 펜 채점',
        actions: [
          { type: 'flower', n: 16, speeds: [115, 165], r: 6, shape: 2, color: 3, cd: 1.9 },
          { type: 'spiral', count: 28, arms: 2, speed: 150, r: 5, shape: 0, color: 7, interval: 0.09, step: 0.36, cd: 3.0 },
          { type: 'slam', name: '국어사전 쿵!', obj: 'book', r: 60, warn: 1.3, dmg: 2, extra: 2, cd: 2.4 },
          { type: 'pool', name: '빨간 펜 잉크', count: 2, r: 48, warn: 1.2, life: 4, dmg: 1, cd: 2.4 },
          { type: 'quiz', name: '깜짝 퀴즈', safe: 3, r: 95, warn: 3.0, dmg: 2, cd: 3.0 },
        ],
      },
      {
        name: '맞춤법 대폭발',
        actions: [
          { type: 'burst', rings: 2, n: 14, interval: 0.3, rot: 0.2, speed: 150, r: 6, shape: 0, color: 0, cd: 2.4 },
          { type: 'quiz', name: '정답은 두 개', safe: 2, r: 95, warn: 2.8, dmg: 2, cd: 3.0 },
          { type: 'slam', name: '국어사전 비', obj: 'book', r: 56, warn: 1.3, dmg: 1, extra: 3, cd: 2.6 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 3, hp: 35, speed: 95, life: 8, r: 12, dmg: 1, cd: 2.6 },
          { type: 'homing', name: '잔소리 따라쟁이', count: 3, speed: 105, turn: 1.6, life: 2.4, r: 8, shape: 3, color: 0, cd: 2.2 },
        ],
      },
    ],
  },
  {
    id: 'math',
    name: '수학 선생님',
    subject: '수학',
    color: '#4c9bff',
    hp: 250,
    speed: 0.8,
    desc: '자로 쭉 그은 직선 레이저와 동그라미 충격파. 빈틈을 찾아서 쏙!',
    phases: [
      {
        name: '일차방정식',
        actions: [
          { type: 'fan', n: 7, speed: 190, spread: 0.32, r: 6, shape: 0, color: 2, cd: 1.8 },
          { type: 'line', name: '자로 쭉!', mode: 'aim', count: 1, warn: 1.2, width: 24, dmg: 1, active: 0.35, cd: 2.2 },
          { type: 'summon', name: '숫자 친구들', kind: 'bounce', look: 'num', count: 2, hp: 30, speed: 120, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: '좌표평면',
        actions: [
          { type: 'cross', name: '사분면', arms: 4, dur: 2.0, interval: 0.14, speed: 170, rotSpeed: 1.1, r: 5, shape: 4, color: 2, cd: 2.8 },
          { type: 'line', name: '자로 쭉!', mode: 'aim', count: 2, warn: 1.1, width: 24, dmg: 1, active: 0.35, cd: 2.2 },
          { type: 'shockwave', name: '동그라미 그리기', speed: 170, thick: 18, dmg: 1, gaps: 3, warn: 1.0, count: 1, gap: 0.8, cd: 2.6 },
          { type: 'wall', name: '모눈종이', rows: 1, gap: 4, speed: 130, r: 6, shape: 4, color: 6, cd: 2.6 },
        ],
      },
      {
        name: '도형의 습격',
        actions: [
          { type: 'sweep', name: '각도기', arms: 2, rot: 0.8, dur: 2.4, warn: 1.2, width: 18, dmg: 1, cd: 3.2 },
          { type: 'line', name: '격자 무늬', mode: 'grid', count: 4, warn: 1.2, width: 22, dmg: 1, active: 0.35, cd: 2.6 },
          { type: 'shockwave', name: '동그라미 그리기', speed: 180, thick: 18, dmg: 1, gaps: 3, warn: 0.9, count: 2, gap: 0.9, cd: 2.8 },
          { type: 'summon', name: '숫자 친구들', kind: 'bounce', look: 'num', count: 3, hp: 35, speed: 135, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
    ],
  },
  {
    id: 'social',
    name: '사회 선생님',
    subject: '사회',
    color: '#f59f2a',
    hp: 240,
    speed: 1.15,
    desc: '지도를 들고 교실을 누비는 탐험가. 돌진하기 전에 화살표를 잘 봐요!',
    phases: [
      {
        name: '세계 여행',
        actions: [
          { type: 'aim', count: 3, speed: 210, spread: 0.2, r: 6, shape: 0, color: 5, cd: 1.6 },
          { type: 'rain', n: 9, speed: 190, r: 6, shape: 1, color: 4, cd: 1.6 },
          { type: 'charge', name: '세계 일주 돌진', count: 1, warn: 1.1, speed: 650, dmg: 1, cd: 2.6 },
        ],
      },
      {
        name: '역사 탐험',
        actions: [
          { type: 'ring', n: 14, speed: 140, r: 6, shape: 0, color: 5, cd: 1.8 },
          { type: 'charge', name: '왕복 탐험', count: 2, warn: 1.0, speed: 680, dmg: 1, cd: 2.8 },
          { type: 'slam', name: '지구본 쿵!', obj: 'globe', r: 52, warn: 1.3, dmg: 1, extra: 2, cd: 2.4 },
          { type: 'pool', name: '바다 웅덩이', count: 2, r: 50, warn: 1.2, life: 4, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: '대항해 시대',
        actions: [
          { type: 'charge', name: '왕복 탐험', count: 3, warn: 0.95, speed: 700, dmg: 1, cd: 3.0 },
          { type: 'spiral', count: 30, arms: 3, speed: 150, r: 5, shape: 0, color: 5, interval: 0.1, step: 0.33, cd: 3.0 },
          { type: 'slam', name: '지구본 쿵!', obj: 'globe', r: 52, warn: 1.2, dmg: 2, extra: 3, cd: 2.4 },
          { type: 'summon', name: '빙글빙글 나침반', kind: 'bounce', look: 'compass', count: 2, hp: 35, speed: 150, life: 7, r: 12, dmg: 1, cd: 2.4 },
        ],
      },
    ],
  },
  {
    id: 'science',
    name: '과학 선생님',
    subject: '과학',
    color: '#3dbf6e',
    hp: 240,
    speed: 1.0,
    desc: '실험이 너무 좋은 선생님. 펑! 튀는 실험과 점프 착지를 조심해요.',
    phases: [
      {
        name: '즐거운 실험',
        actions: [
          { type: 'flower', n: 12, speeds: [110, 160], r: 6, shape: 0, color: 4, cd: 1.8 },
          { type: 'aim', count: 3, speed: 220, spread: 0.18, r: 6, shape: 1, color: 2, cd: 1.6 },
          { type: 'jump', name: '중력 실험', count: 1, r: 85, warn: 1.4, dmg: 2, n: 10, speed: 170, cd: 2.8 },
        ],
      },
      {
        name: '화학 반응',
        actions: [
          { type: 'burst', rings: 2, n: 12, interval: 0.3, rot: 0.2, speed: 145, r: 6, shape: 0, color: 4, cd: 2.4 },
          { type: 'pool', name: '부글부글 용액', count: 2, r: 50, warn: 1.2, life: 4, dmg: 1, cd: 2.4 },
          { type: 'jump', name: '중력 실험', count: 1, r: 85, warn: 1.3, dmg: 2, n: 12, speed: 175, cd: 2.8 },
          { type: 'homing', name: '자석 구슬', count: 3, speed: 100, turn: 1.6, life: 2.4, r: 8, shape: 3, color: 3, cd: 2.2 },
        ],
      },
      {
        name: '대폭발 실험',
        actions: [
          { type: 'jump', name: '연속 점프', count: 2, r: 85, warn: 1.2, dmg: 2, n: 12, speed: 180, cd: 3.0 },
          { type: 'shockwave', name: '폭발 파동', speed: 175, thick: 18, dmg: 1, gaps: 3, warn: 1.0, count: 1, gap: 0.8, cd: 2.6 },
          { type: 'pool', name: '부글부글 용액', count: 3, r: 50, warn: 1.1, life: 4, dmg: 1, cd: 2.4 },
          { type: 'summon', name: '플라스크 친구', kind: 'chase', look: 'flask', count: 2, hp: 35, speed: 90, life: 8, r: 12, dmg: 1, cd: 2.6 },
        ],
      },
    ],
  },
  {
    id: 'english',
    name: '영어 선생님',
    subject: '영어',
    color: '#9b6bff',
    hp: 230,
    speed: 1.05,
    desc: 'Hello! 알파벳 탄이 빙글빙글. 단어 시험은 정답 칸으로 피해요.',
    phases: [
      {
        name: 'Hello!',
        actions: [
          { type: 'ring', n: 12, speed: 135, r: 6, shape: 2, color: 3, cd: 1.8 },
          { type: 'fan', n: 7, speed: 190, spread: 0.3, r: 6, shape: 1, color: 7, cd: 1.7 },
          { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 2, hp: 30, speed: 120, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: 'Word Test',
        actions: [
          { type: 'spiral', count: 28, arms: 2, speed: 150, r: 5, shape: 2, color: 3, interval: 0.09, step: 0.36, cd: 3.0 },
          { type: 'quiz', name: '단어 시험', safe: 3, r: 95, warn: 3.0, dmg: 2, cd: 3.0 },
          { type: 'line', name: '밑줄 쫙!', mode: 'aim', count: 2, warn: 1.2, width: 22, dmg: 1, active: 0.35, cd: 2.2 },
        ],
      },
      {
        name: 'Speaking Time',
        actions: [
          { type: 'sweep', name: '빙글빙글 발음', arms: 2, rot: 0.8, dur: 2.4, warn: 1.2, width: 18, dmg: 1, cd: 3.2 },
          { type: 'quiz', name: '단어 시험', safe: 2, r: 95, warn: 2.8, dmg: 2, cd: 3.0 },
          { type: 'cross', name: 'ABC 회오리', arms: 3, dur: 2.0, interval: 0.15, speed: 165, rotSpeed: 1.2, r: 5, shape: 2, color: 7, cd: 2.8 },
        ],
      },
    ],
  },
];
