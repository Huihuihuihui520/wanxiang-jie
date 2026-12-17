import { expect, test, type Page } from '@playwright/test';
import { ARENA } from '../src/config/arena';
import { GAME_HEIGHT, GAME_WIDTH } from '../src/config/display';
import { SHOP_PARAMS } from '../src/data/shop';
import {
  CODEX_CLOSE_BTN_POS,
  CODEX_NEXT_BTN_POS,
  CODEX_PREV_BTN_POS,
  CODEX_TAB_POS,
} from '../src/game/CodexModal';
import { RESULT_RESTART_BTN_POS } from '../src/game/ResultOverlay';
import { START_CODEX_BTN_POS } from '../src/game/StartOverlay';
import type { GameScene } from '../src/scenes/GameScene';
import type { UiScene } from '../src/scenes/UiScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// Step 6 E2E：原地 restartRun() 连续重开、?seed= 复现与无参真随机、540×960 竖屏原生图鉴

reportFailures();

async function clickLogic(page: Page, lx: number, ly: number): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * (lx / GAME_WIDTH), box.y + box.height * (ly / GAME_HEIGHT));
}

async function pickFirstStarter(page: Page, pickMetal = true): Promise<void> {
  await expect.poll(async () => (await readState(page)).phase).toBe('starter');
  if (pickMetal) await clickLogic(page, 138, 136);
  await clickLogic(page, 270, 294);
  await expect.poll(async () => (await readState(page)).phase).toBe('combat');
}

async function readCodexInfo(page: Page) {
  return page.evaluate(() => {
    const ui = window.__GAME__!.scene.getScene('UiScene') as UiScene;
    const modalObj = ui.children.getByName('codex-modal') as Phaser.GameObjects.Container | null;
    return {
      isOpen: ui.codexModal.isOpen,
      activeTab: ui.codexModal.activeTab,
      currentPage: ui.codexModal.currentPage,
      totalPages: ui.codexModal.totalPages,
      scaleX: modalObj?.scaleX ?? 0,
      scaleY: modalObj?.scaleY ?? 0,
      visible: modalObj?.visible ?? false,
    };
  });
}

test('连续点击再来一局 3 次原地重开，状态、对象池、Boss 与摇杆完整重置', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page);

  const initial = await readState(page);
  const seenSeeds = new Set<number>([initial.seed]);

  for (let round = 0; round < 3; round++) {
    await pickFirstStarter(page, round === 0);

    if (round === 0) {
      await page.evaluate(() => {
        (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugJumpToWave(20);
      });
      await expect.poll(async () => (await readState(page)).boss?.phase ?? 0).toBe(1);
      await page.evaluate(() => {
        (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugDamageBoss(12000);
      });
      await expect.poll(async () => (await readState(page)).boss?.phase ?? 0).toBe(2);
      await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugKillPlayer());
      await expect.poll(async () => (await readState(page)).phase).toBe('defeat');
    } else if (round === 1) {
      await page.keyboard.down('KeyD');
      await expect.poll(async () => (await readState(page)).x).toBeGreaterThan(ARENA.centerX + 80);
      await page.keyboard.up('KeyD');
      await page.evaluate(() => {
        const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
        s.debugGrantOrbs(88);
        s.debugJumpToWave(4);
        s.debugKillPlayer();
      });
      await expect.poll(async () => (await readState(page)).phase).toBe('defeat');
    } else {
      await page.evaluate(() => {
        const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
        s.debugJumpToWave(20);
      });
      await expect.poll(async () => (await readState(page)).boss?.phase ?? 0).toBe(1);
      await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugDamageBoss(24000));
      await expect.poll(async () => (await readState(page)).phase).toBe('victory');
    }

    await clickLogic(page, RESULT_RESTART_BTN_POS.x, RESULT_RESTART_BTN_POS.y);
    await expect.poll(async () => (await readState(page)).phase).toBe('starter');

    const reset = await readState(page);
    expect(reset.wave).toBe(1);
    expect(reset.hp).toBe(100);
    expect(reset.maxHp).toBe(100);
    expect(reset.shield).toBe(0);
    expect(reset.kills).toBe(0);
    expect(reset.annihilations).toBe(0);
    expect(reset.orbs).toBe(SHOP_PARAMS.startingOrbs);
    expect(reset.enemies).toBe(0);
    expect(reset.activeProjectiles).toBe(0);
    expect(reset.activeEnemyBullets).toBe(0);
    expect(reset.boss).toBeNull();
    expect(reset.breakthroughs).toEqual([]);
    expect(reset.x).toBe(ARENA.centerX);
    expect(reset.y).toBe(ARENA.centerY);

    const pointersTotal = await page.evaluate(() => window.__GAME__!.input.pointers.length);
    expect(pointersTotal).toBeLessThanOrEqual(4);
    seenSeeds.add(reset.seed);
  }

  expect(seenSeeds.size).toBe(4);

  // 验证连续 3 次重开后下半屏 40% 浮动摇杆依旧正常响应
  await pickFirstStarter(page, false);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const sx = box.x + box.width * 0.5;
  const sy = box.y + box.height * 0.78;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - box.width * 0.22, sy, { steps: 5 });
  await expect.poll(async () => (await readState(page)).x).toBeLessThan(ARENA.centerX - 40);
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test('?seed=<int> 可复现开局，无 ?seed= 时动态随机变化', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);

  await openGame(page, '?seed=20260601');
  const s1 = await readState(page);
  await openGame(page, '?seed=20260601');
  const s2 = await readState(page);

  expect(s1.seed).toBe(20260601);
  expect(s2.seed).toBe(20260601);
  expect(s1.starterChoices).toEqual(s2.starterChoices);
  expect(s1.randomStarterElement).toBe(s2.randomStarterElement);

  await openGame(page);
  const first = await readState(page);
  const seeds = new Set<number>([first.seed]);
  const tuples = new Set<string>([first.starterChoices.join(',')]);
  const elements = new Set<string>([first.randomStarterElement]);

  for (let i = 0; i < 9; i++) {
    const next = await page.evaluate(() => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.restartRun();
      return s.debugState();
    });
    seeds.add(next.seed);
    tuples.add(next.starterChoices.join(','));
    elements.add(next.randomStarterElement);
  }

  expect(seeds.size).toBe(10);
  expect(tuples.size).toBeGreaterThan(1);
  expect(elements.size).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('竖屏原生图鉴（540×960）无缩放嵌入且招式/丹药分页与五行页正常', async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  const errors = collectErrors(page);
  await openGame(page, '?seed=20260601');
  await expect.poll(async () => (await readState(page)).phase).toBe('starter');

  await clickLogic(page, START_CODEX_BTN_POS.x, START_CODEX_BTN_POS.y);
  await expect.poll(async () => (await readCodexInfo(page)).isOpen).toBe(true);
  const wuxing = await readCodexInfo(page);
  expect(wuxing.activeTab).toBe('wuxing');
  expect(wuxing.scaleX).toBe(1);
  expect(wuxing.scaleY).toBe(1);
  expect(wuxing.visible).toBe(true);
  await page.screenshot({ path: 'test-results/codex-wuxing.png' });

  await clickLogic(page, CODEX_TAB_POS.gongfa.x, CODEX_TAB_POS.gongfa.y);
  await expect.poll(async () => (await readCodexInfo(page)).activeTab).toBe('gongfa');
  const gongfa0 = await readCodexInfo(page);
  expect(gongfa0.currentPage).toBe(0);
  expect(gongfa0.totalPages).toBe(2);
  await page.screenshot({ path: 'test-results/codex-skills.png' });

  await clickLogic(page, CODEX_NEXT_BTN_POS.x, CODEX_NEXT_BTN_POS.y);
  await expect.poll(async () => (await readCodexInfo(page)).currentPage).toBe(1);
  await clickLogic(page, CODEX_PREV_BTN_POS.x, CODEX_PREV_BTN_POS.y);
  await expect.poll(async () => (await readCodexInfo(page)).currentPage).toBe(0);

  await clickLogic(page, CODEX_TAB_POS.xinfa.x, CODEX_TAB_POS.xinfa.y);
  await expect.poll(async () => (await readCodexInfo(page)).activeTab).toBe('xinfa');
  const xinfa0 = await readCodexInfo(page);
  expect(xinfa0.currentPage).toBe(0);
  expect(xinfa0.totalPages).toBe(7);
  await clickLogic(page, CODEX_NEXT_BTN_POS.x, CODEX_NEXT_BTN_POS.y);
  await expect.poll(async () => (await readCodexInfo(page)).currentPage).toBe(1);
  await page.screenshot({ path: 'test-results/codex-items.png' });

  await clickLogic(page, CODEX_CLOSE_BTN_POS.x, CODEX_CLOSE_BTN_POS.y);
  await expect.poll(async () => (await readCodexInfo(page)).isOpen).toBe(false);
  expect(errors).toEqual([]);
});
