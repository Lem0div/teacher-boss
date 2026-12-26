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
//   graph(수학: y = ax. 직선이 rot 라디안/초로 쉬지 않고 돎. turns 1 = 반 바퀴, two 면 수직인 직선 하나 더)   tiles style: map(대륙) / compass(방위)
//   bomb(life 초 안에 못 부수면 전원 dmg 피해. look 은 겉에 쓰는 글자)
//   side(옆에서 줄지어 날아오는 탄 n개)
// 탄 모양 shape: 0 구슬, 1 쌀알(길쭉), 2 별, 3 큰 구슬, 4 마름모, 5 지구본
// 탄 색 color: 0 빨강, 1 노랑, 2 하늘, 3 보라, 4 초록, 5 주황, 6 하양, 7 분홍
// dmg: 1발 피해 (기본 1)
// hidden: true 면 히든 이름(jobs.js 의 hidden)인 사람만 파티를 만들 때 고를 수 있음. 들어오는 건 누구나
// hard: 난이도에 곱하는 값 (dmg 받는 피해, cd 공격 간격, warn 경고 시간, bullet 탄 속도, dens 탄 개수, phases 페이즈 수)
// guard: 1초에 깎을 수 있는 최대 체력 비율 (히든 캐릭터한테도 한 방에 안 죽게)
// dummy: 움직이지도 공격하지도 않는 연습용. levels 의 단계를 난이도 대신 고름. 맵 오른쪽 아래 부수기 버튼을 밟으면 바로 끝
//   hp 난이도·인원과 상관없는 체력 (화면에 뜬 데미지만큼 그대로 깎인다)
// survive: 무적 보스. 페이즈마다 이만큼(초) 버티면 결정적 증거가 떨어지고, 주우면 한 페이즈가 날아간다
// 페이즈의 also: actions 와 따로 동시에 돌아가는 두 번째 공격 줄 (alsoCd 간격 배율, loud 기술 이름도 외침), fast: 첫 번째 줄의 간격 배율
const BULLETS = [
  { type: 'rain', n: 16, speed: 185, r: 10, shape: 1, color: 0, cd: 1.5 },
  { type: 'fan', n: 9, speed: 200, spread: 0.3, r: 10, shape: 2, color: 7, cd: 1.1 },
  { type: 'spiral', count: 26, arms: 2, speed: 160, r: 9, shape: 2, color: 3, interval: 0.14, step: 0.42, cd: 2.4 },
  { type: 'cross', arms: 3, dur: 2.4, interval: 0.2, speed: 170, rotSpeed: 0.9, r: 9, shape: 4, color: 2, cd: 2.4 },
  { type: 'homing', name: '자석 구슬', count: 3, speed: 105, turn: 1.6, life: 2.4, r: 12, shape: 3, color: 3, cd: 1.6 },
  { type: 'side', name: '지구본 데굴데굴', n: 5, speed: 165, r: 26, shape: 5, color: 2, cd: 1.9 },
  { type: 'side', n: 10, speed: 190, r: 10, shape: 1, color: 9, cd: 1.5 },
];
const SKILLS = [
  { type: 'slam', name: '국어사전 쿵!', obj: 'book', r: 58, warn: 1.2, dmg: 1, extra: 4, cd: 1.3 },
  { type: 'tiles', name: '맞춤법 원고지', style: 'korean', safe: 2, warn: 2.8, dmg: 2, cd: 1 },
  { type: 'hide', name: '눈 마주치면 발표!', steps: 1, warn: 2.6, next: 2.3, dmg: 1, cd: 1 },
  { type: 'bomb', name: '밀린 숙제', look: '숙제', hp: 80, life: 10, dmg: 2, cd: 1 },
  { type: 'graph', name: 'y = ax 그래프', turns: 1.4, rot: 0.6, warn: 2, width: 20, dmg: 1, cd: 1 },
  { type: 'line', name: '자로 쭉!', mode: 'aim', count: 3, warn: 1, width: 24, dmg: 1, active: 0.35, cd: 1.3 },
  { type: 'shockwave', name: '동그라미 그리기', speed: 175, thick: 18, dmg: 1, gaps: 3, warn: 0.9, count: 2, gap: 0.9, cd: 1.6 },
  { type: 'tiles', name: '세계지도', style: 'map', steps: 1, warn: 3.2, dmg: 2, cd: 1 },
  { type: 'charge', name: '세계 일주 돌진', walls: 3, track: 1.1, count: 2, warn: 0.65, speed: 740, dmg: 2, cd: 1 },
  { type: 'tiles', name: '산·염기 반응', style: 'science', steps: 3, warn: 1.9, next: 1.4, dmg: 1, cd: 1 },
  { type: 'jump', name: '중력 실험', count: 2, r: 85, warn: 1.15, dmg: 2, n: 0, speed: 170, cd: 1.4 },
  { type: 'pool', name: '부글부글 용액', count: 3, r: 50, warn: 1.1, life: 4, dmg: 1, cd: 1.2 },
  { type: 'mugung', name: 'Red Light, Green Light', steps: 1, stop: 1, n: 0, speed: 125, dmg: 2, cd: 1 },
  { type: 'tiles', name: '객관식 시험', style: 'english', steps: 1, warn: 3.2, dmg: 2, cd: 1 },
  { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 4, hp: 30, speed: 125, life: 7, r: 11, dmg: 1, cd: 1.6 },
  { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 3, hp: 30, speed: 90, life: 8, r: 12, dmg: 1, cd: 1.6 },
];
// 2페이즈에서 큰 기술과 겹쳐서 쉴 새 없이 나오는 기술
const SPAM = SKILLS.filter((a) => ['slam', 'line', 'shockwave', 'pool', 'summon'].includes(a.type));

module.exports = [
  // 국어: 글자와 빨간 펜. 위에서 글자가 쏟아지고, 원고지에서 맞춤법이 맞는 칸을 찾는다
  {
    id: 'korean',
    name: '국어 선생님',
    subject: '국어',
    color: '#ff6b8a',
    hp: 215,
    speed: 0.95,
    show: { type: 'collect', name: '받아쓰기', how: '글자를 순서대로 밟아!' }, // 페이즈가 끝나면 나오는 특별 능력 (shows.js)
    desc: '[맞춤법 원고지] 맞춤법이 맞는 칸만 안전! [눈 마주치면 발표] 책장 뒤에 숨어요. [밀린 숙제] 시간 안에 부숴요!',
    phases: [
      {
        name: '받아쓰기 시작',
        actions: [
          { type: 'bomb', name: '밀린 숙제', look: '숙제', hp: 80, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '맞춤법 원고지', style: 'korean', safe: 3, warn: 3.0, dmg: 2, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 1, warn: 2.8, next: 2.4, dmg: 1, cd: 1 },
          { type: 'rain', n: 10, speed: 175, r: 6, shape: 1, color: 0, cd: 1.7 },
          { type: 'slam', name: '국어사전 쿵!', obj: 'book', r: 58, warn: 1.4, dmg: 1, extra: 1, cd: 2.4 },
        ],
      },
      {
        name: '빨간 펜 채점',
        actions: [
          { type: 'hide', name: '눈 마주치면 발표!', steps: 2, warn: 2.7, next: 2.5, dmg: 1, cd: 1 },
          { type: 'bomb', name: '밀린 숙제', look: '숙제', hp: 95, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '맞춤법 원고지', style: 'korean', safe: 2, warn: 3.0, dmg: 2, cd: 1 },
          { type: 'rain', n: 14, speed: 185, r: 6, shape: 1, color: 0, cd: 1.7 },
          { type: 'slam', name: '국어사전 쿵!', obj: 'book', r: 60, warn: 1.3, dmg: 1, extra: 2, cd: 2.4 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 2, hp: 30, speed: 80, life: 8, r: 12, dmg: 1, cd: 2.6 },
        ],
      },
      {
        name: '맞춤법 대폭발',
        actions: [
          { type: 'bomb', name: '방학 숙제', look: '숙제', hp: 110, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '정답은 한 칸뿐', style: 'korean', safe: 1, steps: 2, warn: 3.2, next: 3.0, dmg: 1, cd: 1 },
          { type: 'hide', name: '눈 마주치면 발표!', steps: 2, warn: 2.6, next: 2.4, dmg: 1, cd: 1 },
          { type: 'rain', n: 18, speed: 195, r: 6, shape: 1, color: 0, cd: 1.8 },
          { type: 'slam', name: '국어사전 비', obj: 'book', r: 56, warn: 1.3, dmg: 1, extra: 3, cd: 2.6 },
          { type: 'summon', name: '받아쓰기 공책', kind: 'chase', look: 'note', count: 3, hp: 35, speed: 90, life: 8, r: 12, dmg: 1, cd: 2.6 },
        ],
      },
    ],
  },
  // 수학: 직선과 도형. 자로 그은 레이저, 동그라미, 모눈종이. 정비례 그래프 y = ax 가 돌아간다
  {
    id: 'math',
    name: '수학 선생님',
    subject: '수학',
    color: '#4c9bff',
    hp: 240,
    speed: 0.8,
    show: { type: 'solve', name: '암산 사격', how: '정답 숫자만 쏴!' }, // 페이즈가 끝나면 나오는 특별 능력 (shows.js)
    desc: '[y = ax 그래프] 직선이 쉬지 않고 쫙 돌아요. 도는 방향으로 같이 움직여요! [어려운 문제] 시간 안에 부숴요!',
    phases: [
      {
        name: '일차방정식',
        actions: [
          { type: 'graph', name: 'y = ax 그래프', turns: 1.5, rot: 0.5, warn: 2.2, width: 20, dmg: 1, cd: 1 },
          { type: 'bomb', name: '어려운 문제', look: '문제', hp: 80, life: 10, dmg: 2, cd: 1.5 },
          { type: 'line', name: '자로 쭉!', mode: 'aim', count: 1, warn: 1.2, width: 24, dmg: 1, active: 0.35, cd: 2.0 },
          { type: 'summon', name: '숫자 친구들', kind: 'bounce', look: 'num', count: 2, hp: 30, speed: 120, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: '좌표평면',
        actions: [
          { type: 'graph', name: 'y = ax 그래프', turns: 2.2, rot: 0.62, warn: 2.2, width: 20, dmg: 1, cd: 1 },
          { type: 'bomb', name: '어려운 문제', look: '문제', hp: 95, life: 10, dmg: 2, cd: 1.5 },
          { type: 'cross', name: '더하기 빼기', arms: 4, dur: 2.0, interval: 0.14, speed: 170, rotSpeed: 1.1, r: 5, shape: 4, color: 2, cd: 2.8 },
          { type: 'line', name: '자로 쭉!', mode: 'aim', count: 2, warn: 1.1, width: 24, dmg: 1, active: 0.35, cd: 2.2 },
          { type: 'shockwave', name: '동그라미 그리기', speed: 170, thick: 18, dmg: 1, gaps: 3, warn: 1.0, count: 1, gap: 0.8, cd: 2.6 },
        ],
      },
      {
        name: '도형의 습격',
        actions: [
          { type: 'graph', name: 'y = ax 그래프', turns: 2.2, rot: 0.42, warn: 2.4, width: 18, dmg: 2, two: true, cd: 1 },
          { type: 'bomb', name: '서술형 문제', look: '문제', hp: 110, life: 10, dmg: 2, cd: 1.5 },
          { type: 'line', name: '격자 무늬', mode: 'grid', count: 4, warn: 1.2, width: 22, dmg: 1, active: 0.35, cd: 2.6 },
          { type: 'shockwave', name: '동그라미 그리기', speed: 180, thick: 18, dmg: 1, gaps: 3, warn: 0.9, count: 2, gap: 0.9, cd: 2.8 },
        ],
      },
    ],
  },
  // 사회: 탐험가. 지리. 세계지도와 나침반으로 자리를 찾고, 지구본이 굴러온다
  {
    id: 'social',
    name: '사회 선생님',
    subject: '사회',
    color: '#f59f2a',
    hp: 240,
    speed: 1.15,
    show: { type: 'land', name: '땅따먹기', how: '돌아다니며 땅을 칠해!' }, // 페이즈가 끝나면 나오는 특별 능력 (shows.js)
    desc: '[세계지도] 나라가 있는 대륙으로! [나침반] 말한 방향으로! [세계 일주 돌진] 책장에 박치기 시켜요. [화산] 시간 안에 부숴요!',
    phases: [
      {
        name: '세계 여행',
        actions: [
          { type: 'tiles', name: '세계지도', style: 'map', steps: 1, warn: 3.4, next: 3.2, dmg: 2, cd: 1 },
          { type: 'charge', name: '세계 일주 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 720, dmg: 2, cd: 1.4 },
          { type: 'bomb', name: '화산 폭발', look: '화산', hp: 80, life: 10, dmg: 2, cd: 1.5 },
          { type: 'side', name: '지구본 데굴데굴', n: 4, speed: 150, r: 17, shape: 5, color: 2, cd: 2.4 },
          { type: 'side', n: 7, speed: 180, r: 6, shape: 1, color: 5, cd: 1.8 },
        ],
      },
      {
        name: '역사 탐험',
        actions: [
          { type: 'tiles', name: '세계지도', style: 'map', steps: 2, warn: 3.4, next: 3.2, dmg: 2, cd: 1 },
          { type: 'tiles', name: '나침반', style: 'compass', steps: 2, warn: 2.8, next: 2.4, dmg: 2, cd: 1 },
          { type: 'charge', name: '세계 일주 돌진', walls: 3, track: 1.3, count: 2, warn: 0.7, speed: 720, dmg: 2, cd: 1.4 },
          { type: 'bomb', name: '화산 폭발', look: '화산', hp: 95, life: 10, dmg: 2, cd: 1.5 },
          { type: 'side', name: '지구본 데굴데굴', n: 5, speed: 165, r: 17, shape: 5, color: 2, cd: 2.4 },
          { type: 'side', n: 9, speed: 190, r: 6, shape: 1, color: 5, cd: 1.8 },
        ],
      },
      {
        name: '대항해 시대',
        actions: [
          { type: 'tiles', name: '세계지도', style: 'map', steps: 3, warn: 3.4, next: 3.2, dmg: 2, cd: 1 },
          { type: 'tiles', name: '나침반', style: 'compass', steps: 3, warn: 2.8, next: 2.4, dmg: 2, cd: 1 },
          { type: 'charge', name: '대항해 돌진', walls: 3, track: 1.3, count: 3, warn: 0.7, speed: 720, dmg: 2, cd: 1.4 },
          { type: 'bomb', name: '화산 대폭발', look: '화산', hp: 110, life: 10, dmg: 2, cd: 1.5 },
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
    hp: 260,
    speed: 1.05,
    show: { type: 'gravity', name: '중력 실험실', how: 'W로 점프! 굴러오는 플라스크를 피해!' }, // 페이즈가 끝나면 나오는 특별 능력 (shows.js)
    desc: '[산·염기 반응] 바둑판이 번갈아 펑! [중력 실험] 점프해서 덮쳐요. [위험한 실험] 시간 안에 부숴요!',
    phases: [
      {
        name: '즐거운 실험',
        actions: [
          { type: 'bomb', name: '위험한 실험', look: '실험', hp: 80, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '산·염기 반응', style: 'science', steps: 2, warn: 2.2, next: 1.7, dmg: 1, cd: 1 },
          { type: 'homing', name: '자석 구슬', count: 2, speed: 100, turn: 1.6, life: 2.2, r: 8, shape: 3, color: 3, cd: 2.2 },
          { type: 'jump', name: '중력 실험', count: 1, r: 85, warn: 1.4, dmg: 2, n: 10, speed: 170, cd: 2.8 },
        ],
      },
      {
        name: '화학 반응',
        actions: [
          { type: 'bomb', name: '위험한 실험', look: '실험', hp: 95, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '산·염기 반응', style: 'science', steps: 3, warn: 2.0, next: 1.5, dmg: 1, cd: 1 },
          { type: 'pool', name: '부글부글 용액', count: 2, r: 50, warn: 1.2, life: 4, dmg: 1, cd: 2.4 },
          { type: 'jump', name: '중력 실험', count: 1, r: 85, warn: 1.3, dmg: 2, n: 12, speed: 175, cd: 2.8 },
          { type: 'homing', name: '자석 구슬', count: 3, speed: 100, turn: 1.6, life: 2.4, r: 8, shape: 3, color: 3, cd: 2.2 },
        ],
      },
      {
        name: '대폭발 실험',
        actions: [
          { type: 'bomb', name: '위험한 실험', look: '실험', hp: 110, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '연쇄 반응', style: 'science', steps: 4, warn: 2.0, next: 1.5, dmg: 2, cd: 1 },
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
    // 공격할 차례마다 chance 확률로 산타가 따로 날아와 선물을 뿌림 (그림: public/santa/)
    special: { type: 'santa', chance: 0.05 },
    show: { type: 'type', name: 'Spelling Bee', how: '키보드로 영어 단어를 쳐!' }, // 페이즈가 끝나면 나오는 특별 능력 (shows.js)
    desc: '[산타 선생님] 하늘을 날며 지금보다 낮은 성적표와 -100점을 뿌려요. [객관식 시험] 정답 단어가 있는 줄로! [Red Light, Green Light] Red Light! 하면 멈춰요. [알람 시계] 시간 안에 부숴요!',
    phases: [
      {
        name: 'Hello!',
        actions: [
          { type: 'mugung', name: 'Red Light, Green Light', steps: 2, stop: 1.1, n: 8, speed: 125, dmg: 2, cd: 1 },
          { type: 'bomb', name: '알람 시계', look: '알람', hp: 80, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '객관식 시험', style: 'english', steps: 1, warn: 3.4, dmg: 2, cd: 1 },
          { type: 'fan', n: 7, speed: 190, spread: 0.3, r: 6, shape: 2, color: 7, cd: 1.7 },
          { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 2, hp: 30, speed: 120, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: 'Word Test',
        actions: [
          { type: 'mugung', name: 'Red Light, Green Light', steps: 3, stop: 1.1, n: 8, speed: 125, dmg: 2, cd: 1 },
          { type: 'bomb', name: '알람 시계', look: '알람', hp: 95, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '객관식 시험', style: 'english', steps: 2, warn: 3.4, next: 3.2, dmg: 2, cd: 1 },
          { type: 'spiral', count: 28, arms: 2, speed: 150, r: 5, shape: 2, color: 3, interval: 0.09, step: 0.36, cd: 3.0 },
          { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 3, hp: 30, speed: 125, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
      {
        name: 'Speaking Time',
        actions: [
          { type: 'mugung', name: 'Red Light, Green Light', steps: 4, stop: 1.1, n: 8, speed: 125, dmg: 2, cd: 1 },
          { type: 'bomb', name: '알람 시계', look: '알람', hp: 110, life: 10, dmg: 2, cd: 1.5 },
          { type: 'tiles', name: '깜짝 단어 시험', style: 'english', steps: 3, warn: 3.4, next: 3.0, dmg: 2, cd: 1 },
          { type: 'spiral', name: 'ABC 회오리', count: 26, arms: 3, speed: 155, r: 5, shape: 2, color: 3, interval: 0.1, step: 0.33, cd: 3.0 },
          { type: 'summon', name: '알파벳 친구들', kind: 'bounce', look: 'abc', count: 4, hp: 35, speed: 135, life: 7, r: 11, dmg: 1, cd: 2.4 },
        ],
      },
    ],
  },
  // 학생주임: 때려도 안 깎인다. 60초씩 세 번, 모두 180초를 버티고 흑역사 증거를 주워야 이긴다
  {
    id: 'prefect',
    name: '학생주임 선생님',
    subject: '학주',
    color: '#2f7f86',
    hp: 240,
    speed: 1.2,
    survive: 60,
    hard: { dmg: 1, cd: 0.5, warn: 1, bullet: 0.9, dens: 1.3, phases: 3 },
    alsoCd: 1.3, // 두 번째 공격 줄의 간격 배율
    touch: 0.05, // 맞은 뒤 무적이 없는 대신, 닿아 있는 동안 1/30초마다 이만큼만 깎인다
    desc: '[무적] 때려도 안 깎인다! 다섯 과목 기술을 전부, 엄청 빨리 쓴다. 60초를 버틸 때마다 떨어지는 [흑역사 증거]를 주우면 멘탈에 치명상! 세 번이면 승리.',
    phases: [
      { name: '두발 단속', actions: BULLETS, also: BULLETS },
      { name: '전 과목 보충수업', actions: SKILLS, fast: 0.55, also: SPAM, alsoCd: 1, loud: true },
      { name: '방과 후 대청소', actions: SKILLS, also: BULLETS },
    ],
  },
  // 히든: 악몽 kk산타. 쉴 틈 없이 몰아치는 썰매와 선물 폭탄
  {
    id: 'nightmare',
    name: '악몽 kk산타',
    subject: '산타',
    color: '#8e1f3a',
    hp: 420,
    speed: 1.6,
    hidden: true,
    hard: { dmg: 1.8, cd: 0.55, warn: 0.85, bullet: 1.15, phases: 3 },
    guard: 0.015,
    special: { type: 'santa', chance: 0.08 },
    show: { type: 'gravity', name: '악몽 썰매장', how: 'W로 점프! 굴러오는 걸 피해!' },
    desc: '히든 보스! 무조건 3페이즈에 쉴 틈 없이 공격한다. [썰매 폭주] [선물 폭탄] [착한 아이는 가만히] 아무리 세게 때려도 1초에 조금씩만 깎여요.',
    phases: [
      {
        name: '고요한 밤',
        actions: [
          { type: 'charge', name: '썰매 폭주', count: 3, warn: 0.6, speed: 850, dmg: 2, cd: 1.2 },
          { type: 'slam', name: '선물 폭탄', obj: 'gift', r: 62, warn: 1.2, dmg: 2, extra: 4, cd: 1.8 },
          { type: 'homing', name: '빨간 코 루돌프', count: 4, speed: 120, turn: 1.7, life: 3, r: 10, shape: 3, color: 0, cd: 1.8 },
          { type: 'mugung', name: '착한 아이는 가만히', steps: 2, stop: 1.1, n: 10, speed: 130, dmg: 2, cd: 1 },
          { type: 'rain', name: '눈보라', n: 18, speed: 190, r: 6, shape: 2, color: 6, cd: 1.6 },
        ],
      },
      {
        name: '나쁜 아이 명단',
        actions: [
          { type: 'charge', name: '썰매 폭주', count: 4, warn: 0.55, speed: 900, dmg: 2, cd: 1.2 },
          { type: 'bomb', name: '시한폭탄 선물', look: '선물', hp: 120, life: 10, dmg: 3, cd: 1.2 },
          { type: 'slam', name: '선물 폭탄', obj: 'gift', r: 64, warn: 1.1, dmg: 2, extra: 6, cd: 1.8 },
          { type: 'sweep', name: '빨간 촛불', arms: 3, rot: 0.55, dur: 5, warn: 1.4, width: 20, dmg: 2, cd: 1.6 },
          { type: 'summon', name: '나쁜 선물 상자', kind: 'chase', look: 'gift', count: 5, hp: 35, speed: 120, life: 9, r: 13, dmg: 2, cd: 1.8 },
          { type: 'spiral', name: '눈보라 회오리', count: 34, arms: 3, speed: 165, r: 6, shape: 2, color: 2, interval: 0.09, step: 0.33, cd: 2.2 },
        ],
      },
      {
        name: '악몽의 크리스마스',
        actions: [
          { type: 'charge', name: '썰매 대폭주', count: 6, warn: 0.5, speed: 950, dmg: 2, cd: 1.2 },
          { type: 'hide', name: '산타가 보고 있다', steps: 3, warn: 2.4, next: 2.1, dmg: 3, cd: 1 },
          { type: 'jump', name: '굴뚝으로 쿵!', count: 4, r: 95, warn: 0.95, dmg: 2, n: 14, speed: 185, cd: 1.6 },
          { type: 'slam', name: '선물 대폭격', obj: 'gift', r: 66, warn: 1.1, dmg: 2, extra: 9, cd: 1.8 },
          { type: 'graph', name: '리본 묶기', turns: 2.2, rot: 0.6, warn: 1.8, width: 20, dmg: 2, two: true, cd: 1 },
          { type: 'shockwave', name: '종소리', speed: 200, thick: 20, dmg: 2, gaps: 2, warn: 0.8, count: 4, gap: 0.8, cd: 1.8 },
          { type: 'spiral', name: '눈보라 회오리', count: 40, arms: 4, speed: 175, r: 6, shape: 2, color: 0, interval: 0.09, step: 0.3, cd: 2 },
        ],
      },
    ],
  },
  // 허수아비: 누구나 고를 수 있는 때리기 연습용. 데미지 숫자 그대로 깎이고, 데미지를 고른 kk킬러만 금방 잡는다
  {
    id: 'scare',
    name: '허수아비',
    subject: '허수아비',
    color: '#c98d4f',
    hp: 100,
    speed: 1,
    // 난이도 대신 고르는 단계. endless 면 체력이 안 깎인다
    dummy: {
      levels: [
        { id: 's1', name: '1단계', tag: '20만', desc: '체력 200,000 · 가볍게 때려 보기', hp: 200000 },
        { id: 's2', name: '2단계', tag: '350만', desc: '체력 3,500,000 · 꽤 단단하다', hp: 3500000 },
        { id: 's3', name: '3단계', tag: '1500만', desc: '체력 15,000,000 · 엄청 단단하다', hp: 15000000 },
        { id: 'inf', name: '무한', tag: '∞', desc: '체력 ∞ · 안 죽는다. 어디까지 강해지는지 보기', hp: 1e15, endless: true },
      ],
    },
    desc: '때리기 연습용 허수아비! 공격도 안 하고 움직이지도 않지만 엄청나게 단단하다. 끝내려면 맵 오른쪽 맨 아래의 부수기 버튼을 밟아요.',
    phases: [{ name: '연습용', actions: [] }],
  },
];
