# 代码架构说明（给执行者）

本文说明代码分层和常见扩展方式。开始任务前先读本文与 AGENTS.md。玩法规则见 `docs/design.md`（v4），功法目录见 `docs/techniques-v4.md`，骨架步骤见 `docs/skeleton-v4.md`。

## 分层

| 目录 | 内容 | 是否依赖 Phaser |
|---|---|---|
| `src/data/` | 数值与内容表（功法、分支、器灵、法宝、修为表、路线、单局参数、敌人、宗门） | 否 |
| `src/config/` | 技术参数与性能上限（`limits.ts`） | 否 |
| `src/systems/` | 游戏规则纯函数，必须有单元测试 | 否 |
| `src/game/` | 画面与实体管理（对象池、攻击行为、HUD、面板） | 是 |
| `src/scenes/` | 场景，负责把以上各层串起来 | 是 |
| `tests/unit/` | Vitest 单元测试，只测 `src/systems/` 与 `src/data/` | 否 |
| `e2e/` | Playwright 测试；共用工具在 `e2e/helpers.ts` | — |

## 核心数据流

1. **构筑** `Build`（`src/systems/build.ts`）是局内构筑的唯一真相：主修、副修或专精、境界、功法（第 0 项为核心功法）、法宝与器灵、储备、金丹分支、属性卡次数。所有函数返回新对象。
2. **修为** `ProgressState`（`src/systems/progression.ts`）：击杀直接得修为（`killXp`），`addXp` 返回升级次数、进入的新境界、是否金丹圆满。场景收到“进入新境界”后调用 `setRealm` 扩功法槽，并交给 `RunFlow` 排队突破奖励。
3. **选择流程** `RunFlow`（`src/game/RunFlow.ts`）：开局选主修 → 筑基选副修或专精 → 金丹选核心功法分支 → 升级三选一 → 宝箱。卡池与卡面文字在 `src/systems/choices.ts`。宝箱只给法宝或器灵（`src/systems/chestRewards.ts`，高阶法宝按境界开放）；选法宝先进入换装预览（`previewEquip`），可返回，确认后才替换。没有任何可给时改为普通三选一。渡劫期间宝箱排队（`rewardsDeferred`）。
4. **属性** `computeStatsV4`（`src/systems/stats.ts`）：基础 + 路线（按境界）+ 被动功法 + 属性卡 + 法宝本系增幅；减伤按乘法合并并封顶。
5. **攻击** `TechniqueSystem.sync(build, catalog)` 为每部攻击功法创建行为实例（`src/game/behaviors/`）。参数 = `effectiveAttack`（`src/systems/attackParams.ts`）：层数据 + 金丹分支（只作用于核心）+ 同流派法宝上兼容的器灵。攻击方式变化（如周天把飞剑改为环绕）时重建行为。
6. **伤害** 行为通过 `CombatContext.hitEnemy(enemy, base, source)` 结算。`source` 是 `AttackSource`（流派、伤害来源、气血系数、叠毒、落地半径）。`Combat` 按 `src/systems/damage.ts` 结算：只乘来源功法所属流派的法宝增幅；没有自动状态联动。
7. **毒** 每个敌人有 `poison: PoisonState`（`src/systems/poison.ts`），由 `EnemyManager.update` 按时间结算，毒伤加成由场景传入。
8. **减益与回复**：每个敌人有 `debuffs`（`src/systems/debuffs.ts`）：减速、定身、易伤、降低接触伤害，同类取最大值，按敌人等级（`EnemyDef.rank`）封顶。主角的回复统一走 `GameScene.healPlayer`，受“每秒不超过气血上限 4%”约束（`src/systems/recovery.ts`）；回血丹与气血上限提高用 `restoreHp`，不占上限。护盾 `GameScene.shield` 先于气血承伤，总量不超过气血上限 25%。
9. **副修附加效果** 毒：`Combat` 在主修直接命中时附毒，用 `rateLimit.ts` 的按目标间隔；间隔表在敌人从对象池生成时清空。体：反震写在 `stats.counters`，由 `CounterSystem` 在受伤时结算（各来源独立间隔，反震伤害 `fromTrigger`，不再触发任何效果）。
10. **受伤** `GameScene.damagePlayer` 是唯一的扣血入口（先扣护盾），然后判定自动服药（`src/systems/pills.ts`：结算后仍存活、低于阈值、共享冷却已过，一次一颗），之后调用 `onPlayerHurt`：结算反震，并让装了逆鳞的攻击立即就绪。
11. **金丹分支** 参数在 `BRANCH_PARAMS`（`src/data/branches.ts`），只作用于核心功法；`effectiveAttack` 把它们写进 `AttackExtras`，行为读取。金丹面板只给出 `ACTIVE_BRANCH_IDS` 里已接入运行时的分支。已接入：连锁（投射物弹射）、斩首（`Combat.hitEnemy` 读 `source.execute`，规则在 `src/systems/branchRules.ts`）、余震（`SweepBehavior`）、传染（`ZoneBehavior`）。进入元婴后 `TechniqueSystem.sync` 的 `nascent` 为 true；目前只有连锁、传染用到元婴强化。

## 扩展方式

### 新增一部功法
1. 在对应流派的 `src/data/techniques/sword.ts`、`body.ts` 或 `poison.ts` 新增一个 `TechniqueDef`，并加入文件末尾的数组（`SWORD_TECHNIQUES` 等）：`role`（core / aux / link）、`tags`（missile / orbit / area / zone / passive）、`source`、5 层 `levels`。
   - 攻击功法每层填 `attack`（4 种攻击方式之一，同一功法各层的 `kind` 必须一致）。
   - 被动功法填 `stats`（`StatKeyV4`），受击反震填 `counter`，叠毒填 `poison`，体修气血系数填 `hpDamagePct`。
2. `TECHNIQUES_V4`（`src/data/techniques/index.ts`）会自动汇总。叠毒功法会自动编入 `POISON_SOURCE_INDEX`（最多 16 种来源，超出时单元测试报错）。
3. `tests/unit/data.test.ts` 会检查数据格式与强度锚点。
4. 需要新属性时：在 `StatKeyV4` 中新增，在 `stats.ts` 中计算并在使用处读取，同时补单元测试。

### 新增器灵
1. 在 `src/data/spirits.ts` 新增 `SpiritDefV4`（兼容标签、是否主要形态、`rule`）。
2. 参数类规则在 `attackParams.ts` 的 `applyForm` / `applyModifier` 中实现；运行时规则（弹射、重放等）写入 `AttackExtras`，再由行为读取。
3. 规则接入运行时后，把 id 加入 `ACTIVE_SPIRIT_IDS`，否则不会进入卡池。

- #95体修器灵：山岳通过 `AttackExtras.stamp` 将挥击/脉冲的判定和显示换成朝向目标的140方印（近边从玩家位置起），圆矩形相交使用纯函数 `bodySpirits.inStamp`；同目标定身500ms、间隔2秒，精英/首领走既有定身转减速规则。巨阙放大方印尺寸；余震保存方印快照，后续段不额外定身。
- 山岳135%在效果伤害修正阶段乘到完整伤害上，气血系数、被动气血系数及真实暴击均不漏乘或重复。原生 `SweepBehavior` 保留连击/满劲/血涌的出拳钩子、击退和碰撞；不创建实体碰撞体积。
- 怒目在挥击/脉冲命中前经 `aweHooks` 震慑180内普通敌人，目标保护2秒；共享 `blast` 在反震发出时调用同一钩子，另由伤害修正钩子观察旧被动的反震命中。300ms震慑窗口内普通直伤致死产生60半径/30触发伤害，预算共5次/秒，触发伤害致死不递归。计数、生命代次、临时标记在移除/关场清理。
- 接口边界：旧反震（CounterSystem、金钟罩破盾）没有出手事件，也不调用共享blast，只有实际命中可被效果观察；若其反震范围内没有命中、但180范围内有更远目标，会漏掉该次震慑。架构师在PR #105接受为已知限制，不新增接口或修改禁止范围。
- #95锁龙由每功法一个 `ChainLinks` 驱动，去除重合位置后最多取5节点；最短连通骨架加最近补边，最多5线，避免两两全连。每400ms对命中任意气链的敌人只结算一次完整基础伤害的35%，来源标记触发、不施毒、不暴击、不再引发触发。原生Orbit/Zone行为直接报告节点；同Issue第一部分的临时周天经 `temporary-orbit-nodes/ended` 场景事件与 `effects/spirits/temporaryChains` 接入，独立PR不相互依赖代码。
- 归元的挥击/脉冲用40像素吸引替换击退；持续区域只吸引外侧25像素边缘，按真实局内时间25像素/秒。`Pull` 的场景上下文弱映射保存每帧预算，全功法合计最多30名，同一生命代次目标本帧不重复吸引；精英减半、首领无效，不越过吸引中心。
- 归元仍调用唯一位移入口 `combat.knockback`，为本次请求临时添加最后距离修正，固定吸引不吃击退距离增幅；finally退订。位移来源标记为 `<功法>:guiyuan` 与fromTrigger，避免将吸引再当原拳击退派生碰撞或连锁。
- 锁龙伤害按该攻击参数的完整基础伤害（含气血系数）计算，不借用敌人的毒层或增设叠毒。基础伤害为0的毒区其链伤害也是0；目录未规定替代基数，在PR说明。气链宽度取12像素。跨PR共享文件在集成时保留各自新增条目。
- `chainPullPerf.spec.ts`维持200敌人，5层游龙剑护与落星剑阵装锁龙，预热120帧后采样600帧、每帧推进16ms；计时含辅助毒、敌人移动/毒伤、效果、功法、投射物及绘图命令，排除初始化、统计和GPU渲染。PR记录实际均值/P95/最大值与5节点/5线峰值。
- #95 第一部分：周天保留原功法出手冷却，经 `AttackExtras.zhoutian` 转入 `TemporaryOrbitBehavior`；每次生成的飞剑或区域按真实局内时间存在4秒，同场景跨功法共用6实体上限，超额回收最旧实体。区域仍占 `ZonePool` 的60容量，原生环绕行为保持独立。移除或关场释放自身实体。
- 临时周天逐帧派发场景事件 `temporary-orbit-nodes`（ctx、source、位置数组、基础伤害），销毁时派发 `temporary-orbit-ended`（功法id）。#95第四部分可据此接入锁龙，第一部分不依赖其代码；空节点也通知，以便清空气链。
- 惊鸿经主要形态传入350ms悬停，速度参数乘3、穿透+2、冷却乘1.2；仍由 `ProjectileManager` 分配实体，悬停期间跟随玩家，结束后以当前玩家位置、出手时方向做完整射程的瞬发线段，按沿线距离依序消耗穿透。连珠仍在参数最终阶段覆盖命中数；弹射/折返沿用共用入口，后续线段不重复悬停。单个Graphics绘制当帧闪线，不新增无界持续对象。
- 护宝阵移除目标后派发场景事件 `vault-spirit-chest`；`RunFlow`监听并进入 `openSpiritChest`，场景SHUTDOWN退订，不需要修改GameScene已有Host转发。宝箱队列保留每个奖励的器灵限定标记，延期及重抽均保留；无器灵可选时退回原普通宝箱逻辑。`MapObjectiveSystem`无监听器的独立宿主仍使用既有openChest回调。

- #95毒修器灵：噬魂经 `AttackExtras.swarm` 由 `PoisonSwarm` 驱动原ZoneBehavior中的云/沼。用真实局内时间向最高有效毒层敌人移动75像素/秒，同层取近；同一功法云团接触后融合，母云半径为原始最大半径×1.4、频率×1.3，不复乘增大，保留较晚到期时间。母云跨功法共用3团预算，区域仍占60池，移除器灵还原半径并清空母云登记。
- 跨功法的云团不相互融合：目录未定义异种功法融合后的伤害、叠毒来源和间隔归属，保持各功法结算并在PR中说明；数量预算仍跨功法共享。毒径不蠕动，也不参与母云融合。
- 凝露通过 `dewHooks` 接收区域到期/容量替换通知，挥击/脉冲按其200/250ms显示结束时间通知；融合吸收不重复落珠，卸下/关场不产生新珠。`effects/spirits/ninglu` 有界保存结束记录并在原位置放置5秒紫色菱形毒珠，全场6颗、占共享ZonePool容量，满时替换最旧珠。
- 毒珠踩中仅向第一名敌人施加10层毒，然后刷新其周围150范围内仍有效的毒，不改变其他目标层数/来源，不复活到期毒。器灵施毒使用非功法来源位0，不虚增百毒交汇的不同功法数；毒珠本身不计毒修防御被动的持续伤害区域。
- `poisonSpiritsPerf.spec.ts`：装噬魂与5层万瘴/腐骨毒沼，维持200敌人，预热120帧后采样600帧（每帧16ms）。计时包含辅助毒、敌人移动/毒伤、效果、功法、投射物和绘图命令，排除初始化/采样统计/GPU渲染；PR记录容器实测均值、P95、最大值、母云及区域峰值供集成复测。

### 现有攻击方式
| `kind` | 行为 | 说明 |
|---|---|---|
| `projectile` | `ProjectileBehavior` | 投射物；`targeting`、`landRadius`；运行时支持弹射（连锁、连珠）与折返（归宗）；外形按流派区分 |
| `orbit` | `OrbitBehavior` | 环绕；`knockback` 护身击退，同一敌人有间隔 |
| `sweep` | `SweepBehavior` | 扇形挥击；`collide` 击退碰撞伤害；首领不击退改为减速；分光时左右各挥一次 |
| `pulse` | `PulseBehavior` | 以主角为中心的圆形冲击 |
| `zone` | `ZoneBehavior` | 地面区域：`placement`（脚下、最近的敌人、最密集的敌群）、`burstDamage`、`trail` 移动毒径；全场共用 `ZonePool`（上限 `LIMITS.maxZones`）；同一敌人从本功法受影响的间隔为 `tickMs` |
| `aura` | `AuraBehavior` | 跟随主角的光环，定时结算 |

命中附带的减益写在功法层数据的 `debuff` 上，由 `Combat.hitEnemy` 施加。

### 剑修辅助功法事件（#73 第①段）
- `SwordAux` 适配暴击、剑修直接击杀、实际位移与接触受伤；纯规则在 `systems/swordAux.ts`，参数在功法层数据中。`GameScene` 只接线，暂停时不推进。
- `Combat.movement` 是本帧移动后实际坐标差；撞地图边界不产生路程。《裂空剑气》移动时向反方向发射，静止时索敌；该功法的 `spreadRad` 表示总张角，数量变化后仍均分 60°。每轮投射物共用 `VolleyBudget`，含弹射、折返合计每目标最多两次，投射物回收时释放引用。
- `CombatHooks.onCrit` / `onTechniqueKill` 仅通知实际造成伤害的非触发直接命中，在修为与构筑刷新前同步执行。《明镜剑心》每 500ms 用 `TechniqueSystem.advanceSword(150)` 推进所有剑修行为（复用已有 `advance` 接口）；`fromTrigger` 统一按触发来源结算，不暴击、不吃主修直接增幅、不引发这两个事件。
- 《断水流光》按路程 240px 触发，间隔 400ms；路程余量最多一个阈值，不积累补发债务。剑丝由共用投射物池生成，`maxActive` 限制同来源同时 12 道；无目标时本轮不发射。
- 《剑罡护体》每六次剑修非触发直接击杀凝一层，层数上限按层数据。剑罡预留值包含在 `GameScene.shield` 中，普通护盾仍通过 `gainShield` 共用气血上限 25%。按用户确认采用动态折算：首次用开局杂兵接触伤害预留，真实接触时按减伤、减益后的该次接触伤害重新折算，只保留剩余护盾空间能容纳的完整层；若一击超过全部可用护盾空间，剑罡不能挡下该击。普通伤害只消耗普通护盾，接触由唯一入口 `damagePlayer(amount, true)` 消耗一层并触发三道剑气（300ms 间隔）。层数用一个跟随主角的文字对象显示。
- 裂空剑气与剑罡碎裂剑气速度取 700px/s，流光剑丝取 900px/s；目录未规定这些表现参数。全部实体共用 `LIMITS.maxProjectiles`，护盾数值、伤害仍走全局入口。

### 新增一种攻击行为
1. 在 `src/data/types.ts` 定义参数接口并加入 `AttackParams`。
2. 在 `src/game/behaviors/` 新建一个实现 `AttackBehavior` 的类，并在 `createBehavior` 中加分支。
3. 几何计算写成 `src/systems/` 下的纯函数并加单元测试；伤害一律走 `ctx.hitEnemy`；持续性显示对象必须有上限（`limits.ts`）。

### 体修辅助功法（#73 第②段）
- `BodyAux` 管理功法层数据中的 `timedShield` 与 `lowHpRegen`。`GameScene` 只接线：每帧刷新护盾、计算回复，唯一受伤入口在普通护盾池由正变零时通知破盾；纯规则在 `systems/bodyAux.ts`。没有修改效果注册表、雷劫、丹药或构筑规则。
- 《金钟罩》学会后首次战斗帧就绪，之后按层数据刷新；每帧最多申请一次，无补发债务。护盾通过 `gainShield` 加入普通护盾池，与剑罡共用气血上限 25%。至少成功生成过护盾才会反震，合并的普通护盾池归零时只反震一次（120px，最多 30 目标），再次生成后重新就绪；剑罡单独挡接触不算金钟破盾。伤害 `source: 'counter'`、`fromTrigger: true`，不暴击、不附副修毒、不再次触发。显示只用一个 Graphics，绘制护盾轮廓和短暂破裂环。
- 《不灭战躯》的普通回复计入 `stats.regenPerSec`；只有气血严格低于 40% 时额外增加本功法的一份回复，基础、路线和其他功法回复不翻倍。合计一次调用 `healPlayer`，继续共用每秒气血上限 4% 的预算；暂停不推进。
- 《镇狱威压》为 `kind: 'aura'`、`damage: 0`、`tags: ['aura']`，250ms 一跳、最多 30 目标，减益持续 300ms。零伤害且带减益的光环直接走 `applyDebuff`，不制造命中事件、气血系数伤害、暴击或附毒。首领减速先乘 `bossSlowMul: 0.5`，再按全局规则封顶；同类仍取最大。按 Issue 的明确取舍，目录的“反震与范围易伤”暂用通用 `vulnPct`。
- 《裂地罡风》在共用 `ProjectileManager` 中使用 `MissileParams.wave`：慢速 180px/s（目录未指定速度），宽 70，连续线段判定避免长帧穿透漏判；本帧位移钳制到准确射程尽头 260px，再独立结算半径 75 的炸裂。每道对每个目标沿途一次、炸裂一次；分光也受同来源最多三道约束，沿途和炸裂伤害都乘分光倍率。连珠使用最终命中数与共用弹射入口；归宗保留沿途命中记录，回程不重复命中或再次炸裂。阵图、周天仍按主要形态转换规则替换原攻击。
- 炸裂表现使用 `WaveBursts` 的一个 Graphics 与 `LIMITS.maxWaveBursts` 条有时限的记录；满预算替换最旧表现，完整伤害判定不受显示预算影响。

### 新增一种敌人
1. 在 `src/data/enemies.ts` 定义一个 `EnemyDef`（含修为值 `xpValue`），并加入 `ALL_ENEMIES`（启动时按这张表生成占位纹理）。
2. 普通敌人加入 `SPAWN_TABLE`：`{ def, fromMs, weight }`。会掉宝箱的精英不进 `SPAWN_TABLE`，按 `ELITE_SCHEDULE` 单独刷新。
3. 敌人气血倍率 = 1 + `hpGrowthPerMin` × 分钟 + `hpGrowthQuadPerMin2` × 分钟²（`SPAWN_CURVE`）。

### 毒修辅助功法（#73 第③段）
- `PoisonAux` 监听现有 `kill` 事件、管理百毒计数与尸爆；`GuController` 借用共用投射物池，`CorpsePlague` 借用共用区域池。`GameScene` 仅接生命周期与属性重算。纯规则在 `systems/poisonAux.ts`。
- 《断肠蚀心咒》固定基础伤害为零，层数据的 `poisonBurst` 显式表示按已有每秒毒伤结算；`Combat` 只乘一次法宝、毒修路线、境界与两类易伤，十层起额外乘1.5，毒层、持续时间和来源不变。它不额外套直接命中的破甲倍率，不暴击、不引发其他触发，每波最多50个染毒目标；阵图转换保留该机制并乘一次30%。
- 用户已明确允许 PR #89 所列的两处 `data.test.ts` 适用范围调整：普通毒系攻击仍保留全部强度锚点，显式按已有毒伤结算的咒术由独立测试覆盖；零伤害控制校验不再把该咒术当成控制功法。
- 《金蚕蛊影》精英/首领优先，同优先级选毒层最高者；全场同来源最多3只、同一生命的目标最多附着2只。三秒附着期首跳在0.5秒，恰好六跳，每跳叠2层，期满在65px炸裂且不额外叠毒。宿主提前死亡或被对象池复用时回收；视觉参数初值为120px/s、600px索敌、飞行期最长6秒。主要形态仍按既有转换规则替换投射物。
- `Enemy.generation` 区分对象池生命；`deathPoison` 保存死亡前毒层，含毒到期最后一跳致死的情形。`deathTriggered` 与 `plagueDepth` 区分普通死亡、其他触发与瘟疫自身链，死亡回调同步取快照，不把回收对象留给后续结算。
- 《腐尸瘟疫》死亡回调只排队，`update` 才执行尸爆。队列最多10项，实际爆炸时才扣全场每秒10次预算，防止旧窗口积压挤出新窗口突发。只有瘟疫自身显式链可继续到深度2；其他触发死亡不再引起尸爆或百毒回复。传染按生前毒层乘比例向下取整，并经统一 `applyPoison` 封顶20层。
- `Combat.poisonBudgets` 使已有传染分支、尸体传染和毒水共用每秒40次传染预算；尸爆另共用10次预算。瘟疫毒记录深度，后续毒伤致死不重新开始链；普通功法再次上毒则属于新的独立来源。
- 用户确认：毒水每0.5秒叠1层，持续2秒，不产生额外固定伤害，叠毒同样计入40次预算；重叠毒水按目标间隔500ms。水池本功法最多20片、全场共用 `ZonePool` 的60片上限。池满不生成新水池，但尸爆伤害完整结算。尸爆显示仅一个Graphics与最多 `LIMITS.maxTriggerVisuals` 条短时记录。
- 《百毒护体》每帧统计180px范围内有效染毒敌人，最多15名；用户确认移速按人数/15线性达到该层上限。人数传入 `computeStatsV4`，减伤按乘法合并并封顶60%，重算不会逐帧堆叠，并与限时属性兼容。十层起普通死亡按一秒间隔调用 `healPlayer`，仍共用每秒气血上限4%的回复预算。
- #72 的 PR #85 已合并后补齐《腐骨毒沼》的12/18/24/32/40%毒伤易伤，刷新持续600ms，每跳最多35目标。`poisonVulnPct`/`poisonVulnMs` 同类取最大，与普通易伤相乘，仅提高毒伤。普通毒伤、蛊虫与咒术均读取它；持续毒伤按减益与毒到期边界分段积分，长帧不把过期易伤算满整帧。对象池生成时重置减益、死亡快照与谱系。

## 效果系统（金丹分支、本命神通、器灵运行时规则）
- **事件总线** `RunEvents`（`src/game/RunEvents.ts`），通过 `combat.events` / `GameScene.runEvents` 取得：
  - `hit`：每次 `Combat.hitEnemy` 结算后（含实际伤害、是否暴击、是否击杀）；
  - `kill`：每只敌人死亡一次（任何来源，`enemy` 为刚回收的对象，只能在回调里同步读取）；
  - `hurt`：`damagePlayer` 每次受伤（含护盾承伤，`contact` 表示接触伤害）；
  - `cast`：攻击功法每出手一次（投射物、挥击、脉冲、区域生成）。
  - 嵌套派发最多 `MAX_EVENT_DEPTH` 层；触发伤害仍要标 `fromTrigger`，不再引发触发。
- **伤害修正** `combat.addDamageModifier(fn)`：在易伤、斩首之后、扣血之前调用，用于“对满血敌人 +20%”“对精英 +30%”这类本命神通。
- **暴击覆盖** `combat.addCritOverride(fn)`：直接伤害结算前调用，任一返回 true 时本次为真实暴击（“每第 4 拳必暴击”）。
- **击退** `combat.knockback(enemy, source, dx, dy, distance)`：功法击退的唯一入口（挥击、环绕），先经 `addKnockbackModifier` 修正距离，推开后派发 `knockback` 事件。
- **限时属性** `host.addTimedBuff({ id, durationMs, moveSpeedPct?, damageReductionPct? })` / `removeTimedBuff(id)`（`src/systems/timedBuffs.ts`）：叠加在 `computeStatsV4` 结果上；移速相加，减伤与常驻减伤按乘法合并，总上限 60%；到期自动移除。
- **主动耗血** `host.payHp(amount)`：血涌等“代价”扣血，只扣气血、不经护盾、不派发 `hurt`、不触发反震与自动服药，至少保留 1 点气血，返回实际消耗量（规则 `payHpCost` 在 `src/systems/recovery.ts`）。受到伤害仍只走 `damagePlayer`。
- **金钟罩刷新修正** `host.bodyAux.shieldRefreshBonusMs`：缩短《金钟罩》定时护盾的刷新间隔（下限 2 秒）。
- `PlayerVitals`（`src/game/PlayerVitals.ts`）：回复上限、护盾、受伤顺序、自动回血丹，从 GameScene 拆出。
- **效果** `RunEffect`（`src/game/effects/RunEffect.ts`）：一个文件一个效果，构造时订阅事件，`sync` 时判断当前构筑是否生效，`update` 每帧，`destroy` 退订。
  - 分支放 `src/game/effects/branches/`，本命神通放 `src/game/effects/innate/`，写完加进 `src/game/effects/index.ts` 的 `EFFECT_FACTORIES`；**不在 GameScene 里接线**。
  - 参考写法：`innate/fengRui.ts`（青锋铁剑·锋锐）。
  - 回复走 `host.healPlayer`、护盾走 `host.gainShield`，都受全局上限约束；持续对象的上限写进 `src/config/limits.ts`。
- `ProgressFlow`（`src/game/ProgressFlow.ts`）：修为入账、进入新境界、金丹圆满、渡劫成功，从 GameScene 拆出。

### 剑修金丹分支（#81）

- 斩首元婴效果在所有神通完成 `sync` 后登记最终伤害观察者：区分“普通敌人仍有气血、低于处决线而被处决”和直接打死，按命中前气血判断半血精英/首领；十字剑芒范围 70、100% 当前核心基础伤害，共用 300ms 间隔。观察值跨同分支的升级同步保留，避免击杀结算刷新构筑时丢掉处决事件。十字显示只复用一个 Graphics。
- 连锁元婴在原投射物结束穿透/射程后复用同一弹丸，先回主角、再回唯一精英/首领；每波与全部弹丸共享两次命中预算，距初次命中至少 250ms，计入四次弹射上限。敌人换生命、分支取消或出现其他敌人时回收，避免把往返延续到不满足条件的局面。
- 剑影每三次核心出手留下一个，金丹四秒、元婴六秒，同屏最多五尊，替换最旧项。每次核心出手所有剑影同步射出一枚次级剑气，共用投射物池，继承最终飞行物核心的速度、射程与穿透；主要形态已改变时取原生飞行参数。伤害 50%/75%；元婴自然消散和超额替换均产生半径 90、100% 伤害的剑波，卸除分支不产生消散伤害。
- 齐射冷却乘 1.35、额外三道；最终数量（含分光）最多九道，沿垂线按 18px 间隔并排、方向相同。每第三次元婴齐射再加三道，单道判定宽度与外形翻倍，普通敌人定身 400ms，精英/首领使用统一 30% 减速。所有弹丸、弹射及归宗仍共用每目标每波两次预算。齐射规则要求最终攻击形态仍为飞行物；主要形态转换后的组合未新增改写入口。
- 剑意相随计入剑修直接命中，触发来源不计数；金丹八次/三柄，元婴六次/五柄，每 100ms 依次贯穿 700×24 线段，120% 核心基础伤害，整组间隔至少 800ms。冷却期间最多保留一个命中阈值，不积累补发债务。元婴每道留下 1500ms 裂隙，每 500ms 一跳、40% 伤害，最多五条，超额替换最旧。剑魄与全部裂隙共用一个 Graphics，不依赖帧率增减伤害。
- 次级剑气、消散剑波、十字剑芒、剑魄及裂隙均为 `fromTrigger`，不暴击、不再触发；连锁是原弹丸的一部分，保留原直接伤害语义。剑影、裂隙、剑墙、剑魄与弹射上限统一在 `limits.ts`，纯护栏在 `systems/swordBranches.ts`，效果在 `effects/branches/sword_*.ts`。
- 段间 100ms、并排间距 18px、十字按半径 70 圆形伤害区配十字显示为目录未指定的表现/几何初值。五项已进卡池，专精五项、非专精四项；按 PR #96 的架构师答复，只更新过时的剑修卡池列表断言，并调整原有面板测试的点击坐标，保留它原先“选中斩首”的断言。

### 体修分支接入与边界（#82）

- 余震由 `SweepBehavior` 按 `systems/bodyBranches.ts` 的计划结算：金丹 400ms/65%，元婴 350ms/65% 与 700ms/85%（第二段半径 ×1.3）。排队时保存本拳含气血系数的基础伤害；余震为 `fromTrigger`，不暴击、不重新触发。待结算数量沿用 `LIMITS.maxDelayedHits`，裂地带最多四处，替换时归还共用 `ZonePool`；取消分支立即清理。
- 反震运行时位于 `effects/branches/body_counter.ts`：护盾承伤与同一拳击退第五个不同生命共用 500ms 门闸。金丹为核心基础伤害的 70%，元婴为 100%，并经 `healPlayer` 回复 3 点、经 `addTimedBuff` 施加两秒 10% 减伤。致命伤不通过反震回复复活，取消分支撤销减伤、圆环与计数。
- 连击由 `effects/branches/body_combo.ts` 与 `systems/bodyCombo.ts` 管理：冷却乘 0.75，金丹两段各 65%，元婴增加 100% 且必暴击的第三段；整套算一次核心出手，段间 120ms 是目录未规定的表现初值。附加段使用独立来源 id，避免重复计入“每第几次核心出手”的计数；第三段按目录的明确例外结算真实直接暴击。易伤只提高体修伤害，最多五层、四秒，同一对象的新生命不继承；精英、首领满层震荡共用两秒门闸。待结算段沿用 `LIMITS.maxDelayedHits`，取消分支即清理。
- 满劲由 `effects/branches/body_fullforce.ts` 与 `systems/bodyFullforce.ts` 管理：每秒 25、每次受伤 15、最多 100；在当前拳命中前只修改该拳副本为 240px/180°/260%，两秒门闸。焦土共用 `ZonePool`，最多两处、三秒六跳，每跳 25 点触发伤害；目录未规定焦土形状，采用本拳的半圆。元婴返还 35、两秒限时减伤封顶 60%，接触普通敌人弹开 45px 并反震 40；精英、首领不弹开。当前玩家没有定身/击退等受控状态，“免疫控制”不需要额外场景入口；取消分支撤销减伤、拳劲显示和焦土。
- [PR #96 架构师回复](https://github.com/Huihuihuihui520/wanxiang-jie/pull/96#issuecomment-6394304077) 已允许更新 `s3b.test.ts` 的过时卡池精确列表，其他已有断言不变。反震、连击、满劲已进入各自适用卡池。
- 血涌使用集成 PR #97 的 `host.payHp`：判定前按当前气血锁定高/低血模式，高血支付 3% 当前气血（不扣盾、不触发受伤/服药），当前拳范围乘 1.35、完整伤害乘 1.45；低血每次命中申请回复 2 点，每拳最多 4 点，再经过全局每秒 4% 的预算。恰好 50% 不耗血、不吸血。元婴低血冷却乘 0.75；高血飞拳射程 300、强化前核心完整基础伤害的 80%，为触发伤害。目录未规定飞拳速度与命中数，暂取 600px/s、命中一个目标，共用投射物池。一次出手中的回复或支付即使跨过 50%，也不切换该拳模式。
- 连击、血涌、满劲的当前拳前置改写通过 `effects/branches/bodyStrike.ts` 挂接到 `SweepBehavior`，只修改该拳副本；满劲与巨阙的范围倍率同时作用于巨拳和焦土，不回写共享参数。原生挥击形态的规则均有 e2e 覆盖；阵图将核心转换为持续区域后不会经过挥击前置钩子，当前未扩展该组合（#82 不允许修改 `ZoneBehavior`），交由后续集成明确兼容规则。

### 斗法法宝本命神通（#84）

- 17 件新增神通各放在 `effects/innate/<法宝 id>.ts`，统一登记在 `EFFECT_FACTORIES`。`shared.innate` 检查主、副法宝槽：卸下时立即退订、清空计数和冷却，撤销限时属性及持续区域；同一装备的升级同步保留进度。原锋锐实现保留。
- 厚皮、盘古开天印、余毒的属性在 `innate.stats`：固定气血先相加，总气血再乘百分比；厚皮在接触减伤之后固定减 1，最低 1；新施加的毒层随当前法宝读取延时。已施加毒层不回滚。
- 疾风只统计最终攻击形态为飞行物的剑修出手（一次齐射算一次），第 4 次通过 `addTimedBuff` 刷新 2 秒加速，换装调用 `removeTimedBuff`。破军按崩山拳出手计数，同一拳的全部目标共用第 4 拳的真实暴击；余震不计为新拳。
- 白虹的易伤只作用于直接伤害，剑域的易伤只作用于剑修直接伤害；均与已有通用易伤取最大值。剑域展开时固定圆心，8 秒一次、持续 3 秒；减速通过可撤销记录保留被覆盖的较弱减速。蛛网与重压同样在失效时撤销自身减速。
- 玄武吐息只读取 `shield - swordAux.reserved` 的普通护盾；只缩短金钟罩刷新间隔（下限由 `BodyAux` 保证），未学金钟罩不会凭空生成护盾。不周山倾读取当前气血计算震波，不扣自身气血。
- `EnemyManager.addPoisonEffect` 为冥火引提供持续毒伤修正与自然消退覆盖；`tickPoison` 的可选 `preserve` 参数默认 false。卸下幽冥灯后恢复自然计时。万毒归源复用持续毒伤修正；引爆来源以 `poison_detonate` 标识识别。炼蛊记住持续毒伤致命的一跳，毒层在该跳到期也计为染毒死亡。
- 星落、炼蛊计数在冷却期间最多保留一个触发阈值，不积累补发债务。所有短时圆环共用一个 Graphics，记录上限 `LIMITS.maxInnateBursts`，超额只替换最旧显示，不丢弃伤害。剑域复用全场 `ZonePool`，单效果上限 `LIMITS.maxInnateDomains`；首个周期从装备时开始计时，暂停不推进。

### 联动功法（#73 第④段）

- 联动功法（role: 'link'）只在对应主副组合下进入选卡池（choices.ts），占副修功法槽（上限 2 部），器灵按副修流派兼容（build.ts）。
- 运行时规则优先写成 src/game/effects/link/<id>.ts，统一登记在 EFFECT_FACTORIES（effects/index.ts），纯规则计算写在 src/systems/linkTechniques.ts。不在 GameScene 中接线。
- 《碧落凝毒剑》（biluo_poison_sword，主剑副毒）：监听 hit 事件；仅剑修飞行物（非触发、kind: 'projectile'）直接命中时叠毒（2/2/3/3/4 层）。目标毒层达到 10 层以上且通过 600ms 目标间隔门闸时，消耗 5 层引爆十字翠绿剑花；触发伤害 = 5 × (10/13/16/20/25)，半径 70，给范围内敌人施加触发伤害并叠 2 层毒。
- 《千机蚀骨针》（qianji_bone_needle，主毒副剑）：监听 hit 与每帧 update；任意敌人毒层达到或刷新到 15 层以上时，在通过 1200ms 目标间隔门闸且距上一轮发射已过 400ms 全局冷却后，从主角背后射出紫金毒骨针刺向目标（优先首领、精英，同级选触发者或更近者）。造成直接伤害（20/28/38/50/65，可暴击），每轮 2/2/3/3/4 枚，并施加 3 秒毒伤易伤（poisonVulnPct: 20/25/30/35/40%）。
- 《重钧破阵剑》（chongjun_pozhen_sword，主剑副体）：剑修飞行物射程 −30%，宽度翻倍（hitRadius: 20, scaleY: 2），并附带气血上限比例伤害（hpDamagePct: 6/7/8/9/10%）；身边 130 像素内有敌人时，每次受击或触发反震，向四周环射 6 道短距重剑（射程 150，伤害 14/20/28/38/50，带 25px 小幅击退，间隔 0.6 秒）。
- 《剑罡裂天拳》（jiangang_lietian_fist，主体副剑）：崩山拳挥出（cast 事件）时边缘同时射出 3 道扇形剑芒（射程 240，伤害 12/17/23/31/42，直接伤害可暴击）；拳罡与剑芒每命中同一精英或首领 1 次叠 1 层印记，使下一拳对该目标的伤害提高（每层 +8/10/12/14/16%，最多 8 层，持续 4 秒）。
- 《腐骨化血掌》（fugu_huaxue_palm，主体副毒）：体修范围与反震功法命中时叠毒（2/3/3/4/5 层）；被拳罡击退的敌人在滑行路径上留下 2.5 秒毒液带（每 0.5 秒毒伤 8/12/16/22/30，每波最多 4 条，计入毒迹上限）；站在毒液带上或周围 180 像素内有染毒敌人时每秒回复气血（1.0/1.5/2.0/2.5/3.5），回复受全局上限约束。
- 《瘟神不坏体》（wenshen_buhuai_body，主毒副体）：站在自己的任意毒修持续区域内时减伤提高（12/15/18/22/26%，走 host.addTimedBuff，计入减伤上限 60%）；每次受到伤害，引燃周围 140 像素内的毒雾，造成“基础伤害（12/18/25/34/45） + 气血上限 × 8%”的毒爆并叠 4 层（间隔 0.5 秒）。

### 毒修金丹分支（#83）

- 四个运行时在 `effects/branches/poison_*.ts`，经效果注册表接入；引爆固定来源 `poison_detonate`，兼容神农鞭的引爆增幅。每波先按毒层排序保存目标及生命代次，最多15名，紫环不继续耗毒或传毒。
- 尸爆保存死亡位置、毒层、链深度的数值快照，与 `CorpsePlague` 共用 `combat.poisonBudgets.corpse`（10次/秒）、`.spread`（40次/秒）及 `poisonAux.nextPlagueDepth`（深度2）。复用预算而不调用该类的私有爆炸方法，避免分支凭空生成瘟疫毒水。两者同时学习时先执行的效果先占预算，未获预算的队列丢弃，不补发。
- 百毒交汇通过伤害修正钩子观察施毒前层数，在命中事件中结算真实溢出；触发来源不再次贡献溢出。只保留不足5层的余数，超过每秒8次的整份喷发丢弃。噬魂按敌人生命代次、不同毒修功法来源位和1.5秒间隔处理，卸下后撤销自身减速。
- 百毒交汇只统计非触发命中的施毒：传染、毒水、尸爆传毒属于触发效果，按全局“触发伤害不再触发”规则，不应再次产生溢出喷发。这是架构师在PR #102明确采纳的语义，无需新增统一施毒入口或修改 `CombatContext`/`CorpsePlague`。
- 毒径行为只向分支效果报告新落点与当前区域。纯函数 `poisonTrail` 以最多30个落点检测2秒前路径的闭环、相交与多边形覆盖，泥潭复用全场60区域池，3秒寿命、2秒间隔、最多3片。泥潭只在生成时叠6层和伤害，不添加目录未指定的持续伤害。元婴扩张取每秒5像素，寿命内半径最多70；站立移速、减伤走现有限时属性，回复走全局回复上限。
- 范围兼容限制：泥潭伤害严格按围成的多边形判定；现有 `ZonePool.isPointInZone` 只支持圆形，其他被动读取泥潭时使用包围圆。#83不允许修改该池，留待集成统一区域形状。五卡分支面板的固定标题间距也沿用现有UI，手机需要复核。
- 容器性能测试 `poisonBranchesPerf.spec.ts`：暂停场景后维持200敌人、毒修专精尸爆并学满层腐尸瘟疫；预热120帧，采样600帧，每帧推进16ms，计时包括辅助毒、敌人移动/毒伤、效果、功法和投射物逻辑及绘图命令，不包括种子死亡/重生、采样统计或GPU渲染。每30帧在计时外制造5次染毒死亡，验证共享尸爆预算始终不超过10；实际结果写入PR，集成与真机另测。

## 平衡护栏
- 能力估算模型 `src/systems/balance.ts`：按参考进度（`src/data/balance.ts`：各时刻的等级、核心层数、法宝品阶）算纯主修核心功法打死普通怪、铁甲魔卫要几击（毒修按瘴气云内的击杀秒数）。不计暴击与辅助功法，是保守的下限估计。
- 护栏测试 `tests/unit/balance.test.ts`：改怪物曲线（`SPAWN_CURVE`）、核心功法、法宝增幅或境界伤害（`LEVEL_DAMAGE_PCT`）后，CI 会指出哪个时间点、哪一系失衡。
- 参考进度来自容器内挂机脚本，真人玩法不同；真机试玩后先修正参考进度，再调数值。

## 约定
- 规则函数不得读取全局状态或调用 `Math.random`，随机数通过 `Rng` 参数传入。
- 对象池：投射物共用 `ProjectileManager`；新的持续性显示对象自行建池，容量写入 `limits.ts`。
- 显示对象只用代码绘制的图形：矢量立绘（美术路线甲，`src/game/art/`）与占位图形（`src/game/textures.ts`）。
  - 立绘是写在 TS 里的 SVG 片段（64×64 视图坐标），`BootScene.preload` 调用 `loadArt` 按显示尺寸栅格化成纹理；纹理键与占位图形相同，占位生成时跳过已有键。画布固定 720×1280 整体缩放，纹理按 1 倍尺寸生成。
  - 纹理边长 = 碰撞直径 × `ART_SCALE`（1.7）。已有立绘：三系主角（`tex-player-<流派>`，`applyBuild` 按主修切换）、全部敌人（魔化弟子、迅影魔、铁甲魔卫、魔化执事、心魔、心魔幻影、青霄护法、青霄掌门、界域主宰）、地面、四种飞行物（细长剑气、拳罡月牙、毒弹、环绕飞剑）。
  - 新增敌人立绘：在 `art/enemies.ts` 的 `ENEMY_ART` 按 `EnemyDef.id` 加一段 SVG，人物默认朝右（主角、敌人都会按方向 `flipX`）。
- 容器内的子对象必须逐个 `setScrollFactor(0)`，否则镜头滚动后点击判定会错位。
- e2e 推进时间时，先把 `scene.elapsedMs` 设为整数再相加；帧时间带小数时，两种相加顺序可能差一个浮点精度。
- e2e 判断敌人是否已死时，在生成下一只敌人之前读取 `isAlive`：被回收的对象会被下一次 `spawn` 复用。
- 面板只有 2 张卡片时，卡片纵坐标是 580、780，不是 `CARD_Y`（3 张卡片）。

## 局内终局与宗门
- `src/game/MapObjectiveSystem.ts`：地图目标的生成、区域显示、计时和奖励接线；规则复用 `src/systems/mapObjectives.ts`，参数在 `MAP_OBJECTIVES`，硬上限为 `LIMITS.maxMapObjectives`。满容量时保留到期条目，腾出位置后继续生成；随机位置距玩家 600～900 像素，在世界内且不与已有区域重叠。
- 灵脉直接调用 `gainXp`，耗尽后淡出；聚灵阵第 15 杀开启，从下一杀起按击杀时玩家位置增加修为；护宝阵第 20 杀移除并调用一次 `flow.openChest()`，器灵保底留给 S3b。`GameScene` 只接线，局结束与 SHUTDOWN 都清理目标。
- `src/game/ObjectiveCompass.ts`：独立于宗门罗盘，预建固定数量箭头，复用 `compassArrow`；目标进入完整视野后隐藏箭头，屏幕外箭头避开顶部 HUD。`debugSpawnObjective` 可指定类型和坐标，`debugState().objectives` 返回状态快照。
- `src/game/RunEnd.ts`：界域主宰（第 15 分钟）、天道清算（第 20 分钟）及横幅预告；规则在 `src/systems/runEnd.ts`。
- `src/game/ResultOverlay.ts`：身死、通关、清算三种结算，悟道点按 `SETTLEMENT` 计算。
- `src/game/SectSystem.ts`：宗门战，**冻结**（`GameScene` 中 `SECTS_ENABLED = false`），代码与单元测试保留。
- `src/game/TribulationSystem.ts`：元婴雷劫。金丹圆满后显示“引劫”按钮（终局 Boss 出现后隐藏）；渡劫 30 秒内按 `TRIBULATION_V4` 定时落雷（预警圈锁定落点，到时判定玩家是否在圈内，雷击按减伤结算），并做心魔侵扰：强化半径内有限数量的普通敌人（`Enemy.speedMul`、`contactMul`），周围敌人太少时补充 `ENEMY_DEMON_PHANTOM`（修为 0、不掉落）。成功后解除强化、清除幻影，场景调用 `completeTribulation` 入元婴。规则在 `src/systems/tribulation.ts`。
- 界域主宰与雷劫：`RunEnd.update` 收到 `tribulationActive` 时推迟出现，雷劫结束后再生成；第 20 分钟清算不顺延。
