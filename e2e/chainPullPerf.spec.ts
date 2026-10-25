import { expect, test } from '@playwright/test';
import { STATUS_PARAMS } from '../src/data/statuses';
import type { OrbitBehavior } from '../src/game/behaviors/OrbitBehavior';
import type { GameScene } from '../src/scenes/GameScene';
import { installChainPull } from './chainPullHelpers';

test('200敌人装锁龙：600帧战斗逻辑性能与节点/线护栏', async ({ page }) => {
  await installChainPull(page, 'sword', ['youlong_sword_guard', 'luoxing_sword_array'], ['suolong'], 5);
  const r = await page.evaluate(statuses => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    for (let i = 0; i < 200; i++) {
      s.enemies.spawn({ ...s.enemies.defaultDef, xpValue: 0 }, s.player.x + (i % 20 - 10) * 24, s.player.y + (Math.floor(i / 20) - 5) * 30, 10000);
      const e = s.enemies.active.at(-1)!; e.hp = e.maxHp = 1e8; e.speedMul = 0.2; e.radius = 10;
    }
    const b = s.techniques['slots'].get('youlong_sword_guard')!.behavior as OrbitBehavior;
    const samples: number[] = []; let peakNodes = 0, peakLines = 0;
    for (let frame = 0; frame < 720; frame++) {
      s.elapsedMs += 16; const at = performance.now();
      s.poisonAux.update(); s.enemies.update(16, s.player, statuses, { mul: 1, dpsPerStack: s.stats.poisonStackDps }, (x, y, def) => s.onEnemyKilled(x, y, def));
      s.effects.update(16); s.techniques.update(16, s.combat); s.projectiles.update(0.016, s.combat);
      const elapsed = performance.now() - at; if (frame >= 120) samples.push(elapsed);
      peakNodes = Math.max(peakNodes, b['links'].counts.nodes); peakLines = Math.max(peakLines, b['links'].counts.lines);
    }
    samples.sort((a, b) => a - b);
    return { meanMs: samples.reduce((a, b) => a + b) / samples.length, p95Ms: samples[570], maxMs: samples.at(-1),
      frames: samples.length, enemies: s.enemies.active.length, peakNodes, peakLines };
  }, STATUS_PARAMS);
  console.log(`CHAIN_PERF ${JSON.stringify(r)}`); expect(r.enemies).toBe(200); expect(r.frames).toBe(600);
  expect(r.peakNodes).toBe(5); expect(r.peakLines).toBe(5); expect(Number.isFinite(r.meanMs)).toBe(true);
});
