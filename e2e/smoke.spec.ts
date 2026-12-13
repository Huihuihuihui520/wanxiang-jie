import { expect, test, type Page } from '@playwright/test';
import { ARENA } from '../src/config/arena';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// 阶段 1.5 横屏冒烟测试：1280×720 大竞技场、静音开关、键鼠/摇杆移动、横排坊市与战败重开

reportFailures();

async function clickLogic(page: Page, lx: number, ly: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * (lx / 1280), box.y + box.height * (ly / 720));
}

test('第1波横屏大竞技场开局带2件法宝，静音按钮、键鼠与底部摇杆移动正常', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const start = await readState(page);
  expect(start.phase).toBe('combat');
  expect(start.wave).toBe(1);
  expect(start.x).toBe(ARENA.centerX);
  expect(start.y).toBe(ARENA.centerY);
  expect(start.slots[0]?.defId).toBe('qingfeng_needle');
  expect(start.slots[0]?.element).toBe('metal');
  expect(start.slots[1]?.defId).toBe('liuyun_orb');
  expect(start.slots[1]?.element).toBe('water');
  expect(start.links[0]).toBe('generate');

  // 点击右上角静音按钮再恢复
  await clickLogic(page, 1224, 39);
  await expect.poll(async () => (await readState(page)).muted).toBe(true);
  await clickLogic(page, 1224, 39);
  await expect.poll(async () => (await readState(page)).muted).toBe(false);

  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await readState(page)).x).toBeGreaterThan(start.x + 120);
  await page.keyboard.up('KeyD');
  const afterKey = await readState(page);
  expect(afterKey.x).toBeLessThanOrEqual(ARENA.right);

  const box = (await page.locator('#game canvas').boundingBox())!;
  const sx = box.x + box.width * 0.5;
  const sy = box.y + box.height * 0.72;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - box.width * 0.12, sy, { steps: 5 });
  await expect.poll(async () => (await readState(page)).x).toBeLessThan(afterKey.x - 40);
  await page.mouse.up();

  await page.screenshot({ path: 'test-results/smoke.png' });
  expect(errors).toEqual([]);
});

test('波次结束后进入横屏坊市，可购买法宝、点选调换槽位、服丹并开启第2波', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.waitForTimeout(1400);

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugGrantOrbs(100);
    scene.debugFinishWave();
  });

  await expect.poll(async () => (await readState(page)).phase).toBe('shop');
  await page.screenshot({ path: 'test-results/shop.png' });

  // 点击第 1 格商品购买，再将 1 号槽与 3 号槽点选对调，再点击体魄丹与下一波按钮
  await clickLogic(page, 215, 348);
  await expect.poll(async () => (await readState(page)).shopOffers[0].sold).toBe(true);

  const beforeSwap = await readState(page);
  await clickLogic(page, 210, 162);
  await clickLogic(page, 640, 162);
  const afterSwap = await readState(page);
  expect(afterSwap.slots[0]).toEqual(beforeSwap.slots[2]);
  expect(afterSwap.slots[2]).toEqual(beforeSwap.slots[0]);

  // 选中 2 号槽并点击「重洗五行」，验证五行改变且灵珠减少 4
  const beforeReroll = await readState(page);
  await clickLogic(page, 425, 162);
  await clickLogic(page, 610, 228);
  await expect.poll(async () => (await readState(page)).orbs).toBe(beforeReroll.orbs - 4);
  const afterReroll = await readState(page);
  expect(afterReroll.slots[1]?.element).not.toBe(beforeReroll.slots[1]?.element);

  await clickLogic(page, 220, 518); // 体魄丹
  await expect.poll(async () => (await readState(page)).pills.physique).toBe(1);
  expect((await readState(page)).maxHp).toBe(120);

  await clickLogic(page, 640, 626); // 开始第 2 波
  await expect.poll(async () => (await readState(page)).phase).toBe('combat');
  expect((await readState(page)).wave).toBe(2);
  expect(errors).toEqual([]);
});

test('战败后弹出结算面板，点击再来一局完整重置回到第1波', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugKillPlayer();
  });
  await expect.poll(async () => (await readState(page)).phase).toBe('defeat');
  await expect.poll(async () => {
    if ((await readState(page)).phase === 'combat') return 'combat';
    await clickLogic(page, 640, 520);
    return (await readState(page)).phase;
  }).toBe('combat');
  const reset = await readState(page);
  expect(reset.wave).toBe(1);
  expect(reset.hp).toBe(100);
  expect(errors).toEqual([]);
});
