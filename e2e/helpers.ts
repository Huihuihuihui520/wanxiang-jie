import { expect, test, type Page } from '@playwright/test';
import type { DebugState, GameScene } from '../src/scenes/GameScene';

// e2e 共用工具：打开游戏、收集页面错误、读取阶段调试状态

/** 失败时输出 Actions 注释与截图 */
export function reportFailures(): void {
  test.afterEach(async ({ page }, info) => {
    if (info.status === info.expectedStatus) return;
    for (const error of info.errors) {
      const details = `${info.title}\n${error.stack ?? error.message ?? '未知错误'}`
        .replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
      console.log(`::error title=Playwright failure::${details}`);
    }
    await page.screenshot({ path: info.outputPath('failure.png') }).catch((error: Error) => console.log(error.message));
  });
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || (msg.type() === 'warning' && msg.text().includes('WebGL: INVALID'))) {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

export async function openGame(page: Page, query = ''): Promise<void> {
  const suffix = query ? (query.startsWith('?') ? query : `?${query}`) : '';
  await page.goto(`/${suffix}`);
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForFunction(
    () => window.__GAME__?.scene.isActive('GameScene') === true && window.__GAME__?.scene.isActive('UiScene') === true,
  );
}

export function readState(page: Page): Promise<DebugState> {
  return page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugState());
}
