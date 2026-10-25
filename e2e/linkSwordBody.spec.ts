import { expect, test } from '@playwright/test';
import type { AttackSource } from '../src/game/CombatContext';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

interface SlotWithParams {
  source: AttackSource;
  behavior: {
    params: { range: number; hitRadius?: number; scaleY?: number };
  };
}

interface ProjectileItem {
  alive: boolean;
  source: AttackSource | null;
  range?: number;
  damage?: number;
}

test('重钧破阵剑：剑修飞行物射程-30%、宽度翻倍附带气血伤害；身边有敌人时受击或反震四周环射6道短距重剑', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'sword');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.stats.critChance = 0;
    scene.elapsedMs = 1000;

    scene.debugSetBuild({
      ...scene.build,
      main: 'sword',
      second: 'body',
      techniques: [
        { id: 'taibai_sword_art', level: 1 },
        { id: 'chongjun_pozhen_sword', level: 1 },
      ],
    });
    scene.stats.critChance = 0;

    const grid = () => {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    };

    const techSystem = scene.techniques as unknown as { slots: Map<string, SlotWithParams> };
    const projSystem = scene.projectiles as unknown as { items: ProjectileItem[] };

    // 1. 验证太白剑诀参数受重钧破阵剑修正（射程 420 * 0.7 = 294，宽度翻倍 hitRadius: 20, scaleY: 2，附加气血比例 0.06）
    const slot = techSystem.slots.get('taibai_sword_art')!;
    const params = slot.behavior.params;
    const source = slot.source;

    const modifiedRange = params.range;
    const modifiedHitRadius = params.hitRadius;
    const modifiedScaleY = params.scaleY;
    const hpDamagePct = source.hpDamagePct;

    // 2. 身边 130px 无敌人时受到伤害：不发射环射重剑
    scene.damagePlayer(10, true);
    const countWithoutNear = projSystem.items.filter((p) => p.alive && p.source?.id === 'chongjun_heavy_sword').length;

    // 3. 身边 80px 有敌人时受到伤害：向四周环射 6 道短距重剑
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 80, scene.player.y, 10000);
    const nearEnemy = scene.enemies.active.at(-1)!;
    nearEnemy.hp = 10000;
    nearEnemy.maxHp = 10000;
    grid();

    // 推进 600ms 避开上一轮冷却
    scene.elapsedMs += 700;
    scene.damagePlayer(10, true);
    const ringSwordsFired = projSystem.items.filter((p) => p.alive && p.source?.id === 'chongjun_heavy_sword').length;

    // 推进投射物命中敌人
    const prevEnemyX = nearEnemy.x;
    for (let i = 0; i < 20; i++) {
      grid();
      scene.projectiles.update(0.016, scene.combat);
    }
    const damageTaken = 10000 - nearEnemy.hp;
    const knockedX = nearEnemy.x - prevEnemyX;

    // 4. 0.6 秒门闸内再次受击：不重复环射
    scene.damagePlayer(10, true);
    const secondRingFired = projSystem.items.filter((p) => p.alive && p.source?.id === 'chongjun_heavy_sword').length;

    // 5. 门闸过后触发反震（source: 'counter'）：再次环射 6 道重剑
    scene.elapsedMs += 700;
    scene.combat.hitEnemy(nearEnemy, 5, {
      id: 'test_counter',
      school: 'body',
      source: 'counter',
      color: 0xffb300,
      hpDamagePct: 0,
      poisonStacks: 0,
      poisonSource: 0,
    });
    const counterRingFired = projSystem.items.filter((p) => p.alive && p.source?.id === 'chongjun_heavy_sword').length;

    return {
      modifiedRange,
      modifiedHitRadius,
      modifiedScaleY,
      hpDamagePct,
      countWithoutNear,
      ringSwordsFired,
      damageTaken,
      knockedX,
      secondRingFired,
      counterRingFired,
    };
  });

  expect(result.modifiedRange).toBe(294);
  expect(result.modifiedHitRadius).toBe(20);
  expect(result.modifiedScaleY).toBe(2);
  expect(result.hpDamagePct).toBe(0.06);
  expect(result.countWithoutNear).toBe(0);
  expect(result.ringSwordsFired).toBe(6);
  expect(result.damageTaken).toBeGreaterThan(0);
  expect(result.knockedX).toBeGreaterThanOrEqual(15);
  expect(result.secondRingFired).toBe(0);
  expect(result.counterRingFired).toBe(6);
  expect(errors).toEqual([]);
});

test('剑罡裂天拳：崩山拳挥出射出3道扇形剑芒；命中精英首领叠印记，下一拳对该目标伤害递增', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.stats.critChance = 0;
    scene.elapsedMs = 1000;

    scene.debugSetBuild({
      ...scene.build,
      main: 'body',
      second: 'sword',
      techniques: [
        { id: 'bengshan_fist', level: 1 },
        { id: 'jiangang_lietian_fist', level: 1 },
      ],
    });
    scene.stats.critChance = 0;

    const grid = () => {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    };

    const techSystem = scene.techniques as unknown as { slots: Map<string, SlotWithParams> };
    const projSystem = scene.projectiles as unknown as { items: ProjectileItem[]; release: (p: ProjectileItem) => void };

    // 1. 崩山拳挥出时（cast 事件），边缘射出 3 道扇形剑芒（射程 240，伤害 12）
    const bengshanSource = techSystem.slots.get('bengshan_fist')!.source;
    scene.runEvents.emit('cast', { source: bengshanSource, x: scene.player.x, y: scene.player.y, angle: 0 });

    const raysFired = projSystem.items.filter((p) => p.alive && p.source?.id === 'jiangang_lietian_ray');
    const rayCount = raysFired.length;
    const rayRange = raysFired[0]?.range;
    const rayDamage = raysFired[0]?.damage;

    // 清理生成的投射物以便后续测试
    for (const p of raysFired) projSystem.release(p);

    // 2. 生成精英怪和普通怪测试印记叠加
    scene.enemies.spawn({ ...scene.enemies.defaultDef, rank: 'elite' }, scene.player.x + 80, scene.player.y, 10000);
    const elite = scene.enemies.active.at(-1)!;
    elite.hp = 10000;
    elite.maxHp = 10000;

    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 120, scene.player.y, 10000);
    const normal = scene.enemies.active.at(-1)!;
    normal.hp = 10000;
    normal.maxHp = 10000;
    grid();

    // 未叠加印记时，崩山拳首次命中精英怪的基础伤害
    const firstFistDamage = scene.combat.hitEnemy(elite, 10, bengshanSource);

    // 剑芒命中精英怪 2 次，累积印记
    const raySource = {
      id: 'jiangang_lietian_ray',
      school: 'sword' as const,
      source: 'direct' as const,
      color: 0xffd54f,
      hpDamagePct: 0,
      poisonStacks: 0,
      poisonSource: 0,
    };
    scene.combat.hitEnemy(elite, 12, raySource);
    scene.combat.hitEnemy(elite, 12, raySource);

    // 此时精英怪有 3 层印记（首次拳 1 层 + 剑芒 2 层 = 3 层，+24%）
    const secondFistDamage = scene.combat.hitEnemy(elite, 10, bengshanSource);

    // 普通怪被剑芒命中：不叠印记
    scene.combat.hitEnemy(normal, 12, raySource);
    const normalFistDamage1 = scene.combat.hitEnemy(normal, 10, bengshanSource);
    scene.combat.hitEnemy(normal, 12, raySource);
    const normalFistDamage2 = scene.combat.hitEnemy(normal, 10, bengshanSource);

    // 3. 超过 4 秒未命中，印记到期失效
    scene.elapsedMs += 4500;
    const expiredFistDamage = scene.combat.hitEnemy(elite, 10, bengshanSource);

    return {
      rayCount,
      rayRange,
      rayDamage,
      firstFistDamage,
      secondFistDamage,
      ratio: secondFistDamage / firstFistDamage,
      normalFistDamage1,
      normalFistDamage2,
      expiredFistDamage,
    };
  });

  expect(result.rayCount).toBe(3);
  expect(result.rayRange).toBe(240);
  expect(result.rayDamage).toBe(12);
  expect(result.firstFistDamage).toBeGreaterThan(0);
  // 3 层印记每层 8%：1 + 3 * 0.08 = 1.24 倍
  expect(result.ratio).toBeCloseTo(1.24, 2);
  // 普通怪印记不生效，前后两次伤害一致
  expect(result.normalFistDamage1).toBeCloseTo(result.normalFistDamage2);
  // 4 秒后印记失效，伤害回退到初始无印记伤害
  expect(result.expiredFistDamage).toBeCloseTo(result.firstFistDamage);
  expect(errors).toEqual([]);
});
