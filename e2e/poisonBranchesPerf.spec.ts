import { expect, test } from '@playwright/test';
import { STATUS_PARAMS } from '../src/data/statuses';
import { installPoisonBranch } from './poisonBranchHelpers';

test('200敌人毒修专精尸爆：记录600帧完整战斗逻辑耗时与共享预算峰值', async ({ page }) => {
  await installPoisonBranch(page, 'poison_corpse', 'yuanying', ['fushi_plague']);
  const result = await page.evaluate((statuses) => {
    const { scene: s, spawn, kill, grid } = window.__poisonSetup__!([]);
    for (let i = 0; i < 200; i++) {
      const e = spawn((i % 20 - 10) * 24, (Math.floor(i / 20) - 5) * 36, 20);
      e.def = { ...e.def, xpValue: 0 };
      e.hp = e.maxHp = 1e8; e.speedMul = 0.2; e.radius = 10;
    }
    const samples: number[] = []; let peakCorpseBudget = 0;
    for (let frame = 0; frame < 720; frame++) {
      // 种子死亡、重生与计时统计均在测量区间之外。
      if (frame % 30 === 0) for (let j = 0; j < 5; j++) {
        const e = s.enemies.active[j], dx = e.x - s.player.x, dy = e.y - s.player.y;
        e.hp = 1; e.poison.stacks = 20; e.poison.ms = 4000; kill(e);
        const fresh = spawn(dx, dy, 20); fresh.def = { ...fresh.def, xpValue: 0 };
        fresh.hp = fresh.maxHp = 1e8; fresh.speedMul = 0.2; fresh.radius = 10;
      }
      grid(); s.elapsedMs += 16;
      const start = performance.now();
      s.poisonAux.update();
      s.enemies.update(16, s.player, statuses, {
        mul: (1 + s.stats.schoolAmp.poison) * (1 + s.stats.poisonDpsPct) * s.stats.levelDamageMul,
        dpsPerStack: s.stats.poisonStackDps,
      }, (x, y, def) => s.onEnemyKilled(x, y, def));
      s.effects.update(16); s.techniques.update(16, s.combat); s.projectiles.update(0.016, s.combat);
      const duration = performance.now() - start;
      peakCorpseBudget = Math.max(peakCorpseBudget, s.combat.poisonBudgets.corpse.used);
      if (frame >= 120) samples.push(duration);
    }
    samples.sort((a, b) => a - b);
    return { meanMs: samples.reduce((a, b) => a + b, 0) / samples.length,
      p95Ms: samples[Math.floor(samples.length * 0.95)], maxMs: samples.at(-1), frames: samples.length,
      enemies: s.enemies.active.length, peakCorpseBudget };
  }, STATUS_PARAMS);
  console.log(`POISON_CORPSE_PERF ${JSON.stringify(result)}`);
  expect(result.enemies).toBe(200); expect(result.frames).toBe(600);
  expect(Number.isFinite(result.meanMs)).toBe(true); expect(result.peakCorpseBudget).toBeLessThanOrEqual(10);
});
