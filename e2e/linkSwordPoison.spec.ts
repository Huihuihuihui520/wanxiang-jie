import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

test('碧落凝毒剑：剑修飞行物命中叠毒；命中10层以上消耗5层引爆十字翠绿剑花，给周围叠毒且受0.6秒间隔约束', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    // 独立测试功法自身叠毒，屏蔽副修直接命中附带的 1 层副修毒
    scene.stats.subPoison = null;
    scene.elapsedMs = 1000;

    scene.debugSetBuild({
      ...scene.build,
      main: 'sword',
      second: 'poison',
      techniques: [
        { id: 'taibai_sword_art', level: 1 },
        { id: 'biluo_poison_sword', level: 1 },
      ],
    });
    scene.stats.critChance = 0;
    scene.stats.subPoison = null;

    const grid = () => {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    };

    // 1. 测试未达 10 层：剑修飞行物命中叠 2 层毒，不引发爆炸
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 80, scene.player.y, 10000);
    const e1 = scene.enemies.active.at(-1)!;
    e1.hp = 10000;
    e1.maxHp = 10000;
    grid();

    const swordSource = scene.techniques['slots'].get('taibai_sword_art')!.source;
    scene.combat.hitEnemy(e1, 10, swordSource);
    const e1Stacks = e1.poison.stacks;

    // 2. 测试达到 10 层：命中消耗 5 层，在目标处引发半径 70 的引爆
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 120, scene.player.y, 10000);
    const e2 = scene.enemies.active.at(-1)!;
    e2.hp = 10000;
    e2.maxHp = 10000;
    e2.poison.stacks = 10;
    e2.poison.ms = 4000;

    // e3 在 e2 附近 35px（半径 70 圈内），e4 在 e2 远方 150px（圈外）
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 155, scene.player.y, 10000);
    const e3 = scene.enemies.active.at(-1)!;
    e3.hp = 10000;
    e3.maxHp = 10000;

    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 270, scene.player.y, 10000);
    const e4 = scene.enemies.active.at(-1)!;
    e4.hp = 10000;
    e4.maxHp = 10000;
    grid();

    const e3HpBefore = e3.hp;
    const e4HpBefore = e4.hp;

    // 命中 e2，触发引爆：e2 先叠 2 层（12），消耗 5 层（留 7 层），5 * 10 = 50 伤害
    scene.combat.hitEnemy(e2, 10, swordSource);
    const e2StacksAfter = e2.poison.stacks;
    const e3DamageTaken = e3HpBefore - e3.hp;
    const e3Stacks = e3.poison.stacks;
    const e4DamageTaken = e4HpBefore - e4.hp;

    // 3. 0.6 秒门闸测试：立即再次将 e2 设为 10 层并击中，不应再次引爆
    e2.poison.stacks = 10;
    const e3HpSecond = e3.hp;
    scene.combat.hitEnemy(e2, 10, swordSource);
    const e3SecondDamage = e3HpSecond - e3.hp;

    // 4. 0.6 秒过后（+601ms），门闸解开，应可再次引爆
    scene.elapsedMs += 601;
    e2.poison.stacks = 10;
    const e3HpThird = e3.hp;
    scene.combat.hitEnemy(e2, 10, swordSource);
    const e3ThirdDamage = e3HpThird - e3.hp;

    return {
      e1Stacks,
      e2StacksAfter,
      e3DamageTaken,
      e3Stacks,
      e4DamageTaken,
      e3SecondDamage,
      e3ThirdDamage,
    };
  });

  // e1 叠 2 层毒
  expect(result.e1Stacks).toBe(2);
  // e2 原有 10 层，叠 2 层变 12 层，消耗 5 层引爆，剩余 7 层
  expect(result.e2StacksAfter).toBe(7);
  // e3 首次受到引爆触发伤害（5 * 10 = 50，受剑系法宝 10% 增幅与青锋铁剑·锋锐满血增益 20%：50 * 1.1 * 1.2 = 66）
  expect(result.e3DamageTaken).toBeCloseTo(66);
  // e3 叠 2 层毒
  expect(result.e3Stacks).toBe(2);
  // e4 距离 150px 在引爆半径 70 之外，不受伤害
  expect(result.e4DamageTaken).toBe(0);
  // 600ms 门闸内不重复引爆
  expect(result.e3SecondDamage).toBe(0);
  // 600ms 门闸过后重新引爆（此时 e3 非满血，不再吃锋锐满血增益，为 50 * 1.1 = 55）
  expect(result.e3ThirdDamage).toBeCloseTo(55);
  expect(errors).toEqual([]);
});

test('千机蚀骨针：敌人毒层达到或刷新到15层射出紫金毒骨针，直接伤害可暴击、施加3秒毒伤易伤，优先精英首领', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'poison');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.stats.critChance = 0;
    scene.elapsedMs = 1000;

    scene.debugSetBuild({
      ...scene.build,
      main: 'poison',
      second: 'sword',
      techniques: [
        { id: 'wanzhang_poison_art', level: 1 },
        { id: 'qianji_bone_needle', level: 1 },
      ],
    });
    scene.stats.critChance = 0;

    const grid = () => {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    };

    // 普通怪在正东方向 (dx = 100, dy = 0)
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 10000);
    const normal = scene.enemies.active.at(-1)!;
    normal.hp = 10000;
    normal.maxHp = 10000;
    normal.poison.stacks = 0;

    // 精英怪在正南方向 (dx = 0, dy = 120)，避免普通怪在射线上挡住飞针
    scene.enemies.spawn({ ...scene.enemies.defaultDef, rank: 'elite' }, scene.player.x, scene.player.y + 120, 10000);
    const elite = scene.enemies.active.at(-1)!;
    elite.hp = 10000;
    elite.maxHp = 10000;
    elite.poison.stacks = 0;
    grid();

    // 初始同步一次让 effect 记录初值
    scene.effects.update(16);

    const hits: { targetId: number; damage: number; poisonVulnPct: number }[] = [];
    scene.runEvents.on('hit', (e) => {
      if (e.source.id === 'qianji_bone_needle') {
        hits.push({
          targetId: e.enemy.id,
          damage: e.damage,
          poisonVulnPct: e.enemy.debuffs.poisonVulnPct,
        });
      }
    });

    // 1. 普通怪毒层达到 15 层触发毒骨针
    normal.poison.stacks = 15;
    normal.poison.ms = 4000;
    scene.effects.update(16);

    // 推进投射物直到全部命中并回收
    for (let i = 0; i < 30; i++) {
      grid();
      scene.projectiles.update(0.02, scene.combat);
    }
    const firstHitCount = hits.length;
    const firstHitTarget = hits[0]?.targetId;
    const firstHitDamage = hits[0]?.damage;
    const firstHitVuln = hits[0]?.poisonVulnPct;

    // 2. 0.4 秒全局冷却内，精英怪达到 15 层不应发射
    elite.poison.stacks = 15;
    elite.poison.ms = 4000;
    scene.effects.update(16);
    const hitCountInCooldown = hits.length;

    // 3. 过 400ms 后，刷新精英怪毒层时间（测试“刷新到 15 层以上”触发且优先锁定精英怪）
    scene.elapsedMs += 401;
    elite.poison.ms = 4500;
    scene.effects.update(16);
    for (let i = 0; i < 30; i++) {
      grid();
      scene.projectiles.update(0.02, scene.combat);
    }
    const secondHitTarget = hits[firstHitCount]?.targetId;

    return {
      normalId: normal.id,
      eliteId: elite.id,
      firstHitCount,
      firstHitTarget,
      firstHitDamage,
      firstHitVuln,
      hitCountInCooldown,
      secondHitTarget,
    };
  });

  // 第一次触发发射并命中了普通怪
  expect(result.firstHitCount).toBeGreaterThanOrEqual(1);
  expect(result.firstHitTarget).toBe(result.normalId);
  // 1 级千机蚀骨针伤害 20（乘法宝 10% 增幅与副修剑直接伤害 5% 增幅：20 * 1.1 * 1.05 = 23.1）
  expect(result.firstHitDamage).toBeCloseTo(23.1);
  // 1 级千机蚀骨针施加 20% 毒伤易伤
  expect(result.firstHitVuln).toBeCloseTo(0.20);
  // 400ms 冷却内不发射
  expect(result.hitCountInCooldown).toBe(result.firstHitCount);
  // 冷却过后刷新毒层优先锁定精英怪
  expect(result.secondHitTarget).toBe(result.eliteId);
  expect(errors).toEqual([]);
});
