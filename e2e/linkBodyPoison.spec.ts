import { expect, test } from '@playwright/test';
import type { AttackSource } from '../src/game/CombatContext';
import type { GameScene } from '../src/scenes/GameScene';
import type { BuildCatalog } from '../src/systems/build';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

interface TechSystemWithSlots {
  slots: Map<string, { source: AttackSource }>;
}

interface SceneWithPrivate {
  catalog: BuildCatalog;
  buffs: Map<string, { id: string; damageReductionPct?: number }>;
}

test('腐骨化血掌：体修范围与反震功法命中叠毒；击退敌人留下毒液带；站在毒液带或周围有染毒敌人每秒回血', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'body');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.elapsedMs = 1000;

    scene.debugSetBuild({
      ...scene.build,
      main: 'body',
      second: 'poison',
      techniques: [
        { id: 'bengshan_fist', level: 1 },
        { id: 'fugu_huaxue_palm', level: 1 },
      ],
    });
    scene.stats.critChance = 0;
    scene.stats.subPoison = null;

    const grid = () => {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    };

    const techSystem = scene.techniques as unknown as TechSystemWithSlots;
    const fistSource = techSystem.slots.get('bengshan_fist')!.source;

    // 1. 体修范围功法命中叠毒 2 层
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 80, scene.player.y, 10000);
    const e1 = scene.enemies.active.at(-1)!;
    e1.hp = 10000;
    e1.maxHp = 10000;
    grid();

    scene.combat.hitEnemy(e1, 10, fistSource);
    const stacksAfterFist = e1.poison.stacks;

    // 反震命中也叠毒 2 层（累计 4 层）
    const counterSource: AttackSource = {
      id: 'jingji_armor',
      school: 'body',
      source: 'counter',
      fromTrigger: true,
      color: 0xffb300,
      hpDamagePct: 0,
      poisonStacks: 0,
      poisonSource: 0,
    };
    scene.combat.hitEnemy(e1, 10, counterSource);
    const stacksAfterCounter = e1.poison.stacks;

    // 2. 拳罡击退敌人后在滑行路径上留下 2.5 秒毒液带
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 10000);
    const e2 = scene.enemies.active.at(-1)!;
    e2.hp = 10000;
    e2.maxHp = 10000;
    grid();

    // 击退 e2 产生毒液带
    scene.combat.knockback(e2, fistSource, 1, 0, 30);

    // 在毒液带位置生成测试怪 e3
    scene.enemies.spawn(scene.enemies.defaultDef, e2.x, e2.y, 10000);
    const e3 = scene.enemies.active.at(-1)!;
    e3.hp = 1000;
    e3.maxHp = 1000;
    grid();

    // 推进 500ms，毒液带造成 8 点毒伤
    const e3HpBefore = e3.hp;
    scene.elapsedMs += 500;
    scene.effects.update(500);
    const e3Damaged = e3HpBefore > e3.hp;
    const e3DamageTaken = e3HpBefore - e3.hp;

    // 3. 气血回复：站在毒液带上每秒回复 1.0 点
    scene.player.x = e2.x;
    scene.player.y = e2.y;
    scene.hp = 50;
    const hpBeforeHeal = scene.hp;

    scene.elapsedMs += 1000;
    scene.effects.update(1000);
    const hpAfterHeal = scene.hp;

    // 清空靶子与毒液带，远离现场
    scene.debugKillAll();
    scene.player.x = 2000;
    scene.player.y = 2000;
    scene.hp = 50;
    scene.elapsedMs += 1000;
    scene.effects.update(1000);
    const hpNoTargetGain = scene.hp - 50;

    return {
      stacksAfterFist,
      stacksAfterCounter,
      e3Damaged,
      e3DamageTaken,
      hpGain: hpAfterHeal - hpBeforeHeal,
      hpNoTargetGain,
    };
  });

  expect(result.stacksAfterFist).toBe(2);
  expect(result.stacksAfterCounter).toBe(4);
  expect(result.e3Damaged).toBe(true);
  expect(result.e3DamageTaken).toBeCloseTo(8, 0);
  expect(result.hpGain).toBeCloseTo(1.0, 1);
  expect(result.hpNoTargetGain).toBe(0);
  expect(errors).toEqual([]);
});

test('瘟神不坏体：站在任意毒修持续区域内减伤提高；受击引燃周围毒雾造成基础加8%气血上限毒爆并叠4层', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 'poison');
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugKillAll();
    scene.elapsedMs = 1000;

    scene.debugSetBuild({
      ...scene.build,
      main: 'poison',
      second: 'body',
      techniques: [
        { id: 'wanzhang_poison_art', level: 1 },
        { id: 'wenshen_buhuai_body', level: 1 },
      ],
    });
    scene.stats.critChance = 0;
    scene.stats.subPoison = null;

    const grid = () => {
      scene.enemies.grid.clear();
      for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    };

    const scenePriv = scene as unknown as SceneWithPrivate;

    // 1. 验证站在毒修持续区域内获得 12% 减伤 buff
    scene.techniques.sync(scene.build, scenePriv.catalog, false);
    scene.techniques.update(1, scene.combat);
    scene.player.x += 50;
    scene.techniques.update(1, scene.combat);

    scene.effects.update(100);
    const hasBuffInZone = (scenePriv.buffs?.get('wenshen_buhuai_body')?.damageReductionPct ?? 0) > 0;

    // 移出毒区后减伤 buff 移除
    scene.player.x += 2000;
    scene.effects.update(100);
    const hasBuffOutOfZone = scenePriv.buffs?.has('wenshen_buhuai_body') ?? false;

    // 2. 验证受击引燃周围 140 像素内的毒雾造成毒爆
    scene.player.x = 0;
    scene.player.y = 0;
    // 屏蔽体修副修的反震伤害（10点，100px），精准验证毒爆自身伤害
    (scene.stats.counters as unknown as unknown[]).length = 0;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 80, scene.player.y, 10000);
    const e1 = scene.enemies.active.at(-1)!;
    e1.hp = 1000;
    e1.maxHp = 1000;
    grid();

    const expectedDamage = (12 + Math.floor(scene.stats.maxHp * 0.08)) * (1 + scene.stats.schoolAmp.poison) * (1 + scene.stats.poisonDpsPct);
    const e1HpBefore = e1.hp;

    // 主角受到伤害触发引燃毒雾
    scene.damagePlayer(10);
    const e1HpAfter = e1.hp;
    const burstDamageTaken = e1HpBefore - e1HpAfter;
    const poisonStacks = e1.poison.stacks;

    // 500ms 冷却内再次受伤，不触发第二发毒爆
    scene.elapsedMs += 200;
    scene.damagePlayer(10);
    const e1HpCooldown = e1.hp;
    const noSecondBurst = e1HpAfter === e1HpCooldown;

    // 超过 500ms 后再次受击，触发第二发毒爆
    scene.elapsedMs += 400;
    scene.damagePlayer(10);
    const e1HpSecondBurst = e1.hp;
    const secondBurstFired = e1HpCooldown > e1HpSecondBurst;

    return {
      hasBuffInZone,
      hasBuffOutOfZone,
      expectedDamage,
      burstDamageTaken,
      poisonStacks,
      noSecondBurst,
      secondBurstFired,
    };
  });

  expect(result.hasBuffInZone).toBe(true);
  expect(result.hasBuffOutOfZone).toBe(false);
  expect(result.burstDamageTaken).toBeCloseTo(result.expectedDamage, 0);
  expect(result.poisonStacks).toBe(4);
  expect(result.noSecondBurst).toBe(true);
  expect(result.secondBurstFired).toBe(true);
  expect(errors).toEqual([]);
});
