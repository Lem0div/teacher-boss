import type { ShotSpec } from '@/lib/types';
export type Gun = { dmg: number; cd: number; count: number; spread: number; speed: number; r: number };
declare const GunLib: { shot<T extends ShotSpec>(basic: T, gun?: Gun): T };
export default GunLib;
