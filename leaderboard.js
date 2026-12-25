// 리더보드: 끝난 판의 점수를 저장한다.
// 같은 멤버가 같은 선생님·난이도로 여러 번 하면 제일 높은 점수만 남긴다.
//
// 저장 위치
//   환경변수 DATABASE_URL 이 있으면 → Postgres (재시작해도 안 지워짐)
//   없으면                          → 파일 (DATA_DIR, 기본 ./data)
// 평소에는 메모리의 list 를 쓰고, DB 는 켜질 때 한 번 읽고 기록이 생길 때만 쓴다.
// DB 가 안 돼도 게임은 그대로 돌아가고, 못 쓴 기록은 30초마다 다시 시도한다.
const fs = require('fs');
const path = require('path');

const KEEP = 50; // 난이도마다 남기는 개수
const RETRY_MS = 30000;
const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'leaderboard.json');
const URL = process.env.DATABASE_URL;

let list = [];
const keyOf = (e) => JSON.stringify([e.diff, e.teacherId, e.players.map((p) => p.name).sort()]);

// 목록에 넣고 정리. 순위에 들어가면 true
function insert(entry) {
  const k = keyOf(entry);
  const old = list.find((e) => keyOf(e) === k);
  if (old && old.score >= entry.score) return false;
  list = list.filter((e) => e !== old);
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const n = {};
  list = list.filter((e) => (n[e.diff] = (n[e.diff] || 0) + 1) <= KEEP);
  return list.includes(entry);
}

// ---------- 파일 ----------
function fileStore() {
  let writing = Promise.resolve();
  return {
    async load() {
      try {
        const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        if (Array.isArray(saved)) saved.forEach(insert);
      } catch {
        // 아직 파일이 없음
      }
    },
    save() {
      const text = JSON.stringify(list);
      writing = writing
        .then(async () => {
          await fs.promises.mkdir(DIR, { recursive: true });
          await fs.promises.writeFile(FILE + '.tmp', text);
          await fs.promises.rename(FILE + '.tmp', FILE);
        })
        .catch((e) => console.error('리더보드 저장 실패:', e.message));
    },
  };
}

// ---------- Postgres ----------
function dbStore() {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: URL, max: 2, connectionTimeoutMillis: 8000, query_timeout: 10000 });
  // 쉬던 연결이 끊겨도 서버가 죽지 않게
  pool.on('error', (e) => console.error('리더보드 DB 연결 끊김:', e.message));

  const pending = new Map(); // 아직 DB 에 못 쓴 기록 (key → entry)
  let loaded = false;
  let busy = false;
  let timer = null;

  async function sync() {
    if (busy) return;
    busy = true;
    try {
      if (!loaded) {
        await pool.query('CREATE TABLE IF NOT EXISTS leaderboard (key text PRIMARY KEY, diff text NOT NULL, score integer NOT NULL, entry jsonb NOT NULL)');
        const res = await pool.query(
          'SELECT entry FROM (SELECT entry, score, row_number() OVER (PARTITION BY diff ORDER BY score DESC) AS n FROM leaderboard) t WHERE n <= $1 ORDER BY score DESC',
          [KEEP]
        );
        res.rows.forEach((r) => insert(r.entry));
        loaded = true;
        console.log(`> 리더보드 DB 연결됨 (기록 ${res.rows.length}개)`);
      }
      while (pending.size) {
        const [k, e] = pending.entries().next().value;
        // DB 에 더 높은 점수가 있으면 그대로 둔다
        await pool.query(
          'INSERT INTO leaderboard (key, diff, score, entry) VALUES ($1, $2, $3, $4) ON CONFLICT (key) DO UPDATE SET score = EXCLUDED.score, entry = EXCLUDED.entry WHERE leaderboard.score < EXCLUDED.score',
          [k, e.diff, e.score, JSON.stringify(e)]
        );
        if (pending.get(k) === e) pending.delete(k);
      }
    } catch (e) {
      console.error('리더보드 DB 오류 (잠시 뒤 다시 시도):', e.message || e.code);
    }
    busy = false;
    if (!loaded || pending.size) {
      clearTimeout(timer);
      timer = setTimeout(sync, RETRY_MS);
    }
  }

  return {
    load: sync,
    save(entry) {
      pending.set(keyOf(entry), entry);
      sync();
    },
  };
}

const store = URL ? dbStore() : fileStore();

function add(entry) {
  if (!(entry.score > 0) || !entry.players.length) return false;
  if (!insert(entry)) return false;
  store.save(entry);
  return true;
}

module.exports = { add, all: () => list, load: store.load };
