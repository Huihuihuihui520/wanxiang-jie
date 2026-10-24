import { expect, test, type Page } from '@playwright/test';
import { ARTIFACTS } from '../src/data/artifacts';
import type { ArtifactDef } from '../src/data/artifacts/types';
import type { GameScene } from '../src/scenes/GameScene';

async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene'));
  return errors;
}

test('惊鸿只对宿主命中生效，对照组不会麻痹', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate((defs) => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    (scene.combat as unknown as { rng: () => number }).rng = () => 0;
    const main = { id: 'qinggang_sword', level: 1 };
    const run = (socketed: boolean) => {
      scene.debugSetLoadout({ artifacts: socketed ? [main, { id: 'jinghong_sword_pill', level: 5, host: main.id }] : [main],
        techniques: [], artifactSlots: 2, techniqueSlots: 2, socketsPerMain: 1 });
      scene.stats.critChance = 0;
      scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 1000);
      const enemy = scene.enemies.active.at(-1)!;
      scene.combat.hitEnemy(enemy, 1, defs.qinggang_sword);
      return enemy.status.paralyzeMs;
    };
    return { plain: run(false), spirit: run(true) };
  }, ARTIFACTS);
  expect(result).toEqual({ plain: 0, spirit: 400 });
  expect(errors).toEqual([]);
});

test('碎星按器灵等级迸发，隔离宿主和内置冷却，迸发自身不连锁', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(defs => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [
      { id: 'qinggang_sword', level: 1 }, { id: 'xiangmo_pestle', level: 1 },
      { id: 'suixing_sword_aura', level: 5, host: 'xiangmo_pestle' },
    ], techniques: [], artifactSlots: 2, techniqueSlots: 2, socketsPerMain: 1 });
    scene.stats.critChance = 1;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 1000);
    const target = scene.enemies.active.at(-1)!;
    const pool = scene.projectiles as unknown as { items: { alive: boolean; damage: number; source: ArtifactDef | null }[] };
    const bursts = () => pool.items.filter(p => p.alive && p.source?.triggerSource);
    scene.combat.hitEnemy(target, 1, defs.qinggang_sword);
    const other = bursts().length;
    scene.combat.hitEnemy(target, 1, defs.xiangmo_pestle);
    const first = bursts().length;
    const damage = bursts()[0].damage;
    scene.combat.hitEnemy(target, 1, defs.xiangmo_pestle);
    const cooldown = bursts().length;
    scene.combat.hitEnemy(target, 1, bursts()[0].source!);
    const chain = bursts().length;
    scene.triggers.update(300);
    scene.combat.hitEnemy(target, 1, defs.xiangmo_pestle);
    return { other, first, damage, cooldown, chain, after: bursts().length };
  }, ARTIFACTS);
  expect(result).toEqual({ other: 0, first: 4, damage: 40, cooldown: 4, chain: 4, after: 8 });
  expect(errors).toEqual([]);
});

test('重压在基础伤害中附加上限气血，触发伤害不重复附加', async ({ page }) => {
  const errors = await openGame(page);
  const ruler = { ...ARTIFACTS.zhenyue_ruler, id: 'test-ruler-main', onHit: undefined };
  const result = await page.evaluate(def => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    // 临时主位保留镇岳 5 级攻击，正式镇岳只出现一次，作为重压器灵。
    scene.debugEquip(def);
    scene.debugSetLoadout({ artifacts: [{ id: def.id, level: 5 }, { id: 'zhenyue_ruler', level: 1, host: def.id }],
      techniques: [], artifactSlots: 2, techniqueSlots: 2, socketsPerMain: 1 });
    scene.stats.critChance = 0;
    scene.stats.damageMul = 1.7;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 1000);
    const enemy = scene.enemies.active.at(-1)!;
    scene.enemies.grid.clear(); scene.enemies.grid.insert(enemy);
    const hp = enemy.hp;
    scene.artifacts.update(0, scene.combat);
    const expected = (50 + scene.stats.maxHp * 0.02) * scene.stats.damageMul;
    const normal = hp - enemy.hp;
    const before = enemy.hp;
    scene.combat.hitEnemy(enemy, 10, { ...def, triggerSource: true });
    return { normal, expected, trigger: before - enemy.hp };
  }, ruler);
  expect(result.normal).toBeCloseTo(result.expected);
  expect(result.trigger).toBeCloseTo(17);
  expect(errors).toEqual([]);
});

test('反击让刚出手的主法宝同帧再次就绪，受内置冷却限制', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [{ id: 'qinggang_sword', level: 1 }, { id: 'hutong_ring', level: 5, host: 'qinggang_sword' }],
      techniques: [], artifactSlots: 2, techniqueSlots: 2, socketsPerMain: 1 });
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 200, scene.player.y, 1000);
    scene.enemies.grid.clear(); for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    const pool = scene.projectiles as unknown as { items: { alive: boolean }[] };
    const count = () => pool.items.filter(p => p.alive).length;
    scene.artifacts.update(1000, scene.combat);
    const first = count();
    scene.damagePlayer(1); scene.artifacts.update(0, scene.combat);
    const counter = count();
    scene.elapsedMs += 699;
    scene.damagePlayer(1); scene.artifacts.update(0, scene.combat);
    const blocked = count();
    scene.elapsedMs += 1;
    scene.damagePlayer(1); scene.artifacts.update(0, scene.combat);
    return { first, counter, blocked, ready: count() };
  });
  expect(result).toEqual({ first: 1, counter: 2, blocked: 2, ready: 3 });
  expect(errors).toEqual([]);
});

test('接触、落雷、宗门预警统一调用受伤入口，零伤害不触发', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [], techniques: [], artifactSlots: 2, techniqueSlots: 2 });
    let calls = 0;
    const original = scene.onPlayerHurt.bind(scene);
    scene.onPlayerHurt = () => { calls++; original(); };
    scene.damagePlayer(0); scene.damagePlayer(-1);
    const zero = calls;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x, scene.player.y, 1000);
    scene.enemies.grid.clear(); for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    scene.updateContact(0.016);
    const contact = calls;
    // 走真实预警计时与 host 回调：固定随机数让落雷落在脚下。
    const trib = scene.tribulation as unknown as { rng: () => number; debugStart(i: number, ms: number): void; update(ms: number): void };
    trib.rng = () => 0;
    trib.debugStart(0, scene.elapsedMs);
    trib.update(scene.elapsedMs + 800);
    const lightning = calls;
    const sect = scene.sects.state[0]; scene.player.setPosition(sect.x, sect.y);
    scene.sects.update(0, 0); scene.sects.update(20000, 20000);
    scene.sects.update(3000, 23000); scene.sects.update(1000, 24000);
    const master = calls;
    scene.damagePlayer(99999);
    return { zero, contact, lightning, master, hp: scene.hp, final: calls };
  });
  expect(result.zero).toBe(0);
  expect(result.contact).toBe(1);
  expect(result.lightning).toBeGreaterThan(result.contact);
  expect(result.master).toBe(result.lightning + 1);
  expect(result.hp).toBe(0);
  expect(result.final).toBe(result.master + 1);
  expect(errors).toEqual([]);
});
