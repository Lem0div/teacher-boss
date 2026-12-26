// 히든 직업 "빌더" 의 블록 8개와 조합. 서버와 화면이 같이 쓴다. (효과는 builder.js)
// 키를 누르면 그 블록 스킬이 바로 나가고, 누른 순서대로 블록이 쌓여 조합과 맞으면 조합 스킬이 나간다.
// 블록 쿨타임 중이어도 쌓이기는 한다.
const BLOCKS = [
  { key: 'q', name: '불꽃', icon: 'blk:q', color: '#ff5d4a', type: 'big', cd: 500, dmg: 90, speed: 780, r: 18 },
  { key: 'e', name: '번개', icon: 'blk:e', color: '#ffc61a', type: 'laser', cd: 600, dmg: 80, width: 10 },
  { key: 'r', name: '얼음', icon: 'blk:r', color: '#56c2f5', type: 'barrier', cd: 1500, radius: 170 },
  { key: 't', name: '로켓', icon: 'blk:t', color: '#ff8f3a', type: 'swarm', cd: 1000, count: 4, dmg: 35 },
  { key: 'z', name: '방패', icon: 'blk:z', color: '#7d8bff', type: 'guard', cd: 4000, dur: 1000 },
  { key: 'x', name: '하트', icon: 'blk:x', color: '#ff6fa8', type: 'heal', cd: 4000, amount: 1 },
  { key: 'c', name: '바람', icon: 'blk:c', color: '#3dbf6e', type: 'haste', cd: 3000, dur: 3000, move: 1.4, inv: 300 },
  { key: 'v', name: '별', icon: 'blk:v', color: '#a45bff', type: 'spread', cd: 700, count: 12, spread: (Math.PI * 2) / 12, dmg: 30, speed: 640, r: 7 },
];
// seq: 누르는 순서. 짧은 조합이 긴 조합 안에 들어 있으면 긴 것을 못 만드니 겹치지 않게 할 것
const COMBOS = [
  { id: 'dragon', seq: 'qqq', name: '용의 숨결', cd: 6000 },
  { id: 'storm', seq: 'eee', name: '벼락 폭풍', cd: 5000 },
  { id: 'ice', seq: 'rrr', name: '빙하기', cd: 12000 },
  { id: 'rocket', seq: 'ttt', name: '로켓 대잔치', cd: 5000 },
  { id: 'fort', seq: 'zzz', name: '블록 요새', cd: 12000 },
  { id: 'er', seq: 'xxx', name: '응급실', cd: 12000 },
  { id: 'orbit', seq: 'ccc', name: '블록 태풍', cd: 12000 },
  { id: 'meteor', seq: 'vvv', name: '별똥별', cd: 6000 },
  { id: 'nuke', seq: 'qte', name: '왕폭탄', cd: 12000 },
  { id: 'santa', seq: 'eve', name: '산타 호출', cd: 8000 },
  { id: 'robot', seq: 'trz', name: '로봇 조립', cd: 4000 },
  { id: 'star', seq: 'xcx', name: '무적 별', cd: 15000 },
  { id: 'copy', seq: 'ccv', name: '복사 붙여넣기', cd: 6000 },
  { id: 'bug', seq: 'zez', name: '버그 심기', cd: 15000 },
  { id: 'flip', seq: 'rqr', name: '탄막 뒤집기', cd: 6000 },
  { id: 'fresh', seq: 'vxv', name: '새로 고침', cd: 30000 },
  { id: 'final', seq: 'qertzxcv', name: '작품 완성!', cd: 40000 },
];
const KEEP = 8; // 기억하는 블록 수
const GAP = 80; // 블록 사이 최소 간격(ms)
const FORGET = 5000; // 이만큼 안 누르면 쌓은 블록이 사라진다(ms)
const match = (seq) => COMBOS.findIndex((c) => seq.endsWith(c.seq));
// 지금 쌓은 블록으로 이 조합을 몇 개까지 만들었는지
const progress = (seq, combo) => {
  for (let n = Math.min(seq.length, combo.length - 1); n > 0; n--) if (seq.endsWith(combo.slice(0, n))) return n;
  return 0;
};

module.exports = { BLOCKS, COMBOS, KEEP, GAP, FORGET, match, progress };
