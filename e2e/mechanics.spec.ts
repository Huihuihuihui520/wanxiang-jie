import { expect, test } from '@playwright/test';
import { ENEMY_DOMAIN_LORD } from '../src/data/enemies';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

// S3a 新机制在场景中的表现：毒径与瘴气云、击退碰撞、减益、护身击退、回复上限与护盾、弹射与折返、投射物外形

reportFailures();

/** 在页面里使用：暂停场景、清场、从整数时刻开始，并提供逐帧推进攻击的函数 */
declare global {
  interface Window {
    __setup__?: () => { scene: GameScene; step: (frames: number, dtMs?: number) => void };
  }
}

async function install(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    window.__setup__ = () => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      scene.scene.pause();
      scene.debugKillAll();
      scene.elapsedMs = 10_000;
      scene.stats.critChance = 0;
      // 打开游戏后已经跑过若干帧，先让所有攻击立即就绪
      scene.techniques.advance(Infinity);
      const step = (frames: number, dtMs = 16) => {
        // 换构筑会重算属性，所以每帧都把暴击率归零，避免 5% 的随机暴击
        scene.stats.critChance = 0;
        for (let i = 0; i < frames; i++) {
          scene.elapsedMs += dtMs;
          scene.enemies.grid.clear();
          for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
          scene.techniques.update(dtMs, scene.combat);
          scene.projectiles.update(dtMs / 1000, scene.combat);
        }
      };
      return { scene, step };
    };
  });
}

test('万瘴毒经：在敌群中涌出瘴气云（腐蚀 + 叠毒），移动时每 35 像素留下一段毒径', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'poison');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step } = window.__setup__!();
    const def = scene.enemies.defaultDef;
    for (const dx of [120, 130, 125]) scene.enemies.spawn(def, scene.player.x + dx, scene.player.y + (dx - 125), 1000);
    const cluster = scene.enemies.active.slice(-3);
    for (const e of cluster) e.hp = 1000;
    step(1);
    const stacks = cluster.map((e) => e.poison.stacks);
    const lost = 1000 - cluster[0].hp;
    step(10);
    const again = cluster[0].poison.stacks;
    const behavior = scene.techniques['slots'].get('wanzhang_poison_art')!.behavior as unknown as { counts: { clouds: number; trail: number } };
    const before = behavior.counts.trail;
    for (let i = 0; i < 10; i++) { scene.player.x += 10; step(1); }
    return { stacks, lost, again, clouds: behavior.counts.clouds, trail: behavior.counts.trail - before };
  });
  expect(result.stacks).toEqual([2, 2, 2]);
  // 腐蚀 4 × (1 + 凡品法宝 10%) × (1 + 炼气毒修路线 10%)
  expect(result.lost).toBeCloseTo(4 * 1.1 * 1.1);
  // 同一敌人每 0.5 秒最多从本功法叠一次毒：10 帧（160 毫秒）内不再叠
  expect(result.again).toBe(2);
  expect(result.clouds).toBe(1);
  expect(result.trail).toBe(2);
  expect(errors).toEqual([]);
});

test('崩山拳：被击退的敌人撞到身后的敌人造成碰撞伤害；首领不击退，改为减速', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  await install(page);
  const result = await page.evaluate((lordDef) => {
    const { scene, step } = window.__setup__!();
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 100, scene.player.y, 1000);
    scene.enemies.spawn(def, scene.player.x + 170, scene.player.y, 1000);
    const [front, back] = scene.enemies.active.slice(-2);
    front.hp = 1000; back.hp = 1000;
    step(1);
    const pushed = front.x - scene.player.x;
    const backLost = 1000 - back.hp;
    scene.debugKillAll();
    scene.enemies.spawn(lordDef as never, scene.player.x + 90, scene.player.y, 1);
    const lord = scene.enemies.active.at(-1)!;
    const x0 = lord.x;
    step(80);
    return { pushed, backLost, maxHp: scene.stats.maxHp, lordMoved: lord.x - x0, lordSlow: lord.debuffs.slowPct };
  }, ENEMY_DOMAIN_LORD);
  expect(result.pushed).toBeCloseTo(145);
  // 碰撞伤害 = 拳罡完整伤害（10 + 气血上限 × 8%）× 25% × (1 + 凡品法宝 10%)
  expect(result.backLost).toBeCloseTo((10 + result.maxHp * 0.08) * 0.25 * 1.1);
  expect(result.lordMoved).toBe(0);
  expect(result.lordSlow).toBeCloseTo(0.2);
  expect(errors).toEqual([]);
});

test('减益：撼地践踏减速取最大值；碧磷毒雾降低接触伤害，与毒修路线取最大值', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'poison');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step } = window.__setup__!();
    const build = scene.debugState().build;
    scene.debugSetBuild({ ...build, techniques: [{ id: 'bilin_mist', level: 1 }, { id: 'handi_stomp', level: 1 }] });
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 60, scene.player.y, 1000);
    const e = scene.enemies.active.at(-1)!;
    e.hp = 1000;
    step(1);
    const debuffs = { slow: e.debuffs.slowPct, cut: e.debuffs.contactCutPct, stacks: e.poison.stacks };
    e.x = scene.player.x + 20;
    e.y = scene.player.y;
    scene.enemies.grid.clear();
    scene.enemies.grid.insert(e);
    const hp = scene.hp;
    scene.updateContact(0.016);
    return { debuffs, contact: hp - scene.hp, contactBase: def.contactDamage };
  });
  expect(result.debuffs).toEqual({ slow: 0.5, cut: 0.2, stacks: 3 });
  expect(result.contact).toBeCloseTo(result.contactBase * 0.8);
  expect(errors).toEqual([]);
});

test('游龙剑护：把贴身的普通敌人推开 40 像素，同一敌人每秒最多一次', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step } = window.__setup__!();
    const build = scene.debugState().build;
    scene.debugSetBuild({ ...build, techniques: [{ id: 'youlong_sword_guard', level: 1 }] });
    const orbit = scene.techniques['slots'].get('youlong_sword_guard')!.behavior as unknown as { images: { x: number; y: number }[] };
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 75, scene.player.y, 1000);
    const e = scene.enemies.active.at(-1)!;
    e.hp = 1000;
    const dist = () => Math.hypot(e.x - scene.player.x, e.y - scene.player.y);
    /** 把敌人放到第一把短剑当前的位置，再推进一帧 */
    const touch = () => { step(1); e.x = orbit.images[0].x; e.y = orbit.images[0].y; step(1); return dist(); };
    /** 等待期间把敌人移到短剑碰不到的地方 */
    const away = (frames: number) => { e.x = scene.player.x + 300; e.y = scene.player.y; step(frames); };
    step(1);
    const first = dist();
    away(30);
    const within = touch();
    away(70);
    const after = touch();
    return { first, within, after };
  });
  expect(result.first).toBeCloseTo(115, 0);
  // 1 秒内再次被短剑碰到：只受伤、不再被推开
  expect(result.within).toBeLessThan(90);
  expect(result.after).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('回复上限：每秒合计不超过气血上限 4%；护盾先承伤且不超过 25%', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene } = window.__setup__!();
    const max = scene.stats.maxHp;
    scene.hp = 10;
    scene.healPlayer(50);
    const first = scene.hp;
    scene.healPlayer(50);
    const capped = scene.hp;
    scene.elapsedMs += 1000;
    scene.healPlayer(50);
    const next = scene.hp;
    scene.restoreHp(1000);
    scene.gainShield(1000);
    const shield = scene.shield;
    scene.damagePlayer(10);
    return { max, first, capped, next, shield, after: { hp: scene.hp, shield: scene.shield } };
  });
  expect(result.first).toBeCloseTo(10 + result.max * 0.04);
  expect(result.capped).toBeCloseTo(result.first);
  expect(result.next).toBeCloseTo(10 + result.max * 0.08);
  expect(result.shield).toBeCloseTo(result.max * 0.25);
  expect(result.after).toEqual({ hp: result.max, shield: result.max * 0.25 - 10 });
  expect(errors).toEqual([]);
});

test('连珠：命中后弹射到附近未命中的敌人（伤害 −15%）', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step } = window.__setup__!();
    const build = scene.debugState().build;
    scene.debugSetBuild({ ...build, treasures: { main: { id: 'qingfeng_sword', spirits: ['lianzhu'] } } });
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 150, scene.player.y, 1000);
    scene.enemies.spawn(def, scene.player.x + 150, scene.player.y + 100, 1000);
    const [a, b] = scene.enemies.active.slice(-2);
    a.hp = 1000; b.hp = 1000;
    step(40);
    return [1000 - a.hp, 1000 - b.hp];
  });
  // 太白剑诀 14 × (1 + 法宝 10%) × (1 + 剑修路线 10%)
  const hit = 14 * 1.1 * 1.1;
  expect(result[0]).toBeCloseTo(hit);
  expect(result[1]).toBeCloseTo(hit * 0.85);
  expect(errors).toEqual([]);
});

test('归宗：飞到尽头后折返，回程再命中一次（60%）；剑修投射物使用剑气外形', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step } = window.__setup__!();
    const build = scene.debugState().build;
    scene.debugSetBuild({ ...build, treasures: { main: { id: 'qingfeng_sword', spirits: ['guizong'] } } });
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 150, scene.player.y, 1000);
    const c = scene.enemies.active.at(-1)!;
    c.hp = 1000;
    step(1);
    const texture = scene.projectiles['items'].find((p) => p.alive)?.sprite.texture.key;
    step(59);
    return { returned: 1000 - c.hp, texture };
  });
  const hit = 14 * 1.1 * 1.1;
  expect(result.returned).toBeCloseTo(hit * 1.6);
  expect(result.texture).toBe('tex-missile-sword');
  expect(errors).toEqual([]);
});
