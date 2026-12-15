# 《万象界》v3.0 竖屏 MVP 重构执行规范

- **技术栈与画布**：Phaser 3.90 + TypeScript + Vite；9:16 竖屏 `540×960`（`Phaser.Scale.FIT`），竞技场世界 `1100×1350`，`UiScene` 独立顶层 UI。
- **严禁读取隔离目录**：旧逻辑移入 `src/_legacy/` 后，**严禁在任何后续对话中读取 `src/_legacy/`**。
- **唯一真相来源**：所有 v3.0 数值与规则以 `docs/v3-spec.md` 为唯一真相来源（不改动旧版 `docs/design.md`）。
- **严禁擅自加戏**：严格按冻结数值与规则实现，禁止私自添加道域、复杂状态机或未提及的新技能。
- **命名与版权红线**：严禁出现任何网络小说独创专有名词，只使用文档指定名称。
- **防无限循环底线**：所有派生伤害或弹道（湮灭爆、溢压灵弹、剑气等）必须标记 `isDerived: true`，严禁触发相生喂招、相克装填/引爆或二次衍生。
- **代码规范**：数值放 `src/data/*.ts`，纯规则放 `src/systems/`（配单元测试），上限放 `src/config/limits.ts`，单 `.ts` 文件严禁超 400 行。
- **单步推进与校验**：每次对话先读 `@docs/TASKS.md`，严格只完成 1 个 Step；每次改完必须跑 `npx tsc --noEmit` 与 `npm run build` 0 报错（8GB 本机受 `AGENTS.md` 限制禁止本地跑 npm，统一通过推送触发 GitHub Actions CI 校验 `typecheck`/`lint`/`test`/`build`/`test:e2e` 0 报错）。
- **收尾停机**：CI 全绿后更新 `docs/TASKS.md` 勾选当前 Step 并记录改动文件，随即停止工作并按模板提醒用户新开对话。
