import { expect, test, type Page } from '@playwright/test';
import { ARENA } from '../src/config/arena';
import { CAMERA_CONFIG, GAME_HEIGHT, GAME_WIDTH } from '../src/config/display';
import { LEGACY_OFFSET_Y, LEGACY_SCALE } from '../src/game/UiTheme';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// Step 1 竖屏重构冒烟测试：9:16 竖屏、大场跟随镜头、下半屏 40% 浮动摇杆、静音、缩放坊市与重开

reportFailures();

async function clickLogic(page: Page, lx: number, ly: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * (lx / GAME_WIDTH), box.y + box.height * (ly / GAME_HEIGHT));
}

async function clickLegacyShop(page: Page, lx: number, ly: number): Promise<void> {
  await clickLogic(page, lx * LEGACY_SCALE, LEGACY_OFFSET_Y + ly * LEGACY_SCALE);
}

async function pickFirstStarter(page: Page, pickMetal = false): Promise<void> {
  await expect.poll(async () => (await readState(page)).phase).toBe('starter');
  if (pickMetal) await clickLogic(page, 138, 136); // 选中金系
  await clickLogic(page, 270, 294); // 点击第 1 张初始功法卡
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
  expect(start.stats.armor).toBe(0);
  expect(start.stats.strength).toBe(10);
  expect(start.stats.spirit).toBe(10);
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

  // 上半区拖拽不应呼出浮动摇杆
  const box = (await page.locator('#game canvas').boundingBox())!;
  const topX = box.x + box.width * 0.5;
  const topY = box.y + box.height * 0.45;
  await page.mouse.move(topX, topY);
  await page.mouse.down();
  await page.mouse.move(topX + box.width * 0.2, topY, { steps: 5 });
  const afterTopDrag = await readState(page);
  await page.mouse.up();
  expect(Math.abs(afterTopDrag.x - start.x)).toBeLessThan(15);

  // 键盘移动且镜头随之平滑移动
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

  // 下半屏 40% 区域呼出浮动摇杆向左移动
  const sx = box.x + box.width * 0.5;
  const sy = box.y + box.height * 0.78;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - box.width * 0.22, sy, { steps: 5 });
  await expect.poll(async () => (await readState(page)).x).toBeLessThan(afterKey.x - 40);
  await page.mouse.up();

  await page.screenshot({ path: 'test-results/smoke.png' });
  const afterMove = await readState(page);
  expect(afterMove.remainingWaveMs).toBeLessThan(start.remainingWaveMs);
  expect(errors).toEqual([]);
});

test('波次结束后缩放坊市可购买、换位、重洗五行、服丹并开启第2波', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page);
  await pickFirstStarter(page, true);

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugGrantOrbs(120);
    scene.debugFinishWave();
  });

  await expect.poll(async () => (await readState(page)).phase).toBe('shop');
  const shopState = await readState(page);
  expect(shopState.shopOffers.slice(0, 3).every((o) => o.kind === 'gongfa')).toBe(true);
  expect(shopState.shopOffers[3].kind).toBe('xinfa');
  await page.screenshot({ path: 'test-results/shop.png' });

  // 购买第 1 格功法与第 4 格心法，调换 1 号槽与 3 号槽
  await clickLegacyShop(page, 215, 350);
  await expect.poll(async () => (await readState(page)).shopOffers[0].sold).toBe(true);
  await clickLegacyShop(page, 1064, 350);
  await expect.poll(async () => (await readState(page)).shopOffers[3].sold).toBe(true);

  const beforeSwap = await readState(page);
  await clickLegacyShop(page, 210, 162);
  await clickLegacyShop(page, 640, 162);
  const afterSwap = await readState(page);
  expect(afterSwap.slots[0]).toEqual(beforeSwap.slots[2]);
  expect(afterSwap.slots[2]).toEqual(beforeSwap.slots[0]);

  const beforeReroll = await readState(page);
  await clickLegacyShop(page, 640, 162);
  await clickLegacyShop(page, 610, 228);
  await expect.poll(async () => (await readState(page)).orbs).toBe(beforeReroll.orbs - 4);
  expect((await readState(page)).slots[2]?.element).not.toBe(beforeReroll.slots[2]?.element);

  const beforePill = await readState(page);
  await clickLegacyShop(page, 220, 526);
  await expect.poll(async () => (await readState(page)).pills.physique).toBe(1);
  expect((await readState(page)).maxHp).toBe(beforePill.maxHp + 15);

  await clickLegacyShop(page, 640, 632);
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
    await clickLogic(page, 270, 625);
    return (await readState(page)).phase;
  }).toBe('starter');
  const reset = await readState(page);
  expect(reset.wave).toBe(1);
  expect(reset.hp).toBe(100);
  expect(errors).toEqual([]);
});
