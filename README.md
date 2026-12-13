# 万象界

仙侠单屏竞技场肉鸽游戏：**五行生克轮转（进攻轴）× 道域展开（环境轴）**，20 波短波次围攻。

- 策划案（v5 已锁定）：[docs/design.md](docs/design.md)
- 当前进度：[docs/progress.md](docs/progress.md)
- AI 执行规则：[AGENTS.md](AGENTS.md)

## 技术栈
Phaser 3 + TypeScript + Vite（电脑网页端优先试玩，Capacitor Android 按需构建）。

## 开发与测试流程
本机只写代码并推送工作分支；类型检查、lint、单元测试、构建、Playwright 网页冒烟测试全部在 GitHub Actions 完成。

| 工作流 | 触发方式 | 内容 |
|---|---|---|
| `.github/workflows/ci.yml` | 推送任意分支 | 类型检查 → lint → 单元测试 → 构建 → Playwright 冒烟测试（截图） |
| `.github/workflows/ci.yml` | Actions 手动触发（`workflow_dispatch`） | 可勾选顺带构建 Android debug APK |
| `.github/workflows/pages.yml` | 推送 `main` 或手动触发 | 部署网页预览版到 GitHub Pages（需开启 Pages 与 `ENABLE_PAGES=true`） |

产物在 Actions 运行页面的 Artifacts 中下载：`smoke-screenshot`、`web-dist`（手动开启 APK 时含 `app-debug-apk`）。

### 开启 GitHub Pages 网页试玩
1. 仓库 Settings → Pages → Source 选择 **GitHub Actions**。
2. Settings → Secrets and variables → Actions → Variables，新建 `ENABLE_PAGES`，值为 `true`。
3. 推送 `main` 后（或在 Actions → `Pages` 手动选分支 Run workflow），即可直接在电脑/手机浏览器打开预览链接试玩。

## npm 脚本（仅供 CI 与云端容器使用）
| 命令 | 作用 |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run test` | Vitest 单元测试 |
| `npm run build` | Vite 构建到 `dist/` |
| `npm run test:e2e` | Playwright 网页冒烟测试 |
