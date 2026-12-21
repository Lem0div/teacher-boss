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
//   slam 에 obj 를 넣으면 하늘에서 그 물건이 떨어지는 모양으로 보임 (book / ball / chalk)
// 탄 모양 shape: 0 구슬, 1 쌀알(길쭉), 2 별, 3 큰 구슬, 4 마름모
// 탄 색 color: 0 빨강, 1 노랑, 2 하늘, 3 보라, 4 초록, 5 주황, 6 하양, 7 분홍
// dmg: 1발 피해 (기본 1)
module.exports = [
  {
    id: 'korean',
    name: '국어 선생님',
    subject: '국어',
    color: '#ff5d73',
    hp: 260,
    speed: 1.0,
    desc: '말이 많아서 탄막이 촘촘하다. 받아쓰기와 깜짝 퀴즈를 조심.',
    phases: [
      {
        name: '잔소리',
        actions: [
          { type: 'ring', n: 20, speed: 150, r: 6, shape: 0, color: 0, cd: 1.5 },
          { type: 'aim', count: 5, speed: 260, spread: 0.14, r: 5, dmg: 2, shape: 1, color: 1, cd: 1.3 },
          { type: 'spiral', count: 46, arms: 2, speed: 165, r: 5, shape: 0, color: 7, interval: 0.06, step: 0.33, cd: 3.0 },
          { type: 'slam', name: '국어사전 투하', obj: 'book', r: 62, warn: 1.25, dmg: 2, extra: 2, cd: 2.2 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 3, hp: 40, speed: 95, life: 9, r: 12, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: '받아쓰기 시간',
        actions: [
          { type: 'flower', n: 28, speeds: [125, 190], r: 6, shape: 2, color: 3, cd: 1.6 },
          { type: 'spiral', count: 54, arms: 3, speed: 170, r: 5, shape: 0, color: 7, interval: 0.07, step: 0.29, cd: 3.0 },
          { type: 'homing', name: '잔소리 추적탄', count: 6, speed: 115, turn: 2.0, life: 2.6, r: 8, shape: 3, color: 0, dmg: 2, cd: 2.0 },
          { type: 'slam', name: '국어사전 투하', obj: 'book', r: 66, warn: 1.15, dmg: 2, extra: 4, cd: 2.2 },
          { type: 'pool', name: '빨간 펜 잉크', count: 3, r: 52, warn: 1.0, life: 5, dmg: 1, cd: 2.2 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 4, hp: 45, speed: 105, life: 9, r: 12, dmg: 1, cd: 2.4 },
          { type: 'quiz', name: '깜짝 퀴즈', safe: 2, r: 88, warn: 2.6, dmg: 3, cd: 3.0 },
          { type: 'aim', count: 7, speed: 280, spread: 0.12, r: 5, dmg: 2, shape: 1, color: 1, cd: 1.3 },
        ],
      },
      {
        name: '폭풍 잔소리',
        actions: [
          { type: 'burst', rings: 4, n: 22, interval: 0.22, rot: 0.14, speed: 165, r: 6, shape: 0, color: 0, cd: 2.2 },
          { type: 'spiral', count: 70, arms: 4, speed: 175, r: 5, shape: 2, color: 7, interval: 0.07, step: 0.27, cd: 3.2 },
          { type: 'quiz', name: '정답은 하나', safe: 1, r: 95, warn: 2.4, dmg: 3, cd: 3.0 },
          { type: 'slam', name: '국어사전 폭격', obj: 'book', r: 58, warn: 1.05, dmg: 2, extra: 7, cd: 2.4 },
          { type: 'pool', name: '빨간 펜 잉크', count: 4, r: 56, warn: 0.9, life: 6, dmg: 1, cd: 2.2 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 5, hp: 50, speed: 115, life: 9, r: 12, dmg: 1, cd: 2.4 },
          { type: 'homing', name: '잔소리 추적탄', count: 8, speed: 125, turn: 2.2, life: 2.8, r: 8, shape: 3, color: 0, dmg: 2, cd: 2.0 },
        ],
      },
    ],
  },
  {
    id: 'math',
    name: '수학 선생님',
    subject: '수학',
    color: '#4c9bff',
    hp: 300,
    speed: 0.85,
    desc: '정확하게 조준하고 직선·원으로 공간을 자른다.',
    phases: [
      {
        name: '기본 개념',
        actions: [
          { type: 'aim', count: 3, speed: 330, spread: 0.1, r: 5, dmg: 2, shape: 1, color: 2, cd: 0.95 },
          { type: 'fan', n: 11, speed: 210, spread: 0.28, r: 6, shape: 0, color: 2, cd: 1.6 },
          { type: 'ring', n: 26, speed: 140, r: 5, shape: 4, color: 6, cd: 2.0 },
          { type: 'line', name: '직선의 방정식', mode: 'aim', count: 2, warn: 0.95, width: 26, dmg: 2, active: 0.35, cd: 2.0 },
          { type: 'summon', name: '숫자 폭탄', kind: 'bounce', look: 'num', count: 3, hp: 35, speed: 150, life: 7, r: 11, dmg: 1, cd: 2.2 },
        ],
      },
      {
        name: '응용 문제',
        actions: [
          { type: 'cross', name: '사분면', arms: 4, dur: 2.4, interval: 0.09, speed: 200, rotSpeed: 1.4, r: 5, shape: 4, color: 2, cd: 2.8 },
          { type: 'line', name: '직선의 방정식', mode: 'aim', count: 3, warn: 0.9, width: 28, dmg: 2, active: 0.35, cd: 2.0 },
          { type: 'shockwave', name: '원의 방정식', speed: 230, thick: 22, dmg: 1, gaps: 2, warn: 0.7, count: 2, gap: 0.55, cd: 2.4 },
          { type: 'wall', name: '좌표 평면', rows: 2, gap: 3, speed: 150, r: 6, shape: 4, color: 6, cd: 2.4 },
          { type: 'sweep', name: '각도기', arms: 2, rot: 1.0, dur: 2.6, warn: 1.0, width: 20, dmg: 2, cd: 3.2 },
          { type: 'summon', name: '숫자 폭탄', kind: 'bounce', look: 'num', count: 4, hp: 40, speed: 165, life: 7, r: 11, dmg: 1, cd: 2.2 },
          { type: 'aim', count: 5, speed: 360, spread: 0.09, r: 5, dmg: 2, shape: 1, color: 2, cd: 1.0 },
        ],
      },
      {
        name: '킬러 문항',
        actions: [
          { type: 'line', name: '그래프 그리기', mode: 'grid', count: 5, warn: 1.1, width: 34, dmg: 2, active: 0.4, cd: 2.4 },
          { type: 'cross', name: '사분면', arms: 6, dur: 2.6, interval: 0.09, speed: 210, rotSpeed: -1.6, r: 5, shape: 4, color: 3, cd: 2.8 },
          { type: 'shockwave', name: '원의 방정식', speed: 250, thick: 22, dmg: 2, gaps: 1, warn: 0.6, count: 3, gap: 0.5, cd: 2.6 },
          { type: 'line', name: '직선의 방정식', mode: 'aim', count: 4, warn: 0.85, width: 28, dmg: 2, active: 0.35, cd: 2.0 },
          { type: 'sweep', name: '각도기', arms: 3, rot: 1.2, dur: 2.8, warn: 0.9, width: 20, dmg: 2, cd: 3.4 },
          { type: 'aim', count: 7, speed: 370, spread: 0.08, r: 5, dmg: 2, shape: 1, color: 2, cd: 1.0 },
        ],
      },
    ],
  },
  {
    id: 'pe',
    name: '체육 선생님',
    subject: '체육',
    color: '#3ddc84',
    hp: 240,
    speed: 1.5,
    desc: '엄청 빠르게 돌아다니며 돌진하고, 점프로 내려찍는다.',
    phases: [
      {
        name: '준비 운동',
        actions: [
          { type: 'rain', n: 16, speed: 250, r: 6, shape: 1, color: 4, cd: 1.0 },
          { type: 'fan', n: 9, speed: 270, spread: 0.24, r: 6, shape: 0, color: 5, cd: 1.3 },
          { type: 'charge', name: '돌진', count: 1, warn: 0.8, speed: 850, dmg: 2, cd: 2.4 },
          { type: 'aim', count: 5, speed: 290, spread: 0.18, r: 6, dmg: 2, shape: 1, color: 5, cd: 1.6 },
          { type: 'slam', name: '농구공 투하', obj: 'ball', r: 50, warn: 1.1, dmg: 2, extra: 3, cd: 2.0 },
        ],
      },
      {
        name: '체력장',
        actions: [
          { type: 'jump', name: '점프 착지', count: 1, r: 95, warn: 1.1, dmg: 3, n: 18, speed: 200, cd: 2.6 },
          { type: 'charge', name: '왕복 달리기', count: 2, warn: 0.7, speed: 900, dmg: 2, cd: 2.4 },
          { type: 'rain', n: 22, speed: 270, r: 6, shape: 1, color: 4, cd: 1.0 },
          { type: 'shockwave', name: '호루라기', speed: 260, thick: 20, dmg: 1, gaps: 2, warn: 0.6, count: 1, gap: 0.5, cd: 2.0 },
          { type: 'fan', n: 11, speed: 280, spread: 0.22, r: 6, shape: 0, color: 5, cd: 1.3 },
          { type: 'summon', name: '피구공', kind: 'bounce', look: 'ball', count: 3, hp: 45, speed: 190, life: 7, r: 13, dmg: 1, cd: 2.2 },
          { type: 'slam', name: '농구공 투하', obj: 'ball', r: 50, warn: 1.0, dmg: 2, extra: 4, cd: 2.0 },
        ],
      },
      {
        name: '지옥 훈련',
        actions: [
          { type: 'jump', name: '연속 점프', count: 3, r: 85, warn: 0.95, dmg: 3, n: 14, speed: 210, cd: 2.6 },
          { type: 'charge', name: '셔틀런', count: 3, warn: 0.6, speed: 950, dmg: 2, cd: 2.4 },
          { type: 'rain', n: 26, speed: 290, r: 6, shape: 1, color: 4, cd: 1.0 },
          { type: 'shockwave', name: '호루라기', speed: 270, thick: 20, dmg: 2, gaps: 1, warn: 0.55, count: 2, gap: 0.45, cd: 2.2 },
          { type: 'aim', count: 7, speed: 310, spread: 0.16, r: 6, dmg: 2, shape: 1, color: 5, cd: 1.5 },
          { type: 'sweep', name: '단체 줄넘기', arms: 2, rot: 1.6, dur: 2.4, warn: 0.9, width: 16, dmg: 2, cd: 3.0 },
          { type: 'summon', name: '피구공', kind: 'bounce', look: 'ball', count: 4, hp: 50, speed: 210, life: 7, r: 13, dmg: 1, cd: 2.2 },
        ],
      },
    ],
  },
];
