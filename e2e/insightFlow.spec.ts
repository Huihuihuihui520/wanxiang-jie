import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { GameScene } from '../src/scenes/GameScene';

// 顿悟流程：宝箱顿悟的标题、只剩吐纳时隐藏重新顿悟

async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || (message.type() === 'warning' && message.text().includes('WebGL: INVALID'))) {
      errors.push(message.text());
    }
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene'));
  await expect(page.locator('#game canvas')).toBeVisible();
  return errors;
}

/** 当前顿悟面板中的全部文字与是否有重新顿悟按钮；面板未打开时返回 null */
function readPanel(page: Page): Promise<{ texts: string[]; reroll: boolean } | null> {
  return page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const panel = scene.children.getByName('insight-panel') as Phaser.GameObjects.Container | null;
    if (!panel) return null;
    const texts = panel.list.filter((child) => child.type === 'Text').map((child) => (child as Phaser.GameObjects.Text).text);
    return { texts, reroll: !!panel.getByName('insight-reroll') };
  });
}

test('宝箱给的顿悟显示“宝箱 · 顿悟”，周天升级仍显示“第 N 周天”', async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSpawnElite();
    scene.debugKillAll();
    scene.debugOpenChests();
    scene.flow.open();
  });
  const chest = await readPanel(page);
  expect(chest?.texts).toContain('宝箱 · 顿悟');
  expect(chest?.texts.some((text) => text.includes('周天'))).toBe(false);

  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.insightPanel.close();
    scene.debugGrantXp(5);
    scene.flow.open();
  });
  const level = await readPanel(page);
  expect(level?.texts.some((text) => text.startsWith('顿悟 · 第'))).toBe(true);
  expect(errors).toEqual([]);
});

test('可选项只剩吐纳时不显示重新顿悟，次数不变', async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const full = (ids: string[], level: number) => ids.map((id) => ({ id, level }));
    scene.debugSetLoadout({
      artifacts: full(['qinggang_sword', 'liuguang_sword_box', 'jinghong_sword_pill', 'suixing_sword_aura'], 8),
      techniques: full(['sharp_edge', 'wind_step', 'spirit_gather', 'tempering'], 5),
      artifactSlots: 4,
      techniqueSlots: 4,
    });
    scene.debugGrantXp(5);
  });
  await expect.poll(() => readPanel(page)).toMatchObject({ reroll: false });
  const panel = await readPanel(page);
  expect(panel?.texts).toContain('吐纳');
  const rerolls = await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugState().rerolls);
  expect(rerolls).toBe(2);
  expect(errors).toEqual([]);
});
