import { expect, test } from '@playwright/test';

// 冒烟测试：打开游戏运行 10 秒，断言无控制台报错，并保存截图
test('游戏启动并稳定运行 10 秒', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('BootScene') === true);
  await page.waitForTimeout(10_000);

  await page.screenshot({ path: 'test-results/smoke.png' });
  expect(errors).toEqual([]);
});
