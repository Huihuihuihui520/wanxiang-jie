import { expect, test, type Page } from '@playwright/test';
import { GAME_HEIGHT, GAME_WIDTH } from '../src/config/display';
import { BREAKTHROUGH_CARD_Y } from '../src/game/BreakthroughOverlay';
import { UPGRADE_CARD_Y } from '../src/game/UpgradeOverlay';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// Step 9 E2E：W4/W9/W14 三大渡劫 Boss 登场、双煞独存狂暴、击杀清屏过波与 W20 22000 HP 校准

reportFailures();

async function clickLogic(page: Page, lx: number, ly: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * (lx / GAME_WIDTH), box.y + box.height * (ly / GAME_HEIGHT));
}

async function pickFirstStarter(page: Page): Promise<void> {
  await expect.poll(async () => (await readState(page)).phase).toBe('starter');
  await clickLogic(page, 270, 294);
  await expect.poll(async () => (await readState(page)).phase).toBe('combat');
}

async function clearPendingUpgrades(page: Page): Promise<void> {
  while ((await readState(page)).phase === 'upgrade') {
    await clickLogic(page, 270, UPGRADE_CARD_Y[0]);
    await page.waitForTimeout(80);
  }
}

test('W4 赤角妖王与 W9 天雷阵主开场登场且击杀立即清屏过波', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page, '?seed=20260901');
  await pickFirstStarter(page);

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugJumpToWave(4);
  });
  await expect.poll(async () => (await readState(page)).boss?.name ?? '').toBe('赤角妖王');
  const w4 = await readState(page);
  expect(w4.waveDurationMs).toBe(45_000);
  expect(w4.boss?.maxHp).toBe(1100);
  const orbsBeforeW4 = w4.orbs;

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugDamageBoss(1500);
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  const afterW4 = await readState(page);
  expect(afterW4.orbs).toBeGreaterThanOrEqual(orbsBeforeW4 + 16);
  expect(afterW4.level).toBeGreaterThanOrEqual(2);

  await clearPendingUpgrades(page);
  await expect.poll(async () => (await readState(page)).phase).toBe('breakthrough');
  await clickLogic(page, 270, BREAKTHROUGH_CARD_Y[0]);
  await expect.poll(async () => (await readState(page)).phase).toBe('shop');

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugJumpToWave(9);
  });
  await expect.poll(async () => (await readState(page)).boss?.name ?? '').toBe('天雷阵主');
  const w9 = await readState(page);
  expect(w9.waveDurationMs).toBe(55_000);
  expect(w9.boss?.maxHp).toBe(4200);

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugDamageBoss(5000);
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  expect(errors).toEqual([]);
});

test('W14 阴阳双煞双体汇总 HUD、先杀一只狂暴与双杀过波 + W20 22000 HP 校准', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page, '?seed=20260902');
  await pickFirstStarter(page);

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugJumpToWave(14);
  });
  await expect.poll(async () => (await readState(page)).boss?.aliveCount ?? 0).toBe(2);
  const w14 = await readState(page);
  expect(w14.waveDurationMs).toBe(60_000);
  expect(w14.boss?.name).toBe('阴阳双煞');
  expect(w14.boss?.maxHp).toBe(11_600);
  expect(w14.boss?.totalCount).toBe(2);
  expect(w14.boss?.phase).toBe(1);
  expect(w14.boss?.enraged).toBe(false);
  await page.screenshot({ path: 'test-results/w14-twins.png' });

  // 先杀阳煞：阴煞立刻狂暴，但仍在战斗中
  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugDamageBoss(6000, 'boss_twin_yang');
  });
  await expect.poll(async () => (await readState(page)).boss?.aliveCount ?? 0).toBe(1);
  const enragedState = await readState(page);
  expect(enragedState.phase).toBe('combat');
  expect(enragedState.boss?.phase).toBe(2);
  expect(enragedState.boss?.enraged).toBe(true);
  expect(enragedState.boss?.maxHp).toBe(11_600);
  expect(enragedState.boss?.hp).toBeLessThanOrEqual(5800);

  // 再杀阴煞：双杀立即清屏过波进入升级
  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugDamageBoss(6000, 'boss_twin_yin');
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugJumpToWave(20);
  });
  await expect.poll(async () => (await readState(page)).boss?.name ?? '').toBe('飞升劫主');
  expect((await readState(page)).boss?.maxHp).toBe(22_000);
  expect(errors).toEqual([]);
});
