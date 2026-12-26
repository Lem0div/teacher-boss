declare const Builder: {
  KEYS: { key: string; name: string; icon: string; color: string }[];
  WORDS: { id: string; text: string; desc: string; color: string }[];
  GAP: number;
  STEPS: number;
  INF: number;
  paint(token: string): [string, string];
};
export default Builder;
