import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { School } from '../src/data/types';
import type { GameScene } from '../src/scenes/GameScene';

// e2e 共用工具：打开游戏、收集报错、读取调试状态与结算面板

export type DebugState = ReturnType<GameScene['debugState']>;

/** 失败时输出 Actions 注释与截图（日志下载域名受限时仍可通过 Checks API 读取失败详情） */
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
    // WebGL 的 INVALID 类警告（如纹理超出尺寸）同样视为错误
    if (msg.type() === 'error' || (msg.type() === 'warning' && msg.text().includes('WebGL: INVALID'))) errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

/**
 * 打开游戏。main 不为 null 时跳过开局的主修选择并直接定主修，
 * 然后等到场上出现敌人（首帧 update 之后）。
 */
export async function openGame(page: Page, main: School | null = 'sword'): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene') === true);
  if (main === null) return;
  await page.evaluate((main) => {
    (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugSkipMainChoice(main);
  }, main);
  await page.waitForFunction(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugState().enemies > 0);
}

export function readState(page: Page): Promise<DebugState> {
  return page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugState());
}

/** 选择面板的标题与卡片文字；未打开时返回 null */
export function readPanel(page: Page): Promise<string[] | null> {
  return page.evaluate(() => {
    const panel = window.__GAME__!.scene.getScene('GameScene').children.getByName('insight-panel') as Phaser.GameObjects.Container | null;
    return panel ? panel.list.filter((c) => c.type === 'Text').map((c) => (c as Phaser.GameObjects.Text).text) : null;
  });
}

/** 结算面板中的全部文字；未显示时返回 null */
export function readResult(page: Page): Promise<string[] | null> {
  return page.evaluate(() => {
    const panel = window.__GAME__!.scene.getScene('GameScene').children.getByName('result-overlay') as Phaser.GameObjects.Container | null;
    return panel ? panel.list.filter((c) => c.type === 'Text').map((c) => (c as Phaser.GameObjects.Text).text) : null;
  });
}

/** 三张卡片的逻辑纵坐标（见 InsightPanel：卡高 170、间距 30，整体居中下移 40） */
export const CARD_Y = [480, 680, 880] as const;

/** 点击第 index 张卡片；卡片在面板出现后短暂延迟才可点，因此重复点击直到待处理选择减少 */
export async function clickCard(page: Page, index: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const before = (await readState(page)).pending;
  await expect.poll(async () => {
    if ((await readState(page)).pending < before) return true;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * (CARD_Y[index] / 1280));
    return (await readState(page)).pending < before;
  }).toBe(true);
}
