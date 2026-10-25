import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, reportFailures } from './helpers';
import { installSwordBranch } from './swordBranchHelpers';

reportFailures();

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`剑意相随 ${realm}：8/6次充能、3/5道700x24贯穿、800ms门闸、最多五条裂隙与取消清理`, async ({ page }) => {
    const errors = collectErrors(page);
    await installSwordBranch(page, 'sword_follow', realm);
    const r = await page.evaluate(realm => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      for (const [dx, dy] of [[650, 0], [760, 0], [600, 60]])
        s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss', xpValue: 0 }, s.player.x + dx, s.player.y + dy, 10000);
      const [target, beyond, side] = s.enemies.active;
      const source = s.techniques['slots'].get('taibai_sword_art')!.source;
      const fx = s.effects.get('branch:sword_follow') as unknown as { hits: number; riftCount: number };
      const n = realm === 'yuanying' ? 6 : 8, souls = realm === 'yuanying' ? 5 : 3;
      const beams: { damage: number; trigger: boolean; crit: boolean }[] = [], rifts: number[] = [];
      const off = s.runEvents.on('hit', e => {
        if (e.enemy !== target) return;
        if (e.source.id === 'sword_follow:beam') beams.push({ damage: e.damage, trigger: !!e.source.fromTrigger, crit: e.crit });
        if (e.source.id === 'sword_follow:rift') rifts.push(e.damage);
      });
      const seed = (count: number) => { for (let i = 0; i < count; i++) s.combat.hitEnemy(target, 1, source); };
      seed(n - 1); s.effects.update(0); const beforeThreshold = beams.length;
      seed(1); s.effects.update(0);
      for (let i = 1; i < souls; i++) { s.elapsedMs += 100; s.effects.update(100); }
      const first = beams.length, firstRifts = fx.riftCount;
      s.elapsedMs = 10499; s.effects.update(0); const beforeTick = rifts.length;
      s.elapsedMs++; s.effects.update(0); const atTick = rifts.length;
      seed(n * 4); const heldHits = fx.hits;
      const born = 10000;
      s.stats.critChance = 1; s.elapsedMs = born + 799; s.effects.update(0); const beforeGate = beams.length;
      s.elapsedMs++; s.effects.update(0); const atGate = beams.length;
      let maxRifts = fx.riftCount;
      for (let i = 1; i < souls; i++) { s.elapsedMs += 100; s.effects.update(100); maxRifts = Math.max(maxRifts, fx.riftCount); }
      s.elapsedMs += 1500; s.effects.update(1500); const expired = fx.riftCount;
      const otherDamage = [beyond.maxHp - beyond.hp, side.maxHp - side.hp];
      s.debugSetBuild({ ...s.build, branch: undefined }); const cleared = { hits: fx.hits, rifts: fx.riftCount };
      off();
      return { beforeThreshold, first, firstRifts, beforeTick, atTick, heldHits, beforeGate, atGate, maxRifts, expired, otherDamage, cleared, beams, rifts,
        base: 14 * (1 + s.stats.schoolAmp.sword) * s.stats.levelDamageMul };
    }, realm);
    const souls = realm === 'yuanying' ? 5 : 3;
    expect(r.beforeThreshold).toBe(0); expect(r.first).toBe(souls); expect(r.beforeGate).toBe(souls); expect(r.atGate).toBe(souls + 1);
    expect(r.heldHits).toBe(realm === 'yuanying' ? 6 : 8);
    for (const beam of r.beams) { expect(beam.damage).toBeCloseTo(r.base * 1.2); expect(beam.trigger).toBe(true); expect(beam.crit).toBe(false); }
    expect(r.firstRifts).toBe(realm === 'yuanying' ? 5 : 0); expect(r.maxRifts).toBe(realm === 'yuanying' ? 5 : 0);
    if (realm === 'yuanying') {
      expect(r.beforeTick).toBe(0); expect(r.atTick).toBe(1); expect(r.rifts).toHaveLength(20);
      for (const damage of r.rifts) expect(damage).toBeCloseTo(r.base * 0.4);
    }
    expect(r.expired).toBe(0); expect(r.otherDamage).toEqual([0, 0]); expect(r.cleared).toEqual({ hits: 0, rifts: 0 });
    expect(errors).toEqual([]);
  });
}
