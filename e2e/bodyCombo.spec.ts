import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`连击 ${realm}：段数、65%倍率、独立叠层、第三拳必暴击、取消后不补发`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page, 'body');
    const r = await page.evaluate(realm => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
      s.debugSetBuild({ ...s.build, realm, second: 'specialist', branch: 'body_combo' });
      s.stats.critChance = 0;
      s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + 60, s.player.y, 10000);
      s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
      const hits: { damage: number; crit: boolean; id: string }[] = [];
      let casts = 0;
      const off = s.runEvents.on('hit', e => {
        if (e.source.id.startsWith('bengshan_fist') && !e.source.fromTrigger) hits.push({ damage: e.damage, crit: e.crit, id: e.source.id });
      });
      const offCast = s.runEvents.on('cast', e => { if (e.source.id === 'bengshan_fist') casts++; });
      const step = (ms: number) => { s.elapsedMs += ms; s.effects.update(ms); s.techniques.update(ms, s.combat); };
      s.techniques.advance(Infinity); step(0);
      const initial = hits.length;
      step(119); const beforeSecond = hits.length;
      step(1); const second = hits.length;
      step(120); const stages = [...hits];
      const cooldown = s.techniques['slots'].get('bengshan_fist')!.behavior as unknown as { params: { cooldownMs: number } };
      const cooldownMs = cooldown.params.cooldownMs;
      s.techniques.advance(Infinity); step(0);
      s.debugSetBuild({ ...s.build, branch: undefined });
      const beforeCancel = hits.length; step(240);
      off(); offCast();
      return { initial, beforeSecond, second, stages, cooldownMs, casts, beforeCancel, afterCancel: hits.length,
        critMultiplier: s.stats.critMultiplier };
    }, realm);
    expect(r.initial).toBe(1); expect(r.beforeSecond).toBe(1); expect(r.second).toBe(2);
    expect(r.cooldownMs).toBe(900);
    expect(r.stages).toHaveLength(realm === 'jindan' ? 2 : 3);
    expect(r.stages[1].damage / r.stages[0].damage).toBeCloseTo(1.08);
    expect(r.stages[0].crit).toBe(false); expect(r.stages[1].crit).toBe(false);
    if (realm === 'yuanying') {
      expect(r.stages[2].crit).toBe(true);
      expect(r.stages[2].damage / r.stages[0].damage).toBeCloseTo(1.16 * r.critMultiplier / 0.65);
    }
    expect(r.afterCancel).toBe(r.beforeCancel); expect(r.casts).toBe(2);
    expect(errors).toEqual([]);
  });
}

test('连击元婴：易伤五层封顶、仅体修受益；震荡两秒一次，到期与对象池生命清理', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, realm: 'yuanying', second: 'specialist', branch: 'body_combo' });
    s.stats.critChance = 0;
    s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + 60, s.player.y, 10000);
    const boss = s.enemies.active.at(-1)!;
    s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'elite' }, s.player.x + 61, s.player.y + 1, 10000);
    const elite = s.enemies.active.at(-1)!;
    const offKnockback = s.combat.addKnockbackModifier((enemy, _source, distance) => enemy === elite ? 0 : distance);
    s.enemies.grid.clear(); s.enemies.grid.insert(boss); s.enemies.grid.insert(elite);
    const probe = { id: 'probe', school: 'body' as const, source: 'trigger' as const, fromTrigger: true,
      color: 0, hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 };
    const base = s.combat.hitEnemy(boss, 10, probe);
    const swordBase = s.combat.hitEnemy(boss, 10, { ...probe, school: 'sword' });
    let quakes = 0, quakeAt = 0;
    const off = s.runEvents.on('hit', e => { if (e.source.id === 'body_combo:quake') { quakes++; quakeAt = s.elapsedMs; } });
    const step = (ms: number) => { s.elapsedMs += ms; s.effects.update(ms); s.techniques.update(ms, s.combat); };
    for (let i = 0; i < 3; i++) { s.techniques.advance(Infinity); step(0); step(120); step(120); }
    const quakesBeforeGate = quakes;
    const stacked = s.combat.hitEnemy(boss, 10, probe);
    const swordAfter = s.combat.hitEnemy(boss, 10, { ...probe, school: 'sword' });
    s.elapsedMs = quakeAt + 1999; s.techniques.advance(Infinity); step(0);
    const beforeBoundary = quakes;
    s.elapsedMs++; s.techniques.advance(Infinity); step(0);
    const afterBoundary = quakes;
    // 清除排队段后只检测四秒到期，防止新的拳罡重新叠层。
    const at = s.elapsedMs;
    s.elapsedMs = at + 4000; s.effects.update(4000);
    const expired = s.combat.hitEnemy(boss, 10, probe);
    s.combat.hitEnemy(boss, boss.hp * 2, probe);
    s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + 60, s.player.y, 10000);
    const recycled = s.combat.hitEnemy(s.enemies.active.at(-1)!, 10, probe);
    off(); offKnockback();
    return { base, stacked, swordBase, swordAfter, quakesBeforeGate, beforeBoundary, afterBoundary, expired, recycled };
  });
  expect(r.stacked / r.base).toBeCloseTo(1.4);
  expect(r.swordAfter).toBeCloseTo(r.swordBase);
  expect(r.quakesBeforeGate).toBe(1); expect(r.beforeBoundary).toBe(1); expect(r.afterBoundary).toBe(2);
  expect(r.expired).toBeCloseTo(r.base); expect(r.recycled).toBeCloseTo(r.base);
  expect(errors).toEqual([]);
});
