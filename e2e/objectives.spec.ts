import { expect, test } from '@playwright/test';
import type Phaser from 'phaser';
import { LIMITS } from '../src/config/limits';
import { MAP_OBJECTIVES } from '../src/data/run';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readPanel, reportFailures } from './helpers';

reportFailures();

test('第 4 分钟生成灵脉，按秒给修为，耗尽淡出后停止奖励', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause();
    // 用暂存修为统计累计奖励，避免升级扣除当前修为条。
    s.progress = { level: 30, xp: 0, held: 0, ready: true };
    s.elapsedMs = 239999;
    s.update(0, 0);
    const before = s.debugState().objectives.length;
    s.elapsedMs = 240000;
    s.update(0, 0);
    const vein = s.debugState().objectives[0];
    const distance = Math.hypot(vein.x - s.player.x, vein.y - s.player.y);
    const label = () => (s.children.getByName(`objective-label-${vein.id}`) as Phaser.GameObjects.Text | null)?.text;
    const initialLabel = label();
    s.objectives.update(1000, s.elapsedMs + 1000);
    const outside = s.progress.held;
    s.player.setPosition(vein.x, vein.y);
    s.objectives.update(1000, s.elapsedMs + 2000);
    const firstXp = s.progress.held - outside;
    const firstLeft = s.debugState().objectives[0].left;
    // 金丹圆满暂存修为，排除升级与选择面板对后续计时的影响。
    s.progress = { level: 30, xp: 0, held: 0, ready: true };
    for (let i = 0; i < 1000; i++) s.objectives.update(50, s.elapsedMs + 2000 + i * 50);
    const total = firstXp + s.progress.held;
    const remaining = s.debugState().objectives.length;
    const held = s.progress.held;
    s.objectives.update(1000, s.elapsedMs + 54000);
    return { before, kind: vein.kind, distance, initialLabel, outside, firstXp, firstLeft, total, remaining,
      removedLabel: label(), extra: s.progress.held - held };
  });
  expect(result.before).toBe(0);
  expect(result.kind).toBe('vein');
  expect(result.distance).toBeGreaterThanOrEqual(600);
  expect(result.distance).toBeLessThanOrEqual(900);
  expect(result.initialLabel).toBe('灵脉\n储量 100%');
  expect(result.outside).toBe(0);
  expect(result.firstXp).toBe(MAP_OBJECTIVES.vein.xpPerSec);
  expect(result.firstLeft).toBe(MAP_OBJECTIVES.vein.storage - MAP_OBJECTIVES.vein.xpPerSec);
  expect(result.total).toBeCloseTo(MAP_OBJECTIVES.vein.storage, 8);
  expect(result.remaining).toBe(0);
  expect(result.removedLabel).toBeUndefined();
  expect(result.extra).toBe(0);
  expect(errors).toEqual([]);
});

test('聚灵阵阵内 15 杀开启，下一杀 1.5 倍，阵外与到期无增益且不重叠乘算', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause();
    s.elapsedMs = 1000;
    const def = s.enemies.active[0].def;
    s.progress = { level: 30, xp: 0, held: 0, ready: true };
    const { x, y } = s.player;
    s.debugSpawnObjective('array', x, y);
    const label = () => (s.children.getByName('objective-label-0') as Phaser.GameObjects.Text).text;
    const initialLabel = label();
    const kill = () => {
      const before = s.progress.held;
      // 敌人在阵外也按玩家位置结算。
      s.onEnemyKilled(x + 1000, y, def);
      return s.progress.held - before;
    };
    s.player.x = x + 221;
    const base = kill();
    const outsideGuards = s.debugState().objectives[0].guardsLeft;
    s.player.x = x;
    for (let i = 0; i < 14; i++) kill();
    const before15 = s.debugState().objectives[0];
    const kill15 = kill();
    const active = s.debugState().objectives[0];
    const activeLabel = label();
    const buffed = kill();
    s.debugSpawnObjective('array', x, y);
    for (let i = 0; i < 15; i++) kill();
    const overlapping = kill();
    s.player.x = x + 221;
    const outside = kill();
    s.player.x = x;
    s.elapsedMs = active.activeUntilMs;
    // 无需先 update，到期的击杀也没有倍率。
    const expired = kill();
    s.objectives.update(0, s.elapsedMs);
    return { base, outsideGuards, before15, kill15, active, activeLabel, initialLabel, buffed, overlapping, outside,
      expiredRatio: expired / (def.xpValue * (1 + 0.15 * s.elapsedMs / 60000)), left: s.debugState().objectives.length };
  });
  expect(result.initialLabel).toBe('聚灵阵（未开启）\n15/15');
  expect(result.outsideGuards).toBe(15);
  expect(result.before15).toMatchObject({ guardsLeft: 1, activeUntilMs: 0 });
  expect(result.kill15).toBeCloseTo(result.base);
  expect(result.active).toMatchObject({ guardsLeft: 0, activeUntilMs: 31000 });
  expect(result.activeLabel).toBe('聚灵阵\n30秒');
  expect(result.buffed).toBeCloseTo(result.base * 1.5);
  expect(result.overlapping).toBeCloseTo(result.base * 1.5);
  expect(result.outside).toBeCloseTo(result.base);
  expect(result.expiredRatio).toBeCloseTo(1);
  expect(result.left).toBe(0);
  expect(errors).toEqual([]);
});

test('护宝阵阵内 20 杀只打开一次宝箱选择，移除区域和标签', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause();
    const def = { ...s.enemies.active[0].def, xpValue: 0, dropsChest: false };
    const { x, y } = s.player;
    s.debugSpawnObjective('vault', x, y);
    const kill = () => s.onEnemyKilled(x + 1000, y, def);
    s.player.x += 121;
    kill();
    const outside = s.debugState().objectives[0].guardsLeft;
    s.player.x = x;
    for (let i = 0; i < 19; i++) kill();
    const before = s.pendingInsights;
    const label = (s.children.getByName('objective-label-0') as Phaser.GameObjects.Text).text;
    kill();
    const after = s.pendingInsights;
    for (let i = 0; i < 20; i++) kill();
    s.flow.open();
    return { outside, before, after, label, repeated: s.pendingInsights, left: s.debugState().objectives.length,
      graphicRemoved: s.children.getByName('objective-0') === null, labelRemoved: s.children.getByName('objective-label-0') === null };
  });
  expect(result).toEqual({ outside: 20, before: 0, after: 1, label: '护宝阵\n1/20', repeated: 1,
    left: 0, graphicRemoved: true, labelRemoved: true });
  expect(await readPanel(page)).toContain('宝箱 · 机缘');
  expect(errors).toEqual([]);
});

test('三色罗盘在屏幕外显示，进入完整视野后隐藏；箭头固定复用', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause();
    const camera = s.cameras.main;
    const view = camera.worldView;
    const kinds = ['vein', 'array', 'vault'] as const;
    kinds.forEach((kind, i) => s.debugSpawnObjective(kind, view.right + 100 + i * 50, view.centerY));
    const read = () => kinds.map((_, i) => {
      const arrow = s.children.getByName(`objective-compass-${i}`) as Phaser.GameObjects.Triangle;
      return { visible: arrow.visible, color: arrow.fillColor, x: arrow.x, y: arrow.y, scroll: arrow.scrollFactorX };
    });
    s.objectives.update(0, s.elapsedMs);
    const offscreen = read();
    const objects = [...s.children.list];
    const targets = s.debugState().objectives;
    // 把目标移入镜头顶部 HUD 区，仍应按完整视野隐藏。
    camera.worldView.setTo(targets[0].x - view.width / 2, targets[0].y - 10, view.width, view.height);
    s.objectives.update(0, s.elapsedMs);
    return { offscreen, onscreen: read(), reused: s.children.list.every(child => objects.includes(child)),
      count: s.children.list.filter(child => child.name.startsWith('objective-compass-')).length };
  });
  expect(result.offscreen.map(a => a.visible)).toEqual([true, true, true]);
  expect(result.offscreen.map(a => a.color)).toEqual([0x48e5da, 0xffd45c, 0xc48aff]);
  expect(result.offscreen.every(a => a.scroll === 0 && a.x >= 48 && a.x <= 720 - 48 && a.y >= 240)).toBe(true);
  expect(result.onscreen.every(a => !a.visible)).toBe(true);
  expect(result.reused).toBe(true);
  expect(result.count).toBe(LIMITS.maxMapObjectives);
  expect(errors).toEqual([]);
});

test('目标上限为四，满时保留到期条目，腾出容量后补发；局结束及重启清理', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause();
    s.elapsedMs = 720000;
    s.objectives.update(0, s.elapsedMs);
    const initial = s.debugState().objectives;
    const overflow = s.debugSpawnObjective('vein', s.player.x, s.player.y);
    s.objectives.update(0, s.elapsedMs);
    const repeated = s.debugState().objectives;
    const vault = initial.find(o => o.kind === 'vault')!;
    s.player.setPosition(vault.x, vault.y);
    const def = { ...s.enemies.active[0].def, xpValue: 0, dropsChest: false };
    for (let i = 0; i < 20; i++) s.onEnemyKilled(vault.x, vault.y, def);
    s.objectives.update(0, s.elapsedMs);
    const refilled = s.debugState().objectives;
    s.hp = 0;
    s.update(0, 0);
    const cleared = s.debugState().objectives.length;
    const objectsLeft = s.children.list.filter(c => c.name.startsWith('objective-')).length;
    s.scene.restart();
    return { initial, overflow, repeated, refilled, cleared, objectsLeft };
  });
  expect(result.initial).toHaveLength(4);
  expect(result.overflow).toBe(false);
  expect(result.repeated.map(o => o.id)).toEqual(result.initial.map(o => o.id));
  expect(result.refilled).toHaveLength(4);
  expect(result.refilled.map(o => o.kind)).toEqual(['vein', 'array', 'vein', 'vault']);
  expect(result.cleared).toBe(0);
  expect(result.objectsLeft).toBe(0);
  await expect.poll(() => page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    return { objectives: s.debugState().objectives.length,
      arrows: s.children.list.filter(c => c.name.startsWith('objective-compass-')).length };
  })).toEqual({ objectives: 0, arrows: LIMITS.maxMapObjectives });
  expect(errors).toEqual([]);
});
