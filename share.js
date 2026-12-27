// 코드 창의 export / import: 올려 둔 함수를 저장하는 곳. 판이 끝나거나 서버를 다시 켜도 남는다
// 저장 위치는 leaderboard.js 와 같다 (DATABASE_URL 이 있으면 Postgres, 없으면 파일)
//   하나 = { vars: { 이름: { fn } 또는 값 }, key, cd }   vars 에는 그 함수가 쓰는 다른 함수와 변수도 들어 있다
const fs = require('fs');
const path = require('path');
const MAX = 100;
const RETRY_MS = 30000;
const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'functions.json');
const URL = process.env.DATABASE_URL;

const all = new Map();
const pending = new Map(); // 아직 못 쓴 것 (이름 → 내용, 지웠으면 null)
let busy = false;
let loaded = false;
let timer = null;
let pool = null;

function merge(rows) {
  for (const [k, v] of rows) if (!pending.has(k) && !all.has(k)) all.set(k, v);
}
async function writeFile() {
  await fs.promises.mkdir(DIR, { recursive: true });
  await fs.promises.writeFile(FILE + '.tmp', JSON.stringify([...all]));
  await fs.promises.rename(FILE + '.tmp', FILE);
}
async function writeDb(k, v) {
  if (v) await pool.query('INSERT INTO code_functions (name, body) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET body = EXCLUDED.body', [k, JSON.stringify(v)]);
  else await pool.query('DELETE FROM code_functions WHERE name = $1', [k]);
}
async function read() {
  if (!URL) {
    if (fs.existsSync(FILE)) merge(JSON.parse(fs.readFileSync(FILE, 'utf8')));
    return;
  }
  if (!pool) {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: URL, max: 1, connectionTimeoutMillis: 8000, query_timeout: 10000 });
    pool.on('error', (e) => console.error('함수 DB 연결 끊김:', e.message));
  }
  await pool.query('CREATE TABLE IF NOT EXISTS code_functions (name text PRIMARY KEY, body jsonb NOT NULL)');
  merge((await pool.query('SELECT name, body FROM code_functions')).rows.map((r) => [r.name, r.body]));
}
async function sync() {
  if (busy) return;
  busy = true;
  try {
    if (!loaded) await read();
    loaded = true;
    while (pending.size) {
      const now = [...pending];
      if (URL) for (const [k, v] of now) await writeDb(k, v);
      else await writeFile();
      for (const [k, v] of now) if (pending.get(k) === v) pending.delete(k);
    }
  } catch (e) {
    console.error('함수 저장 오류 (잠시 뒤 다시 시도):', e.message || e.code);
  }
  busy = false;
  if (!loaded || pending.size) {
    clearTimeout(timer);
    timer = setTimeout(sync, RETRY_MS);
    timer.unref();
  }
}
function set(k, v) {
  if (v) all.set(k, v);
  else all.delete(k);
  pending.set(k, v);
  sync();
}
module.exports = { MAX, load: sync, get: (k) => all.get(k), has: (k) => all.has(k), names: () => [...all.keys()], size: () => all.size, set };
