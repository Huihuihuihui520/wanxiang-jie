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
  expect(result.bossIsArt).toBe(false);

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
