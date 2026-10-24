import { expect, test } from '@playwright/test';
import { ORB_VALUE_GROWTH } from '../src/data/cultivation';
import { ENEMY_ELITE } from '../src/data/enemies';
import type { GameScene } from '../src/scenes/GameScene';

// 灵气珠价值随时间增长：第 10 分钟击杀精英，掉落 = 基础灵气 × (1 + perMin × 10)

test('第 10 分钟击杀精英，灵气按时间倍率掉落', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene'));
  const xp = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const orbs = (scene.orbs as unknown as { orbs: { alive: boolean; value: number }[] }).orbs;
    const total = () => orbs.reduce((sum, orb) => sum + (orb.alive ? orb.value : 0), 0);
    const before = total();
    scene.elapsedMs = 600_000;
    scene.debugSpawnElite();
    const elite = scene.enemies.active.at(-1)!;
    const { x, y, def } = elite;
    if (scene.enemies.damage(elite, elite.hp)) scene.onEnemyKilled(x, y, def, null);
    return total() - before;
  });
  expect(xp).toBeCloseTo(ENEMY_ELITE.xpValue * (1 + ORB_VALUE_GROWTH.perMin * 10));
  expect(errors).toEqual([]);
});
