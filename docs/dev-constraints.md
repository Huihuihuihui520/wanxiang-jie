# 《万象界》v5 游戏开发约束与避坑清单

> 参考 `gamedev-skills/awesome-gamedev-agent-skills`（Apache-2.0）方法论，结合本项目 Phaser 3.90 + TypeScript + 竖屏单屏竞技场肉鸽特点沉淀以下工程约束。**本清单用于约束代码实现，不修改冻结的 [docs/design.md](design.md)。**

---

## 1. 六条核心开发约束

1. **Phaser 3.90 版本钉死（禁止 v4 幻觉 API）**
   - 项目锁定 `phaser@3.90.0`，严禁写入 Phaser 4 专属 API（如 `enableFilters()`、`Mesh2D`、`Phaser.Math.TAU`、`setTintMode()`）。
   - 形状与特效使用 `Phaser.GameObjects.Arc` / `Rectangle` / `Graphics` / 池化精灵实现，注意兼容 WebGL 与 Canvas。

2. **局内状态零泄漏与 `shutdown` 清理**
   - 所有局内可变状态必须在 `Scene.init()` 或纯函数 `create*State()` 中全新创建，**严禁模块级可变单例状态**。
   - 场景在 `create()` 注册的键盘、指针、`events`、`registry` 监听，必须在 `this.events.once('shutdown', ...)` 中统一注销，防止「死亡重开 / 再来一局」触发双倍回调或内存泄漏。

3. **固定视觉层级 `DEPTH`（见 `src/config/depth.ts`）**
   - 严格遵守层级顺序：`竞技场地面 < 地脉道域区域 < 灵珠 < 敌人与主角 < 己方弹道/特效 < 敌方弹幕 < 「危」字红光预警 < 飘字提示 < 顶部 HUD < 坊市/悟道/结算遮罩 < 浮动摇杆`。
   - 保证后期满屏弹幕与特效时，敌方弹幕和 ≥0.6 秒「危」字红光预警永远清晰压在最上层。

4. **纯走位可躲的数学硬约束（因暂不实装闪身）**
   - 任何敌方带红光预警的杀招，都必须满足：
     - 预警时长 `telegraphMs >= 600`；
     - 基础移速下可在预警时间内横移脱离危险区：`(telegraphMs / 1000) * PLAYER_BASE.speed > dangerHalfWidth + PLAYER_BASE.radius + 20`。
   - 该不变量必须写入 `tests/unit/waves.test.ts` 单元测试防回退。

5. **双轴事件来源标签与高频节流**
   - 战斗事件与伤害须标注来源 `origin: 'cycle' | 'domain'`；道域（环境轴）派生出的伤害一律标记 `'domain'`，禁止反向触发相克湮灭或周天计数，防止死循环。
   - 音效、受击闪白、伤害飘字、粒子爆发全部设冷却间隔或池化上限（见 `src/config/limits.ts`），防止核爆清屏瞬间卡顿或破音。

6. **双端输入隔离（电脑键鼠 + 触屏摇杆）**
   - 进入坊市、开域悟道、结算遮罩时必须显式调用 `joystick.setEnabled(false)`，切回战斗时恢复 `true`，避免点击面板按钮误触摇杆。
   - 电脑端鼠标悬停卡片/按钮应给出清晰高亮反馈；Playwright 冒烟测试同步覆盖键盘移动、鼠标点击/拖拽与底部摇杆拖动。

---

## 2. `## Gotchas`（症状 → 原因 → 解法）

- **点击「再来一局」后移动变两倍速或报错操作已销毁对象**
  → 原因：场景重启时旧 `create()` 挂载的监听器或定时器未解绑，或模块级变量残留上一局引用
  → 解法：在 `init()` 重置全部局内状态，在 `this.events.once('shutdown', ...)` 清理管理器并销毁监听器。

- **在坊市点击购买卡片时，背景里的浮动摇杆也跟着激活**
  → 原因：`FloatingJoystick` 全局监听 `scene.input.on('pointerdown')`，遮罩未阻止底层输入或未禁用摇杆
  → 解法：切到非战斗态时立即调用 `joystick.setEnabled(false)`。

- **WebGL 下每帧新建 `Graphics` 或粒子导致帧率骤降**
  → 原因：高频生成并销毁显示对象引发 GC 与 draw-call 飙升
  → 解法：敌人、弹道、灵珠、预警框与特效尽量对象池复用，上限统一收口在 `src/config/limits.ts`。

- **「水→木→火→水」第 4 槽与第 3 槽之间未触发水克火**
  → 原因：只判断了单向 `prev` 克 `next`（火不克水），漏掉了 `next` 克 `prev`（水克火）
  → 解法：策划案明确「水克火」且典例为第 3 槽火接第 4 槽水触发水克火，因此相邻槽位生克中的「克」判定采用双向相克：`COUNTERS[prev] === next || COUNTERS[next] === prev`。

- **相克槽刚好空挥没打到怪就把灵压清零**
  → 原因：在出招瞬间直接清零灵压，而非在首段命中时结算
  → 解法：出招只标记 `armedAnnihilate`，仅当该次出招**首段命中敌人**时才调用 `consumeAnnihilation` 清零灵压并引爆；若完全空挥则保留灵压。

- **点击「再来一局」触发 `scene.restart()` 后界面卡死在战败态**
  → 原因：Phaser 3.90 的 `CameraManager.shutdown()` 会先于用户注册的 `SHUTDOWN` 回调将 `cameras.main` 置为 `undefined`，此时 `shutdown` 里调用 `cameras.main.setScroll(0, 0)` 会抛出异常并打断重启流程
  → 解法：在 `shutdown` 可能触及的场景清理方法中始终对 `scene.cameras?.main` 与 `scene.tweens` 使用可选链防空。
