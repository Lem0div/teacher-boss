// 리더보드: 끝난 판의 점수를 파일에 저장한다.
// 같은 멤버가 같은 선생님·난이도로 여러 번 하면 제일 높은 점수만 남긴다.
// 저장 위치는 환경변수 DATA_DIR (없으면 ./data). Render 무료 플랜은 재시작하면 파일이 지워진다.
const fs = require('fs');
const path = require('path');

const KEEP = 50; // 난이도마다 남기는 개수
const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'leaderboard.json');

let list = [];
try {
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (Array.isArray(saved)) list = saved;
} catch {
  // 아직 파일이 없음
}

const keyOf = (e) => JSON.stringify([e.diff, e.teacherId, e.players.map((p) => p.name).sort()]);

let writing = Promise.resolve();
function save() {
  const text = JSON.stringify(list);
  writing = writing
    .then(async () => {
      await fs.promises.mkdir(DIR, { recursive: true });
      await fs.promises.writeFile(FILE + '.tmp', text);
      await fs.promises.rename(FILE + '.tmp', FILE);
    })
    .catch((e) => console.error('리더보드 저장 실패:', e.message));
}

// 순위에 들어가면 true
function add(entry) {
  if (!(entry.score > 0) || !entry.players.length) return false;
  const k = keyOf(entry);
  const old = list.find((e) => keyOf(e) === k);
  if (old && old.score >= entry.score) return false;
  list = list.filter((e) => e !== old);
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const n = {};
  list = list.filter((e) => (n[e.diff] = (n[e.diff] || 0) + 1) <= KEEP);
  save();
  return list.includes(entry);
}

module.exports = { add, all: () => list };
