import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

test('余震元婴：350ms/65%、700ms/85% 外圈，不暴击或再次触发；裂地带最多四处', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const result = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, realm: 'yuanying', second: 'specialist', branch: 'body_aftershock' });
    s.stats.critChance = 0;
    s.enemies.spawn(s.enemies.defaultDef, s.player.x + 60, s.player.y, 10000);
    const inner = s.enemies.active.at(-1)!;
    s.enemies.spawn(s.enemies.defaultDef, s.player.x + 250, s.player.y, 10000);
    const outer = s.enemies.active.at(-1)!;
    const rebuild = () => {
      s.enemies.grid.clear();
      for (const e of s.enemies.active) s.enemies.grid.insert(e);
    };
    const step = (ms: number) => {
      s.elapsedMs += ms; rebuild(); s.techniques.update(ms, s.combat);
    };
    s.techniques.advance(Infinity); step(1);
    const first = inner.maxHp - inner.hp;
    inner.x = s.player.x + 60;
    outer.x = s.player.x + 150; // 避开原拳的击退碰撞，只验证两段余震的几何范围。
    s.stats.critChance = 1; // 余震必须仍不暴击。
    const flags: boolean[] = [];
    const off = s.runEvents.on('hit', e => {
      if (e.source.id.endsWith(':aftershock')) flags.push(!!e.source.fromTrigger && !e.crit);
    });
    step(349);
    const beforeFirst = inner.maxHp - inner.hp;
    step(1);
    const firstShock = inner.maxHp - inner.hp - first;
    const outerBeforeSecond = outer.maxHp - outer.hp;
    step(349);
    const beforeSecond = inner.maxHp - inner.hp;
    step(1);
    const secondShock = inner.maxHp - inner.hp - beforeSecond;
    const outerDamage = outer.maxHp - outer.hp;
    const behavior = s.techniques['slots'].get('bengshan_fist')!.behavior as unknown as {
      aftershockCounts: { pending: number; belts: number };
    };
    let maxBelts = behavior.aftershockCounts.belts;
    for (let i = 0; i < 8; i++) {
      s.techniques.advance(Infinity); step(1); step(350); step(350);
      maxBelts = Math.max(maxBelts, behavior.aftershockCounts.belts);
    }
    off();
    s.debugSetBuild({ ...s.build, branch: undefined });
    return { first, beforeFirst, firstShock, secondShock, outerBeforeSecond, outerDamage, flags, maxBelts,
      cleared: behavior.aftershockCounts };
  });
  expect(result.beforeFirst).toBeCloseTo(result.first);
  expect(result.firstShock).toBeCloseTo(result.first * 0.65);
  expect(result.secondShock).toBeCloseTo(result.first * 0.85);
  expect(result.outerBeforeSecond).toBe(0);
  expect(result.outerDamage).toBeCloseTo(result.first * 0.85);
  expect(result.flags.length).toBeGreaterThan(0);
  expect(result.flags.every(Boolean)).toBe(true);
  expect(result.maxBelts).toBe(4);
  expect(result.cleared).toEqual({ pending: 0, belts: 0 });
  expect(errors).toEqual([]);
});

