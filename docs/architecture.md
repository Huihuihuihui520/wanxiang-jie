# 代码架构说明（给执行者）

本文说明代码分层和常见扩展方式。开始任务前先读本文与 AGENTS.md。

## 分层

| 目录 | 内容 | 是否依赖 Phaser |
|---|---|---|
| `src/data/` | 数值与内容表（法宝、功法、进化、状态、怪物、境界） | 否 |
| `src/config/` | 技术参数与性能上限（`limits.ts`） | 否 |
| `src/systems/` | 游戏规则纯函数，必须有单元测试 | 否 |
| `src/game/` | 画面与实体管理（对象池、行为、HUD、面板） | 是 |
| `src/scenes/` | 场景，负责把以上各层串起来 | 是 |
| `tests/unit/` | Vitest 单元测试，只测 `src/systems/` 与 `src/data/` | 否 |
| `e2e/` | Playwright 冒烟测试 | — |

## 核心数据流

1. `Loadout`（`src/systems/loadout.ts`）记录已装备的法宝与功法及等级，是局内构筑的唯一真相。法宝分主位与辅孔：`artifacts` 中不带 `host` 的在主位，带 `host` 的镶在该主位法宝的辅孔里（作为器灵）；主位的辅孔数为 `sockets ?? socketsPerMain`。
2. 顿悟三选一：`rollChoices` → 玩家选择 → `applyChoice` 得到新 `Loadout`。
3. `computeStats`（`src/systems/playerStats.ts`）由 `Loadout` 中的功法算出 `PlayerStats`。
4. `ArtifactSystem.sync(loadout)` 只为主位法宝创建/升级/销毁行为实例（`src/game/behaviors/`）。辅孔里的器灵先经 `applySpirits`（`src/systems/spirits.ts`）叠加到主法宝参数上；参数之外的效果（命中附伤、反击、触发器）由 `ArtifactSystem.extrasOf(id)` 提供。
5. 行为通过 `CombatContext`（`src/game/CombatContext.ts`）造成伤害：`ctx.hitEnemy(enemy, base, def)`。
6. `Combat.hitEnemy` 统一处理：伤害倍率、暴击、状态联动（`src/systems/damage.ts`）、施加状态（`def.onHit`）、死亡掉落。
7. 持续伤害（灼烧、中毒）由 `EnemyManager.update` 每帧结算。
8. 每次命中或击杀，`Combat` 会发出战斗事件（`CombatEvent`），由 `TriggerSystem` 判定并执行功法的触发效果。持续伤害、身体接触造成的击杀，也会作为“无标签击杀”事件发出。

## 扩展方式

### 新增一件法宝（使用已有行为类型）
1. 在对应流派文件（如 `src/data/artifacts/sword.ts`）新增一个 `ArtifactDef`，5 个等级的参数 `kind` 必须一致，并填写 5 级的 `spirit`（器灵）。
2. 加入该文件导出的数组（如 `SWORD_ARTIFACTS`）。
3. 不需要修改 GameScene。`tests/unit/dataIntegrity.test.ts` 会自动检查数据格式。

### 器灵（辅孔改装）
- 器灵字段见 `SpiritLevel`（`src/data/artifacts/types.ts`）：`countAdd`、`pierceAdd`、`damagePct`、`cooldownPct`、`areaPct` 是参数改装；`maxHpDamagePct`、`counterCooldownMs`、`triggers` 是附加效果。
- 各攻击方式支持哪些参数字段，见 `src/systems/spirits.ts` 的 `SUPPORTED` 表；不支持的字段按“伤害 +12% × 器灵等级”折算，所以任何组合都有效。
- 新增攻击方式时，必须在 `SUPPORTED` 和 `modify` 中补上对应分支，并补单元测试。

### 新增一种法宝行为类型
1. 在 `src/data/artifacts/types.ts` 定义参数接口并加入 `BehaviorParams` 联合类型（已有：projectile、orbit、sweep、pulse）。
2. 在 `src/game/behaviors/` 新建一个实现 `ArtifactBehavior` 的类。
3. 在 `src/game/behaviors/index.ts` 的 `createBehavior` 中加分支。
4. 几何计算（扇形判定、环绕位置等）写成 `src/systems/` 下的纯函数并加单元测试。
5. 遵守 `ArtifactBehavior` 注释中的规则：冷却乘 `cooldownMul`、范围乘 `areaMul`、数量加 `extraProjectiles`、伤害走 `ctx.hitEnemy`。

### 新增一部功法
1. 在对应流派文件（如 `src/data/techniques/body.ts`）新增一个 `TechniqueDef`，`perLevel` 只能使用 `StatKey` 中已有的属性。
2. 需要新属性时：在 `StatKey` 中新增，并在 `src/systems/playerStats.ts` 中计算、在使用处读取，同时补单元测试。

### 新增一部条件型功法
在功法定义中加 `triggers` 数组（类型见 `src/data/techniques/types.ts`）。纯触发型功法的 `perLevel` 可以写 `{}`。

```ts
{
  id: 'example_art', name: '《示例》', school: 'sword', desc: '剑气击杀麻痹之敌时迸发飞剑',
  perLevel: {},
  triggers: [{
    on: 'kill',                                        // 'hit' 命中（目标未死）| 'kill' 击杀
    when: { sourceTag: 'sword', targetStatus: 'paralyze' }, // 可选：来源标签、目标状态、是否暴击（crit）
    chance: 1,                                         // 可选，默认 1
    cooldownMs: 300,                                   // 可选，内置冷却
    effect: { kind: 'burst', count: 2, damagePerLevel: 8, range: 300, speed: 600, tags: ['sword'] },
  }],
}
```

| 效果 `kind` | 字段 | 说明 |
|---|---|---|
| `burst` | count, damagePerLevel, range, speed, tags, color? | 从目标位置向四周均匀发射投射物 |
| `applyStatus` | status, value | 对目标施加状态，**只能用于 `hit` 事件** |
| `shockwave` | radius, damagePerLevel, tags, color? | 在目标位置产生圆形冲击 |
| `heal` | amountPerLevel | 回复主角气血 |

- 名称带 `PerLevel` 的数值都乘以功法层数。
- `targetStatus` 判定的是命中**之前**目标身上的状态。
- 触发效果自身造成的伤害不会再引发任何触发器，因此不用担心连锁失控。
- 体修“气血转攻击”使用属性 `hpToDamagePct`：每 100 点气血上限提高该比例的伤害。

### 新增一种敌人
1. 在 `src/data/enemies.ts` 定义一个 `EnemyDef`，并加入 `ALL_ENEMIES`（启动时会按这张表为每种敌人生成占位纹理）。
2. 普通敌人加入 `SPAWN_TABLE`：`{ def, fromMs: 从第几毫秒开始出现, weight: 权重 }`。每次刷怪从已解锁的条目中按权重随机选择。
3. 会掉宝箱的精英（`dropsChest: true`）不进 `SPAWN_TABLE`，按 `ELITE_SCHEDULE` 单独刷新。
4. 敌人气血倍率 = 1 + `hpGrowthPerMin` × 分钟 + `hpGrowthQuadPerMin2` × 分钟²（`SPAWN_CURVE`）。

### 新增一条进化
1. 在 `src/data/artifacts/evolved.ts` 新增本命仙器（`evolved: true`，`levels` 只有 1 项，不填 `spirit`）。
2. 在 `src/data/evolutions.ts` 新增 `{ base, spirit, key, result }`：`base` 在主位满级、`spirit` 镶在它的辅孔里、`key` 功法 ≥1 层时可进化。
3. 本命仙器必须通过平衡护栏 5：第 10 分钟清怪/秒不低于对应基础法宝 8 级的 1.5 倍（`tests/unit/balance.test.ts`）。新的行为类型要在 `src/systems/balance.ts` 中补估算模型，否则护栏会报“无估算模型”。

## 约定
- 规则函数不得读取全局状态或调用 `Math.random`，随机数通过 `Rng` 参数传入。
- 对象池：投射物共用 `ProjectileManager`；新的持续性显示对象自行建池，容量写入 `limits.ts`。
- 显示对象只用代码绘制的占位图形（`src/game/textures.ts`）。

## 局内终局与宗门（M3）
- `src/game/SectSystem.ts`：宗门破阵、护法、掌门与预警圈；规则在 `src/systems/sect.ts`、`src/systems/masterSkills.ts`。
- `src/game/RunEnd.ts`：界域主宰（第 15 分钟）、天道清算（第 20 分钟）及横幅预告；规则在 `src/systems/runEnd.ts`。
- `src/game/ResultOverlay.ts`：身死、通关、清算三种结算，悟道点按 `SETTLEMENT` 计算。
- 击杀回调 `GameScene.onEnemyKilled` 同步通知宗门与终局系统。宗门奖励、宝箱池满时的宝箱奖励会先进入 `InsightFlow` 的队列，由场景在本帧战斗结束后统一发放，因为进化会替换法宝行为。


## v4 骨架（S1：规则与数据，尚未接入场景）
方案见 `docs/skeleton-v4.md`。S1 的新代码与 v3 并存，S2 切换场景后合并目录、删除 v3 模块。

| 位置 | 内容 |
|---|---|
| `src/data/v4/` | 功法（样板）、金丹分支、器灵、斗法法宝与品阶、40 级修为表、路线属性、丹药、雷劫、地图目标、通用属性卡 |
| `src/systems/v4/build.ts` | 构筑：主修、副修或专精、功法槽与副修上限、金丹分支、法宝换装与器灵迁移、储备与自动补孔 |
| `src/systems/v4/progression.ts` | 修为入账、境界突破事件、金丹圆满暂存、渡劫入账、40 级封顶 |
| `src/systems/v4/attackParams.ts` | 攻击功法最终参数：层数据 + 分支（仅核心）+ 同流派法宝上兼容的器灵；主要形态先结算 |
| `src/systems/v4/stats.ts`、`damage.ts` | 属性（减伤收益递减并封顶）、伤害（只乘本系法宝增幅，无自动联动） |
| `src/systems/v4/poison.ts`、`rateLimit.ts` | 毒层与来源位掩码、引爆；按目标间隔、每秒预算、全局间隔 |
| `src/systems/v4/choices.ts` | 三选一卡池与加权 |
| `src/systems/v4/pills.ts`、`tribulation.ts`、`mapObjectives.ts` | 自动服药、元婴雷劫与终局时序、灵脉、聚灵阵、护宝阵 |
| `tests/unit/v4/` | 上述模块的单元测试与强度锚点、升级节奏估算 |
