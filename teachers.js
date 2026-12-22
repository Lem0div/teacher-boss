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
//   shockwave(보스에서 퍼지는 충격파 고리 — 빈틈(gaps 개)으로 빠지거나 대시 무적으로 통과)
//   charge(플레이어 쪽으로 돌진) jump(플레이어 위치로 점프해서 착지)
//   sweep(보스에서 뻗은 레이저 arms 줄이 rot 속도로 dur초 동안 빙글 돌며 쓸기)
//   pool(warn초 뒤 생겨서 life초 동안 남는 웅덩이, 밟으면 아픔)
//   summon(부하 count마리 소환. kind: chase=쫓아옴(부딪히면 터짐) / bounce=벽에 튕겨 다님. 때려서 없앨 수 있음)
//   slam 에 obj 를 넣으면 하늘에서 그 물건이 떨어지는 모양으로 보임 (book / ball / globe). summon 의 look: note / num / abc / flask / compass / ball
// 전용 패턴 (선생님마다 하나씩, 화면 전체가 터지고 안전한 칸만 산다)
//   tiles(style: korean 맞춤법 원고지 / math 사분면 / science 산·염기 바둑판 / english 객관식, steps 번 연속, safe 정답 칸 수(국어),
//         warn 첫 경고, next 다음 경고)   wave(사회: 화면을 가로지르는 파도 count번, gap 높이의 섬만 안전, shift 섬이 움직이는 거리)
// 머리 쓰는 패턴 (벽 = 책장. 보스 탄과 시선을 막는다)
//   hide(steps 번 노려봄. 벽 그림자에 숨어야 안전, 쓴 벽은 부서짐)   mugung(무궁화 꽃이: 돌아본 stop 초 동안 움직이면 걸림)
//   charge 에 walls 를 넣으면 벽이 생기고 track 초 동안 조준이 따라다님 → 벽 쪽으로 유인하면 박치기하고 기절
//   side(옆에서 줄지어 날아오는 탄 n개)
// 탄 모양 shape: 0 구슬, 1 쌀알(길쭉), 2 별, 3 큰 구슬, 4 마름모, 5 지구본
// 탄 색 color: 0 빨강, 1 노랑, 2 하늘, 3 보라, 4 초록, 5 주황, 6 하양, 7 분홍
// dmg: 1발 피해 (기본 1)
module.exports = [
  // 국어: 글자와 빨간 펜. 위에서 글자가 쏟아지고, 원고지에서 맞춤법이 맞는 칸을 찾는다
  {
    id: 'korean',
    name: '국어 선생님',
    subject: '국어',
    color: '#ff6b8a',
    hp: 230,
    speed: 0.95,
    desc: '전용 패턴 [맞춤법 원고지]: 화면이 원고지로 변해요. 맞춤법이 맞는 칸만 안전!',
    phases: [
      {
        name: '받아쓰기 시작',
        actions: [
          { type: 'tiles', name: '맞춤법 원고지', style: 'korean', safe: 3, warn: 3.0, dmg: 2, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 1, warn: 2.8, next: 2.4, dmg: 2, cd: 1 },
          { type: 'rain', n: 10, speed: 175, r: 6, shape: 1, color: 0, cd: 1.7 },
          { type: 'slam', name: '국어사전 쿵!', obj: 'book', r: 58, warn: 1.4, dmg: 1, extra: 1, cd: 2.4 },
        ],
      },
      {
        name: '빨간 펜 채점',
        actions: [
          { type: 'tiles', name: '맞춤법 원고지', style: 'korean', safe: 2, warn: 3.0, dmg: 2, cd: 1 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 2, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'rain', n: 14, speed: 185, r: 6, shape: 1, color: 0, cd: 1.7 },
          { type: 'slam', name: '국어사전 쿵!', obj: 'book', r: 60, warn: 1.3, dmg: 1, extra: 2, cd: 2.4 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 2, hp: 30, speed: 80, life: 8, r: 12, dmg: 1, cd: 2.6 },
        ],
      },
      {
        name: '맞춤법 대폭발',
        actions: [
          { type: 'tiles', name: '정답은 한 칸뿐', style: 'korean', safe: 1, steps: 2, warn: 3.2, next: 3.0, dmg: 1, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 2, warn: 2.6, next: 2.4, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 2, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'rain', n: 18, speed: 195, r: 6, shape: 1, color: 0, cd: 1.8 },
          { type: 'slam', name: '국어사전 비', obj: 'book', r: 56, warn: 1.3, dmg: 1, extra: 3, cd: 2.6 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 3, hp: 35, speed: 90, life: 8, r: 12, dmg: 1, cd: 2.6 },
        ],
      },
    ],
  },
  // 수학: 직선과 도형. 자로 그은 레이저, 동그라미, 모눈종이. 좌표평면에서 조건에 맞는 사분면을 찾는다
  {
    id: 'math',
    name: '수학 선생님',
    subject: '수학',
    color: '#4c9bff',
    hp: 250,
    speed: 0.8,
    desc: '전용 패턴 [사분면]: 화면이 좌표평면으로 변해요. x, y 조건에 맞는 사분면으로!',
    phases: [
      {
        name: '일차방정식',
        actions: [
          { type: 'tiles', name: '사분면', style: 'math', steps: 1, warn: 2.8, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'line', name: '자로 쭉!', mode: 'aim', count: 1, warn: 1.2, width: 24, dmg: 1, active: 0.35, cd: 2.0 },
          { type: 'summon', name: '숫자 친구들', kind: 'bounce', look: 'num', count: 2, hp: 30, speed: 120, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: '좌표평면',
        actions: [
          { type: 'tiles', name: '사분면', style: 'math', steps: 2, warn: 2.8, next: 2.4, dmg: 2, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 2, warn: 2.8, next: 2.5, dmg: 2, cd: 1 },
          { type: 'cross', name: '더하기 빼기', arms: 4, dur: 2.0, interval: 0.14, speed: 170, rotSpeed: 1.1, r: 5, shape: 4, color: 2, cd: 2.8 },
          { type: 'line', name: '자로 쭉!', mode: 'aim', count: 2, warn: 1.1, width: 24, dmg: 1, active: 0.35, cd: 2.2 },
          { type: 'shockwave', name: '동그라미 그리기', speed: 170, thick: 18, dmg: 1, gaps: 3, warn: 1.0, count: 1, gap: 0.8, cd: 2.6 },
        ],
      },
      {
        name: '도형의 습격',
        actions: [
          { type: 'tiles', name: '연속 사분면', style: 'math', steps: 3, warn: 2.8, next: 2.4, dmg: 1, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 3, warn: 2.6, next: 2.3, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 3, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 2, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'sweep', name: '각도기', arms: 2, rot: 0.8, dur: 2.4, warn: 1.2, width: 18, dmg: 1, cd: 3.2 },
          { type: 'line', name: '격자 무늬', mode: 'grid', count: 4, warn: 1.2, width: 22, dmg: 1, active: 0.35, cd: 2.6 },
          { type: 'shockwave', name: '동그라미 그리기', speed: 180, thick: 18, dmg: 1, gaps: 3, warn: 0.9, count: 2, gap: 0.9, cd: 2.8 },
        ],
      },
    ],
  },
  // 사회: 탐험가. 옆에서 지구본이 굴러오고, 직접 돌진하고, 큰 파도에서 섬을 찾는다
  {
    id: 'social',
    name: '사회 선생님',
    subject: '사회',
    color: '#f59f2a',
    hp: 240,
    speed: 1.15,
    desc: '전용 패턴 [거대한 파도]: 파도가 화면을 휩쓸어요. 섬이 있는 줄에 서 있으면 안전!',
    phases: [
      {
        name: '세계 여행',
        actions: [
          { type: 'wave', name: '거대한 파도', count: 1, warn: 2.2, speed: 260, w: 60, gap: 130, shift: 180, dmg: 2, cd: 1 },
          { type: 'charge', name: '세계 일주 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'side', name: '지구본 데굴데굴', n: 4, speed: 150, r: 17, shape: 5, color: 2, cd: 2.4 },
          { type: 'side', n: 7, speed: 180, r: 6, shape: 1, color: 5, cd: 1.8 },
        ],
      },
      {
        name: '역사 탐험',
        actions: [
          { type: 'wave', name: '밀물과 썰물', count: 2, warn: 2.2, speed: 270, w: 60, gap: 120, shift: 190, dmg: 2, cd: 1 },
          { type: 'charge', name: '왕복 탐험', walls: 3, track: 1.3, count: 3, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 1, warn: 2.8, next: 2.4, dmg: 2, cd: 1 },
          { type: 'side', name: '지구본 데굴데굴', n: 5, speed: 165, r: 17, shape: 5, color: 2, cd: 2.4 },
          { type: 'side', n: 9, speed: 190, r: 6, shape: 1, color: 5, cd: 1.8 },
        ],
      },
      {
        name: '대항해 시대',
        actions: [
          { type: 'wave', name: '태풍 주의보', count: 3, warn: 2.2, speed: 290, w: 64, gap: 115, shift: 200, dmg: 2, cd: 1 },
          { type: 'charge', name: '대항해 돌진', walls: 3, track: 1.3, count: 3, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 2, warn: 2.6, next: 2.4, dmg: 2, cd: 1 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 2, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'side', name: '지구본 데굴데굴', n: 6, speed: 180, r: 17, shape: 5, color: 2, cd: 2.4 },
          { type: 'side', n: 11, speed: 200, r: 6, shape: 1, color: 5, cd: 1.8 },
          { type: 'summon', name: '빙글빙글 나침반', kind: 'bounce', look: 'compass', count: 2, hp: 35, speed: 150, life: 7, r: 12, dmg: 1, cd: 2.4 },
        ],
      },
    ],
  },
  // 과학: 실험. 꽃처럼 터지는 탄, 점프, 웅덩이, 자석. 바둑판이 번갈아 터진다
  {
    id: 'science',
    name: '과학 선생님',
    subject: '과학',
    color: '#3dbf6e',
    hp: 240,
    speed: 1.0,
    desc: '전용 패턴 [산·염기 반응]: 바둑판이 번갈아 펑! 터지면 옆 칸으로 바로 옮겨요.',
    phases: [
      {
        name: '즐거운 실험',
        actions: [
          { type: 'tiles', name: '산·염기 반응', style: 'science', steps: 2, warn: 2.2, next: 1.7, dmg: 1, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 1, warn: 2.8, next: 2.4, dmg: 2, cd: 1 },
          { type: 'homing', name: '자석 구슬', count: 2, speed: 100, turn: 1.6, life: 2.2, r: 8, shape: 3, color: 3, cd: 2.2 },
          { type: 'jump', name: '중력 실험', count: 1, r: 85, warn: 1.4, dmg: 2, n: 10, speed: 170, cd: 2.8 },
        ],
      },
      {
        name: '화학 반응',
        actions: [
          { type: 'tiles', name: '산·염기 반응', style: 'science', steps: 3, warn: 2.0, next: 1.5, dmg: 1, cd: 1 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 2, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'pool', name: '부글부글 용액', count: 2, r: 50, warn: 1.2, life: 4, dmg: 1, cd: 2.4 },
          { type: 'jump', name: '중력 실험', count: 1, r: 85, warn: 1.3, dmg: 2, n: 12, speed: 175, cd: 2.8 },
          { type: 'homing', name: '자석 구슬', count: 3, speed: 100, turn: 1.6, life: 2.4, r: 8, shape: 3, color: 3, cd: 2.2 },
        ],
      },
      {
        name: '대폭발 실험',
        actions: [
          { type: 'tiles', name: '연쇄 반응', style: 'science', steps: 5, warn: 1.9, next: 1.3, dmg: 1, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 3, warn: 2.6, next: 2.3, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 3, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'jump', name: '연속 점프', count: 2, r: 85, warn: 1.2, dmg: 2, n: 12, speed: 180, cd: 3.0 },
          { type: 'pool', name: '부글부글 용액', count: 3, r: 50, warn: 1.1, life: 4, dmg: 1, cd: 2.4 },
          { type: 'summon', name: '플라스크 친구', kind: 'chase', look: 'flask', count: 2, hp: 35, speed: 90, life: 8, r: 12, dmg: 1, cd: 2.6 },
        ],
      },
    ],
  },
  // 영어: 별이 빙글빙글 도는 리듬. 객관식 네 줄 중 정답 줄을 찾는다
  {
    id: 'english',
    name: '영어 선생님',
    subject: '영어',
    color: '#9b6bff',
    hp: 230,
    speed: 1.05,
    desc: '전용 패턴 [객관식 시험]: 화면이 A B C D로 나뉘어요. 정답 단어가 있는 줄로!',
    phases: [
      {
        name: 'Hello!',
        actions: [
          { type: 'tiles', name: '객관식 시험', style: 'english', steps: 1, warn: 3.4, dmg: 2, cd: 1 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 2, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'fan', n: 7, speed: 190, spread: 0.3, r: 6, shape: 2, color: 7, cd: 1.7 },
          { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 2, hp: 30, speed: 120, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: 'Word Test',
        actions: [
          { type: 'tiles', name: '객관식 시험', style: 'english', steps: 2, warn: 3.4, next: 3.2, dmg: 2, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 2, warn: 2.8, next: 2.5, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'spiral', count: 28, arms: 2, speed: 150, r: 5, shape: 2, color: 3, interval: 0.09, step: 0.36, cd: 3.0 },
          { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 3, hp: 30, speed: 125, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: 'Speaking Time',
        actions: [
          { type: 'tiles', name: '깜짝 단어 시험', style: 'english', steps: 3, warn: 3.4, next: 3.0, dmg: 2, cd: 1 },
          { type: 'mugung', name: '무궁화 꽃이 피었습니다', steps: 3, stop: 1.1, n: 12, speed: 125, dmg: 2, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 2, warn: 2.6, next: 2.3, dmg: 2, cd: 1 },
          { type: 'charge', name: '책장 돌진', walls: 3, track: 1.3, count: 3, warn: 0.7, speed: 760, dmg: 2, cd: 1.4 },
          { type: 'spiral', name: 'ABC 회오리', count: 34, arms: 3, speed: 155, r: 5, shape: 2, color: 3, interval: 0.1, step: 0.33, cd: 3.0 },
          { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 4, hp: 35, speed: 135, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
    ],
  },
];
