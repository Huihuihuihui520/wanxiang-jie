# 修仙幸存者（暂定名）

竖屏单手修仙肉鸽割草游戏（类《吸血鬼幸存者》），Android 平台。

- 设计蓝图：[docs/design.md](docs/design.md)
- 当前进度：[docs/progress.md](docs/progress.md)
- AI 执行规则：[AGENTS.md](AGENTS.md)

## 技术栈
Phaser 3 + TypeScript + Vite，Capacitor 打包 Android。

## 开发流程
本机只写代码并推送工作分支；类型检查、lint、单元测试、构建、冒烟测试、APK 打包全部在 GitHub Actions 完成。

| 工作流 | 触发 | 内容 |
|---|---|---|
| `.github/workflows/ci.yml` | 推送任意分支 | 类型检查 → lint → 单元测试 → 构建 → Playwright 冒烟测试（截图）→ debug APK |
| `.github/workflows/pages.yml` | 推送 main | 部署预览版到 GitHub Pages（需先开启，见下） |

产物在 Actions 运行页面的 Artifacts 中下载：`smoke-screenshot`、`app-debug-apk`。

### 开启 GitHub Pages 预览
1. 仓库 Settings → Pages → Source 选择 **GitHub Actions**。
2. Settings → Secrets and variables → Actions → Variables，新建 `ENABLE_PAGES`，值为 `true`。

注意：私有仓库使用 Pages 需要 GitHub Pro / Team 等付费方案。

## npm 脚本（仅供 CI 与云端容器使用）
| 命令 | 作用 |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run test` | Vitest 单元测试 |
| `npm run build` | Vite 构建到 `dist/` |
| `npm run test:e2e` | Playwright 冒烟测试 |
