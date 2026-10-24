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
      // 2 个主位各镶 1 个器灵，全部满级；2 部功法满层
      artifacts: [
        ...full(['qinggang_sword', 'zhenyue_ruler'], 5),
        { id: 'liuguang_sword_box', level: 5, host: 'qinggang_sword' }, { id: 'handi_hammer', level: 5, host: 'zhenyue_ruler' },
      ],
      techniques: full(['qingxiao_sword_art', 'yujian_art'], 5),
      artifactSlots: 2,
      techniqueSlots: 2,
      socketsPerMain: 1,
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

test('重新顿悟仅消耗次数，用完后隐藏按钮', async ({ page }) => {
  const errors = await openGame(page); await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugGrantXp(5));
  const state = () => page.evaluate(() => { const s = window.__GAME__!.scene.getScene('GameScene') as GameScene; const panel = s.children.getByName('insight-panel') as Phaser.GameObjects.Container; return { rerolls: s.debugState().rerolls, mode: s.debugState().mode, button: !!panel?.getByName('insight-reroll') }; });
  await expect.poll(state).toEqual({ rerolls: 2, mode: 'insight', button: true }); const box = (await page.locator('#game canvas').boundingBox())!;
  for (const n of [1, 0]) await expect.poll(async () => { await page.mouse.click(box.x + box.width / 2, box.y + box.height * (1035 / 1280)); return state(); }).toEqual({ rerolls: n, mode: 'insight', button: n > 0 });
  expect(errors).toEqual([]);
});
