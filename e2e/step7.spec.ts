import { expect, test, type Page } from '@playwright/test';
import { GAME_HEIGHT, GAME_WIDTH } from '../src/config/display';
import { ITEM_BY_ID } from '../src/data/itemsData';
import { SHOP_OFFER_POS, SHOP_QUENCH_BTN_POS, SHOP_REFRESH_POS } from '../src/game/ShopOverlay';
import { UPGRADE_CARD_Y } from '../src/game/UpgradeOverlay';
import type { GameScene } from '../src/scenes/GameScene';
import { itemPriceForWave } from '../src/systems/shop';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// Step 7 E2E：修为经验升级、多轮波末淬脉、道具波次通胀、扫空免刷限次与坊市「灵珠淬脉」闭环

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

test('修为经验升级、溢出经验保留与波末多轮淬脉（保底 1 + 每升 1 级 +1，上限 3 次）', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page, '?seed=20260701');
  await pickFirstStarter(page);

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugGrantXp(125);
  });
  await expect.poll(async () => (await readState(page)).level).toBe(3);
  const mid = await readState(page);
  expect(mid.xp).toBe(10);
  expect(mid.xpRequired).toBe(110);
  expect(mid.waveLevelUps).toBe(2);

  await page.evaluate(() => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugFinishWave();
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  const up1 = await readState(page);
  expect(up1.pendingWaveUpgrades).toBe(3);
  expect(up1.xp).toBe(10);
  expect(up1.waveLevelUps).toBe(0);

  await clickLogic(page, 270, UPGRADE_CARD_Y[0]);
  await expect.poll(async () => (await readState(page)).pendingWaveUpgrades).toBe(2);
  expect((await readState(page)).phase).toBe('upgrade');

  await clickLogic(page, 270, UPGRADE_CARD_Y[1]);
  await expect.poll(async () => (await readState(page)).pendingWaveUpgrades).toBe(1);
  expect((await readState(page)).phase).toBe('upgrade');

  await clickLogic(page, 270, UPGRADE_CARD_Y[2]);
  await expect.poll(async () => (await readState(page)).phase).toBe('shop');
  expect((await readState(page)).pendingWaveUpgrades).toBe(0);
  expect(errors).toEqual([]);
});

test('坊市「灵珠淬脉」30/50 递增返回坊市、第 5 波道具通胀与扫空 4 格送免刷每波限 1 次', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page, '?seed=20260702');
  await pickFirstStarter(page);

  await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.debugJumpToWave(5);
    s.debugGrantOrbs(400);
    s.debugFinishWave();
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  await clickLogic(page, 270, UPGRADE_CARD_Y[0]);
  await expect.poll(async () => (await readState(page)).phase).toBe('shop');

  while ((await readState(page)).shopOffers.filter((o) => o.kind === 'xinfa').length === 0) {
    const beforeRefresh = await readState(page);
    await clickLogic(page, SHOP_REFRESH_POS.x, SHOP_REFRESH_POS.y);
    await expect.poll(async () => (await readState(page)).shopRefreshCount).toBe(beforeRefresh.shopRefreshCount + 1);
  }

  const shopBefore = await readState(page);
  expect(shopBefore.wave).toBe(5);
  expect(shopBefore.shopQuenchCount).toBe(0);
  const itemOffers = shopBefore.shopOffers.filter((o) => o.kind === 'xinfa');
  expect(itemOffers.length).toBeGreaterThan(0);
  for (const off of itemOffers) {
    expect(off.price).toBe(itemPriceForWave(ITEM_BY_ID[off.defId].price, 5));
  }

  // 第 1 次灵珠淬脉：花 30 珠进 upgrade -> 选完原样返回 shop（货架不变）
  await clickLogic(page, SHOP_QUENCH_BTN_POS.x, SHOP_QUENCH_BTN_POS.y);
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  const q1 = await readState(page);
  expect(q1.orbs).toBe(shopBefore.orbs - 30);
  expect(q1.shopQuenchCount).toBe(1);

  await clickLogic(page, 270, UPGRADE_CARD_Y[0]);
  await expect.poll(async () => (await readState(page)).phase).toBe('shop');
  const back1 = await readState(page);
  expect(back1.shopOffers).toEqual(shopBefore.shopOffers);

  // 第 2 次灵珠淬脉：花 50 珠
  await clickLogic(page, SHOP_QUENCH_BTN_POS.x, SHOP_QUENCH_BTN_POS.y);
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  const q2 = await readState(page);
  expect(q2.orbs).toBe(back1.orbs - 50);
  expect(q2.shopQuenchCount).toBe(2);

  await clickLogic(page, 270, UPGRADE_CARD_Y[1]);
  await expect.poll(async () => (await readState(page)).phase).toBe('shop');
  await page.screenshot({ path: 'test-results/shop-step7.png' });

  // 扫空 4 格送 1 次免费刷新，并用免费刷新消耗
  for (let i = 0; i < 4; i++) {
    await clickLogic(page, SHOP_OFFER_POS[i].x, SHOP_OFFER_POS[i].y);
    await expect.poll(async () => (await readState(page)).shopOffers[i].sold).toBe(true);
  }
  await expect.poll(async () => (await readState(page)).shopClearBonusUsedThisWave).toBe(true);
  const afterClear = await readState(page);
  expect(afterClear.shopFreeRefreshLeft).toBe(1);

  const orbsBeforeFree = afterClear.orbs;
  await clickLogic(page, SHOP_REFRESH_POS.x, SHOP_REFRESH_POS.y);
  await expect.poll(async () => (await readState(page)).shopFreeRefreshLeft).toBe(0);
  expect((await readState(page)).orbs).toBe(orbsBeforeFree);
  expect(errors).toEqual([]);
});
