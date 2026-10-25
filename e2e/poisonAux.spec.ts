import { expect, test } from '@playwright/test';
import { collectErrors, reportFailures } from './helpers';
import { installPoison } from './poisonHelpers';

reportFailures();

test('断肠蚀心咒：按当前毒伤结算、十层起多一半，倍率只乘一次，不暴击或改变原毒层', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, cast } = window.__poisonSetup__!(['duanchang_curse']);
    const clean = spawn(20), nine = spawn(60, 0, 9), ten = spawn(100, 0, 10), full = spawn(140, 0, 20);
    scene.stats.poisonStackDps = 4.6; scene.stats.poisonDpsPct = 0.4; scene.stats.critChance = 1;
    scene.stats.schoolAmp = { ...scene.stats.schoolAmp, poison: 0.35 }; scene.stats.levelDamageMul = 1.78;
    scene.stats.directDamagePct = 10;
    Object.assign(full.debuffs, { vulnPct: 0.2, vulnMs: 1000, poisonVulnPct: 0.4, poisonVulnMs: 1000 });
    full.status.armorBreakMs = 1000; // 咒术取当前每秒毒伤，不额外套一次直接命中的破甲增幅。
    scene.combat.addCritOverride(() => true);
    const before = [nine, ten, full].map((e) => ({ ...e.poison }));
    const crits: boolean[] = [];
    scene.runEvents.on('hit', (e) => { if (e.source.id === 'duanchang_curse') crits.push(e.crit); });
    cast();
    return { lost: [clean, nine, ten, full].map((e) => 10000 - e.hp), before,
      after: [nine, ten, full].map((e) => ({ ...e.poison })), crits };
  });
  const mul = 1.35 * 1.4 * 1.78;
  expect(result.lost[0]).toBe(0);
  expect(result.lost[1]).toBeCloseTo(9 * 4.6 * mul);
  expect(result.lost[2]).toBeCloseTo(10 * 4.6 * 1.5 * mul);
  expect(result.lost[3]).toBeCloseTo(20 * 4.6 * 1.5 * mul * 1.2 * 1.4);
  expect(result.after).toEqual(result.before);
  expect(result.crits).toEqual([false, false, false]); expect(errors).toEqual([]);
});

test('断肠蚀心咒：每波最多50个染毒目标，三秒冷却，无毒目标不占名额', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, grid } = window.__poisonSetup__!(['duanchang_curse']);
    for (let i = 0; i < 5; i++) spawn(50);
    for (let i = 0; i < 60; i++) spawn(60, 0, 1);
    grid(); scene.techniques.update(1, scene.combat);
    const hit = () => scene.enemies.active.filter((e) => e.hp < 10000).length;
    const first = hit(), damage = scene.enemies.active.reduce((n, e) => n + 10000 - e.hp, 0);
    scene.techniques.update(2999, scene.combat);
    const within = scene.enemies.active.reduce((n, e) => n + 10000 - e.hp, 0);
    scene.techniques.update(1, scene.combat);
    return { first, damage, within, after: scene.enemies.active.reduce((n, e) => n + 10000 - e.hp, 0),
      clean: scene.enemies.active.filter((e) => e.poison.stacks === 0).map((e) => e.hp) };
  });
  expect(result.first).toBe(50);
  expect(result.damage).toBeCloseTo(50 * 2 * 1.1 * 1.1);
  expect(result.within).toBeCloseTo(result.damage); expect(result.after).toBeCloseTo(result.damage * 2);
  expect(result.clean).toEqual([10000, 10000, 10000, 10000, 10000]); expect(errors).toEqual([]);
});

test('腐骨毒沼：补40%毒伤易伤，每跳最多35目标，直接伤害不增幅，复用敌人不继承减益', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, cast, tick } = window.__poisonSetup__!(['fugu_poison_swamp'], 5);
    for (let i = 0; i < 40; i++) spawn(50);
    cast();
    const affected = scene.enemies.active.filter((e) => e.debuffs.poisonVulnMs > 0);
    const target = affected[0];
    const pct = target.debuffs.poisonVulnPct;
    const stacks = target.poison.stacks;
    scene.combat.hitEnemy(target, 10, { id: 'probe', school: 'sword', source: 'direct', color: 0,
      hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 });
    const direct = 10000 - target.hp;
    const hp = target.hp;
    tick(500, false, true);
    const dot = hp - target.hp;
    const old = { id: target.id, generation: target.generation };
    if (scene.enemies.damage(target, target.hp)) scene.onEnemyKilled(target.x, target.y, target.def);
    const fresh = spawn(400);
    return { count: affected.length, pct, stacks, direct, dot, old, fresh: { id: fresh.id, generation: fresh.generation,
      ms: fresh.debuffs.poisonVulnMs, pct: fresh.debuffs.poisonVulnPct } };
  });
  expect(result.count).toBe(35); expect(result.pct).toBe(0.4); expect(result.stacks).toBe(3);
  expect(result.direct).toBeCloseTo(10); expect(result.dot).toBeCloseTo(3 * 2 * 0.5 * 1.1 * 1.1 * 1.4);
  expect(result.fresh.id).toBe(result.old.id); expect(result.fresh.generation).toBe(result.old.generation + 1);
  expect(result.fresh.ms).toBe(0); expect(result.fresh.pct).toBe(0); expect(errors).toEqual([]);
});

test('百毒护体：只计180像素内染毒敌人、最多15名；减伤和限时属性共用上限且不会逐帧漂移', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__poisonSetup__!(['baidu_guard'], 5);
    for (let i = 0; i < 20; i++) spawn(80, 0, 1);
    spawn(400, 0, 20); spawn(400, 0, 20); spawn(20);
    scene.poisonAux.update();
    const first = { count: scene.poisonAux.nearbyCount, reduction: scene.stats.damageReduction, speed: scene.stats.moveSpeed };
    for (let i = 0; i < 20; i++) scene.poisonAux.update();
    const repeat = { reduction: scene.stats.damageReduction, speed: scene.stats.moveSpeed };
    scene.addTimedBuff({ id: 'probe', durationMs: 1000, damageReductionPct: 0.9, moveSpeedPct: 0.2 });
    const capped = scene.stats.damageReduction;
    for (const e of scene.enemies.active) if (e.x - scene.player.x < 200) e.poison.stacks = 0;
    scene.poisonAux.update();
    const withBuff = { count: scene.poisonAux.nearbyCount, reduction: scene.stats.damageReduction, speed: scene.stats.moveSpeed };
    scene.removeTimedBuff('probe');
    return { first, repeat, capped, withBuff, reset: { reduction: scene.stats.damageReduction, speed: scene.stats.moveSpeed } };
  });
  expect(result.first.count).toBe(15); expect(result.first.reduction).toBeCloseTo(0.375); expect(result.first.speed).toBeCloseTo(260 * 1.22);
  expect(result.repeat).toEqual({ reduction: result.first.reduction, speed: result.first.speed }); expect(result.capped).toBe(0.6);
  expect(result.withBuff.count).toBe(0); expect(result.withBuff.reduction).toBe(0.6); expect(result.withBuff.speed).toBeCloseTo(312);
  expect(result.reset).toEqual({ reduction: 0, speed: 260 }); expect(errors).toEqual([]);
});

test('百毒护体：十层死亡回血、一秒间隔、每秒4%上限，最后一跳毒死仍保留死亡快照', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, kill, tick } = window.__poisonSetup__!(['baidu_guard'], 5);
    scene.hp = 10;
    kill(spawn(100, 0, 9)); const nine = scene.hp;
    kill(spawn(100, 0, 10)); const first = scene.hp;
    kill(spawn(100, 0, 20)); const same = scene.hp;
    scene.elapsedMs += 999; kill(spawn(100, 0, 20)); const within = scene.hp;
    scene.elapsedMs += 1; kill(spawn(100, 0, 20)); const next = scene.hp;
    scene.elapsedMs += 1000;
    kill(spawn(100, 0, 20), { source: 'trigger', fromTrigger: true }); const triggered = scene.hp;
    const terminal = spawn(100, 0, 10); terminal.hp = 0.01; terminal.poison.ms = 50;
    tick(50, false, true);
    const lastTick = scene.hp, snapshot = scene.enemies.lastReleased?.deathPoison.stacks;
    scene.healPlayer(100); const cap = scene.hp;
    scene.healPlayer(100); const again = scene.hp;
    return { nine, first, same, within, next, triggered, lastTick, snapshot, cap, again };
  });
  expect(result).toMatchObject({ nine: 10, first: 13, same: 13, within: 13, next: 16, triggered: 16,
    lastTick: 19, snapshot: 10, cap: 20, again: 20 }); expect(errors).toEqual([]);
});
