# 第三方开源参考与素材登记

按 [AGENTS.md](../AGENTS.md) 第 4 节要求登记参考与使用的宽松许可证内容：

| 项目名称 | 仓库 / 来源链接 | 许可证 | 使用 / 参考文件 | 说明 |
|---|---|---|---|---|
| SNKRX | https://github.com/a327ex/SNKRX | MIT | `src/systems/spring.ts`、`src/game/JuiceSystem.ts`、`src/game/EnemyAux.ts` | 参考阻尼弹簧形变（`spring.lua` / `hitfx.lua`）、SpawnMarker 闪烁出生预警、HitCircle 白闪与碎裂粒子手感设计（TypeScript 原创实现） |
| awesome-gamedev-agent-skills (`game-feel`) | https://github.com/gamedev-skills/awesome-gamedev-agent-skills | Apache-2.0 | `docs/dev-constraints.md`、`src/systems/juice.ts`、`src/game/JuiceSystem.ts` | 参考分级反馈、`trauma²` 平滑震屏与真实时间顿帧规则 |
| Google Flow Music | https://www.flowmusic.app/ | 用户账号生成 | `public/audio/bgm-battle.m4a`、`public/audio/bgm-shop.m4a` | 由项目负责人账号在 Google Flow Music 生成的仙侠纯音乐战斗与坊市 BGM |
| nb3-pixel-character-craft | https://github.com/cayden970207/nb3-pixel-character-craft | CC0-1.0 / MIT | `public/assets/sprites/hero_walk.png` | 使用 CC0 俯视 4 向 2-Bone IK 白模与仙侠风格母版，在 Google Flow 生成后经 MIT 工具脚本无损切图并镜像合图的主角 4×8 行走精灵表 |
| pixelfx | https://github.com/patch-gg/pixelfx | MIT | `public/assets/vfx/*.png`、`scripts/pixelfx-xianxia/*.js` | 使用 `pixelfx` 原生双缓冲渲染引擎（色彩 + 加法光晕 + 粒子池 + 光影），结合自研俯视仙侠生成器渲染全套 34 张透明像素技能/投射物/五行湮灭精灵表 |
