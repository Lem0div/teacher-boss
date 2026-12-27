export type Entry = { d?: string; v?: number | string | boolean; ro?: boolean; fn?: boolean; noarg?: boolean; top?: boolean; word?: boolean; vals?: [string, string][]; attrs?: Schema; item?: Schema };
export type Schema = { [name: string]: Entry };
export type Hint = { r: number; name: string; d: string; v?: number | string | boolean; del: number; put: string };
declare const Script: {
  INF: number;
  lex(src: string, soft: true): [string, string][];
  show(v: unknown): string;
  complete(text: string, schema: Schema): Hint[];
};
export default Script;
