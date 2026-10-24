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

/** 真正点击固定屏幕控件，等待原有 350ms 防误触计时。 */
async function clickPlacement(page: Page, name: string, cardIndex?: number): Promise<void> {
  const target = () => page.evaluate(({ name, cardIndex }) => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const panel = scene.children.getByName('insight-panel') as Phaser.GameObjects.Container;
    const object = cardIndex === undefined ? panel?.getByName(name) : panel?.list.filter(child =>
      child.type === 'Rectangle' && (child as Phaser.GameObjects.Rectangle).width === 560
      && (child as Phaser.GameObjects.Rectangle).height === 170)[cardIndex];
    const rect = object as Phaser.GameObjects.Rectangle | undefined;
    return rect?.input?.enabled ? { x: rect.x, y: rect.y } : null;
  }, { name, cardIndex });
  await expect.poll(target).not.toBeNull();
  const point = (await target())!;
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + point.x / 720 * box.width, box.y + point.y / 1280 * box.height);
}

async function openPlacement(page: Page, twoMains: boolean): Promise<void> {
  await page.evaluate(two => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.rng = () => 0;
    scene.debugSetLoadout({ artifacts: [{ id: 'qinggang_sword', level: 5 },
      ...(two ? [{ id: 'zhenyue_ruler', level: 5 }] : [])], techniques: [],
    artifactSlots: 2, techniqueSlots: 0, socketsPerMain: 1 });
    scene.flow.addLevelInsights(1); scene.flow.open();
  }, twoMains);
}

test('镜头滚动后只显示镶入辅孔，选第二宿主才消耗顿悟', async ({ page }) => {
  const errors = await openGame(page);
  await openPlacement(page, true);
  const initial = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const panel = scene.children.getByName('insight-panel') as Phaser.GameObjects.Container;
    return { scroll: scene.cameras.main.scrollX, main: !!panel.getByName('insight-action-0-main'),
      socket: !!panel.getByName('insight-action-0-socket'), pending: scene.pendingInsights };
  });
  expect(initial.scroll).toBeGreaterThan(0);
  expect(initial).toMatchObject({ main: false, socket: true, pending: 1 });
  await clickPlacement(page, 'insight-action-0-socket');
  await expect.poll(() => readPanel(page)).toMatchObject({ texts: expect.arrayContaining(['选择宿主', '青罡竹剑', '镇岳玄尺', '返回']) });
  expect(await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).pendingInsights)).toBe(1);
  await clickPlacement(page, '', 1);
  const after = await page.evaluate(() => { const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene; return { ...scene.debugState(), pendingInsights: scene.pendingInsights }; });
  expect(after.loadout.artifacts.find(a => a.id === 'liuguang_sword_box')?.host).toBe('zhenyue_ruler');
  expect(after.pendingInsights).toBe(0);
  expect(errors).toEqual([]);
});

test('有空主位和辅孔时显示两个按钮，放入主位或点卡片空白执行首选', async ({ page }) => {
  const errors = await openGame(page);
  for (const blank of [false, true]) {
    await openPlacement(page, false);
    const texts = (await readPanel(page))!.texts;
    expect(texts).toContain('放入主位'); expect(texts).toContain('镶入辅孔');
    if (blank) await clickPlacement(page, '', 0);
    else await clickPlacement(page, 'insight-action-0-main');
    const artifacts = await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).loadout.artifacts);
    expect(artifacts.find(a => a.id === 'liuguang_sword_box')).toEqual({ id: 'liuguang_sword_box', level: 1 });
  }
  expect(errors).toEqual([]);
});

test('选宿主返回保留原卡片、顿悟次数和重新顿悟次数', async ({ page }) => {
  const errors = await openGame(page);
  await openPlacement(page, true);
  const before = await readPanel(page);
  await clickPlacement(page, 'insight-action-0-socket');
  await clickPlacement(page, 'insight-back');
  expect(await readPanel(page)).toEqual(before);
  const state = await page.evaluate(() => { const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene; return { ...scene.debugState(), pendingInsights: scene.pendingInsights }; });
  expect(state.pendingInsights).toBe(1); expect(state.rerolls).toBe(2);
  expect(errors).toEqual([]);
});
