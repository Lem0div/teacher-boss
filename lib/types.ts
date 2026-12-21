// 서버(game.js)가 보내주는 데이터 모양
export type Teacher = { id: string; name: string; subject: string; color: string; hp: number; desc: string };
export type Skill = { name: string; cd: number; type?: string };
export type Job = {
  id: string;
  name: string;
  icon: string;
  color: string;
  hp: number;
  move: number;
  desc: string;
  basic: Skill;
  q: Skill;
  e: Skill;
  ult: { name: string; desc: string; type: string; max: number };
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
};
export type Meta = { teachers: Teacher[]; jobs: Job[]; config: Config };

export const sec = (ms: number) => `${+(ms / 1000).toFixed(1)}초`;
