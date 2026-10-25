import { expect, test } from '@playwright/test';
import { collectErrors, reportFailures } from './helpers';
import { setupInnate } from './innateHelpers';

reportFailures();

test('余毒：毒层持续5.5秒、换装后新毒恢复4秒，不永久增加持续时间', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'qingmu_gourd');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn();
    const source = { ...f.source('poison', 'poison'), poisonStacks: 2 };
    s.combat.hitEnemy(e, 1, source); const duration = e.poison.ms;
    f.dot(5499); const before = e.poison.stacks; f.dot(1); const expired = e.poison.stacks;
    f.equip('wucai_banner'); s.combat.hitEnemy(e, 1, source);
    return { duration, before, expired, plain: e.poison.ms };
  });
  expect(r).toEqual({ duration: 5500, before: 2, expired: 0, plain: 4000 }); expect(errors).toEqual([]);
});

test('蛛网缠足：10层阈值20%减速，同类取大值且换装及毒层下降后撤销', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'wucai_banner');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn();
    e.poison = { stacks: 9, ms: 4000, sources: 1 }; f.step(0); const nine = e.debuffs.slowMs;
    e.poison.stacks = 10; f.step(0); const ten = e.debuffs.slowPct;
    e.poison.stacks = 9; f.step(0); const dropped = e.debuffs.slowMs;
    e.poison.stacks = 10; e.debuffs.slowPct = 0.5; e.debuffs.slowMs = 3000;
    f.step(0); const stronger = e.debuffs.slowPct; f.equip('qingmu_gourd');
    const retained = e.debuffs.slowMs;
    e.debuffs.slowMs = 0; f.equip('wucai_banner'); f.step(0); f.equip('qingmu_gourd');
    return { nine, ten, dropped, stronger, retained, removed: e.debuffs.slowMs, hp: s.hp };
  });
  expect(r.nine).toBe(0); expect(r.ten).toBe(0.2); expect(r.dropped).toBe(0);
  expect(r.stronger).toBe(0.5); expect(r.retained).toBe(3000); expect(r.removed).toBe(0);
  expect(errors).toEqual([]);
});

test('见血封喉：未染毒首次上毒多3层并有15点直接伤害，不重复，毒消退可重新触发，换装停止', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'chixie_hook');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn();
    const source = { ...f.source('poison', 'poison'), poisonStacks: 2 };
    const bonus: { damage: number; kind: string; trigger: boolean }[] = [];
    s.runEvents.on('hit', hit => {
      if (hit.source.id === 'innate:chixie_hook') bonus.push({ damage: hit.damage, kind: hit.source.source, trigger: !!hit.source.fromTrigger });
    });
    s.combat.hitEnemy(e, 1, source); const first = e.poison.stacks;
    s.combat.hitEnemy(e, 1, source); const second = e.poison.stacks; const once = bonus.length;
    f.dot(4000); s.combat.hitEnemy(e, 1, source); const reapplied = e.poison.stacks;
    f.dot(4000); f.equip('wucai_banner'); s.combat.hitEnemy(e, 1, source);
    return { first, second, once, reapplied, removed: e.poison.stacks, bonus };
  });
  expect(r.first).toBe(5); expect(r.second).toBe(7); expect(r.once).toBe(1);
  expect(r.reapplied).toBe(5); expect(r.removed).toBe(2); expect(r.bonus).toHaveLength(2);
  expect(r.bonus[0]).toEqual({ damage: 15 * 1.2, kind: 'direct', trigger: false });
  expect(errors).toEqual([]);
});

test('炼蛊：15名染毒死亡、130半径8层70毒伤，2秒冷却无递归，换装清计数', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'wangu_cauldron');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn(); const outside = f.spawn(250);
    const hits: number[] = []; s.runEvents.on('hit', hit => { if (hit.source.id === 'innate:wangu_cauldron') hits.push(hit.damage); });
    // 毒泉排队到下一次效果更新再结算（死亡回调可能发生在敌人池遍历途中）：每次击杀后推进一次效果更新
    const kill = (poison = true) => {
      s.runEvents.emit('kill', {
        enemy: { ...e, poison: { stacks: poison ? 2 : 0, ms: 4000, sources: 1 } },
        def: e.def, x: e.x, y: e.y,
      });
      s.effects.update(0);
    };
    for (let i = 0; i < 15; i++) kill(false);
    for (let i = 0; i < 14; i++) kill(); const before = hits.length;
    kill(); const first = hits.length; const stacks = e.poison.stacks;
    f.step(1999); for (let i = 0; i < 30; i++) kill(); const cooling = hits.length;
    f.step(2000); kill(); const ready = hits.length; const twice = e.poison.stacks;
    for (let i = 0; i < 100; i++) kill(); const capped = hits.length;
    f.equip('qingmu_gourd'); f.equip('wangu_cauldron'); f.step(4000); kill();
    return { before, first, stacks, cooling, ready, twice, capped, reset: hits.length, outside: outside.poison.stacks,
      damage: hits[0], expected: 70 * 1.35 * (1 + s.stats.poisonDpsPct) };
  });
  expect(r.before).toBe(0); expect(r.first).toBe(1); expect(r.stacks).toBe(8);
  expect(r.cooling).toBe(1); expect(r.ready).toBe(2); expect(r.twice).toBe(16);
  expect(r.capped).toBe(2); expect(r.reset).toBe(2); expect(r.outside).toBe(0);
  expect(r.damage).toBeCloseTo(r.expected); expect(errors).toEqual([]);
});

test('炼蛊：真实持续毒伤在毒层到期同一跳击杀的敌人也计入15名', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'wangu_cauldron');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const survivor = f.spawn();
    for (let i = 0; i < 15; i++) {
      const e = f.spawn(90); e.hp = 1; e.poison = { stacks: 1, ms: 1000, sources: 1 };
    }
    f.dot(1000);
    s.effects.update(0);
    return { stacks: survivor.poison.stacks, count: s.enemies.count };
  });
  expect(r.stacks).toBe(8); expect(r.count).toBe(1); expect(errors).toEqual([]);
});

test('冥火引：精英首领毒伤+20%含持续毒伤，首领不消退，普通怪无加成，换装恢复', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'youming_lamp');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    const normal = f.spawn(100); const elite = f.spawn(100, 80, 'elite'); const boss = f.spawn(100, 160, 'boss');
    const source = { ...f.source('poison', 'poison'), poisonStacks: 2 };
    const normalHit = s.combat.hitEnemy(normal, 10, source);
    const eliteHit = s.combat.hitEnemy(elite, 10, source); const bossHit = s.combat.hitEnemy(boss, 10, source);
    const hp = [normal.hp, elite.hp, boss.hp]; f.dot(1000);
    const dot = [hp[0] - normal.hp, hp[1] - elite.hp, hp[2] - boss.hp];
    f.dot(4000); const stacks = [normal.poison.stacks, elite.poison.stacks, boss.poison.stacks];
    f.equip('wangu_cauldron');
    const remaining = boss.poison.ms; f.dot(remaining); const expired = boss.poison.stacks;
    const removed = s.combat.hitEnemy(elite, 10, source);
    return { normalHit, eliteHit, bossHit, dot, stacks, expired, removed };
  });
  expect(r.eliteHit / r.normalHit).toBeCloseTo(1.2); expect(r.bossHit / r.normalHit).toBeCloseTo(1.2);
  expect(r.dot[1] / r.dot[0]).toBeCloseTo(1.2); expect(r.dot[2] / r.dot[0]).toBeCloseTo(1.2);
  expect(r.stacks).toEqual([0, 0, 2]); expect(r.expired).toBe(0); expect(r.removed).toBeCloseTo(r.normalHit);
  expect(errors).toEqual([]);
});

test('万毒归源：毒伤及引爆+30%，每6秒250范围最高10名补至20层，其他触发不加成，换装停止', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'shennong_whip');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn();
    const poison = f.source('poison', 'poison'); const direct = f.source('poison');
    const plain = s.combat.hitEnemy(e, 10, direct);
    const toxic = s.combat.hitEnemy(e, 10, poison);
    const detonate = s.combat.hitEnemy(e, 10, { ...poison, id: 'poison_detonate', source: 'trigger', fromTrigger: true });
    const other = s.combat.hitEnemy(e, 10, { ...poison, id: 'poison_corpse', source: 'trigger', fromTrigger: true });
    const enemies = Array.from({ length: 12 }, (_, i) => {
      const enemy = f.spawn(200, 0); enemy.poison = { stacks: i + 1, ms: 4000, sources: 1 }; return enemy;
    });
    const outside = f.spawn(251); outside.poison = { stacks: 19, ms: 4000, sources: 1 };
    f.step(5999); const before = enemies.map(e => e.poison.stacks);
    f.step(6000); const first = enemies.map(e => e.poison.stacks);
    for (const enemy of enemies) enemy.poison.stacks = 1;
    f.step(11999); const cooling = enemies.every(e => e.poison.stacks === 1);
    f.step(12000); const ready = enemies.filter(e => e.poison.stacks === 20).length;
    const beforeDot = e.hp; e.poison = { stacks: 1, ms: 4000, sources: 1 }; f.dot(1000); const dot = beforeDot - e.hp;
    f.equip('none'); const plainToxic = s.combat.hitEnemy(e, 10, poison);
    for (const enemy of enemies) enemy.poison.stacks = 1; f.step(18000);
    return { plain, toxic, detonate, other, before, first, cooling, ready, outside: outside.poison.stacks,
      dot, expectedDot: 2 * 1.55 * (1 + s.stats.poisonDpsPct) * 1.3, plainToxic,
      plainExpected: 10 * (1 + s.stats.poisonDpsPct), removed: enemies.every(e => e.poison.stacks === 1) };
  });
  expect(r.toxic).toBeCloseTo(r.plain * 1.3 * 1.1); expect(r.detonate).toBeCloseTo(r.plain * 1.3);
  expect(r.other).toBeCloseTo(r.plain); expect(r.before).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  expect(r.first).toEqual([1, 2, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20]);
  expect(r.cooling).toBe(true); expect(r.ready).toBe(10); expect(r.outside).toBe(19);
  expect(r.dot).toBeCloseTo(r.expectedDot, 6); expect(r.plainToxic).toBeCloseTo(r.plainExpected);
  expect(r.removed).toBe(true); expect(errors).toEqual([]);
});

test('万毒归源：范围内不足10名时，未染毒的目标同样补满20层', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'shennong_whip');
  const stacks = await page.evaluate(() => {
    const f = window.__INNATE__; const enemy = f.spawn();
    f.step(6000);
    return enemy.poison.stacks;
  });
  expect(stacks).toBe(20); expect(errors).toEqual([]);
});

test('炼蛊：持续毒伤在敌人池遍历途中致死时只排队一股毒泉，下一次效果更新再结算，换装取消', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'poison', 'wangu_cauldron');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const survivor = f.spawn();
    const hits: number[] = []; s.runEvents.on('hit', (hit) => { if (hit.source.id === 'innate:wangu_cauldron') hits.push(hit.damage); });
    // 密集敌群：30 只低血染毒敌人在同一跳持续毒伤中死亡
    for (let i = 0; i < 30; i++) {
      const e = f.spawn(60 + (i % 5) * 10, (i % 6) * 10); e.hp = 1; e.poison = { stacks: 1, ms: 1000, sources: 1 };
    }
    f.dot(1000);
    const queued = hits.length;
    s.effects.update(0);
    const afterUpdate = hits.length;
    s.effects.update(0);
    const once = hits.length;
    return { queued, afterUpdate, once, stacks: survivor.poison.stacks };
  });
  expect(r.queued).toBe(0);
  expect(r.afterUpdate).toBeGreaterThan(0);
  expect(r.once).toBe(r.afterUpdate);
  expect(r.stacks).toBe(8);
  expect(errors).toEqual([]);
});
