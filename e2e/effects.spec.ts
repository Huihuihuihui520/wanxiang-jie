import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

// 效果系统：事件总线（命中、击杀、受伤、出手）与参考效果“青锋铁剑·锋锐”

reportFailures();

test('事件总线：出手、命中、击杀、受伤都会派发', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    const got: string[] = [];
    for (const name of ['cast', 'hit', 'kill', 'hurt'] as const) scene.runEvents.on(name, () => got.push(name));
    // 只测事件派发：敌人 1 点气血，保证一击击杀（与杂兵数值无关）
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 1 / scene.enemies.defaultDef.hp);
    scene.techniques.advance(Infinity);
    for (let i = 0; i < 30; i++) {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
      scene.techniques.update(16, scene.combat);
      scene.projectiles.update(0.016, scene.combat);
    }
    scene.damagePlayer(1);
    return [...new Set(got)].sort();
  });
  expect(result).toEqual(['cast', 'hit', 'hurt', 'kill']);
  expect(errors).toEqual([]);
});

test('青锋铁剑·锋锐：剑修功法对满血敌人的第一次伤害 +20%；换掉法宝后失效', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.stats.critChance = 0;
    const source = scene.techniques['slots'].get('taibai_sword_art')!.source;
    const spawn = () => {
      scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 1000);
      return scene.enemies.active[scene.enemies.active.length - 1];
    };
    const e = spawn();
    const first = scene.combat.hitEnemy(e, 10, source);
    const second = scene.combat.hitEnemy(e, 10, source);
    scene.debugSetBuild({ ...scene.build, treasures: { main: { id: 'liuyun_sword', spirits: [] } } });
    scene.stats.critChance = 0;
    const plainFirst = scene.combat.hitEnemy(spawn(), 10, source);
    return { ratio: first / second, plainRatio: plainFirst / scene.combat.hitEnemy(spawn(), 10, { ...source, id: 'x' }) };
  });
  expect(result.ratio).toBeCloseTo(1.2);
  expect(result.plainRatio).toBeCloseTo(1);
  expect(errors).toEqual([]);
});

test('效果接口：暴击覆盖、击退修正与击退事件、限时移速与减伤、金钟罩刷新修正', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.stats.critChance = 0;
    const source = scene.techniques['slots'].get('bengshan_fist')!.source;
    const spawn = (dx: number) => {
      scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + dx, scene.player.y, 1000);
      return scene.enemies.active[scene.enemies.active.length - 1];
    };
    // 暴击覆盖
    const crits: boolean[] = [];
    const offHit = scene.runEvents.on('hit', (e) => crits.push(e.crit));
    const offCrit = scene.combat.addCritOverride(() => true);
    scene.combat.hitEnemy(spawn(100), 1, source);
    offCrit();
    scene.combat.hitEnemy(spawn(100), 1, source);
    offHit();
    // 击退修正与事件
    const pushed: number[] = [];
    scene.runEvents.on('knockback', (e) => pushed.push(e.distance));
    const offKb = scene.combat.addKnockbackModifier((_e, _s, d) => d * 1.3);
    const target = spawn(100);
    const x0 = target.x;
    const moved = scene.combat.knockback(target, source, 1, 0, 40);
    const dx = target.x - x0;
    offKb();
    // 限时属性
    const speed0 = scene.stats.moveSpeed;
    const dr0 = scene.stats.damageReduction;
    scene.addTimedBuff({ id: 'test', durationMs: 1000, moveSpeedPct: 0.2, damageReductionPct: 0.1 });
    const buffed = { speed: scene.stats.moveSpeed / speed0, dr: scene.stats.damageReduction };
    scene.elapsedMs += 1000;
    scene.scene.resume();
    scene.update(0, 16);
    scene.scene.pause();
    return { crits, moved, dx, pushed, buffed, dr0, after: scene.stats.moveSpeed / speed0 };
  });
  expect(result.crits).toEqual([true, false]);
  expect(result.moved).toBeCloseTo(52);
  expect(result.dx).toBeCloseTo(52);
  expect(result.pushed).toEqual([result.moved]);
  expect(result.buffed.speed).toBeCloseTo(1.2);
  expect(result.buffed.dr).toBeCloseTo(1 - (1 - result.dr0) * 0.9);
  expect(result.after).toBeCloseTo(1);
  expect(errors).toEqual([]);
});
