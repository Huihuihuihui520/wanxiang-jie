import { expect, test } from '@playwright/test';
import type Phaser from 'phaser';
import { collectErrors, reportFailures } from './helpers';
import { setupInnate } from './innateHelpers';

reportFailures();

test('疾风：第4次飞行物出手加速20%，2秒刷新到期，非飞行物不计数且换装撤销', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'sword', 'liuyun_sword');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    const source = f.source('sword', 'direct', 'taibai_sword_art');
    const cast = (sourceId = source.id) => s.runEvents.emit('cast', { source: { ...source, id: sourceId }, x: s.player.x, y: s.player.y, angle: 0 });
    const base = s.stats.moveSpeed;
    for (let i = 0; i < 4; i++) cast('luoxing_array');
    const area = s.stats.moveSpeed;
    for (let i = 0; i < 3; i++) cast();
    const third = s.stats.moveSpeed;
    cast(); const fourth = s.stats.moveSpeed;
    s.elapsedMs = 1000;
    for (let i = 0; i < 4; i++) cast();
    s.elapsedMs = 2999; s.update(0, 0); const refreshed = s.stats.moveSpeed;
    s.elapsedMs = 3000; s.update(0, 0); const expired = s.stats.moveSpeed;
    for (let i = 0; i < 4; i++) cast();
    f.equip('baihong_sword'); const removed = s.stats.moveSpeed;
    return { base, area, third, fourth, refreshed, expired, removed };
  });
  expect(r.area).toBe(r.base); expect(r.third).toBe(r.base);
  expect(r.fourth).toBeCloseTo(r.base * 1.2); expect(r.refreshed).toBeCloseTo(r.base * 1.2);
  expect(r.expired).toBe(r.base); expect(r.removed).toBe(r.base);
  expect(errors).toEqual([]);
});

test('副修槽的疾风同样生效，副槽换装后立即撤销移速', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'iron_gauntlet');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    s.debugSetBuild({ ...s.build, second: 'sword', treasures: { main: s.build.treasures.main, sub: { id: 'liuyun_sword', spirits: [] } } });
    s.debugLearn(s.techniqueDefs.taibai_sword_art);
    const base = s.stats.moveSpeed;
    const source = f.source('sword', 'direct', 'taibai_sword_art');
    for (let i = 0; i < 4; i++) s.runEvents.emit('cast', { source, x: 0, y: 0, angle: 0 });
    const buffed = s.stats.moveSpeed;
    s.debugSetBuild({ ...s.build, treasures: { ...s.build.treasures, sub: { id: 'baihong_sword', spirits: [] } } });
    return { base, buffed, removed: s.stats.moveSpeed };
  });
  expect(r.buffed).toBeCloseTo(r.base * 1.2); expect(r.removed).toBeCloseTo(r.base); expect(errors).toEqual([]);
});

test('破甲锋：精英首领下一次直接伤害+12%，3秒不叠加，毒伤不加成且换装立即失效', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'sword', 'baihong_sword');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    const elite = f.spawn(80, 0, 'elite'); const normal = f.spawn(); const boss = f.spawn(90, 0, 'boss');
    const sword = f.source('sword'); const body = f.source('body'); const poison = f.source('body', 'poison');
    s.combat.hitEnemy(elite, 10, sword); s.combat.hitEnemy(boss, 10, sword);
    s.combat.hitEnemy(normal, 10, sword);
    const direct = s.combat.hitEnemy(elite, 10, body); const bossHit = s.combat.hitEnemy(boss, 10, body);
    const plain = s.combat.hitEnemy(normal, 10, body); const dot = s.combat.hitEnemy(elite, 10, poison);
    for (let i = 0; i < 4; i++) s.combat.hitEnemy(elite, 10, sword);
    const repeated = s.combat.hitEnemy(elite, 10, body);
    f.step(2999); const beforeEnd = s.combat.hitEnemy(elite, 10, body);
    f.step(3000); const expired = s.combat.hitEnemy(elite, 10, body);
    s.combat.hitEnemy(elite, 10, sword); f.equip('liuyun_sword');
    const removed = s.combat.hitEnemy(elite, 10, body);
    return { direct, bossHit, plain, dot, repeated, beforeEnd, expired, removed };
  });
  expect(r.direct).toBeCloseTo(11.2); expect(r.bossHit).toBeCloseTo(11.2);
  expect(r.plain).toBeCloseTo(10); expect(r.dot).toBeCloseTo(10);
  expect(r.repeated).toBeCloseTo(11.2); expect(r.beforeEnd).toBeCloseTo(11.2);
  expect(r.expired).toBeCloseTo(10); expect(r.removed).toBeCloseTo(10);
  expect(errors).toEqual([]);
});

test('星落：12名剑修击杀、80半径和80触发伤害，1.5秒冷却与换装清计数', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'sword', 'taixu_sword');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    const target = f.spawn(); f.random(0);
    const hits: number[] = [];
    s.runEvents.on('hit', e => { if (e.source.id === 'innate:taixu_sword') hits.push(e.damage); });
    const kill = (trigger = false) => s.runEvents.emit('hit', {
      enemy: target, source: { ...f.source('sword'), fromTrigger: trigger }, damage: 1, crit: false, killed: true,
    });
    for (let i = 0; i < 12; i++) kill(true);
    for (let i = 0; i < 11; i++) kill();
    const before = hits.length;
    kill(); const first = hits.length;
    f.step(1499); for (let i = 0; i < 30; i++) kill(); const cooling = hits.length;
    f.step(1500); kill(); const atEnd = hits.length;
    const outside = f.spawn(80 + 80 + target.radius + 1);
    const outsideHp = outside.hp;
    f.step(3000); for (let i = 0; i < 12; i++) kill();
    const untouched = outside.hp === outsideHp;
    for (let i = 0; i < 11; i++) kill();
    f.equip('baihong_sword'); f.equip('taixu_sword'); f.step(5000); const start = hits.length;
    kill(); const reset = hits.length === start;
    return { before, first, cooling, atEnd, damage: hits[0], expected: 80 * (1 + s.stats.schoolAmp.sword) * s.stats.levelDamageMul, untouched, reset };
  });
  expect(r.before).toBe(0); expect(r.first).toBe(1); expect(r.cooling).toBe(1); expect(r.atEnd).toBe(2);
  expect(r.damage).toBeCloseTo(r.expected); expect(r.untouched).toBe(true); expect(r.reset).toBe(true);
  expect(errors).toEqual([]);
});

test('雷光连斩：50%概率45触发伤害，同目标600ms、其他目标独立，触发伤害不递归', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'sword', 'zidian_sword');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    const a = f.spawn(); const b = f.spawn(100); const hits: number[] = [];
    s.runEvents.on('hit', e => { if (e.source.id === 'innate:zidian_sword') hits.push(e.damage); });
    const crit = (enemy = a, trigger = false) => s.runEvents.emit('hit', {
      enemy, source: { ...f.source('sword'), fromTrigger: trigger }, damage: 10, crit: true, killed: false,
    });
    f.random(0.5); crit(); const failure = hits.length;
    f.random(0.49); crit(); crit(); f.step(599); crit(); const cooling = hits.length;
    crit(b); const independent = hits.length;
    f.step(600); crit(); const ready = hits.length;
    f.step(1200); crit(a, true); const trigger = hits.length;
    f.equip('taixu_sword'); crit();
    return { failure, cooling, independent, ready, trigger, removed: hits.length, damage: hits[0],
      expected: 45 * 1.35 * s.stats.levelDamageMul };
  });
  expect(r.failure).toBe(0); expect(r.cooling).toBe(1); expect(r.independent).toBe(2);
  expect(r.ready).toBe(3); expect(r.trigger).toBe(3); expect(r.removed).toBe(3);
  expect(r.damage).toBeCloseTo(r.expected); expect(errors).toEqual([]);
});

test('剑域：8秒展开3秒、200半径，剑修直接伤害+25%与35%减速；固定一个区域，换装撤销', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'sword', 'xuanyuan_sword');
  const r = await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f; const e = f.spawn(); const out = f.spawn(201);
    const src = f.source(); const hit = () => s.combat.hitEnemy(e, 10, src);
    const plain = hit(); f.step(7999); const waiting = hit();
    e.debuffs.slowPct = 0.2; e.debuffs.slowMs = 5000;
    f.step(8000); const active = hit(); const slow = e.debuffs.slowPct;
    const outside = s.combat.hitEnemy(out, 10, src);
    const other = s.combat.hitEnemy(e, 10, f.source('body'));
    const poison = s.combat.hitEnemy(e, 10, f.source('body', 'poison'));
    f.step(10999); const last = hit(); f.step(11000); const expired = hit();
    const restored = { pct: e.debuffs.slowPct, ms: e.debuffs.slowMs };
    const objects = [...s.children.list];
    for (const t of [16000, 24000, 32000]) f.step(t);
    const domains = s.children.list.filter(c => c.name === 'innate:xuanyuan_sword');
    const reused = s.children.list.every(c => objects.includes(c));
    f.equip('none'); const removed = s.combat.hitEnemy(e, 10, f.source('body'));
    return { plain, waiting, active, slow, outside, other, poison, last, expired, restored, reused, domains: domains.length,
      hidden: domains.every(c => !(c as Phaser.GameObjects.Graphics).visible), removed };
  });
  expect(r.waiting).toBeCloseTo(r.plain); expect(r.active).toBeCloseTo(r.plain * 1.25);
  expect(r.outside).toBeCloseTo(r.plain); expect(r.slow).toBe(0.35);
  expect(r.other).toBeCloseTo(10); expect(r.poison).toBeCloseTo(10);
  expect(r.last).toBeCloseTo(r.active); expect(r.expired).toBeCloseTo(r.plain);
  expect(r.restored).toEqual({ pct: 0.2, ms: 2000 });
  expect(r.reused).toBe(true); expect(r.domains).toBe(1); expect(r.hidden).toBe(true);
  expect(r.removed).toBeCloseTo(10); expect(errors).toEqual([]);
});

test('本命神通生命周期：震波和剑域生效后重开，区域与圆环无残留，18个效果只注册一次', async ({ page }) => {
  const errors = collectErrors(page);
  await setupInnate(page, 'body', 'pangu_seal');
  await page.evaluate(() => {
    const f = window.__INNATE__; const { s } = f;
    f.spawn();
    s.debugSetBuild({ ...s.build, second: 'sword', treasures: {
      main: s.build.treasures.main, sub: { id: 'xuanyuan_sword', spirits: [] },
    } });
    f.step(6000); f.step(8000);
    s.scene.restart();
  });
  await expect.poll(() => page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as import('../src/scenes/GameScene').GameScene;
    return { count: s.effects.ids.filter(id => id.startsWith('innate:')).length, main: s.build.main,
      domains: s.children.list.filter(c => c.name === 'innate:xuanyuan_sword').length,
      bursts: s.children.list.filter(c => c.name === 'innate-bursts').length };
  })).toEqual({ count: 18, main: 'sword', domains: 0, bursts: 0 });
  expect(errors).toEqual([]);
});
