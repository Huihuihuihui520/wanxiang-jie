import { expect, test } from '@playwright/test';
import { POISON_SOURCE_INDEX } from '../src/data/techniques';
import { collectErrors, reportFailures } from './helpers';
import { installPoisonBranch } from './poisonBranchHelpers';

reportFailures();
for (const realm of ['jindan', 'yuanying'] as const) {
  test(`引爆 ${realm}：2.5秒、实际耗层、固定伤害与来源、不传毒或暴击`, async ({ page }) => {
    const errors = collectErrors(page); await installPoisonBranch(page, 'poison_detonate', realm);
    const r = await page.evaluate(() => {
      const { scene: s, spawn } = window.__poisonSetup__!([]);
      const target = spawn(60, 0, 20), neighbor = spawn(100), low = spawn(-60, 0, 5);
      target.def = { ...target.def, rank: 'boss' };
      const hits: { id: string; trigger: boolean; crit: boolean; damage: number }[] = [];
      s.runEvents.on('hit', e => { if (e.source.id === 'poison_detonate') hits.push({ id: e.source.id,
        trigger: !!e.source.fromTrigger, crit: e.crit, damage: e.damage }); });
      s.elapsedMs += 2499; s.effects.update(2499); const before = hits.length;
      s.elapsedMs++; s.effects.update(1);
      return { before, hits, stacks: target.poison.stacks, neighbor: neighbor.poison.stacks, low: low.poison.stacks,
        slow: target.debuffs.slowPct, slowMs: target.debuffs.slowMs,
        mul: (1 + s.stats.schoolAmp.poison) * s.stats.levelDamageMul };
    });
    expect(r.before).toBe(0); expect(r.hits).toHaveLength(2);
    expect(r.stacks).toBe(realm === 'yuanying' ? 15 : 10); expect(r.neighbor).toBe(0); expect(r.low).toBe(5);
    for (const h of r.hits) { expect(h).toMatchObject({ id: 'poison_detonate', trigger: true, crit: false });
      expect(h.damage).toBeCloseTo((realm === 'yuanying' ? 90 : 120) * r.mul); }
    expect(r.slow).toBe(realm === 'yuanying' ? 0.3 : 0); expect(r.slowMs).toBe(realm === 'yuanying' ? 1000 : 0);
    expect(errors).toEqual([]);
  });

  test(`尸爆 ${realm}：死亡快照不随对象复用漂移，连锁深度2`, async ({ page }) => {
    const errors = collectErrors(page); await installPoisonBranch(page, 'poison_corpse', realm);
    const r = await page.evaluate(() => {
      const { scene: s, spawn, kill } = window.__poisonSetup__!([]);
      const dead = spawn(0, 0, 7), neighbor = spawn(50), far = spawn(180);
      kill(dead); const recycled = spawn(400); s.effects.update(1);
      const snapshot = { damage: 10000 - neighbor.hp, poison: neighbor.poison.stacks, far: far.hp,
        recycled: recycled.hp, reused: dead === recycled };
      const mul = (1 + s.stats.schoolAmp.poison) * s.stats.levelDamageMul;
      s.debugKillAll(); s.effects.update(1); s.elapsedMs += 1000;
      const a = spawn(0, 0, 20), b = spawn(100, 0, 4), c = spawn(200, 0, 4), d = spawn(300);
      b.hp = 1; c.hp = 1;
      const depths: number[] = [];
      s.runEvents.on('hit', e => { if (e.source.id === 'poison_corpse') depths.push(e.source.plagueDepth!); });
      kill(a); s.effects.update(1);
      return { snapshot, depths, d: d.hp, used: s.combat.poisonBudgets.corpse.used,
        mul };
    });
    expect(r.snapshot.reused).toBe(true); expect(r.snapshot.damage).toBeCloseTo(70 * r.mul);
    expect(r.snapshot).toMatchObject({ poison: 4, far: 10000, recycled: 10000 });
    expect(r.depths).toContain(2); expect(Math.max(...r.depths)).toBe(2); expect(r.d).toBe(10000); expect(r.used).toBe(2);
    expect(errors).toEqual([]);
  });

  test(`百毒交汇 ${realm}：溢出5层喷发、8次预算、两种毒与1.5秒噬魂`, async ({ page }) => {
    const errors = collectErrors(page); await installPoisonBranch(page, 'poison_confluence', realm);
    const r = await page.evaluate((indexes) => {
      const { scene: s, spawn } = window.__poisonSetup__!([]);
      const target = spawn(60, 0, 18), neighbor = spawn(90);
      target.def = { ...target.def, rank: 'boss' }; target.poison.sources = 1 << indexes.wanzhang_poison_art;
      const source = { id: 'wanzhang_poison_art', school: 'poison' as const, source: 'direct' as const,
        color: 0, hpDamagePct: 0, poisonStacks: 5, poisonSource: indexes.wanzhang_poison_art };
      let bursts = 0, organs = 0;
      s.runEvents.on('hit', e => {
        if (e.enemy === target && e.source.id === 'poison_confluence:overflow') bursts++;
        if (e.enemy === target && e.source.id === 'poison_confluence:organs') organs++;
      });
      s.combat.hitEnemy(target, 0, source); const partial = bursts;
      s.combat.hitEnemy(target, 0, { ...source, poisonStacks: 2 }); const first = bursts, spread = neighbor.poison.stacks;
      for (let i = 0; i < 20; i++) s.combat.hitEnemy(target, 0, source);
      const capped = bursts; s.elapsedMs += 999; s.combat.hitEnemy(target, 0, source); const within = bursts;
      s.elapsedMs++; s.combat.hitEnemy(target, 0, source); const reset = bursts;
      s.combat.hitEnemy(target, 0, { ...source, poisonSource: indexes.bilin_mist, poisonStacks: 1 });
      s.effects.update(1); const initial = organs, slow = target.debuffs.slowPct;
      s.elapsedMs += 1499; s.effects.update(1499); const early = organs;
      s.elapsedMs++; s.effects.update(1); const next = organs;
      s.debugSetBuild({ ...s.build, branch: 'poison_contagion' });
      return { partial, first, spread, capped, within, reset, initial, early, next, slow, removed: target.debuffs.slowMs };
    }, POISON_SOURCE_INDEX);
    expect(r).toMatchObject({ partial: 0, first: 1, spread: 3, capped: 8, within: 8, reset: 9 });
    expect(r.initial).toBe(realm === 'yuanying' ? 1 : 0); expect(r.early).toBe(r.initial);
    expect(r.next).toBe(realm === 'yuanying' ? 2 : 0); expect(r.slow).toBe(realm === 'yuanying' ? 0.25 : 0);
    expect(r.removed).toBe(0); expect(errors).toEqual([]);
  });
}

test('引爆每波最多15名，优先高毒层', async ({ page }) => {
  await installPoisonBranch(page, 'poison_detonate', 'jindan');
  const r = await page.evaluate(() => {
    const { scene: s, spawn } = window.__poisonSetup__!([]);
    const targets = Array.from({ length: 20 }, (_, i) => spawn(50, i, i < 5 ? 8 : 20));
    for (const t of targets) t.hp = t.maxHp = 1e7;
    s.elapsedMs += 2500; s.effects.update(2500);
    return targets.map(t => t.poison.stacks);
  });
  expect(r).toEqual([...Array<number>(5).fill(8), ...Array<number>(15).fill(10)]);
});

test('尸爆与腐尸瘟疫共用全局10次预算，元婴活体首领2秒与2.5秒门槛', async ({ page }) => {
  await installPoisonBranch(page, 'poison_corpse', 'yuanying', ['fushi_plague']);
  const r = await page.evaluate(() => {
    const { scene: s, spawn, kill } = window.__poisonSetup__!([]);
    for (let i = 0; i < 12; i++) kill(spawn(500, 0, 20));
    s.poisonAux.update(); s.effects.update(1); const shared = s.combat.poisonBudgets.corpse.used;
    s.debugKillAll(); s.elapsedMs += 1000;
    const boss = spawn(60, 0, 20); boss.def = { ...boss.def, rank: 'boss' }; boss.hp = boss.maxHp = 1e7;
    let hits = 0; s.runEvents.on('hit', e => { if (e.enemy === boss && e.source.id === 'poison_corpse') hits++; });
    s.effects.update(1); s.elapsedMs += 1999; s.effects.update(1999); const early = hits;
    s.elapsedMs++; s.effects.update(1); const first = hits;
    s.elapsedMs += 2499; s.effects.update(2499); const gate = hits;
    s.elapsedMs++; s.effects.update(1);
    return { shared, early, first, gate, next: hits };
  });
  expect(r).toEqual({ shared: 10, early: 0, first: 1, gate: 1, next: 2 });
});
