// 난이도 3단계. 숫자만 바꾸면 된다.
//   phases   : 페이즈 수 (2 또는 3)
//   hp       : 보스 체력 배율
//   cd       : 보스 행동 간격 배율 (작을수록 자주 공격)
//   bullet   : 보스 탄 속도 배율
//   warn     : 광역기 경고 시간 배율 (작을수록 빨리 터짐)
//   coop     : 협동 기믹 (2명 이상일 때만: 모여! / 흩어져! / 봉인 해제 / 쓰러진 동료 부활)
//   dens     : 탄 개수 배율
//   maxRank  : 등급 상한 (0.79 = 최대 B)
//   minPlayers: 시작에 필요한 최소 인원
//   mech     : 협동 기믹 간격(초) [최소, 최대]
//   share    : "모여!" 총 피해 (안에 들어온 인원수로 나눠서 받음)
//   spreadDmg: "흩어져!" 원이 겹쳤을 때 받는 피해
//   reveal   : 맞춤법/영어 시험에서 정답이 초록색으로 보이기까지 (0.7 = 경고 시간의 70%가 지나면). 그 전에는 모든 칸이 같은 색이라 문제를 읽어야 한다
//   dmg      : 플레이어가 받는 피해 배율 (반올림)
//   overlap  : true 면 전용 패턴 중에도 탄막이 계속 나옴
//   score    : 점수 배율
module.exports = [
  { id: 'quiz', name: '쪽지시험', tag: 'EASY', desc: '2페이즈 · 처음이라면 여기부터 (등급은 최대 B)', phases: 2, dmg: 1, overlap: false, hp: 1.0, cd: 1.05, bullet: 0.85, dens: 0.5, warn: 1.3, coop: true, minPlayers: 1, mech: [18, 24], share: 2, spreadDmg: 1, reveal: 0.7, score: 1, maxRank: 0.79 },
  { id: 'mid', name: '중간고사', tag: 'NORMAL', desc: '2페이즈 · 친구랑 하면 협동 기믹 등장', phases: 2, dmg: 1, extra: 0.3, overlap: false, hp: 1.3, cd: 0.75, bullet: 0.95, dens: 0.6, warn: 1.1, coop: true, minPlayers: 1, mech: [15, 20], share: 3, spreadDmg: 1, reveal: 0.8, score: 1.6, maxRank: 1 },
  { id: 'final', name: '기말고사', tag: 'HARD', desc: '3페이즈 · 친구랑 하면 협동 기믹이 더 자주', phases: 3, dmg: 1.6, overlap: true, hp: 1.35, cd: 0.58, bullet: 1.15, dens: 1.0, warn: 0.88, coop: true, minPlayers: 1, mech: [12, 16], share: 4, spreadDmg: 2, reveal: 0.9, score: 2.5, maxRank: 1 },
];
