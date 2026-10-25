// 性能上限集中定义（见 docs/design.md 第 12 节），初值需在中端安卓机实测后调整

export const LIMITS = {
  /** 毒修分支单波/同时存在/每秒触发上限 */
  maxPoisonDetonations: 15,
  maxPoisonMudPits: 3,
  maxPoisonOverflowsPerSec: 8,
  /** 怒目死亡冲击波全场每秒上限 */
  maxAweBurstsPerSec: 5,
  /** 锁龙每功法节点/线段；归元跨功法每帧唯一吸引目标 */
  maxChainNodes: 5,
  maxChainLines: 5,
  maxPullTargetsPerFrame: 30,
  /** 周天：跨功法共享的旋转实体数量 */
  maxZhoutianEntities: 6,
  /** 噬魂母云跨功法共享；凝露毒珠/待结束记录容量 */
  maxMotherClouds: 3,
  maxPoisonPearls: 6,
  /** 连击对单个敌人的体修易伤层数 */
  maxBodyComboStacks: 5,
  /** 满劲的拳劲与同时存在的熔岩焦土 */
  maxFistPower: 100,
  maxScorchedEarth: 2,
  /** 血涌单拳所有目标合计的回复申请上限，仍须走全局回复预算 */
  maxBloodsurgeHealPerPunch: 4,
  /** 本命神通共用的短时圆环显示；满时只替换最旧显示，不丢伤害 */
  maxInnateBursts: 4,
  /** 剑域同一效果最多一个持续区域 */
  maxInnateDomains: 1,
  /** 地图目标与目标罗盘箭头的同时存在上限 */
  maxMapObjectives: 4,
  /** 掌门预警圈固定容量，超出时丢弃新预警 */
  maxSectTelegraphs: 16,
  /** 雷劫预警与落雷显示的固定对象池容量（S3 元婴雷劫使用） */
  maxTelegraphs: 24,
  /** 同屏敌人上限 */
  maxEnemies: 250,
  /** 投射物对象池容量 */
  maxProjectiles: 400,
  /** 裂地罡风尽头炸裂的显示预算；只限制显示，不减少伤害 */
  maxWaveBursts: 3,
  /** 同屏宝箱对象池容量 */
  maxChests: 5,
  /** 反震等震荡特效对象池容量（超出时复用最旧的） */
  maxTriggerVisuals: 8,
  /** 毒瘴最大数量 */
  maxPoisonClouds: 40,
  /** 毒瘴存在时长（毫秒） */
  poisonCloudLifetimeMs: 10_000,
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
  maxSwordShadows: 5,
  /** 金丹剑修分支：剑墙、单波命中、剑魄与裂隙 */
  maxSwordVolley: 9,
  maxSwordVolleyHits: 2,
  maxSwordSouls: 5,
  maxSwordRifts: 5,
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
