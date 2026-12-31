// 이동 / 대시 계산. 서버(game.js)와 클라이언트(전투 화면 예측 이동)가 같은 파일을 사용한다.
// 시간은 dt(초) 기준으로만 계산해서 서버 틱(30Hz)과 화면 프레임(60Hz)에서 같은 결과가 나온다.

// 맵 크기. 화면보다 넓어서 카메라가 따라다닌다
const W = 1600;
const H = 1200;
const PLAYER_R = 10;

const BASE_SPEED = 275; // 최고 속도 (직업 이동 배율이 곱해짐)
const ACCEL_TIME = 0.35; // 최고 속도까지 걸리는 시간(초)
// 1차원 3차 베지어 (시작 0.3 → 0.3 → 1 → 1): 처음 느리게, 중간에 빨라지고, 끝에서 최고속도에 붙는다
const BEZ = [0.3, 0.3, 1, 1];

const DASH_DIST = 169; // 짧고
const DASH_TIME = 0.09; // 순식간에
const DASH_SPEED = DASH_DIST / DASH_TIME;
const DASH_CD = 2000; // ms (한 칸이 다시 차는 시간)
const DASH_MAX = 3; // 모아 둘 수 있는 횟수
const DASH_INV = 650; // ms (대시 무적, 이동이 끝난 뒤에도 0.5초 넘게 유지. 피격 무적과 별도)

// 중력 실험 (과학 선생님 특별 능력): 옆에서 본 화면. env = { floor }
const GRAVITY = 1700;
const JUMP = 690;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function bezier(t) {
  const u = 1 - t;
  return u * u * u * BEZ[0] + 3 * u * u * t * BEZ[1] + 3 * u * t * t * BEZ[2] + t * t * t * BEZ[3];
}

function speedFactor(moveT) {
  if (moveT >= ACCEL_TIME) return 1;
  return bezier(Math.max(0, moveT) / ACCEL_TIME);
}

function inputDir(input) {
  const dx = (input && input.right ? 1 : 0) - (input && input.left ? 1 : 0);
  const dy = (input && input.down ? 1 : 0) - (input && input.up ? 1 : 0);
  if (!dx && !dy) return null;
  const len = Math.hypot(dx, dy);
  return { x: dx / len, y: dy / len };
}

// 벽(책장) 밖으로 밀어내기. walls: [{ x, y, w, h }] (x, y 는 가운데)
function pushOut(m, walls) {
  for (const q of walls) {
    const ox = q.w / 2 + PLAYER_R - Math.abs(m.x - q.x);
    const oy = q.h / 2 + PLAYER_R - Math.abs(m.y - q.y);
    if (ox <= 0 || oy <= 0) continue;
    if (ox < oy) m.x += m.x < q.x ? -ox : ox;
    else m.y += m.y < q.y ? -oy : oy;
  }
}

// 대시 중에는 벽을 뛰어넘고, 끝난 자리가 벽 안이면 밀려난다
function step(m, input, dt, mul, walls, env) {
  if (env) return fall(m, input, dt, mul, env.floor);
  m.vy = 0;
  move(m, input, dt, mul);
  if (walls && walls.length && !(m.dashLeft > 0)) pushOut(m, walls);
}

// 좌우로만 걷고, 위 = 점프, 아래 = 빨리 떨어지기
function fall(m, input, dt, mul, floor) {
  if (m.dashLeft > 0) {
    move(m, input, dt, mul);
    m.vy = 0;
  } else {
    move(m, { left: input && input.left, right: input && input.right }, dt, mul);
    if (input && input.up && m.y >= floor - 0.5) m.vy = -JUMP;
    const g = GRAVITY * (input && input.down ? 2 : 1);
    m.y += (m.vy || 0) * dt + (g * dt * dt) / 2;
    m.vy = (m.vy || 0) + g * dt;
  }
  if (m.y >= floor) {
    m.y = floor;
    m.vy = 0;
  }
}

// m: { x, y, moveT, dashLeft, dashDx, dashDy } 를 직접 바꾼다. maxX 를 적으면 맵 너비 대신 쓴다 (로비)
function move(m, input, dt, mul) {
  const k = mul == null ? 1 : mul;

  if (m.dashLeft > 0) {
    const t = Math.min(dt, m.dashLeft);
    m.x = clamp(m.x + m.dashDx * DASH_SPEED * t, PLAYER_R, (m.maxX || W) - PLAYER_R);
    m.y = clamp(m.y + m.dashDy * DASH_SPEED * t, PLAYER_R, H - PLAYER_R);
    m.dashLeft -= t;
    if (m.dashLeft <= 0) {
      m.dashLeft = 0;
      m.moveT = ACCEL_TIME; // 대시 직후에는 최고 속도로 이어서 이동
    }
    return;
  }

  const d = inputDir(input);
  if (!d) {
    m.moveT = 0; // 관성 없이 즉시 정지
    return;
  }

  // dt 구간의 중간 시점 속도로 적분 (프레임 속도가 달라도 거의 같은 거리)
  const sp = BASE_SPEED * k * speedFactor((m.moveT || 0) + dt / 2);
  m.moveT = (m.moveT || 0) + dt;
  m.x = clamp(m.x + d.x * sp * dt, PLAYER_R, (m.maxX || W) - PLAYER_R);
  m.y = clamp(m.y + d.y * sp * dt, PLAYER_R, H - PLAYER_R);
}

// 사람이 조종하는 보스 (PVP). 덩치가 커서 살짝 미끄러지듯 움직인다. b: { x, y, vx, vy }
function bossStep(b, input, dt, speed, pad) {
  const d = inputDir(input);
  const k = 1 - Math.exp(-dt * 8);
  b.vx += ((d ? d.x * speed : 0) - b.vx) * k;
  b.vy += ((d ? d.y * speed : 0) - b.vy) * k;
  b.x = clamp(b.x + b.vx * dt, pad, W - pad);
  b.y = clamp(b.y + b.vy * dt, pad, H - pad);
}

// 대시 횟수는 '다 차는 시각까지 남은 시간(ms)' 하나로 계산한다. 한 번 쓸 때마다 DASH_CD 만큼 늘어난다
const dashCount = (left) => DASH_MAX - Math.ceil(Math.max(0, left) / DASH_CD);

// 입력 방향으로 대시 시작. 방향키를 안 누르고 있으면 false
function startDash(m, input) {
  const d = inputDir(input);
  if (!d) return false;
  m.dashDx = d.x;
  m.dashDy = d.y;
  m.dashLeft = DASH_TIME;
  return true;
}

module.exports = {
  W,
  H,
  PLAYER_R,
  BASE_SPEED,
  ACCEL_TIME,
  DASH_DIST,
  DASH_TIME,
  DASH_SPEED,
  DASH_CD,
  DASH_INV,
  DASH_MAX,
  dashCount,
  speedFactor,
  inputDir,
  step,
  pushOut,
  startDash,
  bossStep,
};
