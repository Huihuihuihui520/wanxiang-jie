import { expect, test } from '@playwright/test';
import type Phaser from 'phaser';
import { XP_TO_NEXT } from '../src/data/progression';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, readState, reportFailures } from './helpers';

// v4 构筑在场景中的表现：三系核心功法、毒囊与毒层、副修附毒、反震、器灵改形态、金丹圆满

reportFailures();

for (const [main, core] of [['sword', 'qingxiao_sword_art'], ['body', 'bengshan_fist'], ['poison', 'wuwen_poison_scripture']] as const) {
  test(`${main} 主修：核心功法自动出手并对附近敌人造成伤害`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page, main);
    const result = await page.evaluate(() => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      scene.scene.pause();
      scene.debugKillAll();
      scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 80, scene.player.y, 1000);
      const target = scene.enemies.active.at(-1)!;
      target.hp = 10_000;
      for (let i = 0; i < 120; i++) {
        scene.enemies.grid.clear();
        for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
        scene.techniques.update(16, scene.combat);
        scene.projectiles.update(0.016, scene.combat);
      }
      return { lost: 10_000 - target.hp, attacks: scene.debugState().attacks };
    });
    expect(result.attacks).toEqual([core]);
    expect(result.lost).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
}

test('毒囊落地对范围内敌人叠毒，毒层按时间结算伤害并吃毒修路线加成', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'poison');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 100, scene.player.y, 1000);
    scene.enemies.spawn(def, scene.player.x + 130, scene.player.y + 20, 1000);
    const [a, b] = scene.enemies.active.slice(-2);
    a.hp = 10_000;
    b.hp = 10_000;
    for (let i = 0; i < 60 && a.poison.stacks === 0; i++) {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
      scene.techniques.update(16, scene.combat);
      scene.projectiles.update(0.016, scene.combat);
    }
    const stacks = [a.poison.stacks, b.poison.stacks];
    const hpBefore = a.hp;
    const mul = (1 + scene.stats.schoolAmp.poison) * (1 + scene.stats.poisonDpsPct);
    scene.enemies.update(1000, { x: a.x, y: a.y }, { swordMark: { durationMs: 1, maxStacks: 1 }, burn: { durationMs: 1 },
      poison: { durationMs: 1, dpsPerStack: 0, maxStacks: 1 }, paralyze: { speedMul: 1 }, armorBreak: { damageTakenPct: 0 } } as never, mul, () => {});
    return { stacks, tick: hpBefore - a.hp, mul };
  });
  expect(result.stacks).toEqual([2, 2]);
  // 2 层 × 每层每秒 2 × 1 秒 × 加成（凡品法宝 10%、炼气毒修路线 10%）
  expect(result.mul).toBeCloseTo(1.1 * 1.1);
  expect(result.tick).toBeCloseTo(4 * result.mul);
  expect(errors).toEqual([]);
});

test('副修毒：主修直接命中附毒，同一目标间隔 1 秒；其他目标不受影响', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    const build = scene.debugState().build;
    scene.debugSetBuild({ ...build, realm: 'zhuji', second: 'poison', treasures: { ...build.treasures, sub: { id: 'baidu_gourd', spirits: [] } } });
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 300, scene.player.y, 1000);
    scene.enemies.spawn(def, scene.player.x + 300, scene.player.y + 100, 1000);
    const [a, b] = scene.enemies.active.slice(-2);
    // 从整数时刻开始推进，避免帧时间的小数让间隔差一个浮点精度
    scene.elapsedMs = 10_000;
    const sword = { id: 'test', school: 'sword', source: 'direct', color: 0, hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 } as const;
    const stacks: number[] = [];
    scene.combat.hitEnemy(a, 1, sword); stacks.push(a.poison.stacks);
    scene.elapsedMs += 500; scene.combat.hitEnemy(a, 1, sword); stacks.push(a.poison.stacks);
    scene.combat.hitEnemy(b, 1, sword); stacks.push(b.poison.stacks);
    scene.elapsedMs += 500; scene.combat.hitEnemy(a, 1, sword); stacks.push(a.poison.stacks);
    scene.combat.hitEnemy(a, 1, { ...sword, fromTrigger: true }); stacks.push(a.poison.stacks);
    scene.combat.hitEnemy(a, 1, { ...sword, school: 'poison' }); stacks.push(a.poison.stacks);
    return stacks;
  });
  expect(result).toEqual([1, 1, 1, 2, 2, 2]);
  expect(errors).toEqual([]);
});

test('铜皮铁骨：受击反震周围 120 像素，伤害 15 × 体系法宝增幅，间隔 600 毫秒；零伤害不触发', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    const build = scene.debugState().build;
    scene.debugSetBuild({ ...build, techniques: [...build.techniques, { id: 'tongpi_art', level: 1 }] }, 1000);
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 100, scene.player.y, 1000);
    scene.enemies.spawn(def, scene.player.x + 200, scene.player.y, 1000);
    const [near, far] = scene.enemies.active.slice(-2);
    near.hp = 1000; far.hp = 1000;
    scene.enemies.grid.clear();
    for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    scene.elapsedMs = 10_000;
    const lost = () => [1000 - near.hp, 1000 - far.hp];
    scene.damagePlayer(0);
    const zero = lost();
    scene.damagePlayer(1);
    const first = lost();
    scene.elapsedMs += 300; scene.damagePlayer(1);
    const blocked = lost();
    scene.elapsedMs += 300; scene.damagePlayer(1);
    return { zero, first, blocked, second: lost() };
  });
  expect(result.zero).toEqual([0, 0]);
  expect(result.first[0]).toBeCloseTo(15 * 1.1);
  expect(result.first[1]).toBe(0);
  expect(result.blocked[0]).toBeCloseTo(15 * 1.1);
  expect(result.second[0]).toBeCloseTo(30 * 1.1);
  expect(errors).toEqual([]);
});

test('器灵周天把青霄剑诀改为环绕，分光增加环绕数量；移除后恢复飞剑', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const kind = () => scene.techniques['slots'].get('qingxiao_sword_art')!.kind;
    const build = scene.debugState().build;
    const before = kind();
    scene.debugSetBuild({ ...build, treasures: { main: { id: 'qinggang_sword', spirits: ['zhoutian'] } } });
    const orbit = kind();
    scene.debugSetBuild(build);
    return { before, orbit, after: kind() };
  });
  expect(result).toEqual({ before: 'projectile', orbit: 'orbit', after: 'projectile' });
  expect(errors).toEqual([]);
});

test('金丹十层填满后停在金丹圆满，之后的修为暂存', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const total = XP_TO_NEXT.slice(0, 30).reduce((a, b) => a + b, 0);
  const result = await page.evaluate((total) => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugGrantXp(total + 500);
    const ready = { ...scene.progress };
    scene.debugGrantXp(100);
    return { ready, held: scene.progress.held, label: scene.debugState().label, realm: scene.debugState().build.realm };
  }, total);
  expect(result.ready).toMatchObject({ level: 30, ready: true });
  expect(result.ready.held).toBeCloseTo(500);
  expect(result.held).toBeCloseTo(600);
  expect(result).toMatchObject({ label: '金丹圆满·可引劫', realm: 'jindan' });
  expect(errors).toEqual([]);
});

test('重新抽取只消耗次数，用完后隐藏按钮', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate((xp) => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugGrantXp(xp), XP_TO_NEXT[0]);
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  const reroll = () => page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const button = scene.children.getByName('insight-panel') && (scene.children.getByName('insight-panel') as Phaser.GameObjects.Container)
      .list.find((c) => c.name === 'insight-reroll') as Phaser.GameObjects.Rectangle | undefined;
    if (!button) return false;
    button.emit('pointerup');
    return true;
  });
  expect(await reroll()).toBe(true);
  expect(await reroll()).toBe(true);
  expect(await reroll()).toBe(false);
  const state = await readState(page);
  expect(state).toMatchObject({ rerolls: 0, pending: 1, mode: 'insight' });
  expect(errors).toEqual([]);
});
