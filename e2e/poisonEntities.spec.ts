import { expect, test } from '@playwright/test';
import { ENEMY_ELITE } from '../src/data/enemies';
import { collectErrors, reportFailures } from './helpers';
import { installPoison } from './poisonHelpers';

reportFailures();

test('金蚕蛊影：优先强敌中的最高毒层，同屏三只、每目标最多附着两只', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate((elite) => {
    const { scene, spawn, grid, cast, tick } = window.__poisonSetup__!(['jincan_gu'], 5);
    const normal = spawn(20, 0, 20);
    scene.enemies.spawn(elite, scene.player.x + 80, scene.player.y, 1000);
    const strong = scene.enemies.active.at(-1)!;
    strong.hp = 10000; strong.speedMul = 0; Object.assign(strong.poison, { stacks: 2, ms: 4000, sources: 1 });
    grid(); cast();
    for (let i = 0; i < 20; i++) tick(50);
    const attached = scene.projectiles['items'].filter((p) => p.alive && p.gu?.ageMs !== null && p.gu?.target)
      .map((p) => p.gu!.target!.id);
    const initial = scene.projectiles.countSource('jincan_gu');
    for (let i = 0; i < 6; i++) cast();
    return { initial, after: scene.projectiles.countSource('jincan_gu'), elite: attached.filter((id) => id === strong.id).length,
      normal: attached.filter((id) => id === normal.id).length };
  }, ENEMY_ELITE);
  expect(result).toEqual({ initial: 3, after: 3, elite: 2, normal: 1 }); expect(errors).toEqual([]);
});

test('金蚕蛊影：附着三秒恰好六跳、每跳叠两层，期满65像素炸裂且不额外叠毒', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, cast, tick } = window.__poisonSetup__!(['jincan_gu']);
    const host = spawn(0), nearby = spawn(50), outside = spawn(100);
    cast(); tick(0);
    const gu = scene.projectiles['items'].find((p) => p.alive && p.gu)!;
    const attached = gu.gu!.target === host;
    tick(499); const before = 10000 - host.hp;
    tick(1); const first = { lost: 10000 - host.hp, stacks: host.poison.stacks };
    for (let i = 0; i < 5; i++) tick(500);
    return { attached, before, first, lost: 10000 - host.hp, stacks: host.poison.stacks,
      nearby: 10000 - nearby.hp, nearbyStacks: nearby.poison.stacks, outside: 10000 - outside.hp,
      active: scene.projectiles.countSource('jincan_gu') };
  });
  expect(result.attached).toBe(true); expect(result.before).toBe(0);
  expect(result.first.lost).toBeCloseTo(10 * 1.1 * 1.1); expect(result.first.stacks).toBe(2);
  expect(result.lost).toBeCloseTo((6 * 10 + 30) * 1.1 * 1.1); expect(result.stacks).toBe(12);
  expect(result.nearby).toBeCloseTo(30 * 1.1 * 1.1); expect(result.nearbyStacks).toBe(0);
  expect(result.outside).toBe(0); expect(result.active).toBe(0); expect(errors).toEqual([]);
});

test('金蚕蛊影：宿主死亡和对象复用后回收，不跟随新敌人，无目标飞行有时限', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, cast, tick, kill, grid } = window.__poisonSetup__!(['jincan_gu']);
    const host = spawn(0); cast(); tick(0);
    const old = { id: host.id, generation: host.generation };
    kill(host);
    const fresh = spawn(0);
    tick(500);
    const afterReuse = scene.projectiles.countSource('jincan_gu');
    fresh.x = scene.player.x + 1000; grid(); cast();
    const flying = scene.projectiles.countSource('jincan_gu');
    tick(6000);
    return { old, fresh: { id: fresh.id, generation: fresh.generation, hp: fresh.hp, stacks: fresh.poison.stacks },
      afterReuse, flying, expired: scene.projectiles.countSource('jincan_gu') };
  });
  expect(result.fresh.id).toBe(result.old.id); expect(result.fresh.generation).toBe(result.old.generation + 1);
  expect(result.fresh.hp).toBe(10000); expect(result.fresh.stacks).toBe(0);
  expect(result.afterReuse).toBe(0); expect(result.flying).toBe(1); expect(result.expired).toBe(0); expect(errors).toEqual([]);
});

test('腐尸瘟疫：按生前毒层尸爆、按比例传染；毒水两秒四跳，每跳一层', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, kill, tick } = window.__poisonSetup__!(['fushi_plague']);
    const root = spawn(0, 0, 10), near = spawn(60), far = spawn(120);
    scene.stats.critChance = 1;
    const crits: boolean[] = [];
    scene.runEvents.on('hit', (e) => { if (e.source.id === 'fushi_plague') crits.push(e.crit); });
    kill(root);
    const queued = scene.poisonAux.plague.counts.queued, before = 10000 - near.hp;
    scene.poisonAux.update();
    const burst = { lost: 10000 - near.hp, stacks: near.poison.stacks, depth: near.poison.plagueDepth };
    const firstWater = scene.poisonAux.plague.counts.water;
    tick(499); const within = near.poison.stacks;
    tick(1); const firstTick = near.poison.stacks;
    for (let i = 0; i < 3; i++) tick(500);
    return { queued, before, burst, firstWater, within, firstTick, finalStacks: near.poison.stacks,
      water: scene.poisonAux.plague.counts.water, far: { lost: 10000 - far.hp, stacks: far.poison.stacks }, crits };
  });
  expect(result.queued).toBe(1); expect(result.before).toBe(0);
  expect(result.burst.lost).toBeCloseTo((8 + 10 * 1.5) * 1.1); expect(result.burst.stacks).toBe(5); expect(result.burst.depth).toBe(1);
  expect(result.firstWater).toBe(1); expect(result.within).toBe(5); expect(result.firstTick).toBe(6);
  expect(result.finalStacks).toBe(9); expect(result.water).toBe(0);
  expect(result.far).toEqual({ lost: 0, stacks: 0 }); expect(result.crits).toEqual([false]); expect(errors).toEqual([]);
});

test('腐尸瘟疫：仅自身显式链能到第二层，第三层停止，其他触发伤害不启动尸爆', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, kill } = window.__poisonSetup__!(['fushi_plague']);
    const root = spawn(0, 0, 20), b = spawn(60), c = spawn(140), d = spawn(220);
    b.hp = 1; c.hp = 1;
    const depths: number[] = [];
    scene.runEvents.on('hit', (e) => { if (e.source.id === 'fushi_plague') depths.push(e.source.plagueDepth!); });
    kill(root); scene.poisonAux.update();
    const chain = { b: scene.enemies.isAlive(b), c: scene.enemies.isAlive(c), d: d.hp,
      water: scene.poisonAux.plague.counts.water, depths: [...depths] };
    const blocked = spawn(500, 0, 20);
    kill(blocked, { source: 'trigger', fromTrigger: true });
    scene.poisonAux.update();
    return { chain, after: scene.poisonAux.plague.counts.water };
  });
  expect(result.chain).toEqual({ b: false, c: false, d: 10000, water: 2, depths: [1, 2] });
  expect(result.after).toBe(2); expect(errors).toEqual([]);
});

test('腐尸瘟疫：传染毒的最后一跳致死仍沿原谱系走到第二层，不重新开始链', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, kill, tick } = window.__poisonSetup__!(['fushi_plague']);
    const root = spawn(0, 0, 20), b = spawn(60), c = spawn(140), d = spawn(220);
    kill(root); scene.poisonAux.update();
    const depth = b.poison.plagueDepth;
    b.hp = 0.01; b.poison.ms = 50; c.hp = 1;
    tick(50, false, true); scene.poisonAux.update();
    return { depth, c: scene.enemies.isAlive(c), d: d.hp, water: scene.poisonAux.plague.counts.water,
      budget: scene.combat.poisonBudgets.corpse.used };
  });
  expect(result).toEqual({ depth: 1, c: false, d: 10000, water: 2, budget: 2 }); expect(errors).toEqual([]);
});

test('腐尸瘟疫：每秒十次尸爆；毒水、尸体传染与已有传染分支共用每秒四十次预算', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, kill, cast } = window.__poisonSetup__!(['wanzhang_poison_art', 'fushi_plague']);
    scene.debugSetBuild({ ...scene.build, branch: 'poison_contagion' });
    const root = spawn(0, 0, 20);
    for (let i = 0; i < 45; i++) spawn(20);
    cast();
    const branchUsed = scene.combat.poisonBudgets.spread.used;
    kill(root);
    const targets = [...scene.enemies.active], beforeStacks = targets.map((e) => e.poison.stacks);
    scene.poisonAux.update();
    const combined = scene.combat.poisonBudgets.spread.used;
    const spreadBlocked = targets.every((e, i) => e.poison.stacks === beforeStacks[i]);
    scene.elapsedMs += 500; scene.poisonAux.update();
    const waterBlocked = targets.every((e, i) => e.poison.stacks === beforeStacks[i]);
    for (let i = 0; i < 20; i++) kill(spawn(400 + i * 220, 0, 1));
    const queuedCap = scene.poisonAux.plague.counts.queued;
    scene.poisonAux.update();
    const bursts = scene.combat.poisonBudgets.corpse.used;
    const water = scene.poisonAux.plague.counts.water;
    scene.elapsedMs += 499; kill(spawn(6000, 0, 1)); const within = scene.poisonAux.plague.counts.queued;
    scene.elapsedMs += 1; kill(spawn(6500, 0, 1)); const boundary = scene.poisonAux.plague.counts.queued;
    return { branchUsed, combined, bursts, water, within, boundary, spreadBlocked, waterBlocked, queuedCap };
  });
  expect(result.branchUsed).toBe(40); expect(result.combined).toBe(40);
  expect(result.spreadBlocked).toBe(true); expect(result.waterBlocked).toBe(true); expect(result.queuedCap).toBe(10);
  expect(result.bursts).toBe(10); expect(result.water).toBe(10);
  expect(result.within).toBe(0); expect(result.boundary).toBe(1); expect(errors).toEqual([]);
});

test('腐尸瘟疫：毒水最多二十片、全场区域最多六十片，显示预算不减少尸爆伤害', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, kill } = window.__poisonSetup__!(['fushi_plague']);
    const plague = scene.poisonAux.plague;
    for (let round = 0; round < 3; round++) {
      // 单独隔离区域数量防护；每秒尸爆速率在上一用例另行验证。
      scene.combat.poisonBudgets.corpse.used = 0;
      for (let i = 0; i < 10; i++) kill(spawn(500 + (round * 10 + i) * 220, 0, 1));
      scene.poisonAux.update();
    }
    const counts = plague.counts;
    const pool = plague['pool'];
    scene.debugSetBuild({ ...scene.build, techniques: [] });
    while (pool.acquire()) { /* 使用其他系统占满共用区域池 */ }
    scene.debugSetBuild({ ...scene.build, techniques: [{ id: 'fushi_plague', level: 1 }] });
    scene.combat.poisonBudgets.corpse.used = 0;
    const root = spawn(0, 0, 1), target = spawn(60);
    kill(root);
    const expected = (8 + 1.5) * (1 + scene.stats.schoolAmp.poison) * scene.stats.levelDamageMul;
    scene.poisonAux.update();
    return { counts, active: pool.activeCount, water: plague.counts.water, lost: 10000 - target.hp, expected };
  });
  expect(result.counts.water).toBe(20); expect(result.counts.flashes).toBe(8);
  expect(result.active).toBe(60); expect(result.water).toBe(0);
  expect(result.lost).toBeCloseTo(result.expected); expect(errors).toEqual([]);
});

test('腐尸瘟疫：旧窗口积压的尸体在新窗口执行时也最多十次实际爆炸', async ({ page }) => {
  const errors = collectErrors(page); await installPoison(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, kill } = window.__poisonSetup__!(['fushi_plague']);
    kill(spawn(-500, 0, 1)); scene.poisonAux.update();
    const before = scene.poisonAux.plague.counts.water;
    const parents = [];
    for (let i = 0; i < 9; i++) {
      parents.push(spawn(500 + i * 300, 0, 20));
      const child = spawn(560 + i * 300); child.hp = 1;
    }
    scene.elapsedMs += 999;
    for (const parent of parents) kill(parent);
    const queued = scene.poisonAux.plague.counts.queued;
    scene.elapsedMs += 1; scene.poisonAux.update();
    return { before, queued, added: scene.poisonAux.plague.counts.water - before,
      used: scene.combat.poisonBudgets.corpse.used, after: scene.poisonAux.plague.counts.queued };
  });
  expect(result).toEqual({ before: 1, queued: 9, added: 10, used: 10, after: 0 }); expect(errors).toEqual([]);
});
