import { expect, test, type Page } from '@playwright/test';
import { ARENA } from '../src/config/arena';
import { CAMERA_CONFIG, GAME_HEIGHT, GAME_WIDTH } from '../src/config/display';
import { BREAKTHROUGH_CARD_Y } from '../src/game/BreakthroughOverlay';
import { RESULT_RESTART_BTN_POS } from '../src/game/ResultOverlay';
import { SHOP_NEXT_BTN_POS, SHOP_OFFER_POS, SHOP_STATS_BTN_POS } from '../src/game/ShopOverlay';
import { ELEM_PICK_X, ELEM_PICK_Y, PENTAGON_NODE_POS } from '../src/game/ShopPentagonView';
import { STATS_DRAWER_CLOSE_POS } from '../src/game/ShopStatsDrawer';
import { UPGRADE_CARD_Y, UPGRADE_REFRESH_BTN } from '../src/game/UpgradeOverlay';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// Step 4 竖屏冒烟测试：大场跟随、浮动摇杆、波末淬脉升级 4 选 1、竖屏三段式坊市、拖拽换序与改五行

reportFailures();

async function clickLogic(page: Page, lx: number, ly: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * (lx / GAME_WIDTH), box.y + box.height * (ly / GAME_HEIGHT));
}

async function dragLogic(page: Page, x1: number, y1: number, x2: number, y2: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * (x1 / GAME_WIDTH), box.y + box.height * (y1 / GAME_HEIGHT));
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * (x2 / GAME_WIDTH), box.y + box.height * (y2 / GAME_HEIGHT), { steps: 10 });
  await page.mouse.up();
}

async function pickFirstStarter(page: Page, pickMetal = false): Promise<void> {
  await expect.poll(async () => (await readState(page)).phase).toBe('starter');
  if (pickMetal) await clickLogic(page, 138, 136);
  await clickLogic(page, 270, 294);
  await expect.poll(async () => (await readState(page)).phase).toBe('combat');
}

test('竖屏大场镜头跟随与下半屏 40% 浮动摇杆、键盘、静音开关正常', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page);
  const pre = await readState(page);
  expect(pre.phase).toBe('starter');
  expect(pre.starterChoices).toHaveLength(3);
  for (const id of pre.starterChoices) expect(id).toMatch(/^W0[1-8]$/);

  await pickFirstStarter(page, true);
  const start = await readState(page);
  expect(start.wave).toBe(1);
  expect(start.remainingWaveMs).toBeLessThanOrEqual(25_000);
  expect(start.slotElements).toEqual(['metal', 'water', 'wood', 'fire', 'earth']);
  expect(start.edges).toHaveLength(5);
  expect(start.stats.moveSpeed).toBe(225);
  expect(start.x).toBe(ARENA.centerX);
  expect(start.y).toBe(ARENA.centerY);
  expect(start.slots[0]?.defId).toBe(pre.starterChoices[0]);
  expect(start.slots[0]?.element).toBe('metal');

  const camInfo = await page.evaluate(() => {
    const cam = (window.__GAME__!.scene.getScene('GameScene') as GameScene).cameras.main;
    return { zoom: cam.zoom, roundPixels: cam.roundPixels, scrollX: cam.scrollX, scrollY: cam.scrollY };
  });
  expect(camInfo.zoom).toBeCloseTo(CAMERA_CONFIG.zoom);
  expect(camInfo.roundPixels).toBe(true);

  await clickLogic(page, 500, 19);
  await expect.poll(async () => (await readState(page)).muted).toBe(true);
  await clickLogic(page, 500, 19);
  await expect.poll(async () => (await readState(page)).muted).toBe(false);

  const box = (await page.locator('#game canvas').boundingBox())!;
  const topX = box.x + box.width * 0.5;
  const topY = box.y + box.height * 0.45;
  await page.mouse.move(topX, topY);
  await page.mouse.down();
  await page.mouse.move(topX + box.width * 0.2, topY, { steps: 5 });
  const afterTopDrag = await readState(page);
  await page.mouse.up();
  expect(Math.abs(afterTopDrag.x - start.x)).toBeLessThan(15);

  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await readState(page)).x).toBeGreaterThan(start.x + 120);
  await page.keyboard.up('KeyD');
  const afterKey = await readState(page);
  expect(afterKey.x).toBeLessThanOrEqual(ARENA.right);

  const movedCam = await page.evaluate(() => {
    const cam = (window.__GAME__!.scene.getScene('GameScene') as GameScene).cameras.main;
    return { scrollX: cam.scrollX, scrollY: cam.scrollY };
  });
  expect(movedCam.scrollX).toBeGreaterThan(camInfo.scrollX);

  const sx = box.x + box.width * 0.5;
  const sy = box.y + box.height * 0.78;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - box.width * 0.22, sy, { steps: 5 });
  await expect.poll(async () => (await readState(page)).x).toBeLessThan(afterKey.x - 40);
  await page.mouse.up();

  await page.screenshot({ path: 'test-results/smoke.png' });
  expect(errors).toEqual([]);
});

test('波末淬脉升级 4 选 1 刷新与竖屏三段式坊市购买、拖拽换序、6 珠改五行及属性抽屉正常', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page);
  await pickFirstStarter(page, true);

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugGrantOrbs(150);
    scene.debugFinishWave();
  });

  // 1. 淬脉升级 4 选 1 + 灵珠刷新
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  const preUpgrade = await readState(page);
  expect(preUpgrade.upgradeChoices).toHaveLength(4);
  expect(new Set(preUpgrade.upgradeChoices.map((c) => c.key)).size).toBe(4);

  await clickLogic(page, UPGRADE_REFRESH_BTN.x, UPGRADE_REFRESH_BTN.y);
  await expect.poll(async () => (await readState(page)).orbs).toBe(preUpgrade.orbs - 4);
  await page.screenshot({ path: 'test-results/upgrade.png' });

  await clickLogic(page, 270, UPGRADE_CARD_Y[0]);
  await expect.poll(async () => (await readState(page)).phase).toBe('shop');

  // 2. 竖屏三段式坊市：W1 固定 2 招式 + 2 道具
  const shopState = await readState(page);
  expect(shopState.shopOffers.filter((o) => o.kind === 'gongfa')).toHaveLength(2);
  expect(shopState.shopOffers.filter((o) => o.kind === 'xinfa')).toHaveLength(2);
  await page.screenshot({ path: 'test-results/shop.png' });

  await clickLogic(page, SHOP_OFFER_POS[0].x, SHOP_OFFER_POS[0].y);
  await expect.poll(async () => (await readState(page)).shopOffers[0].sold).toBe(true);
  await clickLogic(page, SHOP_OFFER_POS[2].x, SHOP_OFFER_POS[2].y);
  await expect.poll(async () => (await readState(page)).shopOffers[2].sold).toBe(true);

  // 3. 拖拽 1 号阵眼至 3 号空阵眼，换序并继承 3 号阵眼五行(木)
  const beforeDrag = await readState(page);
  await dragLogic(page, PENTAGON_NODE_POS[0].x, PENTAGON_NODE_POS[0].y, PENTAGON_NODE_POS[2].x, PENTAGON_NODE_POS[2].y);
  await expect.poll(async () => (await readState(page)).slots[2]?.defId).toBe(beforeDrag.slots[0]?.defId);
  const afterDrag = await readState(page);
  expect(afterDrag.slots[0]).toBeNull();
  expect(afterDrag.slots[2]?.element).toBe('wood');

  // 4. 点选 3 号阵眼，花 6 灵珠改为火系
  await clickLogic(page, PENTAGON_NODE_POS[2].x, PENTAGON_NODE_POS[2].y);
  await clickLogic(page, ELEM_PICK_X[3], ELEM_PICK_Y);
  await expect.poll(async () => (await readState(page)).orbs).toBe(afterDrag.orbs - 6);
  const afterElem = await readState(page);
  expect(afterElem.slotElements[2]).toBe('fire');
  expect(afterElem.slots[2]?.element).toBe('fire');

  // 5. 打开与收起 8 维属性抽屉，进入第 2 波
  await clickLogic(page, SHOP_STATS_BTN_POS.x, SHOP_STATS_BTN_POS.y);
  await clickLogic(page, STATS_DRAWER_CLOSE_POS.x, STATS_DRAWER_CLOSE_POS.y);
  await clickLogic(page, SHOP_NEXT_BTN_POS.x, SHOP_NEXT_BTN_POS.y);

  await expect.poll(async () => (await readState(page)).phase).toBe('combat');
  expect((await readState(page)).wave).toBe(2);
  expect(errors).toEqual([]);
});

test('战败后弹出竖屏结算面板，点击再来一局完整重置回到开局择法', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page);
  await pickFirstStarter(page, false);

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugKillPlayer();
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('defeat');
  await expect.poll(async () => {
    if ((await readState(page)).phase === 'starter') return 'starter';
    await clickLogic(page, RESULT_RESTART_BTN_POS.x, RESULT_RESTART_BTN_POS.y);
    return (await readState(page)).phase;
  }).toBe('starter');
  const reset = await readState(page);
  expect(reset.wave).toBe(1);
  expect(reset.hp).toBe(100);
  expect(errors).toEqual([]);
});

test('第 4 波筑基破境三选一、第 20 波双阶段 Boss 通关结算与重开零指针泄漏', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page);
  await pickFirstStarter(page, true);

  // 1. 跳到第 4 波清波 -> 淬脉升级 -> 触发筑基破境 3 选 1
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugJumpToWave(4);
    scene.debugFinishWave();
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('upgrade');
  await clickLogic(page, 270, UPGRADE_CARD_Y[0]);
  await expect.poll(async () => (await readState(page)).phase).toBe('breakthrough');

  const btState = await readState(page);
  expect(btState.breakthroughChoices).toEqual(['BT_SWORD_WAVE', 'BT_PIERCE_PLUS', 'BT_BLAST_MASTER']);
  await page.screenshot({ path: 'test-results/breakthrough.png' });
  await clickLogic(page, 270, BREAKTHROUGH_CARD_Y[0]);
  await expect.poll(async () => (await readState(page)).phase).toBe('shop');
  expect((await readState(page)).breakthroughs).toEqual(['BT_SWORD_WAVE']);

  // 2. 跳到第 20 波：飞升劫主登场 -> 压血进 P2 -> 击杀进入胜利结算
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugJumpToWave(20);
  });
  await expect.poll(async () => (await readState(page)).boss?.phase ?? 0).toBe(1);
  const bossP1 = await readState(page);
  expect(bossP1.boss?.name).toBe('飞升劫主');
  expect(bossP1.boss?.maxHp).toBe(15000);

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugDamageBoss(8000);
  });
  await expect.poll(async () => (await readState(page)).boss?.phase ?? 0).toBe(2);
  await page.screenshot({ path: 'test-results/boss-p2.png' });

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugDamageBoss(10000);
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('victory');
  await page.screenshot({ path: 'test-results/victory.png' });

  // 3. 点击再来一局完整重置，且指针数量不随重开泄漏
  await clickLogic(page, RESULT_RESTART_BTN_POS.x, RESULT_RESTART_BTN_POS.y);
  await expect.poll(async () => (await readState(page)).phase).toBe('starter');
  const reset = await readState(page);
  expect(reset.wave).toBe(1);
  expect(reset.breakthroughs).toEqual([]);
  const pointersTotal = await page.evaluate(() => window.__GAME__!.input.pointers.length);
  expect(pointersTotal).toBeLessThanOrEqual(4);
  expect(errors).toEqual([]);
});
