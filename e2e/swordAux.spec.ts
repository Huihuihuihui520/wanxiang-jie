import { expect, test, type Page } from '@playwright/test';
import type { AttackSource } from '../src/game/CombatContext';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();

declare global {
  interface Window {
    __swordSetup__?: (ids: string[], level?: number) => {
      scene: GameScene; step: (ms?: number) => void; spawn: (dx: number, dy?: number) => import('../src/game/EnemyManager').Enemy;
      source: AttackSource;
    };
  }
}

async function install(page: Page): Promise<void> {
  await openGame(page);
  await page.evaluate(() => {
    window.__swordSetup__ = (ids, level = 1) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      scene.scene.pause();
      scene.debugKillAll();
      scene.elapsedMs = 10000;
      scene.debugSetBuild({ ...scene.build, techniques: ids.map((id) => ({ id, level })) });
      scene.stats.critChance = 0;
      scene.techniques.advance(Infinity);
      // 清除打开游戏时核心功法已经射出的投射物。
      scene.projectiles.update(10, scene.combat);
      const spawn = (dx: number, dy = 0) => {
        scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + dx, scene.player.y + dy, 1000);
        const enemy = scene.enemies.active.at(-1)!;
        enemy.hp = 10000;
        scene.enemies.grid.clear();
        for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
        return enemy;
      };
      const step = (ms = 16) => {
        scene.elapsedMs += ms;
        scene.techniques.update(ms, scene.combat);
        scene.projectiles.update(ms / 1000, scene.combat);
      };
      const source: AttackSource = { id: 'taibai_sword_art', school: 'sword', source: 'direct', color: 0xffffff,
        hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 };
      return { scene, step, spawn, source };
    };
  });
}

test('裂空剑气：实际位移反向 60° 扇射，静止索敌，单轮同一目标最多两道', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step, spawn } = window.__swordSetup__!(['liekong_sword_qi'], 5);
    spawn(150);
    scene.combat.movement.x = 1;
    step();
    const moving = scene.projectiles['items'].filter((p) => p.alive).map((p) => Math.atan2(p.vy, p.vx));
    scene.projectiles.update(10, scene.combat);
    scene.combat.movement.x = 0;
    scene.techniques.advance(Infinity);
    // 近处的大目标同时覆盖整轮七道；下一轮共享预算重新开始。
    const enemy = spawn(35);
    enemy.radius = 40;
    step();
    const first = 10000 - enemy.hp;
    scene.projectiles.update(10, scene.combat);
    scene.techniques.advance(Infinity);
    step();
    return { moving, first, second: 10000 - enemy.hp };
  });
  expect(result.moving).toHaveLength(7);
  for (const angle of result.moving) expect(Math.cos(angle)).toBeLessThan(0);
  expect(Math.min(...result.moving.map((a) => Math.abs(a)))).toBeCloseTo(Math.PI * 5 / 6);
  expect(result.first).toBeCloseTo(2 * 33 * 1.1 * 1.1);
  expect(result.second).toBeCloseTo(4 * 33 * 1.1 * 1.1);
  expect(errors).toEqual([]);
});

test('明镜剑心：所有流派直接暴击均可触发，只推进剑修冷却，每 500 毫秒一次', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, step, spawn, source } = window.__swordSetup__!(['taibai_sword_art', 'handi_stomp', 'mingjing_sword_heart']);
    const enemy = spawn(100);
    step();
    const sword = scene.techniques['slots'].get('taibai_sword_art')!.behavior as unknown as { timerMs: number };
    const body = scene.techniques['slots'].get('handi_stomp')!.behavior as unknown as { timerMs: number };
    const before = [sword.timerMs, body.timerMs];
    scene.stats.critChance = 1;
    scene.combat.hitEnemy(enemy, 1, { ...source, school: 'body' });
    const first = [sword.timerMs, body.timerMs];
    scene.elapsedMs += 499;
    scene.combat.hitEnemy(enemy, 1, source);
    const blocked = sword.timerMs;
    scene.elapsedMs += 1;
    scene.combat.hitEnemy(enemy, 1, source);
    const after = sword.timerMs;
    // fromTrigger 即使错误地携带 direct 来源，也不能暴击、减冷却或吃主修直接增幅。
    scene.elapsedMs += 500;
    const hp = enemy.hp;
    scene.combat.hitEnemy(enemy, 10, { ...source, fromTrigger: true });
    const triggered = { timer: sword.timerMs, lost: hp - enemy.hp };
    // 反复暴击只推进到零，不把冷却变为负数或累积预支。
    for (let i = 0; i < 20; i++) { scene.elapsedMs += 500; scene.combat.hitEnemy(enemy, 1, source); }
    return { before, first, blocked, after, triggered, floor: sword.timerMs };
  });
  expect(result.first).toEqual([result.before[0] - 150, result.before[1]]);
  expect(result.blocked).toBe(result.first[0]);
  expect(result.after).toBe(result.before[0] - 300);
  expect(result.triggered.timer).toBe(result.after);
  expect(result.triggered.lost).toBeCloseTo(11);
  expect(result.floor).toBe(0);
  expect(errors).toEqual([]);
});

test('断水流光：实际路程 240 像素、400 毫秒间隔、最多 12 道，不触发副修毒或暴击事件', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__swordSetup__!(['duanshui_flow', 'mingjing_sword_heart'], 5);
    const enemy = spawn(100);
    const count = () => scene.projectiles.countSource('duanshui_flow');
    scene.combat.movement.x = 239;
    scene.swordAux.update();
    const before = count();
    scene.combat.movement.x = 1;
    scene.swordAux.update();
    const first = count();
    scene.combat.movement.x = 240;
    scene.elapsedMs += 399;
    scene.swordAux.update();
    const within = count();
    scene.combat.movement.x = 0;
    scene.elapsedMs += 1;
    scene.swordAux.update();
    const atBoundary = count();
    scene.combat.movement.x = 240;
    for (let i = 0; i < 10; i++) { scene.elapsedMs += 400; scene.swordAux.update(); }
    const cap = count();
    scene.stats.critChance = 1;
    scene.stats.subPoison = { stacks: 5, perTargetIntervalMs: 0 };
    for (let i = 0; i < 10; i++) scene.projectiles.update(0.016, scene.combat);
    const lost = 10000 - enemy.hp;
    const stacks = enemy.poison.stacks;
    const afterHit = count();
    scene.elapsedMs += 400;
    scene.swordAux.update();
    return { before, first, within, atBoundary, cap, lost, stacks, afterHit, refill: count() };
  });
  expect(result).toMatchObject({ before: 0, first: 4, within: 4, atBoundary: 8, cap: 12, stacks: 0, afterHit: 0, refill: 4 });
  expect(result.lost).toBeCloseTo(12 * 32 * 1.1);
  expect(errors).toEqual([]);
});

test('剑罡护体：六次剑修直接击杀一层，触发和其他流派击杀不计数；层数与护盾共用上限', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, source } = window.__swordSetup__!(['jiangang_guard'], 5);
    const kill = (s: AttackSource = source) => { const e = spawn(100); scene.combat.hitEnemy(e, 100000, s); };
    for (let i = 0; i < 5; i++) kill();
    const before = scene.swordAux.layers;
    kill({ ...source, fromTrigger: true }); kill({ ...source, school: 'body' });
    const ignored = scene.swordAux.layers;
    kill();
    const first = { layers: scene.swordAux.layers, shield: scene.shield };
    for (let i = 0; i < 60; i++) kill();
    const capped = { layers: scene.swordAux.layers, shield: scene.shield };
    scene.gainShield(1000);
    return { before, ignored, first, capped, total: scene.shield, maxHp: scene.stats.maxHp };
  });
  expect(result.before).toBe(0);
  expect(result.ignored).toBe(0);
  expect(result.first).toEqual({ layers: 1, shield: 8 });
  expect(result.capped).toEqual({ layers: 3, shield: 24 });
  expect(result.total).toBe(result.maxHp * 0.25);
  expect(errors).toEqual([]);
});

test('剑罡护体：真实接触挡一击并迸出三剑，非接触保留剑罡，动态折算不能越过 25%', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn, source } = window.__swordSetup__!(['jiangang_guard'], 5);
    for (let i = 0; i < 18; i++) { const e = spawn(100); scene.combat.hitEnemy(e, 100000, source); }
    scene.gainShield(1);
    const hp = scene.hp;
    scene.damagePlayer(2);
    const nonContact = { layers: scene.swordAux.layers, shield: scene.shield, lost: hp - scene.hp };
    const enemy = spawn(20);
    scene.updateContact(0.016);
    const blocked = { layers: scene.swordAux.layers, shield: scene.shield, hp: scene.hp, swords: scene.projectiles.countSource('jiangang_guard') };
    // 把目标移出三剑同时覆盖的贴身判定，只让前方一道命中。
    enemy.x = scene.player.x + 70;
    scene.enemies.grid.clear(); scene.enemies.grid.insert(enemy);
    scene.stats.critChance = 1;
    const levelMul = scene.stats.levelDamageMul;
    for (let i = 0; i < 4; i++) scene.projectiles.update(0.016, scene.combat);
    const lost = 10000 - enemy.hp;
    // 通过唯一受伤入口检验碎裂间隔，不依赖接触无敌时间。
    scene.elapsedMs += 299;
    scene.damagePlayer(8, true);
    const burstWithin = scene.projectiles.countSource('jiangang_guard');
    scene.elapsedMs += 1;
    scene.damagePlayer(8, true);
    const burstAfter = scene.projectiles.countSource('jiangang_guard');
    for (let i = 0; i < 18; i++) { const e = spawn(200); scene.combat.hitEnemy(e, 100000, source); }
    scene.damagePlayer(12, true);
    const resized = { layers: scene.swordAux.layers, shield: scene.shield };
    const beforeHeavy = scene.hp;
    scene.damagePlayer(26, true);
    return { nonContact, blocked, lost, burstWithin, burstAfter, resized, levelMul,
      heavy: { lost: beforeHeavy - scene.hp, layers: scene.swordAux.layers, shield: scene.shield } };
  });
  expect(result.nonContact).toEqual({ layers: 3, shield: 24, lost: 1 });
  expect(result.blocked).toEqual({ layers: 2, shield: 16, hp: 99, swords: 3 });
  // 击杀升级后带境界伤害（每级 +2%）
  expect(result.lost).toBeCloseTo(32 * 1.1 * result.levelMul);
  expect(result.burstWithin).toBe(2);
  expect(result.burstAfter).toBe(5);
  expect(result.resized).toEqual({ layers: 1, shield: 12 });
  expect(result.heavy).toEqual({ lost: 26, layers: 0, shield: 0 });
  expect(errors).toEqual([]);
});

test('实际场景接线：静止和撞边界不累计移动距离，移动反向射击且每 240 像素触发剑丝', async ({ page }) => {
  const errors = collectErrors(page);
  await install(page);
  const result = await page.evaluate(() => {
    const { scene, spawn } = window.__swordSetup__!(['duanshui_flow', 'liekong_sword_qi']);
    // 停掉自动刷怪：随机刷出的敌人会提前接住投射物，使计数不稳定
    scene.updateSpawning = () => {};
    scene.player.x = 22;
    spawn(150);
    scene['controls']['keys'].left.isDown = true;
    for (let i = 0; i < 30; i++) scene.update(0, 50);
    const atWall = scene.projectiles.countSource('duanshui_flow');
    scene['controls']['keys'].left.isDown = false;
    scene['controls']['keys'].right.isDown = true;
    scene.techniques.advance(Infinity);
    scene.update(0, 50);
    const vx = scene.projectiles['items'].filter((p) => p.alive && p.source?.id === 'liekong_sword_qi').map((p) => p.vx);
    for (let i = 0; i < 18; i++) scene.update(0, 50);
    return { atWall, vx, moved: scene.player.x - 22, swords: scene.projectiles.countSource('duanshui_flow') };
  });
  expect(result.atWall).toBe(0);
  expect(result.vx).toHaveLength(3);
  expect(result.vx.every((vx) => vx < 0)).toBe(true);
  expect(result.moved).toBeGreaterThanOrEqual(240);
  expect(result.swords).toBe(2);
  expect(errors).toEqual([]);
});
