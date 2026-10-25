import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readPanel, reportFailures } from './helpers';

reportFailures();
test('周天：跨两个功法共享6实体，4秒消失；原生游龙环绕保持运行', async ({ page }) => {
  const errors = collectErrors(page); await openGame(page);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.techniques.destroy(); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, techniques: [{ id: 'taibai_sword_art', level: 5 }, { id: 'liekong_sword_qi', level: 5 },
      { id: 'youlong_sword_guard', level: 1 }], treasures: { main: { id: 'liuyun_sword', spirits: ['zhoutian'] } } });
    s.enemies.spawn(s.enemies.defaultDef, s.player.x + 200, s.player.y, 100000);
    s.enemies.active[0].hp = 1e9;
    const slots = s.techniques['slots'];
    let published = 0, radiusValid = true; const ended: string[] = [];
    s.events.on('temporary-orbit-nodes', (_ctx: unknown, _source: unknown, points: { x: number; y: number }[]) => {
      published++; radiusValid &&= points.length <= 6 && points.every(p => Math.abs(Math.hypot(p.x - s.player.x, p.y - s.player.y) - 110) < 1e-6);
    });
    s.events.on('temporary-orbit-ended', (id: string) => ended.push(id));
    const count = () => ['taibai_sword_art', 'liekong_sword_qi'].reduce((n, id) => n + (slots.get(id)!.behavior as unknown as { count: number }).count, 0);
    s.techniques.update(1, s.combat); const first = count();
    for (let i = 0; i < 10; i++) { s.techniques.advance(Infinity); s.techniques.update(1, s.combat); }
    const capped = count(); s.debugKillAll(); s.elapsedMs += 3999; s.techniques.update(1, s.combat); const alive = count();
    s.elapsedMs++; s.techniques.update(1, s.combat);
    const expired = count(), native = slots.get('youlong_sword_guard')!.kind;
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'liuyun_sword', spirits: [] } } });
    return { first, capped, alive, expired, native, published, radiusValid, ended };
  });
  expect(r).toMatchObject({ first: 6, capped: 6, alive: 6, expired: 0, native: 'orbit', radiusValid: true });
  expect(r.published).toBeGreaterThan(0); expect(r.ended.sort()).toEqual(['liekong_sword_qi', 'taibai_sword_art']); expect(errors).toEqual([]);
});

test('周天持续区域：旋转毒云伤害、共用ZonePool、4秒回收且移除恢复原形态', async ({ page }) => {
  await openGame(page, 'poison');
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.techniques.destroy(); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'qingmu_gourd', spirits: ['zhoutian'] } } });
    s.enemies.spawn(s.enemies.defaultDef, s.player.x + 110, s.player.y, 100000);
    const target = s.enemies.active[0]; target.hp = 1e7; target.radius = 20;
    s.techniques.update(1, s.combat);
    const behavior = s.techniques['slots'].get('wanzhang_poison_art')!.behavior as unknown as { entities: { zone: { x: number; y: number; radius: number; active: boolean } }[] };
    const zone = behavior.entities[0].zone;
    const live = { radius: zone.radius, distance: Math.hypot(zone.x - s.player.x, zone.y - s.player.y), poisoned: target.poison.stacks };
    for (let i = 0; i < 5; i++) { s.techniques.advance(Infinity); s.techniques.update(1, s.combat); }
    const sharedTickStacks = target.poison.stacks;
    s.debugKillAll(); s.elapsedMs += 4000; s.techniques.update(1, s.combat);
    const released = !zone.active;
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'qingmu_gourd', spirits: [] } } });
    return { live, sharedTickStacks, released, kind: s.techniques['slots'].get('wanzhang_poison_art')!.kind };
  });
  expect(r.live.radius).toBe(75); expect(r.live.distance).toBeCloseTo(110); expect(r.live.poisoned).toBe(2);
  expect(r.sharedTickStacks).toBe(2);
  expect(r.released).toBe(true); expect(r.kind).toBe('zone');
});

test('惊鸿：349ms无伤害、350ms瞬间贯穿整条420线，最近4目标且共用投射物池', async ({ page }) => {
  const errors = collectErrors(page); await openGame(page);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.techniques.destroy(); s.projectiles.update(10, s.combat); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, second: 'specialist', realm: 'jindan',
      treasures: { main: { id: 'liuyun_sword', spirits: ['jinghong'] } } }); s.stats.critChance = 0;
    const targets = [400, 300, 200, 100, 350].map(dx => {
      s.enemies.spawn(s.enemies.defaultDef, s.player.x + dx, s.player.y, 100000);
      const e = s.enemies.active.at(-1)!; e.hp = 1e6; e.radius = 5; return e;
    });
    s.enemies.grid.clear(); for (const e of targets) s.enemies.grid.insert(e);
    s.techniques.update(1, s.combat); const pooled = s.projectiles.countSource('taibai_sword_art');
    s.projectiles.update(0.349, s.combat); const before = targets.map(e => e.hp);
    s.projectiles.update(0.001, s.combat);
    return { pooled, before, hit: targets.map(e => e.hp < 1e6), after: s.projectiles.countSource('taibai_sword_art') };
  });
  expect(r.pooled).toBe(1); expect(r.before).toEqual(Array<number>(5).fill(1e6));
  expect(r.hit).toEqual([false, true, true, true, true]); expect(r.after).toBe(0); expect(errors).toEqual([]);
});

test('护宝阵真正开出器灵选项；重新抽取仍只给器灵，延迟奖励保留类型', async ({ page }) => {
  await openGame(page);
  const deferred = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.debugSetBuild({ ...s.build, second: 'specialist', realm: 'jindan',
      treasures: { main: { id: 'liuyun_sword', spirits: [] } } });
    s.debugSpawnObjective('vault', s.player.x, s.player.y);
    const original = s.rewardsDeferred.bind(s); s.rewardsDeferred = () => true;
    const def = { ...s.enemies.defaultDef, xpValue: 0, dropsChest: false };
    for (let i = 0; i < 20; i++) s.onEnemyKilled(s.player.x + 1000, s.player.y, def);
    const hidden = s.pendingInsights; s.rewardsDeferred = original;
    s.flow.open();
    return hidden;
  });
  expect(deferred).toBe(0);
  const texts = await readPanel(page);
  expect(texts!.filter(t => t.startsWith('器灵 ·') && t !== '器灵 · 形态')).toHaveLength(3);
  expect(texts!.some(t => t.startsWith('法宝 ·'))).toBe(false);
  await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const panel = s.children.getByName('insight-panel') as Phaser.GameObjects.Container;
    panel.list.find(c => c.name === 'insight-reroll')!.emit('pointerup');
  });
  const rerolled = await readPanel(page);
  expect(rerolled!.filter(t => t.startsWith('器灵 ·') && t !== '器灵 · 形态')).toHaveLength(3);
  expect(rerolled!.some(t => t.startsWith('法宝 ·'))).toBe(false);
});
