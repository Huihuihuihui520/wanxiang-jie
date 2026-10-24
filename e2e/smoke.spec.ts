import { expect, test } from '@playwright/test';
import type Phaser from 'phaser';
import { ENEMY_ELITE, SPAWN_CURVE } from '../src/data/enemies';
import { XP_TO_NEXT } from '../src/data/progression';
import type { GameScene } from '../src/scenes/GameScene';
import { killXp } from '../src/systems/progression';
import { enemyHpMultiplier } from '../src/systems/spawn';
import { clickCard, collectErrors, openGame, readPanel, readState, reportFailures } from './helpers';

// 冒烟测试：开局选主修、移动、升级三选一、筑基选道途、精英与宝箱

reportFailures();

test('开局弹出选择主修；选体修后获得崩山拳与精铁拳套，并稳定运行 10 秒', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, null);
  await expect.poll(() => readPanel(page)).toContain('选择主修');
  const panel = (await readPanel(page))!;
  expect(panel).toEqual(expect.arrayContaining(['剑修', '体修', '毒修']));
  await page.screenshot({ path: 'test-results/choose-main.png' });
  await clickCard(page, 1);
  const state = await readState(page);
  expect(state.build.main).toBe('body');
  expect(state.build.techniques).toEqual([{ id: 'bengshan_fist', level: 1 }]);
  expect(state.build.treasures.main).toEqual({ id: 'iron_gauntlet', spirits: [] });
  expect(state.attacks).toEqual(['bengshan_fist']);
  await page.waitForTimeout(10_000);
  await page.screenshot({ path: 'test-results/smoke.png' });
  expect((await readState(page)).enemies).toBeGreaterThan(0);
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
  await page.mouse.up();
  const after = await readState(page);
  expect(after.x).toBeGreaterThan(before.x + 50);
  expect(Math.abs(after.y - before.y)).toBeLessThan(20);
  expect(errors).toEqual([]);
});

test('修为条满后弹出升级三选一，标题显示境界；点选后继续游戏', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate((xp) => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugGrantXp(xp), XP_TO_NEXT[0]);
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  expect(await readPanel(page)).toContain('升级 · 炼气二层');
  await page.screenshot({ path: 'test-results/insight.png' });
  await clickCard(page, 1);
  const state = await readState(page);
  expect(state).toMatchObject({ level: 2, label: '炼气二层', mode: 'play', pending: 0 });
  expect(errors).toEqual([]);
});

test('进入筑基先选道途（不占升级次数）：选副修毒修获得青木毒葫芦与副修附毒，功法槽扩到 4', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const total = XP_TO_NEXT.slice(0, 10).reduce((a, b) => a + b, 0);
  await page.evaluate((xp) => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugGrantXp(xp), total);
  await expect.poll(() => readPanel(page)).toContain('筑基 · 选择道途');
  const before = await readState(page);
  expect(before).toMatchObject({ level: 11, label: '筑基一层', pending: 11 });
  expect((await readPanel(page))!).toEqual(expect.arrayContaining(['副修 · 体修', '副修 · 毒修', '专精 · 剑修']));
  await clickCard(page, 1);
  const after = await readState(page);
  expect(after.build.second).toBe('poison');
  expect(after.build.realm).toBe('zhuji');
  expect(after.build.treasures.sub).toEqual({ id: 'qingmu_gourd', spirits: [] });
  expect(after.pending).toBe(10);
  const stats = await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).stats.subPoison);
  expect(stats).toEqual({ stacks: 1, perTargetIntervalMs: 1000 });
  expect(await readPanel(page)).toContain('升级 · 筑基一层');
  expect(errors).toEqual([]);
});

test('精英死亡掉落宝箱，开箱显示横幅并进入宝箱三选一；击杀直接获得修为', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const elapsed = scene.elapsedMs;
    const before = { ...scene.progress };
    scene.debugSpawnElite();
    const hp = scene.enemies.active.at(-1)!.hp;
    const xpValues = scene.enemies.active.map((e) => e.def.xpValue);
    scene.debugKillAll();
    return { elapsed, hp, before, after: { ...scene.progress }, xpValues, chests: scene.chests.count };
  });
  expect(result.hp).toBeCloseTo(ENEMY_ELITE.hp * enemyHpMultiplier(result.elapsed, SPAWN_CURVE));
  expect(result.chests).toBe(1);
  // 修为按击杀直接入账：每只敌人结算一次
  const cumulative = (p: { level: number; xp: number }) => XP_TO_NEXT.slice(0, p.level - 1).reduce((a, b) => a + b, 0) + p.xp;
  const expected = result.xpValues.reduce((sum, v) => sum + killXp(v, result.elapsed), 0);
  expect(cumulative(result.after) - cumulative(result.before)).toBeCloseTo(expected, 6);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.resume();
    scene.debugOpenChests();
  });
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  const banner = await page.evaluate(() => {
    const text = window.__GAME__!.scene.getScene('GameScene').children.getByName('event-banner') as Phaser.GameObjects.Text;
    return text.text;
  });
  expect(banner).toBe('宝箱：机缘三选一');
  expect(errors).toEqual([]);
});

test('精英按 60 秒和 150 秒刷新，池满后补刷且不会重复生成', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const normalDef = scene.enemies.active[0].def;
    const count = () => scene.enemies.active.filter((enemy) => enemy.def.dropsChest).length;
    const advance = (time: number) => { scene.elapsedMs = time; scene.updateSpawning(0); };
    advance(59_999);
    const before = count();
    advance(60_000);
    const atMinute = count();
    advance(60_000);
    const repeated = count();
    advance(150_000);
    const at150 = count();
    while (scene.enemies.spawn(normalDef, scene.player.x + 800, scene.player.y, 1)) { /* 填满共享池 */ }
    advance(240_000);
    const full = count();
    const normal = scene.enemies.active.find((enemy) => !enemy.def.dropsChest)!;
    scene.enemies.damage(normal, normal.hp);
    advance(240_000);
    const recovered = count();
    return { before, atMinute, repeated, at150, full, recovered };
  });
  expect(result).toEqual({ before: 0, atMinute: 1, repeated: 1, at150: 2, full: 2, recovered: 3 });
  expect(errors).toEqual([]);
});

test('宝箱上限为五个，池满时新宝箱立即开启，开箱后复用对象且重复开箱不额外奖励', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const before = new Set(scene.children.list);
    const pendingStart = scene.pendingInsights;
    for (let i = 0; i < 6; i++) {
      scene.debugSpawnElite();
      scene.debugKillAll();
    }
    const full = scene.chests.count;
    // 第 6 个宝箱池满，已立即开启
    const afterOverflow = scene.pendingInsights;
    scene.debugOpenChests();
    const opened = scene.pendingInsights - afterOverflow;
    scene.debugOpenChests();
    const duplicate = scene.pendingInsights - afterOverflow - opened;
    return {
      full, chestsLeft: scene.chests.count, opened, duplicate, gainedAny: afterOverflow > pendingStart,
      allocated: scene.children.list.some((child) => !before.has(child)),
      banners: scene.children.list.filter((child) => child.name === 'event-banner').length,
    };
  });
  expect(result).toEqual({ full: 5, chestsLeft: 0, opened: 5, duplicate: 0, gainedAny: true, allocated: false, banners: 1 });
  expect(errors).toEqual([]);
});
