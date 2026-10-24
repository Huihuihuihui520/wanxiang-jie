import type { School } from './types';

/** 世界宽高比例坐标；每局不放回选位。 */
export const SECT_SLOTS = [
  { xRatio: 0.18, yRatio: 0.15 },
  { xRatio: 0.82, yRatio: 0.15 },
  { xRatio: 0.15, yRatio: 0.50 },
  { xRatio: 0.85, yRatio: 0.50 },
  { xRatio: 0.50, yRatio: 0.88 },
] as const;
export const SECTS_PER_RUN = 1;

export interface SectDef {
  id: string;
  name: string;
  school: School;
  stars: number;
  breachRadius: number;
  /** 圈内累计时长，离圈暂停。 */
  breachHoldMs: number;
  guardianId: string;
  guardianIntervalMs: number;
  guardianBatch: number;
  guardianSpawnRadius: number;
  masterId: string;
  reward: { insights: number; focusBonus: number };
}

export const SECTS: readonly SectDef[] = [{
  id: 'qingxiao', name: '青霄剑宗', school: 'sword', stars: 2,
  breachRadius: 180, breachHoldMs: 20000,
  guardianId: 'sect_guardian', guardianIntervalMs: 2000,
  guardianBatch: 3, guardianSpawnRadius: 420,
  masterId: 'qingxiao_master', reward: { insights: 2, focusBonus: 6 },
}];
