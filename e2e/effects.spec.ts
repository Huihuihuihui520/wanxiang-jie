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
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 1);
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
