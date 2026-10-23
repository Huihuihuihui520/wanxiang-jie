import { expect, test, type Page } from '@playwright/test';

interface DebugState {
  x: number;
  y: number;
  hp: number;
  level: number;
  enemies: number;
  kills: number;
  mode: string;
  picks: number;
}

function readState(page: Page): Promise<DebugState> {
  return page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as { debugState(): DebugState };
    return scene.debugState();
  });
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    // WebGL 的 INVALID 类警告（如纹理超出尺寸）同样视为错误
    if (msg.type() === 'error' || (msg.type() === 'warning' && msg.text().includes('WebGL: INVALID'))) {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function openGame(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene') === true);
}

// 冒烟测试：打开游戏运行 10 秒，断言无控制台报错，并保存截图
test('游戏启动并稳定运行 10 秒', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.waitForTimeout(10_000);

  await page.screenshot({ path: 'test-results/smoke.png' });
  const state = await readState(page);
  expect(state.enemies).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('在屏幕下方拖动浮动摇杆，主角向右移动', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height * 0.8;

  const before = await readState(page);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + box.width * 0.15, startY, { steps: 5 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/joystick.png' });
  await page.mouse.up();
  const after = await readState(page);

  expect(after.x).toBeGreaterThan(before.x + 50);
  expect(Math.abs(after.y - before.y)).toBeLessThan(20);
  expect(errors).toEqual([]);
});

test('灵气满槽后弹出顿悟三选一，点选后继续游戏', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as { debugGrantXp(n: number): void };
    scene.debugGrantXp(5);
  });
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/insight.png' });

  // 点击中间那张卡片（画面正中略偏下）。卡片在面板出现后短暂延迟才可点，因此重复点击直到生效
  const box = (await page.locator('#game canvas').boundingBox())!;
  await expect
    .poll(async () => {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height * (680 / 1280));
      return (await readState(page)).mode;
    })
    .toBe('play');
  const state = await readState(page);
  expect(state.level).toBe(2);
  expect(state.picks).toBe(1);
  expect(errors).toEqual([]);
});
