import type { TechniqueDef } from './types';

// 通用功法

export const GENERAL_TECHNIQUES: readonly TechniqueDef[] = [
  { id: 'sharp_edge', name: '锋芒诀', school: 'general', desc: '每层伤害 +10%', perLevel: { damagePct: 0.1 } },
  { id: 'wind_step', name: '御风步', school: 'general', desc: '每层移速 +8%', perLevel: { moveSpeedPct: 0.08 } },
  { id: 'spirit_gather', name: '纳灵术', school: 'general', desc: '每层拾取范围 +25%', perLevel: { pickupPct: 0.25 } },
  { id: 'tempering', name: '淬体功', school: 'general', desc: '每层气血上限 +20', perLevel: { maxHp: 20 } },
];
