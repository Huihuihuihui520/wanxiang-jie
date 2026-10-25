import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

test('满劲与巨阙：碎星拳及焦土保留范围倍率，当前核心参数不被永久改写', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, realm: 'yuanying', second: 'specialist', branch: 'body_fullforce',
      treasures: { ...s.build.treasures, main: { ...s.build.treasures.main, spirits: ['juque'] } } });
    s.stats.critChance = 0; s.elapsedMs += 4000; s.effects.update(4000);
    s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + 300, s.player.y, 10000);
    const target = s.enemies.active.at(-1)!;
    s.enemies.grid.clear(); s.enemies.grid.insert(target);
    s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
    const behavior = s.techniques['slots'].get('bengshan_fist')!.behavior as unknown as { params: { range: number } };
    const afterPunch = target.maxHp - target.hp;
    s.elapsedMs += 500; s.effects.update(500);
    return { afterPunch, groundDamage: target.maxHp - target.hp - afterPunch, range: behavior.params.range };
  });
  expect(r.afterPunch).toBeGreaterThan(0); expect(r.groundDamage).toBeGreaterThan(0);
  expect(r.range).toBeCloseTo(115 * 1.45); expect(errors).toEqual([]);
});

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`满劲 ${realm}：四秒充能、240px半圆260%拳、焦土六跳；元婴返35及两秒减伤`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page, 'body');
    const r = await page.evaluate(realm => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
      s.debugSetBuild({ ...s.build, realm, second: 'specialist', branch: 'body_fullforce' });
      s.stats.critChance = 0;
      const fx = s.effects.get('branch:body_fullforce') as unknown as { power: number; groundCount: number };
      const step = (ms: number) => { s.elapsedMs += ms; s.effects.update(ms); };
      step(3999); const beforeFull = fx.power;
      step(1); const fullPower = fx.power;
      for (const [dx, dy] of [[200, 0], [0, 220], [-220, 0]])
        s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + dx, s.player.y + dy, 10000);
      const [front, side, behind] = s.enemies.active;
      s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
      const base = (10 + s.stats.maxHp * (0.08 + s.stats.bodyHpDamagePct)) * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul;
      const reduction = s.stats.damageReduction;
      const groundHits: { crit: boolean; triggered: boolean; damage: number }[] = [];
      const off = s.runEvents.on('hit', e => {
        if (e.source.id === 'body_fullforce:scorched' && e.enemy === front)
          groundHits.push({ crit: e.crit, triggered: !!e.source.fromTrigger, damage: e.damage });
      });
      s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
      const nativeRange = (s.techniques['slots'].get('bengshan_fist')!.behavior as unknown as { params: { range: number } }).params.range;
      const fist = front.maxHp - front.hp, sideHit = side.maxHp - side.hp, behindHit = behind.maxHp - behind.hp;
      const refund = fx.power, grounds = fx.groundCount, guard = s.stats.damageReduction;
      s.stats.critChance = 1;
      step(499); const beforeTick = groundHits.length;
      step(1);
      const firstTick = groundHits.length;
      step(1500); const groundAtTwo = fx.groundCount;
      // 与正式帧相同，按到期表刷新属性，但不自动出新的拳。
      s.update(0, 0); const expiredGuard = s.stats.damageReduction;
      step(1000); const afterExpiry = fx.groundCount;
      off();
      return { beforeFull, fullPower, base, fist, sideHit, behindHit, refund, grounds, guard, reduction, nativeRange,
        beforeTick, firstTick, groundAtTwo, groundHits, afterExpiry, expiredGuard,
        tick: 25 * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul };
    }, realm);
    expect(r.beforeFull).toBeCloseTo(99.975); expect(r.fullPower).toBe(100);
    expect(r.nativeRange).toBe(115);
    expect(r.fist).toBeCloseTo(r.base * 2.6); expect(r.sideHit).toBeCloseTo(r.base * 2.6); expect(r.behindHit).toBe(0);
    expect(r.refund).toBe(realm === 'yuanying' ? 35 : 0); expect(r.grounds).toBe(1);
    expect(r.guard).toBe(realm === 'yuanying' ? 0.6 : r.reduction);
    expect(r.beforeTick).toBe(0); expect(r.firstTick).toBe(1);
    expect(r.groundAtTwo).toBe(1); expect(r.afterExpiry).toBe(0); expect(r.expiredGuard).toBeCloseTo(r.reduction);
    expect(r.groundHits).toHaveLength(6);
    for (const hit of r.groundHits) { expect(hit.crit).toBe(false); expect(hit.triggered).toBe(true); expect(hit.damage).toBeCloseTo(r.tick); }
    expect(errors).toEqual([]);
  });
}

test('满劲元婴：护盾受伤充能、两秒门闸、焦土最多两处；只弹开普通接触敌人并清理', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, realm: 'yuanying', second: 'specialist', branch: 'body_fullforce' });
    s.stats.critChance = 0; s.shield = s.stats.maxHp * 0.25;
    const fx = s.effects.get('branch:body_fullforce') as unknown as { power: number; groundCount: number };
    const hurt = () => { for (let i = 0; i < 7; i++) s.damagePlayer(1, true); };
    const hp = s.hp; hurt(); const charged = fx.power, hpAfterCharge = s.hp;
    s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss' }, s.player.x + 60, s.player.y, 10000);
    const boss = s.enemies.active.at(-1)!;
    const grid = () => { s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e); };
    const cast = () => { grid(); s.techniques.advance(Infinity); s.techniques.update(0, s.combat); };
    cast(); hurt(); const afterHurt = fx.power;
    s.elapsedMs += 1999; s.effects.update(1999); cast(); const blocked = fx.power;
    s.elapsedMs++; s.effects.update(1); cast(); const released = fx.power, maxGrounds = fx.groundCount;
    for (const rank of [undefined, 'elite', 'boss'] as const)
      s.enemies.spawn({ ...s.enemies.defaultDef, rank }, s.player.x + 10, s.player.y, 10000);
    const contacts = s.enemies.active.filter(e => e !== boss);
    const initialX = contacts.map(e => e.x);
    s.effects.update(0);
    const distances = contacts.map((e, i) => e.x - initialX[i]);
    const contactDamage = contacts.map(e => e.maxHp - e.hp);
    const reduction = s.stats.damageReduction;
    s.debugSetBuild({ ...s.build, branch: undefined });
    const cleared = { power: fx.power, grounds: fx.groundCount, reduction: s.stats.damageReduction };
    s.elapsedMs += 10000; s.effects.update(10000);
    return { hp, hpAfterCharge, charged, afterHurt, blocked, released, maxGrounds, distances, contactDamage,
      reduction, cleared, inactivePower: fx.power, contactBase: 40 * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul };
  });
  expect(r.hpAfterCharge).toBe(r.hp); expect(r.charged).toBe(100); expect(r.afterHurt).toBe(100);
  expect(r.blocked).toBe(100); expect(r.released).toBe(35); expect(r.maxGrounds).toBe(2);
  expect(r.distances).toEqual([45, 0, 0]); expect(r.contactDamage[0]).toBeCloseTo(r.contactBase);
  expect(r.contactDamage.slice(1)).toEqual([0, 0]); expect(r.reduction).toBe(0.6);
  expect(r.cleared.power).toBe(0); expect(r.cleared.grounds).toBe(0); expect(r.cleared.reduction).toBeLessThan(0.6);
  expect(r.inactivePower).toBe(0); expect(errors).toEqual([]);
});
