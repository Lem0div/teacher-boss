type Basic = { cd: number; dmg?: number; r?: number };
declare const Roll: {
  MAX: number;
  stack(now: number, r: { mul?: number; cube?: boolean }): number;
  shot<T extends Basic>(basic: T, dmg: number, rate: number): T;
  skillRate(rate: number): number;
};
export default Roll;
