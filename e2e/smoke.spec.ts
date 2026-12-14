import { expect, test, type Page } from '@playwright/test';
import { ARENA } from '../src/config/arena';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// 阶段 1.7.1 冒烟测试：开局三选一择法+自选五行、固定数过波、静音、键鼠/摇杆、3功法+1心法坊市与重开

reportFailures();

async function clickLogic(page: Page, lx: number, ly: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * (lx / 1280), box.y + box.height * (ly / 720));
}

async function pickFirstStarter(page: Page, pickMetal = false): Promise<void> {
  await expect.poll(async () => (await readState(page)).phase).toBe('starter');
  if (pickMetal) await clickLogic(page, 445, 175); // 选中金系
  await clickLogic(page, 290, 406); // 点击第 1 张初始功法卡
  await expect.poll(async () => (await readState(page)).phase).toBe('combat');
}

test('开局择法三选一与自选五行，战斗中静音开关、键鼠与底部摇杆移动正常', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const pre = await readState(page);
  expect(pre.phase).toBe('starter');
  expect(pre.starterChoices).toHaveLength(3);

  await pickFirstStarter(page, true);
  const start = await readState(page);
  expect(start.wave).toBe(1);
  expect(start.totalEnemies).toBe(16);
  expect(start.x).toBe(ARENA.centerX);
  expect(start.y).toBe(ARENA.centerY);
  expect(start.slots[0]?.defId).toBe(pre.starterChoices[0]);
  expect(start.slots[0]?.element).toBe('metal');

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

test('波次结束后进入3功法+1心法坊市，可购买、换位、重洗五行、服丹并开启第2波', async ({ page }) => {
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
  await clickLogic(page, 215, 350);
  await expect.poll(async () => (await readState(page)).shopOffers[0].sold).toBe(true);
  await clickLogic(page, 1064, 350);
  await expect.poll(async () => (await readState(page)).shopOffers[3].sold).toBe(true);

  const beforeSwap = await readState(page);
  await clickLogic(page, 210, 162);
  await clickLogic(page, 640, 162);
  const afterSwap = await readState(page);
  expect(afterSwap.slots[0]).toEqual(beforeSwap.slots[2]);
  expect(afterSwap.slots[2]).toEqual(beforeSwap.slots[0]);

  // 选中 3 号槽（刚才换入的初始功法，一定非太极转）点击重洗五行
  const beforeReroll = await readState(page);
  await clickLogic(page, 640, 162);
  await clickLogic(page, 610, 228);
  await expect.poll(async () => (await readState(page)).orbs).toBe(beforeReroll.orbs - 4);
  expect((await readState(page)).slots[2]?.element).not.toBe(beforeReroll.slots[2]?.element);

  await clickLogic(page, 220, 526); // 体魄丹
  await expect.poll(async () => (await readState(page)).pills.physique).toBe(1);
  expect((await readState(page)).maxHp).toBe(115);

  await clickLogic(page, 640, 632); // 开始第 2 波
  await expect.poll(async () => (await readState(page)).phase).toBe('combat');
  expect((await readState(page)).wave).toBe(2);
  expect(errors).toEqual([]);
});

test('战败后弹出结算面板，点击再来一局完整重置回到开局择法', async ({ page }) => {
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
    await clickLogic(page, 640, 520);
    return (await readState(page)).phase;
  }).toBe('starter');
  const reset = await readState(page);
  expect(reset.wave).toBe(1);
  expect(reset.hp).toBe(100);
  expect(errors).toEqual([]);
});
