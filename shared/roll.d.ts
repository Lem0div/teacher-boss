export type Perk = 'dmg' | 'move' | 'dash' | 'hp';
declare const Roll: {
  MAX: number;
  PERKS: Perk[];
  PERK_NAME: Record<Perk, string>;
  horde(pets?: number): number;
  stack(now: number, r: { mul?: number; cube?: boolean }): number;
  prog(m: number): number; // 만랩까지 0~1
  shot<T extends { cd: number }>(basic: T, rate: number): T;
  skillRate(rate: number): number;
  dmg(perk: Perk, m: number, pvp?: boolean): number;
  move(perk: Perk, m: number): number;
  hp(perk: Perk, m: number, base: number, pvp?: boolean): number;
  dash(perk: Perk, m: number, rate: number): { max: number; cd: number; free: boolean };
};
export default Roll;
