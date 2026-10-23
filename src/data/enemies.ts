// 怪物与刷怪节奏

export interface EnemyDef {
  id: string;
  /** 显示名称 */
  name: string;
  /** 基础气血 */
  hp: number;
  /** 移动速度（像素/秒） */
  speed: number;
  /** 接触伤害 */
  contactDamage: number;
  /** 碰撞半径（像素） */
  radius: number;
  /** 死亡掉落的灵气珠数值 */
  xpValue: number;
  /** 占位颜色 */
  color: number;
  /** 死亡时是否掉落精英宝箱 */
  dropsChest?: boolean;
}

export const ENEMY_DEMON_DISCIPLE: EnemyDef = {
  id: 'demon_disciple',
  name: '魔化弟子',
  hp: 12,
  speed: 95,
  contactDamage: 8,
  radius: 18,
  xpValue: 1,
  color: 0xc0504d,
};

export const ENEMY_ELITE: EnemyDef = {
  id: 'demon_elite',
  name: '魔化执事',
  hp: 180,
  speed: 80,
  contactDamage: 15,
  radius: 30,
  xpValue: 10,
  color: 0xd4a017,
  dropsChest: true,
};

/** 精英刷新时间表：首次在第 60 秒出现，此后每 90 秒出现一只。 */
export const ELITE_SCHEDULE = { firstAtMs: 60_000, intervalMs: 90_000 } as const;

/** 刷怪节奏 */
export const SPAWN_CURVE = {
  /** 开局刷怪间隔（毫秒） */
  startIntervalMs: 1200,
  /** 最短刷怪间隔（毫秒） */
  minIntervalMs: 250,
  /** 每过 1 秒，间隔缩短的毫秒数 */
  intervalDecayPerSec: 3,
  /** 开局每批数量 */
  startBatch: 2,
  /** 每过 60 秒，每批增加的数量 */
  batchGrowthPerMin: 2,
  /** 每过 60 秒，怪物气血增加的比例 */
  hpGrowthPerMin: 0.2,
  /** 刷怪点距主角的最小距离（像素），保证在屏幕外 */
  minSpawnDistance: 780,
  /** 刷怪点距主角的最大距离（像素） */
  maxSpawnDistance: 900,
} as const;
