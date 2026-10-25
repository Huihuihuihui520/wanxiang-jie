import { expect, test } from '@playwright/test';
import { collectErrors, reportFailures } from './helpers';
import { setupInnate } from './innateHelpers';

reportFailures();

test('厚皮：气血+20，接触减伤后固定减1且至少1，换装立即失效', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'iron_gauntlet');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const enemy = f.spawn(0);
    const hp = s.stats.maxHp;
    const hurt = () => { const before = s.hp; s.time.now += 501; s.updateContact(0); return before - s.hp; };
    const reduced = hurt(); const expected = 10 * (1 - s.stats.damageReduction) - 1;
    enemy.def = { ...enemy.def, contactDamage: 0.1 }; const minimum = hurt();
    enemy.def = { ...enemy.def, contactDamage: 10 };
    f.equip('none'); const plain = hurt();
    return { hp, removedHp: s.stats.maxHp, reduced, expected, minimum, plain, expectedPlain: 10 * (1 - s.stats.damageReduction) };
  });
  expect(r.hp - r.removedHp).toBe(20); expect(r.reduced).toBeCloseTo(r.expected);
  expect(r.minimum).toBe(1); expect(r.plain).toBeCloseTo(r.expectedPlain);
  expect(errors).toEqual([]);
});

test('重压：体修击退+30%，精英减半首领不推，减速25%持续1500ms，剑修不加成，换装撤销', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'chitong_seal');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    const a = f.spawn(); const elite = f.spawn(100, 0, 'elite'); const boss = f.spawn(120, 0, 'boss');
    const body = f.source('body');
    const normal = s.combat.knockback(a, body, 1, 0, 100);
    const eliteDistance = s.combat.knockback(elite, body, 1, 0, 100);
    const bossDistance = s.combat.knockback(boss, body, 1, 0, 100);
    const slow = { pct: a.debuffs.slowPct, ms: a.debuffs.slowMs };
    const sword = s.combat.knockback(f.spawn(), f.source('sword'), 1, 0, 100);
    f.dot(1499); const before = a.debuffs.slowMs; f.dot(1); const expired = a.debuffs.slowMs;
    s.combat.knockback(a, body, 1, 0, 100); f.equip('none');
    return { normal, eliteDistance, bossDistance, slow, sword, before, expired, removedSlow: a.debuffs.slowMs,
      removed: s.combat.knockback(a, body, 1, 0, 100) };
  });
  expect(r.normal).toBe(130); expect(r.eliteDistance).toBe(65); expect(r.bossDistance).toBe(0);
  expect(r.slow).toEqual({ pct: 0.25, ms: 1500 }); expect(r.sword).toBe(100);
  expect(r.before).toBe(1); expect(r.expired).toBe(0); expect(r.removedSlow).toBe(0); expect(r.removed).toBe(100);
  expect(errors).toEqual([]);
});

test('战意：完整损失10%气血加6%体修伤害、最多36%，其他流派不受影响，换装失效', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'qixue_drum');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn(); const src = f.source('body');
    s.hp = s.stats.maxHp; const full = s.combat.hitEnemy(e, 10, src);
    s.hp = s.stats.maxHp * 0.90001; const above = s.combat.hitEnemy(e, 10, src);
    s.hp = s.stats.maxHp * 0.9; const tenth = s.combat.hitEnemy(e, 10, src);
    s.hp = s.stats.maxHp * 0.1; const cap = s.combat.hitEnemy(e, 10, src);
    const other = s.combat.hitEnemy(e, 10, f.source('sword'));
    f.equip('chitong_seal'); const removed = s.combat.hitEnemy(e, 10, src);
    return { full, above, tenth, cap, other, removed };
  });
  expect(r.above).toBeCloseTo(r.full); expect(r.tenth).toBeCloseTo(r.full * 1.06);
  expect(r.cap).toBeCloseTo(r.full * 1.36); expect(r.other).toBeCloseTo(10); expect(r.removed).toBeCloseTo(r.full);
  expect(errors).toEqual([]);
});

test('玄武吐息：普通护盾每秒35反震130半径，不把剑罡预留算护盾，金钟刷新减1秒且换装撤销', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'xuanwu_armor');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const a = f.spawn(); const out = f.spawn(200);
    const hits: number[] = []; s.runEvents.on('hit', e => { if (e.source.id === 'innate:xuanwu_armor') hits.push(e.damage); });
    const outHp = out.hp; s.shield = 20;
    f.step(999); const before = hits.length; f.step(1000); const first = hits.length;
    f.step(1000); f.step(1999); const cooling = hits.length; f.step(2000); const second = hits.length;
    s.swordAux.layers = 1; s.swordAux['unit'] = 20; f.step(3000); const reserved = hits.length;
    const bonus = s.bodyAux.shieldRefreshBonusMs;
    s.swordAux.layers = 0; s.shield = 0;
    s.debugLearn(s.techniqueDefs.jinzhong_shield, 1);
    s.bodyAux.update(0);
    const timer = s.bodyAux['timerMs'];
    const interval = s.techniqueDefs.jinzhong_shield.levels[0].timedShield!.intervalMs;
    s.bodyAux.shieldRefreshBonusMs = 100000; s.bodyAux['timerMs'] = 0; s.bodyAux.update(0);
    const floor = s.bodyAux['timerMs'];
    f.equip('none'); f.step(9000);
    return { before, first, cooling, second, reserved, bonus, timer, interval, floor, removedBonus: s.bodyAux.shieldRefreshBonusMs,
      removed: hits.length, damage: hits[0], expected: 35 * 1.35, untouched: out.hp === outHp, alive: s.enemies.isAlive(a) };
  });
  expect(r.before).toBe(0); expect(r.first).toBe(1); expect(r.cooling).toBe(1); expect(r.second).toBe(2);
  expect(r.reserved).toBe(2); expect(r.bonus).toBe(1000); expect(r.timer).toBe(Math.max(2000, r.interval - 1000));
  expect(r.floor).toBe(2000);
  expect(r.removedBonus).toBe(0); expect(r.removed).toBe(2); expect(r.damage).toBeCloseTo(r.expected);
  expect(r.untouched).toBe(true); expect(r.alive).toBe(true); expect(errors).toEqual([]);
});

test('破军：崩山拳精英首领+30%，每第四拳全体真实暴击，触发来源不强暴击，换装重置', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'xingtian_axe');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const normal = f.spawn(); const elite = f.spawn(100, 0, 'elite');
    const source = s.techniques['slots'].get('bengshan_fist')!.source;
    const crits: boolean[] = [];
    s.runEvents.on('hit', e => { if (e.source === source) crits.push(e.crit); });
    const damages: number[] = [];
    for (let i = 0; i < 5; i++) {
      damages.push(s.combat.hitEnemy(normal, 10, source));
      if (i === 3) s.combat.hitEnemy(elite, 10, source);
      s.runEvents.emit('cast', { source, x: s.player.x, y: s.player.y, angle: 0 });
    }
    const eliteHit = s.combat.hitEnemy(elite, 10, source); const normalHit = s.combat.hitEnemy(normal, 10, source);
    f.equip('none'); s.stats.critChance = 0;
    const plain = s.combat.hitEnemy(normal, 10, source);
    f.equip('xingtian_axe');
    const reset = s.combat.hitEnemy(normal, 10, source);
    const triggerFlags: boolean[] = [];
    s.runEvents.on('hit', e => { if (e.source.id === 'trigger-test') triggerFlags.push(e.crit); });
    for (let i = 0; i < 3; i++) s.runEvents.emit('cast', { source, x: 0, y: 0, angle: 0 });
    s.combat.hitEnemy(normal, 10, { ...source, id: 'trigger-test', fromTrigger: true });
    return { crits: crits.slice(0, 6), damages, eliteRatio: eliteHit / normalHit, plain, reset, triggerFlags,
      multiplier: s.stats.critMultiplier };
  });
  expect(r.crits).toEqual([false, false, false, true, true, false]);
  expect(r.damages[3]).toBeCloseTo(r.damages[0] * r.multiplier);
  expect(r.damages[4]).toBeCloseTo(r.damages[0]); expect(r.eliteRatio).toBeCloseTo(1.3);
  expect(r.reset).toBeCloseTo(r.plain * 1.35); expect(r.triggerFlags).toEqual([false]);
  expect(errors).toEqual([]);
});

test('不周山倾：总气血+30%，6秒震波220半径，按当前气血25%+100且不扣自身血，换装停止', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'pangu_seal');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn(); const out = f.spawn(300);
    const max = s.stats.maxHp; s.hp = 40;
    const hits: number[] = []; s.runEvents.on('hit', hit => { if (hit.source.id === 'innate:pangu_seal') hits.push(hit.damage); });
    const outsideHp = out.hp;
    f.step(5999); const before = hits.length; f.step(6000); const first = hits.length;
    f.step(6000); f.step(11999); const cooling = hits.length;
    f.step(12000); const second = hits.length; const hp = s.hp;
    f.equip('none'); const plainMax = s.stats.maxHp; f.step(24000);
    return { max, plainMax, before, first, cooling, second, removed: hits.length, hp, damage: hits[0],
      untouched: outsideHp === out.hp, alive: s.enemies.isAlive(e) };
  });
  expect(r.max).toBeCloseTo(r.plainMax * 1.3); expect(r.before).toBe(0);
  expect(r.first).toBe(1); expect(r.cooling).toBe(1); expect(r.second).toBe(2); expect(r.removed).toBe(2);
  expect(r.hp).toBe(40); expect(r.damage).toBeCloseTo((40 * 0.25 + 100) * 1.55);
  expect(r.untouched).toBe(true); expect(r.alive).toBe(true); expect(errors).toEqual([]);
});
