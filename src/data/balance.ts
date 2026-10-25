import type { RealmV4 } from './progression';
import type { Tier } from './types';

// 平衡护栏的参考进度（tests/unit/balance.test.ts）：某一时刻“正常玩下来”大致的等级、核心功法层数、法宝品阶。
// 2026-10-24 取自容器内挂机脚本（剑主修毒副修，绕圈移动，优先升核心、优先拿法宝）：核心约 3 分钟满层，
// 6 分钟金丹，11～12 分钟元婴，9 分钟前后拿到仙品。真人玩法不同，真机试玩后按实际进度修正本表

export interface BalanceCheckpoint {
  minute: number;
  level: number;
  realm: RealmV4;
  coreLayer: number;
  tier: Tier;
}

export const BALANCE_CHECKPOINTS: readonly BalanceCheckpoint[] = [
  { minute: 2, level: 9, realm: 'lianqi', coreLayer: 4, tier: 'fan' },
  { minute: 5, level: 17, realm: 'zhuji', coreLayer: 5, tier: 'ling' },
  { minute: 10, level: 29, realm: 'jindan', coreLayer: 5, tier: 'xian' },
  { minute: 15, level: 37, realm: 'yuanying', coreLayer: 5, tier: 'xian' },
  { minute: 20, level: 40, realm: 'yuanying', coreLayer: 5, tier: 'shen' },
];

/**
 * 护栏：普通敌人（魔化弟子、迅影魔）与铁甲魔卫最多几击；毒修按站在瘴气云里的击杀秒数。
 * poisonNormalMinSec 是下限：2026-10-25 用户试玩反馈小怪被秒杀、毒层叠不起来，普通怪在瘴气云里至少要撑这么久
 */
export const BALANCE_LIMITS = {
  normalHits: 2,
  armoredHits: 6,
  poisonNormalSec: 3,
  poisonArmoredSec: 8,
  poisonNormalMinSec: 1.2,
} as const;
