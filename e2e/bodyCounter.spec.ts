import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`反震 ${realm}：护盾承伤和一拳击退五人共用500ms间隔；元婴回复减伤与卸除`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page, 'body');
    const r = await page.evaluate(realm => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
      s.debugSetBuild({ ...s.build, realm, second: 'specialist', branch: 'body_counter' });
      s.stats.critChance = 0; s.hp = s.stats.maxHp - 20; s.shield = 10;
      s.enemies.spawn(s.enemies.defaultDef, s.player.x + 60, s.player.y, 10000);
      const target = s.enemies.active.at(-1)!;
      const hp = s.hp, reduction = s.stats.damageReduction;
      let count = 0;
      const off = s.runEvents.on('hit', e => { if (e.source.id === 'body_counter') count++; });
      s.damagePlayer(1, true);
      const first = target.maxHp - target.hp;
      const healed = s.hp - hp;
      const buffedReduction = s.stats.damageReduction;
      s.elapsedMs += 499; s.damagePlayer(1, true);
      const blockedCount = count;
      s.elapsedMs += 1;
      // 本拳五个不同敌人均实际击退；不制造伪造的 knockback 事件。
      for (let i = 0; i < 4; i++) s.enemies.spawn(s.enemies.defaultDef, s.player.x + 60, s.player.y + i + 1, 10000);
      s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
      s.techniques.advance(Infinity); s.techniques.update(1, s.combat);
      const afterPunch = count;
      s.damagePlayer(1, true);
      const afterSharedGate = count;
      const trigger = s.effects.get('branch:body_counter')!;
      s.debugSetBuild({ ...s.build, branch: undefined });
      const unbuffed = s.stats.damageReduction;
      s.elapsedMs += 1000; s.damagePlayer(1, true);
      const afterDisable = count;
      trigger.destroy(); s.damagePlayer(1, true);
      off();
      return { first, healed, reduction, buffedReduction, blockedCount, afterPunch, afterSharedGate, afterDisable,
        unbuffed, full: (10 + s.stats.maxHp * (0.08 + s.stats.bodyHpDamagePct)) * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul };
    }, realm);
    expect(r.first).toBeCloseTo(r.full * (realm === 'yuanying' ? 1 : 0.7));
    expect(r.healed).toBe(realm === 'yuanying' ? 3 : 0);
    expect(r.blockedCount).toBe(1);
    expect(r.afterPunch).toBe(6);
    expect(r.afterSharedGate).toBe(6);
    expect(r.afterDisable).toBe(6);
    expect(r.buffedReduction).toBeCloseTo(realm === 'yuanying' ? 1 - (1 - r.reduction) * 0.9 : r.reduction);
    expect(r.buffedReduction).toBeLessThanOrEqual(0.6);
    expect(r.unbuffed).toBeCloseTo(r.reduction);
    expect(errors).toEqual([]);
  });
}
