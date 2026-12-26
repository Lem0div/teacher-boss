// 서버(game.js)가 보내주는 데이터 모양
export type Teacher = {
  id: string;
  name: string;
  subject: string;
  color: string;
  hp: number;
  speed: number;
  desc: string;
  phases: string[];
  hidden?: boolean; // 히든 이름만 고를 수 있음
  dummy?: boolean; // 때리기 연습용 허수아비
  levels?: { id: string; name: string; tag: string; desc: string }[]; // 허수아비: 난이도 대신 고르는 단계
  survive?: number; // 무적 보스: 페이즈마다 버틸 시간(초)
  minPhases?: number; // 난이도와 상관없이 정해진 페이즈 수
};
export type ShotSpec = { speed?: number; r?: number; count?: number; spread?: number; range?: number };
export type Skill = ShotSpec & { name: string; cd: number; type?: string; dmg?: number; radius?: number; stat?: string; less?: number; min?: number; always?: number; dur?: number; mul?: number; off?: boolean; icon?: string };
export type Job = {
  id: string;
  name: string;
  role: string;
  level: number;
  build?: number; // 빌더: 블록 8개 (shared/builder.js)
  hidden?: string; // 이 이름인 사람만 쓸 수 있는 히든 직업
  color: string;
  hp: number;
  move: number;
  desc: string;
  basic: Skill;
  q: Skill;
  e: Skill;
  ult: { name: string; desc: string; type: string; max: number; radius?: number; cd?: number };
};
export type Diff = {
  id: string;
  name: string;
  tag: string;
  desc: string;
  phases: number;
  coop: boolean;
  minPlayers: number;
};
export type Config = {
  W: number;
  H: number;
  PLAYER_R: number;
  HIT_R: number;
  MAX_LIVES: number;
  MAX_PLAYERS: number;
  DASH_CD: number;
  BOSS_R: number;
  REVIVE_R: number;
  PAD_R: number;
  SEAL_LIMIT: number;
};
export type Meta = { teachers: Teacher[]; jobs: Job[]; diffs: Diff[]; config: Config };

// 리더보드 한 줄 (leaderboard.js)
export type LeaderRow = {
  score: number;
  rank: string;
  won: boolean;
  diff: string;
  teacherId: string;
  time: number;
  at: number;
  players: { name: string; job: string }[];
};

export const sec = (ms: number) => `${+(ms / 1000).toFixed(1)}초`;

// 난이도 색
export const DIFF_COLOR: Record<string, string> = { quiz: '#3dbf6e', mid: '#f59f2a', final: '#e8475f', s1: '#3dbf6e', s2: '#f59f2a', s3: '#e8475f', inf: '#8a63d2' };
