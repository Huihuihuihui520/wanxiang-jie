import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import { ARTIFACTS } from '../src/data/artifacts';
import { ENEMY_DOMAIN_LORD, ENEMY_QINGXIAO_MASTER } from '../src/data/enemies';
import type { GameScene } from '../src/scenes/GameScene';

async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene'));
  return errors;
}

/** 每炉三次真实点“炼”，镜头保持滚动坐标；卡片默认操作不得被误触。 */
async function refineThree(page: Page, kind: 'artifact' | 'technique'): Promise<void> {
  await page.evaluate(kind => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.rng = () => 0;
    if (kind === 'artifact') {
      scene.debugSetLoadout({ artifacts: [{ id: 'qinggang_sword', level: 1 }], techniques: [],
        artifactSlots: 2, techniqueSlots: 0, socketsPerMain: 1 });
    } else {
      scene.debugSetLoadout({ artifacts: [{ id: 'qinggang_sword', level: 5 }, { id: 'zhenyue_ruler', level: 5 },
        { id: 'liuguang_sword_box', level: 5, host: 'qinggang_sword' }, { id: 'handi_hammer', level: 5, host: 'zhenyue_ruler' }],
      techniques: [{ id: 'qingxiao_sword_art', level: 4 }, { id: 'yujian_art', level: 5 }],
      artifactSlots: 2, techniqueSlots: 2, socketsPerMain: 1 });
    }
  }, kind);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      scene.flow.addLevelInsights(1); scene.flow.open();
    });
    const button = () => page.evaluate(() => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      const panel = scene.children.getByName('insight-panel') as Phaser.GameObjects.Container;
      const rect = panel?.getByName('insight-action-0-furnace') as Phaser.GameObjects.Rectangle | null;
      return rect?.input?.enabled ? { x: rect.x, y: rect.y } : null;
    });
    await expect.poll(button).not.toBeNull();
    const point = (await button())!, box = (await page.locator('#game canvas').boundingBox())!;
    await page.mouse.click(box.x + point.x / 720 * box.width, box.y + point.y / 1280 * box.height);
    await expect.poll(() => page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).insightPanel.isOpen)).toBe(false);
  }
  await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).scene.pause());
}

test('三次炼法宝卡十五秒成万兵剑胎，增加辅孔且配装栏出现新小格', async ({ page }) => {
  const errors = await openGame(page);
  await refineThree(page, 'artifact');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const countSockets = () => scene.children.list.filter(child => child.type === 'Rectangle'
      && (child as Phaser.GameObjects.Rectangle).width === 40
      && (child as Phaser.GameObjects.Rectangle).depth === 900).length;
    const before = countSockets();
    const brewing = scene.furnace!.state.brewing!;
    const ingredients = brewing.ingredients;
    scene.furnace!.update(brewing.remainingMs - 1);
    const early = scene.loadout.artifacts[0].sockets;
    scene.furnace!.update(1);
    return { before, after: countSockets(), ingredients, early, sockets: scene.loadout.artifacts[0].sockets,
      banner: (scene.children.getByName('event-banner') as Phaser.GameObjects.Text).text,
      pending: scene.pendingInsights, level: scene.loadout.artifacts[0].level };
  });
  expect(result.ingredients).toEqual(Array(3).fill({ kind: 'artifact', school: 'sword' }));
  expect(result.early).toBeUndefined(); expect(result.sockets).toBe(2);
  expect(result.after).toBe(result.before + 1); expect(result.level).toBe(1); expect(result.pending).toBe(0);
  expect(result.banner).toBe('乾坤鼎成丹：万兵剑胎'); expect(errors).toEqual([]);
});

test('三次炼功法卡成醍醐灌顶丹，功法加一层但不超过五层', async ({ page }) => {
  const errors = await openGame(page);
  await refineThree(page, 'technique');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const ingredients = scene.furnace!.state.brewing!.ingredients;
    scene.furnace!.update(15000);
    return { ingredients, techniques: scene.loadout.techniques,
      banner: (scene.children.getByName('event-banner') as Phaser.GameObjects.Text).text };
  });
  expect(result.ingredients.every(item => item.kind === 'technique')).toBe(true);
  expect(result.techniques).toEqual([{ id: 'qingxiao_sword_art', level: 5 }, { id: 'yujian_art', level: 5 }]);
  expect(result.banner).toBe('乾坤鼎成丹：醍醐灌顶丹'); expect(errors).toEqual([]);
});

test('顿悟与先天词条选择期间炉时间暂停，关闭后按游戏时间继续', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    for (let i = 0; i < 3; i++) scene.addIngredient({ kind: 'material' });
    const before = scene.furnace!.state.brewing!.remainingMs;
    scene.flow.addLevelInsights(1); scene.flow.open();
    for (let i = 0; i < 20; i++) scene.update(0, 50);
    const insight = scene.furnace!.state.brewing!.remainingMs;
    scene.insightPanel.close(); scene.setChoosing(false);
    // 通过真实心魔劫结束路径打开先天词条选择。
    scene.debugStartTribulation(0); scene.tribulation!.update(scene.elapsedMs + 30000);
    for (let i = 0; i < 20; i++) scene.update(0, 50);
    const innate = scene.furnace!.state.brewing!.remainingMs;
    scene.insightPanel.close(); scene.setChoosing(false);
    scene.furnace!.update(1000);
    return { before, insight, innate, resumed: scene.furnace!.state.brewing!.remainingMs };
  });
  expect(result).toEqual({ before: 15000, insight: 15000, innate: 15000, resumed: 14000 }); expect(errors).toEqual([]);
});

test('丹药槽外永久叠加、飞剑穿透和首领增伤生效，重开清空', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(({ sword, bosses }) => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [{ id: 'qinggang_sword', level: 1 }], techniques: [], artifactSlots: 2, techniqueSlots: 2, socketsPerMain: 1 });
    const slots = scene.loadout.techniqueSlots;
    // 两炉破障丹，加一炉太白庚金丹。
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < 3; i++) scene.addIngredient({ kind: 'material' });
      scene.furnace!.update(15000);
    }
    scene.addIngredient({ kind: 'artifact', school: 'sword' }); scene.addIngredient({ kind: 'technique', school: 'sword' });
    scene.addIngredient({ kind: 'material' }); scene.furnace!.update(15000);
    scene.stats.critChance = 0;
    const damages = [...bosses, scene.enemies.defaultDef].map(def => {
      scene.enemies.spawn(def, scene.player.x + 300, scene.player.y, 1000);
      const enemy = scene.enemies.active.at(-1)!, before = enemy.hp;
      scene.combat.hitEnemy(enemy, 10, sword); return before - enemy.hp;
    });
    scene.enemies.grid.clear(); for (const enemy of scene.enemies.active) scene.enemies.grid.insert(enemy);
    scene.artifacts.update(1000, scene.combat);
    const pool = scene.projectiles as unknown as { items: { alive: boolean; pierceLeft: number }[] };
    return { damages, bossDamagePct: scene.stats.bossDamagePct, extraPierce: scene.stats.extraPierce,
      projectiles: pool.items.filter(p => p.alive).map(p => p.pierceLeft), owned: scene.furnace!.owned,
      techniques: scene.loadout.techniques, slots, afterSlots: scene.loadout.techniqueSlots };
  }, { sword: ARTIFACTS.qinggang_sword, bosses: [ENEMY_QINGXIAO_MASTER, ENEMY_DOMAIN_LORD] });
  expect(result.damages).toEqual([18, 18, 10]); expect(result.bossDamagePct).toBeCloseTo(0.8); expect(result.extraPierce).toBe(1);
  expect(result.projectiles).toEqual([2, 2]); expect(result.techniques).toEqual([]); expect(result.afterSlots).toBe(result.slots);
  expect(result.owned).toContainEqual({ id: 'pozhang_pill', level: 2 });
  await page.evaluate(() => { const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene; scene.scene.restart(); });
  await expect.poll(() => page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).furnace?.owned.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('精英给一份妖丹，宗门覆灭给两份，吐纳不显示炼', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause(); scene.debugSpawnElite(); scene.debugKillAll();
    const elite = scene.furnace!.state.pending;
    const sect = scene.sects.state[0]; scene.player.setPosition(sect.x, sect.y);
    scene.sects.update(0, 0); scene.sects.update(20000, 20000);
    const master = scene.enemies.active.find(e => e.def.id === 'qingxiao_master')!;
    const { x, y, def } = master;
    scene.enemies.damage(master, Infinity); scene.onEnemyKilled(x, y, def, null);
    const ingredients = scene.furnace!.state.brewing?.ingredients;
    scene.debugSetLoadout({ artifacts: [], techniques: [], artifactSlots: 0, techniqueSlots: 0 });
    scene.flow.open();
    const panel = scene.children.getByName('insight-panel') as Phaser.GameObjects.Container;
    return { elite, ingredients, furnaceButton: !!panel.getByName('insight-action-0-furnace') };
  });
  expect(result.elite).toEqual([{ kind: 'material' }]); expect(result.ingredients).toEqual(Array(3).fill({ kind: 'material' }));
  expect(result.furnaceButton).toBe(false); expect(errors).toEqual([]);
});
