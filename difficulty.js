// 난이도 3단계. 숫자만 바꾸면 된다.
//   phases   : 페이즈 수 (2 또는 3)
//   hp       : 보스 체력 배율
//   cd       : 보스 행동 간격 배율 (작을수록 자주 공격)
//   bullet   : 보스 탄 속도 배율
//   warn     : 광역기 경고 시간 배율 (작을수록 빨리 터짐)
//   coop     : 협동 기믹 (모여! / 흩어져! / 봉인 해제 / 쓰러진 동료 부활)
//   minPlayers: 시작에 필요한 최소 인원
//   mech     : 협동 기믹 간격(초) [최소, 최대]
//   share    : "모여!" 총 피해 (안에 들어온 인원수로 나눠서 받음)
//   spreadDmg: "흩어져!" 원이 겹쳤을 때 받는 피해
//   score    : 점수 배율
module.exports = [
  {
    id: 'quiz',
    name: '쪽지시험',
    tag: 'EASY',
    desc: '2페이즈 · 혼자서도 OK · 처음이라면 여기부터',
    phases: 2,
    hp: 1.0,
    cd: 0.72,
    bullet: 1.17,
    warn: 1.05,
    coop: false,
    minPlayers: 1,
    mech: null,
    share: 0,
    spreadDmg: 0,
    score: 1,
  },
  {
    id: 'mid',
    name: '중간고사',
    tag: 'NORMAL',
    desc: '2페이즈 · 2명 이상 · 협동 기믹 (모여! / 흩어져! / 봉인 해제 / 부활)',
    phases: 2,
    hp: 1.2,
    cd: 0.52,
    bullet: 1.22,
    warn: 1.0,
    coop: true,
    minPlayers: 2,
    mech: [12, 15],
    share: 4,
    spreadDmg: 2,
    score: 1.6,
  },
  {
    id: 'final',
    name: '기말고사',
    tag: 'HARD',
    desc: '3페이즈 · 2명 이상 · 협동 기믹이 더 자주, 더 아프게',
    phases: 3,
    hp: 1.35,
    cd: 0.42,
    bullet: 1.25,
    warn: 0.9,
    coop: true,
    minPlayers: 2,
    mech: [9, 12],
    share: 6,
    spreadDmg: 3,
    score: 2.5,
  },
];
