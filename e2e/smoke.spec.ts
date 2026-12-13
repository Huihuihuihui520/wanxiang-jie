import { expect, test } from '@playwright/test';
import { ARENA } from '../src/config/arena';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// 阶段 0 网页冒烟测试：单屏竞技场加载、电脑键盘移动、封闭四壁边界限制、底部浮动摇杆

reportFailures();

test('打开游戏进入单屏竞技场，主角位于场地中心且无运行错误', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const state = await readState(page);
  expect(state.scene).toBe('GameScene');
  expect(state.x).toBe(ARENA.centerX);
  expect(state.y).toBe(ARENA.centerY);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/smoke.png' });
  expect(errors).toEqual([]);
});

test('电脑端按 D 键向右移动，并在触及右壁时被封闭在竞技场内', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const before = await readState(page);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1800);
  await page.keyboard.up('KeyD');
  const after = await readState(page);
  expect(after.x).toBeGreaterThan(before.x + 100);
  expect(after.x).toBeLessThanOrEqual(ARENA.right);
  expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('在下方摇杆区向右拖动指针，主角向右移动', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height * 0.85;
  const before = await readState(page);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + box.width * 0.15, startY, { steps: 5 });
  await page.waitForTimeout(600);
  await page.mouse.up();
  const after = await readState(page);
  expect(after.x).toBeGreaterThan(before.x + 40);
  expect(Math.abs(after.y - before.y)).toBeLessThan(20);
  expect(errors).toEqual([]);
});
