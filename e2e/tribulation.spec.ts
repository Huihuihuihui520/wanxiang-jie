import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { EnemyManager } from '../src/game/EnemyManager';
import type { InsightPanel } from '../src/game/InsightPanel';
import type { OrbManager } from '../src/game/OrbManager';
import type { TribulationSystem } from '../src/game/TribulationSystem';
import type { GameScene } from '../src/scenes/GameScene';
import type { PlayerStats } from '../src/systems/playerStats';

type Harness = Phaser.Scene & {
  debugState: GameScene['debugState'];
  debugStartTribulation: GameScene['debugStartTribulation'];
  debugSetLoadout: GameScene['debugSetLoadout'];
  elapsedMs: number;
  hp: number;
  stats: PlayerStats;
  enemies: EnemyManager;
  insightPanel: InsightPanel;
  tribulation: TribulationSystem;
  orbs: OrbManager;
  cultivation: { xp: number; level: number };
};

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

async function choose(page: Page, title: string): Promise<void> {
  // 真实点击卡片；保留面板 350ms 的防误触延迟。
  await page.waitForFunction(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const panel = scene.children.list.find((child) => child.type === 'Container' &&
      (child as Phaser.GameObjects.Container).depth === 2000) as Phaser.GameObjects.Container;
    return panel?.list.some((child) => child.type === 'Rectangle' &&
      (child as Phaser.GameObjects.Rectangle).width === 560 && child.input?.enabled);
  });
  const point = await page.evaluate((name) => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const container = scene.children.list.find((child) => child.type === 'Container' && (child as Phaser.GameObjects.Container).depth === 2000) as Phaser.GameObjects.Container;
    const text = container.list.find((child) => child.type === 'Text' && (child as Phaser.GameObjects.Text).text === name) as Phaser.GameObjects.Text;
    return { x: text.x, y: text.y };
  }, title);
  const box = (await page.locator('#game canvas').boundingBox())!;
  await expect.poll(async () => {
    await page.mouse.click(box.x + point.x / 720 * box.width, box.y + point.y / 1280 * box.height);
    return page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as unknown as Harness).insightPanel.isOpen);
  }).toBe(false);
}

test('心魔劫结束后选择先天道体，永久增加气血且不占槽位', async ({ page }) => {
  const errors = await openGame(page);
  const initial = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    scene.scene.pause();
    // 固定选择池，先天道体位于三张卡片中；仍走真实抽取与选择回调。
    (scene.tribulation as unknown as { rng: () => number }).rng = () => 0.2;
    scene.debugStartTribulation(0);
    return {
      state: scene.debugState(), maxHp: scene.stats.maxHp,
      demons: scene.enemies.active.filter((e) => e.def.id === 'heart_demon').length,
      countdown: (scene.children.getByName('tribulation-countdown') as Phaser.GameObjects.Text).text,
      banner: (scene.children.getByName('event-banner') as Phaser.GameObjects.Text).text,
    };
  });
  expect(initial.demons).toBeGreaterThanOrEqual(4);
  expect(initial.state.tribulation).toEqual({ index: 0, remainingMs: 30_000 });
  expect(initial.countdown).toContain('30 秒');
  expect(initial.banner).toBe('心魔劫降临！撑过 30 秒');
  const modal = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    scene.tribulation.update(scene.elapsedMs + 30_000);
    const texts = scene.children.list.filter((c) => c.type === 'Container' && (c as Phaser.GameObjects.Container).depth === 2000)
      .flatMap((c) => (c as Phaser.GameObjects.Container).list)
      .filter((c) => c.type === 'Text').map((c) => (c as Phaser.GameObjects.Text).text);
    scene.scene.resume();
    return { state: scene.debugState(), texts };
  });
  expect(modal.state.mode).toBe('insight');
  expect(modal.state.tribulation).toBeNull();
  expect(modal.texts.filter((text) => text === '先天词条')).toHaveLength(4);
  await choose(page, '先天道体');
  await expect.poll(() => page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    return scene.stats.maxHp;
  })).toBe(initial.maxHp + 40);
  const after = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    const loadout = scene.debugState().loadout;
    scene.debugSetLoadout(loadout);
    return { state: scene.debugState(), owned: scene.tribulation.owned, maxHp: scene.stats.maxHp };
  });
  expect(after.state.mode).toBe('play');
  expect(after.state.loadout).toEqual(initial.state.loadout);
  expect(after.owned).toEqual([{ id: 'innate_body', level: 1 }]);
  expect(after.maxHp).toBe(initial.maxHp + 40);
  await page.waitForTimeout(3000);
  expect(errors).toEqual([]);
});

test('落雷预警满 800ms 才造成减伤后的伤害，各轮复用固定预警池', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    scene.scene.pause();
    (scene.tribulation as unknown as { rng: () => number }).rng = () => 0;
    scene.stats.damageTakenMul = 0.5;
    const initialHp = scene.hp;
    scene.debugStartTribulation(0); // 所有落点都在主角脚下。
    const pool = scene.children.list.filter((c) => c.name.startsWith('tribulation-telegraph-'));
    const firstWarnings = pool.filter((c) => (c as Phaser.GameObjects.Graphics).visible).length;
    scene.tribulation.update(scene.elapsedMs + 799);
    const before = scene.hp;
    scene.tribulation.update(scene.elapsedMs + 800);
    const struck = scene.hp;
    scene.tribulation.update(scene.elapsedMs + 950);
    const hidden = pool.every((c) => !(c as Phaser.GameObjects.Graphics).visible);
    scene.tribulation.update(scene.elapsedMs + 1200);
    const secondWarnings = pool.filter((c) => (c as Phaser.GameObjects.Graphics).visible).length;
    scene.debugStartTribulation(2);
    const lastWarnings = pool.filter((c) => (c as Phaser.GameObjects.Graphics).visible).length;
    const demons = scene.enemies.active.filter((e) => e.def.id === 'heart_demon').length;
    const samePool = pool.every((c) => scene.children.list.includes(c));
    scene.hp = 0;
    scene.tribulation.update(scene.elapsedMs + 30_000);
    return {
      initialHp, before, struck, hidden, firstWarnings, secondWarnings, lastWarnings, demons, samePool,
      poolSize: pool.length, onTop: pool.every((c) => (c as Phaser.GameObjects.Graphics).depth >= 1500),
      panelAfterDeath: scene.insightPanel.isOpen,
    };
  });
  expect(result.before).toBe(result.initialHp);
  expect(result.struck).toBe(result.initialHp - 30);
  expect(result.hidden).toBe(true);
  expect([result.firstWarnings, result.secondWarnings, result.lastWarnings]).toEqual([3, 3, 7]);
  expect(result.poolSize).toBe(24);
  expect(result.samePool && result.onTop).toBe(true);
  expect(result.demons).toBeGreaterThanOrEqual(12);
  expect(result.panelAfterDeath).toBe(false);
  expect(errors).toEqual([]);
});

test('先天聚灵立即收取灵气，拾取加成持续到本局结束且重开清空', async ({ page }) => {
  const errors = await openGame(page);
  const initial = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    scene.scene.pause();
    (scene.tribulation as unknown as { rng: () => number }).rng = () => 0.2;
    scene.debugStartTribulation(0);
    scene.tribulation.update(scene.elapsedMs + 30_000);
    const state = scene.debugState();
    scene.orbs.drop(state.x + 500, state.y, 1);
    scene.orbs.drop(state.x - 500, state.y, 2);
    scene.scene.resume();
    return { pickupRadius: scene.stats.pickupRadius, xp: scene.cultivation.xp, loadout: state.loadout };
  });
  await choose(page, '先天聚灵');
  const after = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    const orbs = (scene.orbs as unknown as { orbs: { alive: boolean }[] }).orbs;
    return {
      pickupRadius: scene.stats.pickupRadius, xp: scene.cultivation.xp, state: scene.debugState(),
      owned: scene.tribulation.owned, aliveOrbs: orbs.filter((orb) => orb.alive).length,
    };
  });
  expect(after.pickupRadius).toBe(initial.pickupRadius * 1.5);
  expect(after.xp).toBe(initial.xp + 3);
  expect(after.aliveOrbs).toBe(0);
  expect(after.state.loadout).toEqual(initial.loadout);
  expect(after.owned).toEqual([{ id: 'innate_magnet', level: 1 }]);
  await page.evaluate(() => window.__GAME__!.scene.getScene('GameScene').scene.restart());
  await expect.poll(() => page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as Harness;
    return { owned: scene.tribulation.owned, pickupRadius: scene.stats.pickupRadius };
  })).toEqual({ owned: [], pickupRadius: initial.pickupRadius });
  expect(errors).toEqual([]);
});
