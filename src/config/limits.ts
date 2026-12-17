// 性能与防死循环硬上限集中定义（v2.0 规范，所有持久/派生对象均受池化上限约束）

export const LIMITS = {
  /** 同屏敌人上限 */
  maxEnemies: 200,
  /** 己方投射物对象池上限（超限 FIFO 优先回收 isDerived=true） */
  maxProjectiles: 160,
  /** 敌方弹幕上限 */
  maxEnemyBullets: 120,
  /** 单发弹道全局撞壁反弹硬上限（含 P11 借壁回旋） */
  maxWallTriggersPerProjectile: 7,
  /** 投射物最大存活时间（ms） */
  maxProjectileLifetimeMs: 5000,
  /** 金词条单拍全局清弹上限 */
  maxGoldClearPerCast: 6,
  /** 玄镜轮（S08）同屏上限 */
  maxMirrors: 2,
  /** 太阴涡（S10）同屏上限 */
  maxVortices: 2,
  /** 星轨仪（S15）同屏上限 */
  maxTurrets: 2,
  /** 引雷针（S07）同屏插针上限 */
  maxRods: 3,
  /** 地面留场区域上限（蒸爆/滞灵渊/焦坑/残痕） */
  maxGroundZones: 4,
  /** 场上青露/回春露拾取上限 */
  maxSpiritDews: 8,
  /** 场上血灵露拾取上限 */
  maxBloodDews: 6,
  /** 场内掉落灵珠上限 */
  maxOrbs: 200,
  /** 敌方「危」字红光预警上限 */
  maxTelegraphs: 24,
  /** 赤炎自爆煞 700ms 红圈引爆池上限 */
  maxBomberHazards: 16,
  /** 天雷阵主（W9）同屏雷纹法柱上限 */
  maxThunderPillars: 3,
  /** 周天法宝槽位数量 */
  maxCycleSlots: 5,
  /** 灵压叠加层数上限 */
  maxSpiritPressure: 5,
  /** 非空槽最小轮转间隔（ms） */
  minSlotIntervalMs: 180,
  /** 空槽最小轮转间隔（ms） */
  minEmptySlotIntervalMs: 120,
  /** 护盾上限占最大气血比例 */
  shieldMaxHpRatio: 0.5,
  /** 护盾被敌击碎后锁盾时长（ms） */
  shieldBreakLockMs: 1500,
  /** 单波直接治疗软上限占最大气血比例 */
  waveHealSoftCapRatio: 0.6,
  /** 噬灵吸血每秒硬上限（血量） */
  maxLifestealPerSec: 10,
  /** 噬灵吸血滑动节流窗口（ms） */
  lifestealWindowMs: 1000,
  /** 玩家最大气血保底（防止负气血丹药扣至 <= 0） */
  minPlayerMaxHp: 20,
  /** 碰撞空间网格单元边长（像素） */
  spatialGridCellSize: 64,
  /** 像素技能特效精灵对象池上限 */
  maxPixelVfxSprites: 64,
  /** 帧率低于该值时降低非关键特效 */
  lowFpsThreshold: 45,
} as const;
