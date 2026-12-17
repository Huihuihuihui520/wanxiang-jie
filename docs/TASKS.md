# 《万象界》v3.0 竖屏 MVP 重构任务进度表

> 每次对话严格只推进 **1 个阶段（Step）**。完成并校验通过（`npx tsc --noEmit` & `npm run build` / GitHub Actions CI 全绿）后打勾并停机，提醒用户新开对话。

## 阶段总览

- [x] **Step 1：安全备份 + 竖屏大场镜头跟随 + 单手浮动摇杆**
  - 前置：创建 `GEMINI.md`、`docs/TASKS.md`，新建备份分支 `refactor/v3-portrait-mvp`。
  - 9:16 竖屏逻辑画布 `540×960`（`Phaser.Scale.FIT` 居中）。
  - 世界边界 `1100×1350` + 清晰像素实体疆界墙，玩家与敌怪不可越界。
  - 主镜头：`setBounds(0, 0, 1100, 1350)`、`setZoom(0.85)`、`roundPixels = true`、`startFollow` 平滑跟随（`0.12`），纵向偏移使主角处于屏幕垂直约 `40%` 偏上位置，避开手指遮挡。
  - 独立 `UiScene` 承载顶部 HUD、下半屏 `40%` 动态浮动摇杆（兼容 WASD / 方向键）与屏外纯红 `#FF1E3C`「危」字边缘闪烁预警箭头。
  - 验收：`tsc --noEmit` & `build` & CI 全绿，竖屏单手走位顺滑不挡主角。

- [x] **Step 2：隔离旧技能 + 5 槽并发五行引擎 + 8 招式 + 限时波次**
  - 原单指针轮转控制器与旧 12 功法移入 `src/_legacy/`。
  - 新建 `src/systems/fiveElementEngine.ts` 与 `src/data/skillsData.ts`，实现 5 槽正五边形并发阵眼、相生喂招、相克湮灭爆、同源加速与 `isDerived: true` 防死循环。
  - 角色周围渲染 5 个悬浮节点与五行连线（相生流动光丝、相克跳动电弧、同源粗光轨）。
  - 实现 8 个无属性基础招式（`W01`–`W08`）与「五行湮灭爆」。
  - 20 波限时生存倒计时（1–19 波倒计时清屏；20 波 Boss 战先用高血量精英占位）及纯逻辑单元测试。

- [x] **Step 3：8 维淬脉属性 + 24 个正负丹药心法数据层**
  - 旧 24 本白板心法移入 `src/_legacy/`。
  - 落地 8 维主属性（气血、护体、身法、力道、灵力、攻速、会心、噬灵）、线性 EHP 护体公式、每秒上限 10 血噬灵吸血节流器。
  - 新建 `src/data/itemsData.ts`，录入 20 个正负丹药/秘籍（`I01`–`I20`）与 4 本极简规则心法（`R01`–`R04`），接通战斗结算链路并严守 `isDerived: true`。

- [x] **Step 4：竖屏单手波间 UI（升级 4 选 1 + 坊市 + 拖拽定阵眼五行）**
  - 旧横屏商店 UI 移入 `src/_legacy/`。
  - 波末「8 维淬脉升级 4 选 1」界面（含灵珠刷新）。
  - 竖屏三段式单手坊市 UI：上区（35%）正五边形阵眼拖拽换序/装卸/2 合 1 升阶/散功/6 灵珠改五行；中区（45%）2×2 防卡手发牌与红绿正负词条；下区（20%）刷新、8 维属性抽屉与「进入下一波」。

- [x] **Step 5：3 次大境界破境 + 第 20 波双阶段 Boss + 性能与体验收尾**
  - 接入第 4/9/14 波过波破境三选一弹窗与规则增益。
  - 实现第 20 波「飞升大劫」双阶段 Boss（P1 弹幕圆环+红光冲锋；P2 <50% 血量激光扫射+召唤瘴妖，杀招预警 >= 0.65s）及完整结算界面。
  - 性能体检：己方投射物对象池上限 `160`（超限优先回收最早 `isDerived` 弹道）、敌弹上限 `120`，排查事件监听泄漏。

## v3.1 迭代阶段总览（体验修复 + 经济成长闭环 + 怪物与渡劫 Boss）

- [x] **Step 6：硬伤 Bug 修复 + 竖屏原生图鉴**
  - 用 `GameScene.restartRun()` 原地重开替代跨场景 `scene.restart()`，彻底修好结算「再来一局」点击无响应。
  - 开局默认改用动态真随机种子（保留 `?seed=` 锁定供测试），修复「随机」五行永远为金与固定开局发牌问题。
  - 将 `CodexModal.ts` 重写为 `540×960` 竖屏原生清晰大字布局（招式/丹药单列 4 条分页 + 五行上下结构罗盘）。
  - 验收：`tsc --noEmit` & `build` & CI 全绿；E2E 验证连续重开 2 次以上、`?seed=` 可控与无 `?seed=` 动态随机。

- [x] **Step 7：修为经验升级 + 坊市经济通胀与「灵珠淬脉」闭环**
  - 新增 `src/systems/xp.ts`：杀怪获修为经验（`10/22/60/150`）、顶部 HUD 修为条、每升 1 级波末多 1 次 8 维淬脉升级（保底 1 次、单波上限 3 次）。
  - 道具售价随波次通胀 `1 + (wave - 1) * 0.08`、`I16` 叠层上限改为 `3`、「扫空 4 格送免刷」改为每波限 1 次。
  - 满阶招式智能降权（5 槽有 4 阶降为 `20%`、全 4 阶降为 `0%`，且跳过已满 4 阶同名招式）。
  - 坊市下区新增常驻「灵珠淬脉」（`30 + 20 * count` 灵珠购买 1 次纯正面 8 维升级 4 选 1），并新增 `I21–I23` 生存防御向丹药。
  - 验收：单元测试覆盖修为公式/通胀/限次免刷/智能降权/新丹药，E2E 验证「灵珠淬脉」与多轮升级流程，CI 全绿。

- [x] **Step 8：怪物威胁曲线 + 波末妖潮合围 + 3 种新机制怪**
  - 敌怪移速波次成长 `1 + (wave - 1) * 0.025`，及第 1–19 波最后 15 秒「妖潮合围」（刷怪加速 25% + 环形突袭 6 怪）。
  - 新增 `tri_shooter`（三矢妖巫，W6 起）、`bomber`（赤炎自爆煞，W8 起，700ms 红圈预警自爆）、`warden`（玄盾石傀，W10 起，180px 友军加速减伤光环）。
  - 验收：纯逻辑单测覆盖移速曲线、妖潮触发、自爆预警 `>= 700ms` 与石傀减伤光环（含不自加成），CI 全绿。

- [x] **Step 9：W4/W9/W14 三大特色渡劫 Boss + W20 校准与 Pages 部署**
  - W4/W9/W14 分别实装 `boss_horn_king`（赤角妖王：三连冲锋撞墙晕眩+8 向碎石）、`boss_thunder_lord`（天雷阵主：旋转法柱+红圈瞬移）、`boss_twin_fiends`（阴阳双煞：双体联动+残血狂暴），并校准 W20 `boss_ascension` 至 `22000` HP。
  - 同步优化波末结算与 HUD Boss 血条（兼容双体双煞状态），全流程 CI 绿灯后重新发布 GitHub Pages 试玩版。
  - 验收：单测覆盖三大渡劫 Boss 状态机与预警 `>= 700ms`，E2E 覆盖至少 W4/W14 Boss 登场与双杀/过波流程，CI 全绿。

---

## 已完成阶段改动记录

### Step 1（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #49549531920](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/49549531920)）
- 新增：`GEMINI.md`、`docs/TASKS.md`、`src/scenes/UiScene.ts`、`src/systems/offscreenWarning.ts`、`src/game/OffscreenWarningView.ts`、`tests/unit/offscreenWarning.test.ts`
- 修改：`src/main.ts`、`src/config/display.ts`、`src/config/arena.ts`、`src/config/controls.ts`、`src/scenes/GameScene.ts`、`src/game/PlayerView.ts`、`src/game/JuiceSystem.ts`、`src/game/FloatingJoystick.ts`、`src/game/EnemyAux.ts`、`src/game/EnemyManager.ts`、`src/game/UiTheme.ts`、`src/game/Hud.ts`、`src/game/StartOverlay.ts`、`src/game/ResultOverlay.ts`、`src/game/ShopOverlay.ts`、`src/game/BreakthroughOverlay.ts`、`src/game/CodexModal.ts`、`tests/unit/joystick.test.ts`、`e2e/helpers.ts`、`e2e/smoke.spec.ts`

### Step 2（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #49554664846](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/49554664846)）
- 隔离至 `src/_legacy/`：`cycle.ts`、`artifacts.ts`、`skillParams.ts`、`waves.ts`、`AttackSkillDispatch.ts`、`DeployableSystem.ts`、`GroundAndBeamSystem.ts`、`ProjectileBehaviors.ts`（同步移除 `tests/unit/cycle.test.ts`）
- 新增：`docs/v3-spec.md`、`src/data/skillsData.ts`、`src/data/wavesData.ts`、`src/systems/fiveElementEngine.ts`、`src/game/PentagonNodesView.ts`、`src/game/SkillExecutor.ts`、`tests/unit/fiveElementEngine.test.ts`
- 修改：`GEMINI.md`、`tsconfig.json`、`eslint.config.js`、`src/config/limits.ts`、`src/data/types.ts`、`src/data/shop.ts`、`src/systems/wave.ts`、`src/systems/combat.ts`、`src/systems/shop.ts`、`src/game/AttackTypes.ts`、`src/game/AttackManager.ts`、`src/game/ProjectileSystem.ts`、`src/game/PlayerView.ts`、`src/game/CombatHelper.ts`、`src/game/CombatRuntime.ts`、`src/game/EnemyAux.ts`、`src/game/EnemyManager.ts`、`src/game/OrbManager.ts`、`src/game/Hud.ts`、`src/game/StartOverlay.ts`、`src/game/ShopOverlay.ts`、`src/game/ShopCardFormatter.ts`、`src/game/CodexModal.ts`、`src/game/ResultOverlay.ts`、`src/game/RunDebug.ts`、`src/scenes/GameScene.ts`、`tests/unit/waves.test.ts`、`tests/unit/shop.test.ts`、`tests/unit/juice.test.ts`、`e2e/smoke.spec.ts`

### Step 3（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #49794660328](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/49794660328)）
- 隔离至 `src/_legacy/`：`xinfa.ts`（原 `src/data/xinfa.ts`）、`passiveParams.ts`、`xinfaSystem.ts`（原 `src/systems/xinfa.ts`）（同步移除 `tests/unit/xinfa.test.ts`）
- 新增：`src/data/itemsData.ts`、`tests/unit/statsAndItems.test.ts`
- 修改：`src/config/limits.ts`、`src/data/types.ts`、`src/data/shop.ts`、`src/systems/stats.ts`、`src/systems/combat.ts`、`src/systems/shop.ts`、`src/game/AttackTypes.ts`、`src/game/AttackManager.ts`、`src/game/CombatRuntime.ts`、`src/game/CombatHelper.ts`、`src/game/RunDebug.ts`、`src/game/ShopCardFormatter.ts`、`src/game/BreakthroughOverlay.ts`、`src/game/CodexModal.ts`、`src/scenes/UiScene.ts`、`src/scenes/GameScene.ts`、`tests/unit/shop.test.ts`、`e2e/smoke.spec.ts`

### Step 4（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #49798274900](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/49798274900)）
- 隔离至 `src/_legacy/`：`ShopOverlay.ts`（原 `src/game/ShopOverlay.ts`）
- 新增：`src/systems/upgrade.ts`、`src/game/UpgradeOverlay.ts`、`src/game/ShopPentagonView.ts`、`src/game/ShopStatsDrawer.ts`、`src/game/ShopOverlay.ts`、`tests/unit/upgrade.test.ts`
- 修改：`src/data/types.ts`、`src/data/shop.ts`、`src/systems/shop.ts`、`src/game/ShopCardFormatter.ts`、`src/game/CombatHelper.ts`、`src/game/CombatRuntime.ts`、`src/game/RunDebug.ts`、`src/scenes/UiScene.ts`、`src/scenes/GameScene.ts`、`tests/unit/shop.test.ts`、`e2e/smoke.spec.ts`

### Step 5（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #49802168264](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/49802168264)）
- 新增：`src/data/breakthroughData.ts`、`src/systems/breakthrough.ts`、`src/systems/bossLogic.ts`、`tests/unit/breakthrough.test.ts`、`tests/unit/bossLogic.test.ts`
- 修改：`src/data/types.ts`、`src/data/wavesData.ts`、`src/systems/fiveElementEngine.ts`、`src/systems/wave.ts`、`src/systems/shop.ts`、`src/game/EnemyAux.ts`、`src/game/BossController.ts`、`src/game/EnemyManager.ts`、`src/game/SkillExecutor.ts`、`src/game/ProjectileSystem.ts`、`src/game/AttackManager.ts`、`src/game/JuiceSystem.ts`、`src/game/CombatRuntime.ts`、`src/game/CombatHelper.ts`、`src/game/BreakthroughOverlay.ts`、`src/game/Hud.ts`、`src/game/ResultOverlay.ts`、`src/game/ShopStatsDrawer.ts`、`src/game/ShopOverlay.ts`、`src/game/FloatingJoystick.ts`、`src/game/PlayerInput.ts`、`src/game/RunDebug.ts`、`src/scenes/UiScene.ts`、`src/scenes/GameScene.ts`、`tests/unit/waves.test.ts`、`tests/unit/projectilePool.test.ts`、`tests/unit/shop.test.ts`、`e2e/smoke.spec.ts`

### Step 6（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #50053951866](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/50053951866)）
- 新增：`e2e/step6.spec.ts`
- 修改：`src/systems/rng.ts`、`src/game/RunDebug.ts`、`src/game/PentagonNodesView.ts`、`src/game/PlayerView.ts`、`src/game/PlayerInput.ts`、`src/game/StartOverlay.ts`、`src/game/ResultOverlay.ts`、`src/game/WuXingDiagram.ts`、`src/game/CombatHelper.ts`、`src/scenes/GameScene.ts`、`src/game/UiTheme.ts`、`src/game/CodexModal.ts`、`tests/unit/rng.test.ts`、`e2e/helpers.ts`、`e2e/smoke.spec.ts`

### Step 7（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #50056093039](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/50056093039)）
- 新增：`src/systems/xp.ts`、`tests/unit/xp.test.ts`、`e2e/step7.spec.ts`
- 修改：`src/data/types.ts`、`src/data/itemsData.ts`、`src/data/shop.ts`、`src/data/wavesData.ts`、`src/systems/upgrade.ts`、`src/systems/shop.ts`、`src/game/Hud.ts`、`src/game/UpgradeOverlay.ts`、`src/game/ShopCardFormatter.ts`、`src/game/CodexModal.ts`、`src/game/ShopOverlay.ts`、`src/game/CombatRuntime.ts`、`src/game/CombatHelper.ts`、`src/game/RunDebug.ts`、`src/scenes/GameScene.ts`、`tests/unit/statsAndItems.test.ts`、`tests/unit/shop.test.ts`、`tests/unit/upgrade.test.ts`、`e2e/step6.spec.ts`

### Step 8（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #50058299465](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/50058299465)）
- 新增：`src/systems/enemyMechanics.ts`、`src/game/EnemyMechanicsView.ts`、`tests/unit/enemyMechanics.test.ts`
- 修改：`src/config/limits.ts`、`src/data/types.ts`、`src/data/wavesData.ts`、`src/systems/wave.ts`、`src/systems/xp.ts`、`src/game/EnemyAux.ts`、`src/game/EnemyManager.ts`、`src/game/JuiceSystem.ts`、`src/game/Hud.ts`、`src/game/CombatRuntime.ts`、`src/game/CombatHelper.ts`、`src/game/RunDebug.ts`、`src/scenes/GameScene.ts`、`tests/unit/waves.test.ts`、`tests/unit/xp.test.ts`

### Step 9（分支 `refactor/v3-portrait-mvp`，CI 全绿：[Run #50061059844](https://github.com/Huihuihuihui520/wanxiang-jie/actions/runs/50061059844)）
- 新增：`src/systems/tribulationCommon.ts`、`src/systems/tribulationBoss.ts`、`src/game/TribulationBossView.ts`、`tests/unit/tribulationBoss.test.ts`、`e2e/step9.spec.ts`
- 修改：`src/config/limits.ts`、`src/data/types.ts`、`src/data/wavesData.ts`、`src/systems/wave.ts`、`src/game/EnemyMechanicsView.ts`、`src/game/EnemyManager.ts`、`src/game/Hud.ts`、`src/scenes/GameScene.ts`、`tests/unit/waves.test.ts`、`tests/unit/bossLogic.test.ts`、`tests/unit/xp.test.ts`、`e2e/smoke.spec.ts`、`e2e/step6.spec.ts`
