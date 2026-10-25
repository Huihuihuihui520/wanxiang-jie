import { expect, test } from '@playwright/test';
import type { ZoneBehavior } from '../src/game/behaviors/ZoneBehavior';
import { collectErrors, reportFailures } from './helpers';
import { installPoisonSpirits } from './poisonSpiritHelpers';

reportFailures();
test('噬魂：追最高毒层每秒75像素，融合半径+40%和频率+30%，移除恢复', async ({ page }) => {
  const errors = collectErrors(page); await installPoisonSpirits(page, ['shihun']);
  const r = await page.evaluate(() => {
    const { scene: s, spawn, cast } = window.__poisonSetup__!([]);
    spawn(60, 0, 1); spawn(300, 0, 20); cast();
    const behavior = s.techniques['slots'].get('wanzhang_poison_art')!.behavior as ZoneBehavior;
    const start = behavior['clouds'][0].x;
    s.elapsedMs += 1000; s.techniques.update(1, s.combat); const moved = behavior['clouds'][0].x - start;
    cast(); const zone = behavior['clouds'][0];
    const mother = { count: behavior.counts.clouds, radius: zone.radius, interval: behavior['swarm'].interval(zone, 500) };
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'wucai_banner', spirits: [] } } });
    return { moved, mother, restored: zone.radius, mothersAfter: behavior['swarm'].motherCount };
  });
  expect(r.moved).toBeCloseTo(75); expect(r.mother).toMatchObject({ count: 1, radius: 105 });
  expect(r.mother.interval).toBeCloseTo(500 / 1.3); expect(r.restored).toBe(75); expect(r.mothersAfter).toBe(0); expect(errors).toEqual([]);
});

test('噬魂：不同功法共用3母云预算，反复融合不复乘半径', async ({ page }) => {
  await installPoisonSpirits(page, ['shihun']);
  const r = await page.evaluate(() => {
    const { scene: s, spawn, cast } = window.__poisonSetup__!([]); spawn(60, 0, 20);
    const b = s.techniques['slots'].get('wanzhang_poison_art')!.behavior as ZoneBehavior;
    for (let group = 0; group < 3; group++) {
      cast(); cast(); const fresh = b['clouds'].find(z => Math.abs(z.x - s.player.x) < 200)!;
      fresh.x = s.player.x + (group + 1) * 1000; fresh.y = s.player.y;
    }
    cast(); cast();
    const first = { mothers: b['swarm'].motherCount, clouds: b.counts.clouds, radii: b['clouds'].map(z => z.radius) };
    s.debugSetBuild({ ...s.build, techniques: [...s.build.techniques, { id: 'fugu_poison_swamp', level: 1 }] });
    cast(); cast();
    const other = s.techniques['slots'].get('fugu_poison_swamp')!.behavior as ZoneBehavior;
    return { first, total: other['swarm'].motherCount, otherClouds: other.counts.clouds,
      otherRadii: other['clouds'].map(z => z.radius), pool: b['pool'].activeCount };
  });
  expect(r.first.mothers).toBe(3); expect(r.first.clouds).toBe(5); expect(r.first.radii.filter(n => n === 105)).toHaveLength(3);
  expect(r.total).toBe(3); expect(r.otherClouds).toBe(2); expect(r.otherRadii.every(n => n === r.otherRadii[0])).toBe(true);
  expect(r.pool).toBeLessThanOrEqual(60);
});

test('凝露：挥击结束200ms生成毒珠、踩中只叠10层并刷新150内有效毒，不复活到期毒', async ({ page }) => {
  const errors = collectErrors(page); await installPoisonSpirits(page, ['ninglu'], ['bilin_mist']);
  const r = await page.evaluate(() => {
    const { scene: s, spawn, cast } = window.__poisonSetup__!([]);
    const target = spawn(80); cast();
    const dew = s.effects.get('spirit:ninglu') as unknown as { pearlCount: number };
    s.elapsedMs += 199; s.effects.update(199); const early = dew.pearlCount;
    s.elapsedMs++; s.effects.update(1); const ready = dew.pearlCount;
    Object.assign(target, { x: s.player.x, y: s.player.y }); Object.assign(target.poison, { stacks: 0, ms: 0, sources: 0 });
    const near = spawn(100, 0, 7), far = spawn(220, 0, 7), clean = spawn(80, 50), expired = spawn(80, -50, 20);
    near.poison.ms = far.poison.ms = 100; expired.poison.ms = 0;
    s.effects.update(1); const count = dew.pearlCount;
    const state = { stacks: target.poison.stacks, ms: target.poison.ms, near: { ...near.poison }, far: far.poison.ms,
      clean: clean.poison.ms, expired: expired.poison.ms };
    s.effects.update(1);
    return { early, ready, count, state, repeated: target.poison.stacks };
  });
  expect(r).toMatchObject({ early: 0, ready: 1, count: 0, repeated: 10,
    state: { stacks: 10, ms: 4000, near: { stacks: 7, ms: 4000 }, far: 100, clean: 0, expired: 0 } });
  expect(errors).toEqual([]);
});

test('凝露：毒云到期落珠、同屏6颗且共用60池，5秒回收与卸下清理', async ({ page }) => {
  await installPoisonSpirits(page, ['ninglu']);
  const r = await page.evaluate(() => {
    const { scene: s, spawn, cast } = window.__poisonSetup__!([]); const target = spawn(60); cast();
    const b = s.techniques['slots'].get('wanzhang_poison_art')!.behavior as ZoneBehavior, pool = b['pool'];
    target.x += 1000; s.elapsedMs += 3500; s.techniques.update(1, s.combat); s.effects.update(1);
    const dew = s.effects.get('spirit:ninglu') as unknown as { pearlCount: number }, cloudEnd = dew.pearlCount;
    // 切换为范围功法，按真实结束时间生成远离敌人的毒珠。
    s.debugSetBuild({ ...s.build, techniques: [{ id: 'bilin_mist', level: 1 }] });
    const x = s.player.x;
    for (let i = 0; i < 8; i++) {
      s.player.x = x + (i + 1) * 300; spawn(80); cast(); s.elapsedMs += 200; s.effects.update(200);
    }
    const capped = dew.pearlCount, pooled = pool.activeCount;
    s.elapsedMs += 4999; s.effects.update(4999); const before = dew.pearlCount;
    s.elapsedMs++; s.effects.update(1); const expired = dew.pearlCount;
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'wucai_banner', spirits: [] } } });
    return { cloudEnd, capped, pooled, before, expired, removed: dew.pearlCount, poolAfter: pool.activeCount };
  });
  expect(r.cloudEnd).toBe(1); expect(r.capped).toBe(6); expect(r.pooled).toBe(6);
  expect(r.before).toBe(1); expect(r.expired).toBe(0); expect(r.removed).toBe(0); expect(r.poolAfter).toBe(0);
});

test('凝露支持圆形触发咒术，按250ms范围显示结束落珠', async ({ page }) => {
  await installPoisonSpirits(page, ['ninglu'], ['duanchang_curse']);
  const r = await page.evaluate(() => {
    const { scene: s, cast } = window.__poisonSetup__!([]); cast();
    const dew = s.effects.get('spirit:ninglu') as unknown as { pearlCount: number };
    s.elapsedMs += 249; s.effects.update(249); const early = dew.pearlCount;
    s.elapsedMs++; s.effects.update(1);
    return { early, count: dew.pearlCount };
  });
  expect(r).toEqual({ early: 0, count: 1 });
});
