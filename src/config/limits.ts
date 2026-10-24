// 性能上限集中定义（见 docs/design.md 第 12 节），初值需在中端安卓机实测后调整

export const LIMITS = {
  /** 掌门预警圈固定容量，超出时丢弃新预警 */
  maxSectTelegraphs: 16,
  /** 心魔劫预警与落雷显示的固定对象池容量 */
  maxTelegraphs: 24,
  /** 同屏敌人上限 */
  maxEnemies: 250,
  /** 投射物对象池容量 */
  maxProjectiles: 400,
  /** 灵气珠对象池容量 */
  maxSpiritOrbs: 300,
  /** 同屏宝箱对象池容量 */
  maxChests: 5,
  /** 功法触发的震荡冲击特效对象池容量（超出时复用最旧的） */
  maxTriggerVisuals: 8,
  /** 毒瘴最大数量 */
  maxPoisonClouds: 40,
  /** 毒瘴存在时长（毫秒） */
  poisonCloudLifetimeMs: 10_000,
  /** 尸爆传染最大深度 */
  maxCorpseExplosionDepth: 2,
  /** 帧率低于该值时自动降低特效 */
  lowFpsThreshold: 45,
  /** 碰撞空间网格单元边长（像素） */
  spatialGridCellSize: 64,
  // —— v4 新机制上限（docs/techniques-v4.md 第 7 节；S3 接入） ——
  /** 每次出手最多弹射次数 */
  maxBounces: 4,
  /** 延迟再结算（余震等）同时待结算的判定数 */
  maxDelayedHits: 32,
  /** 毒迹同时存在数量 */
  maxPoisonTrails: 30,
  /** 剑影同时存在数量 */
  maxSwordShadows: 10,
  /** 地面持续区域（毒雾、毒迹、阵图）总数 */
  maxZones: 60,
  /** 全场每秒传染次数 */
  maxContagionPerSec: 40,
  /** 全场每秒尸爆次数 */
  maxCorpseBurstsPerSec: 10,
  /** 引爆、尸爆连锁深度 */
  maxChainDepth: 2,
  /** 心魔侵扰：同时被强化的普通敌人 */
  maxDemonEmpowered: 20,
  /** 心魔幻影数量 */
  maxDemonPhantoms: 10,
} as const;
