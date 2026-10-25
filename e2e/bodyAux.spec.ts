import { expect, test, type Page } from '@playwright/test';
import { ENEMY_DOMAIN_LORD, ENEMY_ELITE } from '../src/data/enemies';
import { STATUS_PARAMS } from '../src/data/statuses';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();
declare global {
  interface Window {
    __bodySetup__?: (ids: string[], level?: number) => {
      scene: GameScene; spawn: (dx: number, dy?: number) => import('../src/game/EnemyManager').Enemy;
    };
  }
}

async function install(page: Page): Promise<void> {
  await openGame(page, 'body');
  await page.evaluate(() => {
    window.__bodySetup__ = (ids, level = 1) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      scene.scene.pause(); scene.debugKillAll();
      scene.elapsedMs = 10000;
      scene.pills.left = 0;
      scene.debugSetBuild({ ...scene.build, techniques: ids.map((id) => ({ id, level })) });
      scene.stats.critChance = 0;
      scene.stats.levelDamageMul = 1;
      scene.hp = scene.stats.maxHp;
      scene.projectiles.update(10, scene.combat);
      scene.techniques.advance(Infinity);
      const spawn = (dx: number, dy = 0) => {
        scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + dx, scene.player.y + dy, 1000);
        const enemy = scene.enemies.active.at(-1)!; enemy.hp = 10000;
        scene.enemies.grid.clear();
        for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
        return enemy;
      };
      return { scene, spawn };
    };
  });
}

test('金钟罩：常驻减伤、七秒刷新、护盾先承伤，破盾反震一次且不暴击或附毒', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__bodySetup__!(['jinzhong_shield']);
    const enemy = spawn(80), outside = spawn(150);
    scene.bodyAux.update(16);
    const first = scene.shield;
    const hp = scene.hp;
    scene.stats.critChance = 1;
    scene.stats.bodyHpDamagePct = 1;
    scene.stats.subPoison = { stacks: 5, perTargetIntervalMs: 0 };
    scene.damagePlayer(10);
    const partial = { shield: scene.shield, lost: hp - scene.hp, enemyLost: 10000 - enemy.hp };
    scene.damagePlayer(5);
    const broke = { shield: scene.shield, lost: hp - scene.hp, enemyLost: 10000 - enemy.hp, poison: enemy.poison.stacks };
    scene.damagePlayer(1);
    const repeat = 10000 - enemy.hp;
    scene.bodyAux.update(6999);
    const within = scene.shield;
    scene.bodyAux.update(1);
    const refreshed = scene.shield;
    scene.damagePlayer(16);
    return { first, partial, broke, repeat, within, refreshed, second: 10000 - enemy.hp,
      outside: 10000 - outside.hp, reduction: scene.stats.damageReduction, hpLost: hp - scene.hp };
  });
  expect(result.first).toBe(15);
  expect(result.partial).toEqual({ shield: 5, lost: 0, enemyLost: 0 });
  expect(result.broke).toMatchObject({ shield: 0, lost: 0, poison: 0 });
  expect(result.broke.enemyLost).toBeCloseTo(20 * 1.1);
  expect(result.repeat).toBeCloseTo(20 * 1.1);
  expect(result.within).toBe(0);
  expect(result.refreshed).toBe(15);
  expect(result.second).toBeCloseTo(2 * 20 * 1.1);
  expect(result.outside).toBe(0);
  expect(result.reduction).toBeCloseTo(1 - 0.97 * 0.92);
  expect(result.hpLost).toBe(2);
  expect(errors).toEqual([]);
});

test('金钟罩：与剑罡共用护盾上限，剑罡独立挡接触不触发金钟破盾，反震最多30目标', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__bodySetup__!(['jinzhong_shield', 'jiangang_guard'], 5);
    const enemy = spawn(80);
    // 模拟已满足剑修击杀条件；不改宿主护盾入口。
    for (let i = 0; i < 18; i++) scene.swordAux.onEnemyDied(scene.elapsedMs);
    const guard = { layers: scene.swordAux.layers, reserved: scene.swordAux.reserved };
    scene.bodyAux.update(16);
    const shared = scene.shield;
    scene.damagePlayer(8, true);
    const guardOnly = 10000 - enemy.hp;
    const ordinary = scene.shield - scene.swordAux.reserved;
    scene.damagePlayer(ordinary);
    const ordinaryBreak = 10000 - enemy.hp;
    scene.bodyAux.update(5000);
    const refreshed = scene.shield;
    for (let i = 0; i < 34; i++) spawn(80);
    const targets = [...scene.enemies.active];
    const hp = targets.map((e) => e.hp);
    scene.damagePlayer(scene.shield - scene.swordAux.reserved);
    const count = targets.filter((e, i) => e.hp < hp[i]).length;
    return { guard, shared, max: scene.stats.maxHp, guardOnly, ordinaryBreak, refreshed, count };
  });
  expect(result.guard.layers).toBe(3);
  expect(result.shared).toBeCloseTo(result.max * 0.25);
  expect(result.guardOnly).toBe(0);
  expect(result.ordinaryBreak).toBeCloseTo(75 * 1.1);
  expect(result.refreshed).toBeCloseTo(result.max * 0.25);
  expect(result.count).toBe(30);
  expect(errors).toEqual([]);
});

test('不灭战躯：气血与回复进属性，严格低于40%时仅自身回复翻倍，遵守每秒4%上限', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene } = window.__bodySetup__!(['bumie_body'], 5);
    // 只测不灭战躯，隔离精铁拳套厚皮的额外气血。
    scene.debugSetBuild({ ...scene.build, treasures: { main: { id: 'chitong_seal', spirits: [] } } });
    const maxHp = scene.stats.maxHp;
    const normal = scene.stats.regenPerSec;
    scene.hp = maxHp * 0.4;
    const atBoundary = scene.bodyAux.regenPerSec();
    scene.hp -= 0.001;
    const below = scene.bodyAux.regenPerSec();
    scene.stats.regenPerSec = 100;
    scene.hp = 1;
    for (let i = 0; i < 20; i++) scene.update(0, 50);
    const recovered = scene.hp - 1;
    scene.healPlayer(100);
    const sameWindow = scene.hp - 1;
    const beforePause = scene.hp;
    scene.setChoosing(true);
    scene.update(0, 50);
    return { maxHp, normal, atBoundary, below, recovered, sameWindow, paused: scene.hp - beforePause };
  });
  expect(result.maxHp).toBe(280);
  expect(result.normal).toBe(5);
  expect(result.atBoundary).toBe(5);
  expect(result.below).toBe(9);
  expect(result.recovered).toBeCloseTo(result.maxHp * 0.04);
  expect(result.sameWindow).toBeCloseTo(result.recovered);
  expect(result.paused).toBe(0);
  expect(errors).toEqual([]);
});

test('镇狱威压：零伤害纯减益，首领减速减半，同类取最大值，离开后到期', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(({ lord, elite, status }) => {
    const { scene, spawn } = window.__bodySetup__!(['zhenyu_awe'], 5);
    const normal = spawn(100), far = spawn(250);
    scene.enemies.spawn(lord, scene.player.x + 100, scene.player.y, 1);
    const boss = scene.enemies.active.at(-1)!;
    scene.enemies.spawn(elite, scene.player.x - 100, scene.player.y, 1);
    const eliteEnemy = scene.enemies.active.at(-1)!;
    scene.enemies.grid.clear();
    for (const e of scene.enemies.active) { e.hp = 10000; scene.enemies.grid.insert(e); }
    scene.stats.bodyHpDamagePct = 1; scene.stats.critChance = 1;
    scene.stats.subPoison = { stacks: 4, perTargetIntervalMs: 0 };
    scene.combat.addDamageModifier((_enemy, _source, damage) => damage + 100);
    let hits = 0;
    scene.runEvents.on('hit', () => hits++);
    scene.techniques.update(1, scene.combat);
    const debuffs = [normal, eliteEnemy, boss].map((e) => ({ slow: e.debuffs.slowPct, cut: e.debuffs.contactCutPct, vuln: e.debuffs.vulnPct }));
    normal.debuffs.slowPct = 0.6; normal.debuffs.slowMs = 1000;
    scene.techniques.update(250, scene.combat);
    const stronger = normal.debuffs.slowPct;
    const hp = scene.enemies.active.map((e) => e.hp);
    const poison = scene.enemies.active.map((e) => e.poison.stacks);
    scene.enemies.update(301, scene.player, status, { mul: 1, dpsPerStack: 2 }, () => {});
    return { debuffs, stronger, hp, poison, hits, farSlow: far.debuffs.slowPct, expired: boss.debuffs.slowMs };
  }, { lord: ENEMY_DOMAIN_LORD, elite: ENEMY_ELITE, status: STATUS_PARAMS });
  expect(result.debuffs).toEqual([
    { slow: 0.28, cut: 0.2, vuln: 0.25 }, { slow: 0.28, cut: 0.2, vuln: 0.25 }, { slow: 0.14, cut: 0.2, vuln: 0.25 },
  ]);
  expect(result.stronger).toBe(0.6);
  expect(result.hp.every((hp) => hp === 10000)).toBe(true);
  expect(result.poison.every((stacks) => stacks === 0)).toBe(true);
  expect(result.hits).toBe(0);
  expect(result.farSlow).toBe(0);
  expect(result.expired).toBe(0);
  expect(errors).toEqual([]);
});

test('镇狱威压：每跳最多30目标，普通接触减伤与其他来源取最大值', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__bodySetup__!(['zhenyu_awe'], 5);
    // 只测威压的接触减伤，隔离精铁拳套厚皮的固定减伤。
    scene.debugSetBuild({ ...scene.build, treasures: { main: { id: 'chitong_seal', spirits: [] } } });
    for (let i = 0; i < 35; i++) spawn(20);
    scene.techniques.update(1, scene.combat);
    const count = scene.enemies.active.filter((e) => e.debuffs.vulnPct > 0).length;
    for (const e of scene.enemies.active) { e.debuffs.contactCutPct = 0.5; e.debuffs.contactCutMs = 1000; }
    const hp = scene.hp;
    scene.updateContact(0.016);
    return { count, lost: hp - scene.hp, reduction: scene.stats.damageReduction };
  });
  expect(result.count).toBe(30);
  expect(result.lost).toBeCloseTo(8 * 0.5 * (1 - result.reduction));
  expect(errors).toEqual([]);
});

test('裂地罡风：宽70连续扫掠，沿途一次、尽头炸裂一次，长帧精确停在260像素', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__bodySetup__!(['liedi_gale']);
    spawn(100); // 最近目标固定在正前方，宽度边界测试不改变发射方向。
    const center = spawn(260), edge = spawn(140, 35), beyond = spawn(140, 35.01), blastOnly = spawn(260, 70);
    for (const e of [center, edge, beyond, blastOnly]) e.radius = 0;
    scene.techniques.update(1, scene.combat);
    const p = scene.projectiles['items'].find((p) => p.alive)!;
    const visualWidth = p.sprite.displayHeight;
    scene.projectiles.update(1, scene.combat);
    const along = [edge, beyond].map((e) => 10000 - e.hp);
    scene.projectiles.update(0.1, scene.combat);
    const repeat = 10000 - edge.hp;
    scene.projectiles.update(10, scene.combat);
    return { visualWidth, along, repeat, center: 10000 - center.hp, blastOnly: 10000 - blastOnly.hp,
      distance: p.x - scene.player.x, alive: p.alive, bursts: scene.projectiles['bursts']['bursts'].length };
  });
  expect(result.visualWidth).toBe(70);
  expect(result.along[0]).toBeCloseTo(11 * 1.1);
  expect(result.along[1]).toBe(0);
  expect(result.repeat).toBeCloseTo(11 * 1.1);
  expect(result.center).toBeCloseTo((11 + 15) * 1.1);
  expect(result.blastOnly).toBeCloseTo(15 * 1.1);
  expect(result.distance).toBeCloseTo(260);
  expect(result.alive).toBe(false);
  expect(result.bursts).toBe(1);
  expect(errors).toEqual([]);
});

test('裂地罡风：分光与反复就绪仍最多三道，归宗回程不重复命中或炸裂，表现有界', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__bodySetup__!(['liedi_gale']);
    const enemy = spawn(260); enemy.radius = 0;
    // 使用实际器灵 id，通过正式内容表查找分光和归宗，避免依赖翻译名。
    const split = Object.values(scene['catalog'].spirits).find((s) => s.rule.kind === 'split')!;
    const returning = Object.values(scene['catalog'].spirits).find((s) => s.rule.kind === 'returning')!;
    scene.debugSetBuild({ ...scene.build, treasures: { main: { id: 'xuanwu_armor', spirits: [split.id, returning.id] } } });
    scene.stats.critChance = 0;
    scene.techniques.advance(Infinity); scene.techniques.update(1, scene.combat);
    const initial = scene.projectiles.countSource('liedi_gale');
    for (let i = 0; i < 6; i++) { scene.techniques.advance(Infinity); scene.techniques.update(1, scene.combat); }
    const capped = scene.projectiles.countSource('liedi_gale');
    scene.projectiles.update(10, scene.combat);
    const first = 10000 - enemy.hp;
    scene.projectiles.update(10, scene.combat);
    const returned = 10000 - enemy.hp;
    for (let i = 0; i < 10; i++) scene.projectiles['bursts'].add(i, 0, 75, 0xffb300);
    return { initial, capped, first, returned, visuals: scene.projectiles['bursts']['bursts'].length,
      alive: scene.projectiles.countSource('liedi_gale') };
  });
  expect(result.initial).toBe(3);
  expect(result.capped).toBe(3);
  // 分光三道：沿途与炸裂伤害均乘75%，仙品法宝增幅35%。
  expect(result.first).toBeCloseTo(3 * (11 + 15) * 0.75 * 1.35);
  expect(result.returned).toBeCloseTo(result.first);
  expect(result.visuals).toBe(3);
  expect(result.alive).toBe(0);
  expect(errors).toEqual([]);
});
