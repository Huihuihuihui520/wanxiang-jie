import { expect, test } from '@playwright/test';
import { STATUS_PARAMS } from '../src/data/statuses';
import type { ZoneBehavior } from '../src/game/behaviors/ZoneBehavior';
import { installPoisonSpirits } from './poisonSpiritHelpers';

test('200敌人装噬魂：预热120帧后测量600帧战斗逻辑', async ({ page }) => {
  await installPoisonSpirits(page, ['shihun'], ['wanzhang_poison_art', 'fugu_poison_swamp']);
  const r = await page.evaluate(statuses => {
    const { scene: s, spawn } = window.__poisonSetup__!([], 5);
    for (let i = 0; i < 200; i++) { const e = spawn((i % 20 - 10) * 24, (Math.floor(i / 20) - 5) * 30, i % 21);
      e.hp = e.maxHp = 1e8; e.speedMul = 0.2; e.radius = 10; e.def = { ...e.def, xpValue: 0 }; }
    const samples: number[] = []; let peakMothers = 0;
    const behavior = s.techniques['slots'].get('wanzhang_poison_art')!.behavior as ZoneBehavior;
    for (let frame = 0; frame < 720; frame++) {
      s.elapsedMs += 16; const at = performance.now();
      s.poisonAux.update(); s.enemies.update(16, s.player, statuses, {
        mul: (1 + s.stats.schoolAmp.poison) * (1 + s.stats.poisonDpsPct) * s.stats.levelDamageMul,
        dpsPerStack: s.stats.poisonStackDps }, (x, y, def) => s.onEnemyKilled(x, y, def));
      s.effects.update(16); s.techniques.update(16, s.combat); s.projectiles.update(0.016, s.combat);
      const time = performance.now() - at; if (frame >= 120) samples.push(time);
      peakMothers = Math.max(peakMothers, behavior['swarm'].motherCount);
    }
    samples.sort((a, b) => a - b);
    return { meanMs: samples.reduce((a, b) => a + b) / samples.length, p95Ms: samples[570], maxMs: samples.at(-1),
      frames: samples.length, enemies: s.enemies.active.length, peakMothers, zones: behavior['pool'].activeCount };
  }, STATUS_PARAMS);
  console.log(`POISON_SWARM_PERF ${JSON.stringify(r)}`);
  expect(r.enemies).toBe(200); expect(r.frames).toBe(600); expect(r.peakMothers).toBeLessThanOrEqual(3); expect(r.zones).toBeLessThanOrEqual(60);
  expect(Number.isFinite(r.meanMs)).toBe(true);
});
