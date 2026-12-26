// 히든 직업 "빌더" 의 코드 8개와 조합. 서버와 화면이 같이 쓴다. (효과는 builder.js)
// 키를 누르면 그 코드 스킬이 바로 나가고, 누른 순서대로 코드이 쌓여 조합과 맞으면 조합 스킬이 나간다.
// 코드 쿨타임 중이어도 쌓이기는 한다.
const BLOCKS = [
  { key: 'q', name: 'print', icon: 'blk:q', color: '#ff5d4a', type: 'big', cd: 500, dmg: 90, speed: 780, r: 18 },
  { key: 'e', name: 'run', icon: 'blk:e', color: '#ffc61a', type: 'laser', cd: 600, dmg: 80, width: 10 },
  { key: 'r', name: 'delete', icon: 'blk:r', color: '#56c2f5', type: 'barrier', cd: 1500, radius: 170 },
  { key: 't', name: 'thread', icon: 'blk:t', color: '#ff8f3a', type: 'swarm', cd: 1000, count: 4, dmg: 35 },
  { key: 'z', name: 'try', icon: 'blk:z', color: '#7d8bff', type: 'guard', cd: 4000, dur: 1000 },
  { key: 'x', name: 'patch', icon: 'blk:x', color: '#ff6fa8', type: 'heal', cd: 4000, amount: 1 },
  { key: 'c', name: 'boost', icon: 'blk:c', color: '#3dbf6e', type: 'haste', cd: 3000, dur: 3000, move: 1.4, inv: 300 },
  { key: 'v', name: 'array', icon: 'blk:v', color: '#a45bff', type: 'spread', cd: 700, count: 12, spread: (Math.PI * 2) / 12, dmg: 30, speed: 640, r: 7 },
];
// seq: 누르는 순서. 짧은 조합이 긴 조합 안에 들어 있으면 긴 것을 못 만드니 겹치지 않게 할 것
const COMBOS = [
  { id: 'dragon', seq: 'qqq', name: '콘솔 도배', cd: 3000 },
  { id: 'storm', seq: 'eee', name: '멀티코어 실행', cd: 2500 },
  { id: 'ice', seq: 'rrr', name: 'sleep(4000)', cd: 6000 },
  { id: 'rocket', seq: 'ttt', name: '스레드 24개', cd: 2500 },
  { id: 'fort', seq: 'zzz', name: 'try-catch', cd: 6000 },
  { id: 'er', seq: 'xxx', name: '긴급 패치', cd: 6000 },
  { id: 'orbit', seq: 'ccc', name: 'for문 회전', cd: 6000 },
  { id: 'meteor', seq: 'vvv', name: '배열 쏟아내기', cd: 3000 },
  { id: 'nuke', seq: 'qte', name: 'rm -rf 선생님', cd: 6000 },
  { id: 'santa', seq: 'eve', name: 'import santa', cd: 4000 },
  { id: 'robot', seq: 'trz', name: 'AI 봇 배포', cd: 2000 },
  { id: 'star', seq: 'xcx', name: '관리자 권한', cd: 7500 },
  { id: 'copy', seq: 'ccv', name: 'Ctrl+C, Ctrl+V', cd: 3000 },
  { id: 'bug', seq: 'zez', name: '버그 심기', cd: 7500 },
  { id: 'flip', seq: 'rqr', name: '탄막 해킹', cd: 3000 },
  { id: 'fresh', seq: 'vxv', name: '새로 고침 F5', cd: 15000 },
  { id: 'loop', seq: 'eqe', name: 'while(true)', cd: 4000 },
  { id: 'major', seq: 'tct', name: '대규모 업데이트', cd: 6000 },
  { id: 'final', seq: 'qertzxcv', name: '정식 출시!', cd: 20000 },
];
const KEEP = 8; // 기억하는 코드 수
const GAP = 80; // 코드 사이 최소 간격(ms)
const FORGET = 5000; // 이만큼 안 누르면 쌓은 코드이 사라진다(ms)
const match = (seq) => COMBOS.findIndex((c) => seq.endsWith(c.seq));
// 지금 쌓은 코드으로 이 조합을 몇 개까지 만들었는지
const progress = (seq, combo) => {
  for (let n = Math.min(seq.length, combo.length - 1); n > 0; n--) if (seq.endsWith(combo.slice(0, n))) return n;
  return 0;
};

// 조합을 성공할 때마다 버전이 1 오르고, 버전마다 데미지가 GROW 배씩 곱해진다. 끝없이 (INF 부터는 화면에 ∞)
const GROW = 1.15;
const INF = 1e15;
const power = (ver) => Math.min(INF, Math.pow(GROW, ver));

module.exports = { GROW, INF, power, BLOCKS, COMBOS, KEEP, GAP, FORGET, match, progress };
