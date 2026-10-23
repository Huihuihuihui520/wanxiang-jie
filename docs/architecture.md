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

1. `Loadout`（`src/systems/loadout.ts`）记录已装备的法宝与功法及等级，是局内构筑的唯一真相。
2. 顿悟三选一：`rollChoices` → 玩家选择 → `applyChoice` 得到新 `Loadout`。
3. `computeStats`（`src/systems/playerStats.ts`）由 `Loadout` 中的功法算出 `PlayerStats`。
4. `ArtifactSystem.sync(loadout)` 为每件法宝创建/升级/销毁一个行为实例（`src/game/behaviors/`）。
5. 行为通过 `CombatContext`（`src/game/CombatContext.ts`）造成伤害：`ctx.hitEnemy(enemy, base, def)`。
6. `Combat.hitEnemy` 统一处理：伤害倍率、暴击、状态联动（`src/systems/damage.ts`）、施加状态（`def.onHit`）、死亡掉落。
7. 持续伤害（灼烧、中毒）由 `EnemyManager.update` 每帧结算。

## 扩展方式

### 新增一件法宝（使用已有行为类型）
1. 在对应流派文件（如 `src/data/artifacts/sword.ts`）新增一个 `ArtifactDef`，8 个等级的参数 `kind` 必须一致。
2. 加入该文件导出的数组（如 `SWORD_ARTIFACTS`）。
3. 不需要修改 GameScene。`tests/unit/dataIntegrity.test.ts` 会自动检查数据格式。

### 新增一种法宝行为类型
1. 在 `src/data/artifacts/types.ts` 定义参数接口并加入 `BehaviorParams` 联合类型（已有：projectile、orbit、sweep、pulse）。
2. 在 `src/game/behaviors/` 新建一个实现 `ArtifactBehavior` 的类。
3. 在 `src/game/behaviors/index.ts` 的 `createBehavior` 中加分支。
4. 几何计算（扇形判定、环绕位置等）写成 `src/systems/` 下的纯函数并加单元测试。
5. 遵守 `ArtifactBehavior` 注释中的规则：冷却乘 `cooldownMul`、范围乘 `areaMul`、数量加 `extraProjectiles`、伤害走 `ctx.hitEnemy`。

### 新增一部功法
1. 在对应流派文件（如 `src/data/techniques/body.ts`）新增一个 `TechniqueDef`，`perLevel` 只能使用 `StatKey` 中已有的属性。
2. 需要新属性时：在 `StatKey` 中新增，并在 `src/systems/playerStats.ts` 中计算、在使用处读取，同时补单元测试。

### 新增一条进化
1. 在 `src/data/artifacts/evolved.ts` 新增本命仙器（`evolved: true`，`levels` 只有 1 项）。
2. 在 `src/data/evolutions.ts` 新增 `{ base, key, result }`。

## 约定
- 规则函数不得读取全局状态或调用 `Math.random`，随机数通过 `Rng` 参数传入。
- 对象池：投射物共用 `ProjectileManager`；新的持续性显示对象自行建池，容量写入 `limits.ts`。
- 显示对象只用代码绘制的占位图形（`src/game/textures.ts`）。
