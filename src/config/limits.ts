// 性能上限集中定义（见 docs/design.md 第 7 节）

export const LIMITS = {
  /** 同屏敌人上限 */
  maxEnemies: 200,
  /** 投射物对象池上限 */
  maxProjectiles: 300,
  /** 单发弹道触壁穿墙或反弹上限 */
  maxWallTriggersPerProjectile: 2,
  /** 地面残剑等召唤物上限 */
  maxRemnantSwords: 12,
  /** 地面持续区域上限 */
  maxZones: 40,
  /** 护身环绕飞剑上限 */
  maxOrbitBlades: 18,
  /** 延迟陨星预警圈上限 */
  maxDelayedMeteors: 12,
  /** 同屏连锁电弧上限 */
  maxChainArcs: 16,
  /** 场内掉落灵珠上限 */
  maxOrbs: 200,
  /** 敌方「危」字红光预警上限 */
  maxTelegraphs: 24,
  /** 周天法宝槽位数量 */
  maxCycleSlots: 5,
  /** 灵压叠加层数上限 */
  maxSpiritPressure: 5,
  /** 碰撞空间网格单元边长（像素） */
  spatialGridCellSize: 64,
  /** 帧率低于该值时降低非关键特效 */
  lowFpsThreshold: 45,
} as const;
