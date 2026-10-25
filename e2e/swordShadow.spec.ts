import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, reportFailures } from './helpers';
import { installSwordBranch } from './swordBranchHelpers';

reportFailures();

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`剑影 ${realm}：三次出手留影、同步次级剑气、4/6秒消散、最多五尊替换最旧`, async ({ page }) => {
    const errors = collectErrors(page);
    await installSwordBranch(page, 'sword_shadow', realm);
    const r = await page.evaluate(realm => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss', xpValue: 0 }, s.player.x + 90, s.player.y, 10000);
      const boss = s.enemies.active.at(-1)!;
      s.enemies.grid.clear(); s.enemies.grid.insert(boss);
      const source = s.techniques['slots'].get('taibai_sword_art')!.source;
      const fx = s.effects.get('branch:sword_shadow') as unknown as { count: number };
      const cast = () => s.runEvents.emit('cast', { source, x: s.player.x, y: s.player.y, angle: 0 });
      const shots: { damage: number; trigger: boolean; crit: boolean }[] = [];
      let expired = 0;
      const expiryDamage: number[] = [];
      const off = s.runEvents.on('hit', e => {
        if (e.source.id === 'sword_shadow:shot') shots.push({ damage: e.damage, trigger: !!e.source.fromTrigger, crit: e.crit });
        if (e.source.id === 'sword_shadow:expire') { expired++; expiryDamage.push(e.damage); }
      });
      cast(); cast(); const beforeThird = fx.count;
      cast(); const firstCount = fx.count;
      s.stats.critChance = 1; s.projectiles.update(0.1, s.combat); s.projectiles.update(10, s.combat);
      const firstShots = [...shots];
      s.elapsedMs += (realm === 'yuanying' ? 6000 : 4000) - 1; s.effects.update(0); const beforeExpiry = fx.count;
      s.elapsedMs++; s.effects.update(0); const afterExpiry = fx.count, expiredNaturally = expired;
      for (let i = 0; i < 18; i++) cast();
      const capped = fx.count, afterReplacement = expired;
      s.debugSetBuild({ ...s.build, branch: undefined });
      const cleared = fx.count;
      const beforeDisable = s.projectiles.countSource('sword_shadow:shot'); cast();
      const afterDisable = s.projectiles.countSource('sword_shadow:shot');
      off();
      return { beforeThird, firstCount, beforeExpiry, afterExpiry, firstShots, expiredNaturally, capped,
        afterReplacement, expiryDamage, cleared, beforeDisable, afterDisable, base: 14 * (1 + s.stats.schoolAmp.sword) * s.stats.levelDamageMul };
    }, realm);
    expect(r.beforeThird).toBe(0); expect(r.firstCount).toBe(1); expect(r.beforeExpiry).toBe(1); expect(r.afterExpiry).toBe(0);
    expect(r.firstShots).toHaveLength(1); expect(r.firstShots[0].damage).toBeCloseTo(r.base * (realm === 'yuanying' ? 0.75 : 0.5));
    expect(r.firstShots[0].trigger).toBe(true); expect(r.firstShots[0].crit).toBe(false);
    expect(r.expiredNaturally).toBe(realm === 'yuanying' ? 1 : 0);
    expect(r.afterReplacement).toBe(realm === 'yuanying' ? 2 : 0);
    for (const damage of r.expiryDamage) expect(damage).toBeCloseTo(r.base);
    expect(r.capped).toBe(5); expect(r.cleared).toBe(0); expect(r.afterDisable).toBe(r.beforeDisable);
    expect(errors).toEqual([]);
  });
}
