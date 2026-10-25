import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

// 血涌的代价入口：主动消耗气血不经护盾、不派发 hurt、不触发自动服药，至少保留 1 点
test('payHp：只扣气血、不算受伤、不服药，至少保留 1 点', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    let hurts = 0;
    scene.runEvents.on('hurt', () => hurts++);
    const max = scene.stats.maxHp;
    scene.gainShield(10);
    const shield = scene.shield;
    const pillsLeft = scene.pills.left;
    // 压到服药阈值以下再付代价：受伤会服药，付代价不会
    scene.hp = Math.floor(max * 0.2);
    const before = scene.hp;
    const paid = scene.payHp(3);
    const afterPay = scene.hp;
    scene.hp = 2;
    const clamped = scene.payHp(50);
    return { paid, lost: before - afterPay, shieldKept: scene.shield === shield, hurts, pillsSame: scene.pills.left === pillsLeft,
      clamped, finalHp: scene.hp };
  });
  expect(result).toEqual({ paid: 3, lost: 3, shieldKept: true, hurts: 0, pillsSame: true, clamped: 1, finalHp: 1 });
  expect(errors).toEqual([]);
});
