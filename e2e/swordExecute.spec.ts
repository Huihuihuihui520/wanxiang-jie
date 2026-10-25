import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, reportFailures } from './helpers';
import { installSwordBranch } from './swordBranchHelpers';

reportFailures();

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`斩首 ${realm}：真正处决才出十字剑芒、300ms共用门闸、普通击杀不误触发、半血首领也触发`, async ({ page }) => {
    const errors = collectErrors(page);
    await installSwordBranch(page, 'sword_execute', realm);
    const r = await page.evaluate(() => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      const source = s.techniques['slots'].get('taibai_sword_art')!.source;
      s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss', xpValue: 0 }, s.player.x + 130, s.player.y, 10000);
      const boss = s.enemies.active.at(-1)!;
      const crosses: { damage: number; trigger: boolean; crit: boolean }[] = [];
      const off = s.runEvents.on('hit', e => { if (e.source.id === 'sword_execute:cross' && e.enemy === boss)
        crosses.push({ damage: e.damage, trigger: !!e.source.fromTrigger, crit: e.crit }); });
      const kill = (fatal = false) => {
        s.enemies.spawn({ ...s.enemies.defaultDef, xpValue: 0 }, s.player.x + 90, s.player.y, 1);
        const normal = s.enemies.active.at(-1)!; normal.maxHp = 1000; normal.hp = fatal ? 10 : 260;
        s.combat.hitEnemy(normal, fatal ? 1000 : 10, source);
        return !s.enemies.isAlive(normal);
      };
      const executed = kill(), first = crosses.length;
      s.elapsedMs += 299; kill(); const beforeGate = crosses.length;
      s.elapsedMs++; kill(); const afterGate = crosses.length;
      s.elapsedMs += 300; kill(true); const afterNaturalKill = crosses.length;
      boss.hp = boss.maxHp * 0.49;
      s.combat.hitEnemy(boss, 1, source);
      const lowBoss = crosses.length;
      s.stats.critChance = 1;
      s.elapsedMs += 300; boss.hp = boss.maxHp * 0.5; s.combat.hitEnemy(boss, 0.001, { ...source, fromTrigger: true });
      const triggerIgnored = crosses.length;
      off();
      return { executed, first, beforeGate, afterGate, afterNaturalKill, lowBoss, triggerIgnored, crosses,
        expected: 14 * (1 + s.stats.schoolAmp.sword) * s.stats.levelDamageMul };
    });
    expect(r.executed).toBe(true);
    if (realm === 'yuanying') {
      expect([r.first, r.beforeGate, r.afterGate, r.afterNaturalKill, r.lowBoss, r.triggerIgnored]).toEqual([1, 1, 2, 2, 3, 3]);
      for (const cross of r.crosses) { expect(cross.damage).toBeCloseTo(r.expected); expect(cross.trigger).toBe(true); expect(cross.crit).toBe(false); }
    } else expect(r.crosses).toHaveLength(0);
    expect(errors).toEqual([]);
  });
}
