import { expect, test, type Page } from '@playwright/test';
import { ARENA } from '../src/config/arena';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// 阶段 1 网页冒烟测试：战斗轮转、电脑键鼠/摇杆、波间坊市购/换/丹/开下波、结算重开

reportFailures();

async function clickLogic(page: Page, lx: number, ly: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * (lx / 720), box.y + box.height * (ly / 1280));
}

test('第1波开局带2件初始法宝，键鼠与底部摇杆移动均受限于四壁且无运行错误', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const start = await readState(page);
  expect(start.phase).toBe('combat');
  expect(start.wave).toBe(1);
  expect(start.slots[0]?.defId).toBe('gengjin_needle');
  expect(start.slots[1]?.defId).toBe('hanquan_orb');
  expect(start.links[0]).toBe('generate');

  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1400);
  await page.keyboard.up('KeyD');
  const afterKey = await readState(page);
  expect(afterKey.x).toBeGreaterThan(start.x + 80);
  expect(afterKey.x).toBeLessThanOrEqual(ARENA.right);

  const box = (await page.locator('#game canvas').boundingBox())!;
  const sx = box.x + box.width * 0.5;
  const sy = box.y + box.height * 0.85;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - box.width * 0.15, sy, { steps: 5 });
  await page.waitForTimeout(600);
  await page.mouse.up();
  const afterJoy = await readState(page);
  expect(afterJoy.x).toBeLessThan(afterKey.x - 40);

  await page.screenshot({ path: 'test-results/smoke.png' });
  expect(errors).toEqual([]);
});

test('波次结束后进入坊市，可购买法宝、点选调换槽位、服丹并开启第2波', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.waitForTimeout(1600);

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugGrantOrbs(100);
    scene.debugFinishWave();
  });

  await expect.poll(async () => (await readState(page)).phase).toBe('shop');
  await page.screenshot({ path: 'test-results/shop.png' });

  // 点击第 1 格商品购买，再将 1 号槽与 3 号槽点选对调，再点击体魄丹与下一波按钮
  await clickLogic(page, 192, 495);
  await expect.poll(async () => (await readState(page)).shopOffers[0].sold).toBe(true);

  const beforeSwap = await readState(page);
  await clickLogic(page, 96, 265);
  await clickLogic(page, 360, 265);
  const afterSwap = await readState(page);
  expect(afterSwap.slots[0]).toEqual(beforeSwap.slots[2]);
  expect(afterSwap.slots[2]).toEqual(beforeSwap.slots[0]);

  await clickLogic(page, 138, 856); // 体魄丹
  await expect.poll(async () => (await readState(page)).pills.physique).toBe(1);
  expect((await readState(page)).maxHp).toBe(120);

  await clickLogic(page, 360, 995); // 开始第 2 波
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
    await clickLogic(page, 360, 805);
    return (await readState(page)).phase;
  }).toBe('combat');
  const reset = await readState(page);
  expect(reset.wave).toBe(1);
  expect(reset.hp).toBe(100);
  expect(errors).toEqual([]);
});
