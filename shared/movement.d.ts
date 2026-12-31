// shared/movement.js (CommonJS) 를 클라이언트 TS에서 쓰기 위한 타입
export type MoveInput = { up: boolean; down: boolean; left: boolean; right: boolean };
export type Mover = { x: number; y: number; moveT: number; dashLeft: number; dashDx: number; dashDy: number; vy?: number; maxX?: number };

declare const Movement: {
  W: number;
  H: number;
  PLAYER_R: number;
  BASE_SPEED: number;
  ACCEL_TIME: number;
  DASH_DIST: number;
  DASH_TIME: number;
  DASH_SPEED: number;
  DASH_CD: number;
  DASH_INV: number;
  DASH_MAX: number;
  dashCount(left: number): number;
  speedFactor(moveT: number): number;
  inputDir(input: MoveInput): { x: number; y: number } | null;
  step(m: Mover, input: MoveInput | null, dt: number, mul?: number, walls?: { x: number; y: number; w: number; h: number }[], env?: { floor: number } | null): void;
  bossStep(b: { x: number; y: number; vx: number; vy: number }, input: MoveInput | null, dt: number, speed: number, pad: number): void;
  startDash(m: Mover, input: MoveInput): boolean;
};

export default Movement;
