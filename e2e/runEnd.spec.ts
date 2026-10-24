import { expect, test } from '@playwright/test';
import { ENEMY_DOMAIN_LORD } from '../src/data/enemies';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readResult, reportFailures } from './helpers';

// 终局：界域主宰、天道清算与结算面板

reportFailures();

test('第 15 分钟界域主宰降临，固定气血；击杀后结算显示通关', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.elapsedMs = 899_990;
    scene.update(0, 16);
    const lord = scene.enemies.active.find((e) => e.def.id === 'domain_lord')!;
    const spawned = { ...scene.debugState().runEnd, hp: lord.hp };
    const { x, y, def } = lord;
    if (scene.enemies.damage(lord, lord.hp)) scene.onEnemyKilled(x, y, def);
    scene.update(0, 16);
    return { spawned, mode: scene.debugState().mode };
  });
  expect(result.spawned).toMatchObject({ lordSpawned: true, lordKilled: false, hp: ENEMY_DOMAIN_LORD.hp });
  expect(result.mode).toBe('ended');
  const texts = (await readResult(page))!;
  expect(texts).toContain('斩灭界域主宰');
  expect(texts.join('\n')).toContain('通关：40');
  expect(errors).toEqual([]);
});

test('第 20 分钟天道清算强制结算；镜头滚动后点击“再入轮回”可以重开', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.elapsedMs = 1_199_990;
    scene.hp = 1e9;
  });
  await expect.poll(async () => (await readResult(page))?.[0]).toBe('天道清算');
  const texts = (await readResult(page))!;
  expect(texts.join('\n')).toContain('存活：40');
  expect(texts.join('\n')).toContain('通关：0');
  const scroll = await page.evaluate(() => window.__GAME__!.scene.getScene('GameScene').cameras.main.scrollY);
  expect(scroll).toBeGreaterThan(0);
  const box = (await page.locator('#game canvas').boundingBox())!;
  // 按钮位于逻辑坐标 (360, 1280 × 0.78)；重开后先出现主修选择
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.78);
  await expect.poll(() => page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    return scene.debugState().mode === 'insight' && scene.elapsedMs < 60_000;
  })).toBe(true);
  expect(await readResult(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('气血归零显示身死道消与悟道点结算', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).hp = 0;
  });
  await expect.poll(async () => (await readResult(page))?.[0]).toBe('身死道消');
  const texts = (await readResult(page))!;
  expect(texts.some((t) => t.startsWith('炼气一层'))).toBe(true);
  expect(texts.some((t) => t.startsWith('合计悟道点'))).toBe(true);
  expect(errors).toEqual([]);
});
