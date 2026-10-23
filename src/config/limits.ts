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
} as const;
