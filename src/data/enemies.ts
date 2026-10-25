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
  /** 击杀获得的修为值（再乘随时间增长的倍率，见 progression.ts） */
  xpValue: number;
  /** 占位颜色 */
  color: number;
  /** 死亡时是否掉落精英宝箱 */
  dropsChest?: boolean;
  /** 敌人等级：决定控制与击退的效果（design.md 7.4 节）；不填为普通敌人 */
  rank?: 'elite' | 'boss';
}

export const ENEMY_DEMON_DISCIPLE: EnemyDef = {
  id: 'demon_disciple',
  name: '魔化弟子',
  hp: 36,
  speed: 95,
  contactDamage: 8,
  radius: 18,
  xpValue: 2,
  color: 0xc0504d,
};

export const ENEMY_SWIFT: EnemyDef = {
  id: 'swift_shade',
  name: '迅影魔',
  hp: 24,
  speed: 170,
  contactDamage: 6,
  radius: 14,
  xpValue: 2,
  color: 0x8e7cc3,
};

export const ENEMY_ARMORED: EnemyDef = {
  id: 'iron_guard',
  name: '铁甲魔卫',
  hp: 150,
  speed: 60,
  contactDamage: 14,
  radius: 24,
  xpValue: 6,
  color: 0x6d7b8d,
};

export const ENEMY_ELITE: EnemyDef = {
  id: 'demon_elite',
  name: '魔化执事',
  hp: 270,
  speed: 80,
  contactDamage: 15,
  radius: 30,
  xpValue: 30,
  color: 0xd4a017,
  dropsChest: true,
  rank: 'elite',
};

/** 心魔：不参与普通刷怪表，不掉落宝箱（S3 心魔侵扰的幻影可复用）。 */
export const ENEMY_HEART_DEMON: EnemyDef = {
  id: 'heart_demon', name: '心魔', hp: 180, speed: 110, contactDamage: 12,
  radius: 22, xpValue: 5, color: 0x9b30ff,
};

/** 心魔幻影：元婴雷劫期间补充，不给修为、不掉落（design.md 6.2 节）；气血按生成时的刷怪倍率 */
export const ENEMY_DEMON_PHANTOM: EnemyDef = {
  id: 'demon_phantom', name: '心魔幻影', hp: 30, speed: 115, contactDamage: 9,
  radius: 18, xpValue: 0, color: 0x9b30ff,
};

/** 宗门战专用敌人：不进普通刷怪表，不掉宝箱。掌门与主宰生成倍率固定为 1。 */
export const ENEMY_SECT_GUARDIAN: EnemyDef = {
  id: 'sect_guardian', name: '青霄护法', hp: 40, speed: 120, contactDamage: 10,
  radius: 20, xpValue: 2, color: 0x4a90d9,
};
export const ENEMY_QINGXIAO_MASTER: EnemyDef = {
  id: 'qingxiao_master', name: '青霄掌门', hp: 4000, speed: 70, contactDamage: 20,
  radius: 40, xpValue: 50, color: 0x1f5fbf, rank: 'boss',
};
export const ENEMY_DOMAIN_LORD: EnemyDef = {
  id: 'domain_lord', name: '界域主宰', hp: 30000, speed: 80, contactDamage: 30,
  radius: 56, xpValue: 0, color: 0x3a2a4a, rank: 'boss',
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
  /**
   * 开局每批数量。2026-10-25 试玩反馈“前期小怪太多、秒杀导致毒层叠不起来”，用户采用方案乙：
   * 数量减半（2→1、每分钟 +2→+1），普通怪基础气血 ×3、铁甲 ×2.5，击杀修为 ×2 保持升级节奏
   */
  startBatch: 1,
  /** 每过 60 秒，每批增加的数量 */
  batchGrowthPerMin: 1,
  /**
   * 每过 60 秒，怪物气血增加的比例（线性项），纯线性。2026-10-25 随基础气血 ×3 从 0.45 降到 0.27：
   * 普通怪实际气血开局为旧值 3 倍，10 分钟约 2 倍，15 分钟与旧值持平；护栏见 tests/unit/balance.test.ts
   */
  hpGrowthPerMin: 0.27,
  /** 怪物气血的加速增长项：气血倍率 = 1 + 线性项 × 分钟 + 本项 × 分钟² */
  hpGrowthQuadPerMin2: 0,
  /** 刷怪点距主角的最小距离（像素），保证在屏幕外 */
  minSpawnDistance: 780,
  /** 刷怪点距主角的最大距离（像素） */
  maxSpawnDistance: 900,
} as const;

/** 全部敌人定义：用于生成占位纹理。新增敌人时加入此表 */
export const ALL_ENEMIES: readonly EnemyDef[] = [
  ENEMY_DEMON_DISCIPLE,
  ENEMY_SWIFT,
  ENEMY_ARMORED,
  ENEMY_ELITE,
  ENEMY_HEART_DEMON,
  ENEMY_DEMON_PHANTOM,
  ENEMY_SECT_GUARDIAN,
  ENEMY_QINGXIAO_MASTER,
  ENEMY_DOMAIN_LORD,
];

/** 普通刷怪表：每次刷怪从“已解锁”的条目中按权重随机选一种（精英另按 ELITE_SCHEDULE 刷新） */
export interface SpawnEntry {
  def: EnemyDef;
  /** 从第几毫秒开始出现 */
  fromMs: number;
  /** 权重，越大越常见 */
  weight: number;
}

export const SPAWN_TABLE: readonly SpawnEntry[] = [
  { def: ENEMY_DEMON_DISCIPLE, fromMs: 0, weight: 6 },
  { def: ENEMY_SWIFT, fromMs: 180000, weight: 3 },
  { def: ENEMY_ARMORED, fromMs: 360000, weight: 2 },
];
