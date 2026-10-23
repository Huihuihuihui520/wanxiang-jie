# 项目进度

## 当前阶段
M0：工程骨架 + 云端 CI + APK 流水线

## 已完成任务
- 2026-10-23 替换为《修仙幸存者》策划案 v2；M0 工程骨架、CI、APK 流水线初版

## 冻结约束（不得改动）
- 框架 Phaser 3.x（TypeScript + Vite），竖屏 720×1280 逻辑分辨率
- 数值数据放在 src/data/*.ts，性能上限放在 src/config/limits.ts
- 单个 .ts 文件不超过 400 行
- 构建与测试只在 GitHub Actions（或云端容器）进行

## 已知问题
- GitHub Pages 部署默认关闭，需按 README 开启

## 下一个任务
M1：移动、浮动摇杆、自动攻击、灵气珠、周天升级、顿悟三选一
