import { expect, test } from '@playwright/test';
import { ENEMY_ELITE } from '../src/data/enemies';
import { PILLS, TRIBULATION_V4 } from '../src/data/run';
import type { GameScene } from '../src/scenes/GameScene';
import { clickCard, collectErrors, openGame, readPanel, readState, reportFailures } from './helpers';

// S3b：元婴雷劫与心魔侵扰、Boss 先后关系、自动服药、宝箱换装、金丹分支面板与样板分支

reportFailures();

declare global {
  interface Window {
    __s3b__?: () => { scene: GameScene; step: (frames: number, dtMs?: number) => void };
  }
}

/** 暂停场景、清场；step 逐帧推进攻击（不刷怪、不移动） */
async function install(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    window.__s3b__ = () => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      scene.scene.pause();
      scene.debugKillAll();
      scene.elapsedMs = 10_000;
      scene.techniques.advance(Infinity);
      const step = (frames: number, dtMs = 16) => {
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

/** 直接把修为设为金丹圆满（境界与构筑同步到金丹） */
async function makeReady(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.progress = { level: 30, xp: 0, held: 0, ready: true };
    scene.debugSetBuild({ ...scene.build, realm: 'jindan', second: 'specialist', branch: 'sword_chain' }, scene.hp);
    scene.tribulation.markReady();
  });
}

test('引劫：金丹圆满出现按钮；30 秒内预警落雷并有心魔侵扰；撑过即入元婴，奖励排队到结束后', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await makeReady(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.update(0, 16);
    const button = (scene.children.getByName('ignite-button') as Phaser.GameObjects.Rectangle).visible;
    scene.hp = 1e9;
    scene.tribulation.onIgnite!();
    const active = scene.debugState().tribulation;
    // 渡劫中开宝箱：不弹出
    scene.flow.openChest();
    const pendingDuring = scene.flow.pending;
    let maxTelegraphs = 0;
    let maxEmpowered = 0;
    let maxPhantoms = 0;
    let struck = false;
    let hpBefore = scene.hp;
    for (let i = 0; i < 31_000 / 50 && scene.debugState().tribulation === 'active'; i++) {
      scene.hp = 1e9;
      hpBefore = scene.hp;
      // 站在第一道预警圈中心，确认会被雷击中
      const g = scene.tribulation['strikes'].find((s) => s.active && s.hitAtMs > 0);
      if (g && !struck) { scene.player.x = g.x; scene.player.y = g.y; }
      scene.update(0, 50);
      if (scene.hp < hpBefore) struck = true;
      const c = scene.tribulation.counts;
      maxTelegraphs = Math.max(maxTelegraphs, c.telegraphs);
      maxEmpowered = Math.max(maxEmpowered, c.empowered);
      maxPhantoms = Math.max(maxPhantoms, c.phantoms);
    }
    const after = scene.tribulation.counts;
    return {
      button, active, pendingDuring, struck, maxTelegraphs, maxEmpowered, maxPhantoms, after,
      phase: scene.debugState().tribulation, level: scene.progress.level, realm: scene.build.realm,
      pendingAfter: scene.flow.pending, passed: scene.tribulationsPassed,
      hidden: !(scene.children.getByName('ignite-button') as Phaser.GameObjects.Rectangle).visible,
    };
  });
  expect(result.button).toBe(true);
  expect(result.active).toBe('active');
  expect(result.pendingDuring).toBe(0);
  expect(result.struck).toBe(true);
  expect(result.maxTelegraphs).toBeGreaterThan(0);
  expect(result.maxEmpowered).toBeLessThanOrEqual(20);
  expect(result.maxPhantoms).toBeGreaterThan(0);
  expect(result.maxPhantoms).toBeLessThanOrEqual(10);
  expect(result.after).toEqual({ telegraphs: 0, empowered: 0, phantoms: 0 });
  expect(result.phase).toBe('passed');
  expect(result.level).toBe(31);
  expect(result.realm).toBe('yuanying');
  expect(result.passed).toBe(1);
  // 升级（元婴一层）和排队的宝箱在雷劫结束后才处理
  expect(result.pendingAfter).toBeGreaterThanOrEqual(2);
  expect(result.hidden).toBe(true);
  expect(errors).toEqual([]);
});

test('雷击按预警时的落点结算：落点锁定后不追踪，离开预警圈就不受伤；雷击可减伤', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await makeReady(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.tribulation.ignite(scene.elapsedMs, false);
    const t = scene.tribulation;
    t.update(scene.elapsedMs, false);
    const strikes = t['strikes'].filter((s) => s.active);
    // 走出全部预警圈
    scene.player.x = strikes[0].x + 1000;
    const hp = scene.hp = scene.stats.maxHp;
    scene.elapsedMs += 1000;
    t.update(scene.elapsedMs, false);
    const dodged = scene.hp === hp;
    // 第二波：站在预警圈中心
    scene.elapsedMs += 200;
    t.update(scene.elapsedMs, false);
    const s2 = t['strikes'].find((s) => s.active && s.hitAtMs > 0)!;
    scene.player.x = s2.x; scene.player.y = s2.y;
    scene.stats.damageReduction = 0.5;
    scene.elapsedMs += 1000;
    t.update(scene.elapsedMs, false);
    return { count: strikes.length, dodged, lost: hp - scene.hp };
  });
  expect(result.count).toBe(TRIBULATION_V4.strikesPerWave);
  expect(result.dodged).toBe(true);
  // 同一波可能有两道落在同一位置附近，至少一道命中
  expect(result.lost).toBeGreaterThanOrEqual(TRIBULATION_V4.strikeDamage * 0.5);
  expect(errors).toEqual([]);
});

test('渡劫跨过第 15 分钟：界域主宰等雷劫结束再出现；主宰出现后不能再引劫', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await makeReady(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.elapsedMs = 15 * 60_000 - 5000;
    scene.tribulation.ignite(scene.elapsedMs, scene.runEnd.state.lordSpawned);
    let spawnedDuring = false;
    for (let i = 0; i < 31_000 / 50 && scene.tribulation.active; i++) {
      scene.hp = 1e9;
      scene.update(0, 50);
      if (scene.tribulation.active && scene.runEnd.state.lordSpawned) spawnedDuring = true;
    }
    scene.update(0, 50);
    return { spawnedDuring, spawnedAfter: scene.runEnd.state.lordSpawned };
  });
  expect(result).toEqual({ spawnedDuring: false, spawnedAfter: true });

  await openGame(page);
  const blocked = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.tribulation.markReady();
    return scene.tribulation.ignite(scene.elapsedMs, true);
  });
  expect(blocked).toBe(false);
  expect(errors).toEqual([]);
});

test('自动服药：伤害结算后低于 35% 才服用；共享冷却内不再服用；致命伤不救', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const max = scene.stats.maxHp;
    scene.hp = max * 0.5;
    scene.damagePlayer(max * 0.1);
    const noPill = { hp: scene.hp, left: scene.pills.left };
    scene.damagePlayer(max * 0.2);
    const first = { hp: scene.hp, left: scene.pills.left };
    scene.hp = max * 0.3;
    scene.damagePlayer(1);
    const cooling = { hp: scene.hp, left: scene.pills.left };
    scene.elapsedMs += 8000;
    scene.hp = 5;
    scene.damagePlayer(10);
    return { max, noPill, first, cooling, dead: scene.hp, leftAfterDeath: scene.pills.left };
  });
  expect(result.noPill.left).toBe(PILLS.count);
  expect(result.first.left).toBe(PILLS.count - 1);
  expect(result.first.hp).toBeCloseTo(result.max * (0.2 + PILLS.healPct));
  expect(result.cooling.left).toBe(PILLS.count - 1);
  expect(result.cooling.hp).toBeCloseTo(result.max * 0.3 - 1);
  expect(result.dead).toBe(0);
  expect(result.leftAfterDeath).toBe(PILLS.count - 1);
  expect(errors).toEqual([]);
});

test('进入金丹弹出分支面板，选择后写入构筑', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugSetBuild({ ...scene.build, realm: 'jindan', second: 'specialist' }, scene.hp);
    scene.flow.addRealm('jindan');
  });
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  const panel = await readPanel(page);
  expect(panel?.[0]).toBe('金丹 · 选择核心功法分支');
  expect(panel).toContain('连锁');
  expect(panel).toContain('斩首');
  // 五张卡片：纵坐标 280、480、680、880、1080；仍选择第二项“斩首”。
  const box = (await page.locator('#game canvas').boundingBox())!;
  await expect.poll(async () => {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * (480 / 1280));
    return (await readState(page)).build.branch;
  }).toBe('sword_execute');
  expect(errors).toEqual([]);
});

test('宝箱给器灵：选中后镶到法宝上；渡劫以外立即弹出', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.debugSetBuild({ ...scene.build, realm: 'zhuji', second: 'specialist' }, scene.hp);
    scene.flow.openChest();
  });
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  const panel = await readPanel(page);
  expect(panel?.[0]).toBe('宝箱 · 法宝或器灵');
  // 筑基剑修只有 2 件法宝候选，3 张卡里至少有 1 张器灵；点第一张器灵卡
  const titles = panel!.slice(1).filter((_, i) => i % 3 === 0).slice(0, 3);
  const spiritIndex = titles.findIndex((t) => t.startsWith('器灵'));
  expect(spiritIndex).toBeGreaterThanOrEqual(0);
  await clickCard(page, spiritIndex);
  const state = await readState(page);
  expect(state.build.treasures.main.spirits.length + state.build.reserve.length).toBe(1);
  expect(errors).toEqual([]);
});

test('斩首：普通敌人残血直接处决；精英额外受到伤害但不会被处决', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await install(page);
  const result = await page.evaluate((elite) => {
    const { scene } = window.__s3b__!();
    scene.debugSetBuild({ ...scene.build, realm: 'jindan', second: 'specialist', branch: 'sword_execute' }, scene.hp);
    scene.stats.critChance = 0;
    const source = scene.techniques['slots'].get('taibai_sword_art')!.source;
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 100, scene.player.y, 10);
    const normal = scene.enemies.active[scene.enemies.active.length - 1];
    // 命中后剩余气血低于 25%：处决
    normal.hp = normal.maxHp * 0.26;
    scene.combat.hitEnemy(normal, normal.maxHp * 0.02, source);
    // 先记录：被回收的对象会被下一次生成复用
    const normalAlive = scene.enemies.isAlive(normal);
    scene.enemies.spawn(elite, scene.player.x + 100, scene.player.y, 10);
    const e = scene.enemies.active[scene.enemies.active.length - 1];
    const plain = { ...source, execute: undefined };
    // 不满血：避开青锋铁剑·锋锐（对满血敌人的第一次伤害 +20%）
    e.hp -= 1;
    const before = e.hp;
    const base = scene.combat.hitEnemy(e, 10, plain);
    const mid = e.hp;
    const boosted = scene.combat.hitEnemy(e, 10, source);
    e.hp = 1;
    scene.combat.hitEnemy(e, 0.0001, source);
    return { normalAlive, base, boosted, used: before - mid, eliteAlive: scene.enemies.isAlive(e) };
  }, ENEMY_ELITE);
  expect(result.normalAlive).toBe(false);
  expect(result.boosted).toBeCloseTo(result.base * 1.35);
  expect(result.eliteAlive).toBe(true);
  expect(errors).toEqual([]);
});

test('余震：崩山拳 0.4 秒后原地再爆一次（65%），并留下裂地减速带', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step } = window.__s3b__!();
    scene.debugSetBuild({ ...scene.build, realm: 'jindan', second: 'specialist', branch: 'body_aftershock' }, scene.hp);
    scene.techniques.advance(Infinity);
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 60, scene.player.y, 1000);
    const e = scene.enemies.active[scene.enemies.active.length - 1];
    step(1);
    const first = e.maxHp - e.hp;
    // 击退后把敌人放回原扇形内，等待余震
    e.x = scene.player.x + 60; e.y = scene.player.y;
    const behavior = scene.techniques['slots'].get('bengshan_fist')!.behavior as unknown as { aftershockCounts: { pending: number; belts: number } };
    const pending = behavior.aftershockCounts.pending;
    const hpBefore = e.hp;
    step(26);
    return { first, second: hpBefore - e.hp, pending, counts: behavior.aftershockCounts, slow: e.debuffs.slowPct };
  });
  expect(result.pending).toBe(1);
  expect(result.second).toBeCloseTo(result.first * 0.65, 1);
  expect(result.counts).toEqual({ pending: 0, belts: 1 });
  expect(result.slow).toBeCloseTo(0.3);
  expect(errors).toEqual([]);
});

test('传染：瘴气云里的染毒敌人把 3 层毒传给附近毒层更少的敌人；满层敌人散发毒环', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'poison');
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step } = window.__s3b__!();
    scene.debugSetBuild({ ...scene.build, realm: 'jindan', second: 'specialist', branch: 'poison_contagion' }, scene.hp);
    scene.techniques.advance(Infinity);
    const def = scene.enemies.defaultDef;
    scene.enemies.spawn(def, scene.player.x + 100, scene.player.y, 1000);
    const a = scene.enemies.active[scene.enemies.active.length - 1];
    step(1);
    a.poison.stacks = 10; a.poison.ms = 4000;
    // B 在瘴气云外（中心距 97 > 云半径 75 + 敌人半径 18），但在传染范围 100 内
    scene.enemies.spawn(def, a.x, a.y + 97, 1000);
    const b = scene.enemies.active[scene.enemies.active.length - 1];
    // 传染源每 0.6 秒最多传一次，瘴气云每 0.5 秒结算一次：推进约 1.1 秒
    step(70);
    const spread = b.poison.stacks;
    // 满层敌人的毒环
    scene.enemies.spawn(def, scene.player.x - 300, scene.player.y, 1000);
    const c = scene.enemies.active[scene.enemies.active.length - 1];
    c.poison.stacks = 20; c.poison.ms = 4000;
    scene.enemies.spawn(def, c.x + 30, c.y, 1000);
    const d = scene.enemies.active[scene.enemies.active.length - 1];
    step(1);
    const ring1 = d.maxHp - d.hp;
    step(10);
    const ring2 = d.maxHp - d.hp;
    return { spread, ring1, ring2 };
  });
  expect(result.spread).toBe(3);
  expect(result.ring1).toBeGreaterThan(0);
  // 同一满层敌人每秒最多散发一次
  expect(result.ring2).toBeCloseTo(result.ring1);
  expect(errors).toEqual([]);
});

test('剑罡护体：被剑修功法打过、1 秒内被毒伤等其他来源打死，也计入击杀', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene } = window.__s3b__!();
    scene.debugLearn(scene.techniqueDefs.jiangang_guard, 5);
    const source = scene.techniques['slots'].get('taibai_sword_art')!.source;
    const def = scene.enemies.defaultDef;
    /** 先用剑修功法打一下（不致死），过 delayMs 后用持续伤害打死 */
    const assist = (delayMs: number) => {
      scene.enemies.spawn(def, scene.player.x + 200, scene.player.y, 1000);
      const e = scene.enemies.active[scene.enemies.active.length - 1];
      scene.combat.hitEnemy(e, 1, source);
      scene.elapsedMs += delayMs;
      const { x, y } = e;
      if (scene.enemies.damage(e, e.hp, false)) scene.onEnemyKilled(x, y, def);
    };
    for (let i = 0; i < 6; i++) assist(500);
    const counted = scene.swordAux.layers;
    for (let i = 0; i < 6; i++) assist(1100);
    return { counted, late: scene.swordAux.layers };
  });
  expect(result.counted).toBe(1);
  expect(result.late).toBe(1);
  expect(errors).toEqual([]);
});
