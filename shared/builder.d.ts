export type Block = { key: string; name: string; icon: string; color: string; type: string; cd: number; dmg?: number; speed?: number; r?: number; count?: number; spread?: number; radius?: number };
declare const Builder: {
  BLOCKS: Block[];
  COMBOS: { id: string; seq: string; name: string; cd: number }[];
  GROW: number;
  INF: number;
  power(ver: number): number;
  KEEP: number;
  GAP: number;
  FORGET: number;
  match(seq: string): number;
  progress(seq: string, combo: string): number;
};
export default Builder;
