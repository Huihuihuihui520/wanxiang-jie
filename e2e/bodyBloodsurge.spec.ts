import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`血涌 ${realm}：先支付当前气血3%、范围+35%伤害+45%，不扣盾不受伤；元婴80%飞拳`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page, 'body');
    const r = await page.evaluate(realm => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
      s.debugSetBuild({ ...s.build, realm, second: 'specialist', branch: 'body_bloodsurge' });
      s.stats.critChance = 0; s.hp = s.stats.maxHp * 0.8; s.shield = 10;
      s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + 145, s.player.y, 10000);
      const target = s.enemies.active.at(-1)!;
      s.enemies.grid.clear(); s.enemies.grid.insert(target);
      const hp = s.hp, pills = s.pills.left, shield = s.shield;
      let hurts = 0, hpAtHit = 0, flyingDamage = 0, flyingTriggered = false;
      const offHurt = s.runEvents.on('hurt', () => hurts++);
      const offHit = s.runEvents.on('hit', e => {
        if (e.source.id === 'bengshan_fist') hpAtHit = s.hp;
        if (e.source.id === 'body_bloodsurge:flying') { flyingDamage += e.damage; flyingTriggered = !!e.source.fromTrigger && !e.crit; }
      });
      s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
      const fist = target.maxHp - target.hp, afterPay = s.hp;
      const items = s.projectiles as unknown as { items: { alive: boolean; source: { id: string } | null; range: number }[] };
      const flying = items.items.filter(p => p.alive && p.source?.id === 'body_bloodsurge:flying');
      const flyingCount = flying.length, flyingRange = flying[0]?.range ?? 0;
      s.stats.critChance = 1; s.projectiles.update(0.25, s.combat);
      offHurt(); offHit();
      return { hp, afterPay, hpAtHit, shieldKept: s.shield === shield, pillsKept: s.pills.left === pills,
        hurts, fist, flyingCount, flyingRange, flyingDamage, flyingTriggered,
        base: (10 + s.stats.maxHp * (0.08 + s.stats.bodyHpDamagePct)) * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul };
    }, realm);
    expect(r.afterPay).toBeCloseTo(r.hp * 0.97); expect(r.hpAtHit).toBeCloseTo(r.afterPay);
    expect(r.shieldKept).toBe(true); expect(r.pillsKept).toBe(true); expect(r.hurts).toBe(0);
    expect(r.fist).toBeCloseTo(r.base * 1.45);
    expect(r.flyingCount).toBe(realm === 'yuanying' ? 1 : 0);
    if (realm === 'yuanying') {
      expect(r.flyingRange).toBe(300); expect(r.flyingDamage).toBeCloseTo(r.base * 0.8); expect(r.flyingTriggered).toBe(true);
    }
    expect(errors).toEqual([]);
  });

  test(`血涌 ${realm}：低血一拳最多回复4点，锁定本拳模式；元婴低血冷却-25%，50%边界中性`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page, 'body');
    const r = await page.evaluate(realm => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
      s.debugSetBuild({ ...s.build, realm, second: 'specialist', branch: 'body_bloodsurge' });
      s.stats.critChance = 0; s.hp = s.stats.maxHp * 0.49;
      for (let i = 0; i < 6; i++) s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + 60, s.player.y + i, 10000);
      s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
      const before = s.hp, target = s.enemies.active[0];
      s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
      const healed = s.hp - before, damage = target.maxHp - target.hp;
      const behavior = s.techniques['slots'].get('bengshan_fist')!.behavior as unknown as { timerMs: number };
      const lowCooldown = behavior.timerMs;
      s.hp = s.stats.maxHp * 0.5; const neutralHp = s.hp;
      s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
      const neutralAfter = s.hp, neutralCooldown = behavior.timerMs;
      s.debugSetBuild({ ...s.build, branch: undefined }); s.hp = s.stats.maxHp * 0.8;
      const inactiveHp = s.hp;
      s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
      return { healed, damage, lowCooldown, neutralHp, neutralAfter, neutralCooldown, inactiveHp, inactiveAfter: s.hp,
        base: (10 + s.stats.maxHp * (0.08 + s.stats.bodyHpDamagePct)) * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul };
    }, realm);
    expect(r.healed).toBeCloseTo(4, 10); expect(r.damage).toBeCloseTo(r.base);
    expect(r.lowCooldown).toBe(realm === 'yuanying' ? 900 : 1200);
    expect(r.neutralAfter).toBe(r.neutralHp); expect(r.neutralCooldown).toBe(1200);
    expect(r.inactiveAfter).toBe(r.inactiveHp); expect(errors).toEqual([]);
  });
}
