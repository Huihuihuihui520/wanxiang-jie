import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

// 矢量立绘（美术路线甲）：主角按主修换立绘，四种杂兵与地面用立绘，其余敌人保留占位图形
test('立绘：主角按主修切换并随移动翻转，杂兵与地面使用立绘纹理', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'poison');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const texSource = (key: string) => {
      const img = scene.textures.get(key).getSourceImage() as HTMLImageElement;
      return { svg: typeof img.src === 'string' && img.src.startsWith('data:image/svg+xml'), w: img.width, h: img.height };
    };
    const player = scene.player.texture.key;
    scene.debugSetBuild({ ...scene.build, main: 'sword' });
    const afterSwitch = scene.player.texture.key;
    return {
      player, afterSwitch,
      heroes: ['sword', 'body', 'poison'].map((s) => texSource(`tex-player-${s}`)),
      enemies: ['demon_disciple', 'swift_shade', 'iron_guard', 'demon_elite'].map((id) => texSource(`tex-enemy-${id}`)),
      ground: texSource('tex-ground'),
      bossIsArt: texSource('tex-enemy-domain_lord').svg,
    };
  });
  expect(result.player).toBe('tex-player-poison');
  expect(result.afterSwitch).toBe('tex-player-sword');
  // 纹理边长 = 碰撞直径 × 1.7（主角半径 22；杂兵 18、14、24、30）
  expect(result.heroes).toEqual(Array(3).fill({ svg: true, w: 75, h: 75 }));
  expect(result.enemies.map((e) => [e.svg, e.w])).toEqual([[true, 62], [true, 48], [true, 82], [true, 102]]);
  expect(result.ground).toEqual({ svg: true, w: 128, h: 128 });
  expect(result.bossIsArt).toBe(true);

  // 键盘向左移动后主角翻转，向右恢复
  await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).scene.resume());
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).player.flipX);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => !(window.__GAME__!.scene.getScene('GameScene') as GameScene).player.flipX);
  await page.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});

test('立绘第二批：心魔、幻影、护法、掌门、界域主宰与四种飞行物使用立绘纹理', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const texSource = (key: string) => {
      const img = scene.textures.get(key).getSourceImage() as HTMLImageElement;
      return { svg: typeof img.src === 'string' && img.src.startsWith('data:image/svg+xml'), w: img.width, h: img.height };
    };
    return {
      enemies: ['heart_demon', 'demon_phantom', 'sect_guardian', 'qingxiao_master', 'domain_lord'].map((id) =>
        texSource(`tex-enemy-${id}`),
      ),
      missiles: {
        sword: texSource('tex-missile-sword'),
        body: texSource('tex-missile-body'),
        poison: texSource('tex-missile-poison'),
        orbitSword: texSource('tex-sword'),
      },
    };
  });
  // 纹理边长 = Math.ceil(半径 × 2 × 1.7)（心魔 22 -> 75、幻影 18 -> 62、护法 20 -> 68、掌门 40 -> 136、主宰 56 -> 191）
  expect(result.enemies).toEqual([
    { svg: true, w: 75, h: 75 },
    { svg: true, w: 62, h: 62 },
    { svg: true, w: 68, h: 68 },
    { svg: true, w: 136, h: 136 },
    { svg: true, w: 191, h: 191 },
  ]);
  // 飞行物尺寸：细长剑气 40×8、拳罡月牙 24×32、毒弹 22×16、环绕飞剑 34×10
  expect(result.missiles.sword).toEqual({ svg: true, w: 40, h: 8 });
  expect(result.missiles.body).toEqual({ svg: true, w: 24, h: 32 });
  expect(result.missiles.poison).toEqual({ svg: true, w: 22, h: 16 });
  expect(result.missiles.orbitSword).toEqual({ svg: true, w: 34, h: 10 });
  expect(errors).toEqual([]);
});
