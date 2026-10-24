import { expect, test, type Page } from '@playwright/test';
import { ARTIFACTS } from '../src/data/artifacts';
import type { GameScene } from '../src/scenes/GameScene';

async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene'));
  return errors;
}

test('七次剑系命中引爆七层剑痕，层数伤害准确且非剑命中不叠层', async ({ page }) => {
  const errors = await openGame(page);
  const results = await page.evaluate(sword => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    return [1, 5].map(level => {
      scene.debugSetLoadout({ artifacts: [], techniques: [{ id: 'qingxiao_sword_art', level }], artifactSlots: 2, techniqueSlots: 2 });
      scene.stats.critChance = 0; scene.stats.damageMul = 1;
      const spawn = (offset: number) => {
        scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 300 + offset, scene.player.y, 1000);
        return scene.enemies.active.at(-1)!;
      };
      const target = spawn(0), near = spawn(75), far = spawn(150);
      scene.enemies.grid.clear(); for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
      scene.combat.hitEnemy(target, 1, { ...sword, tags: ['blunt'] });
      const nonSword = target.status.swordMarkStacks;
      const targetHp = target.hp, nearHp = near.hp, farHp = far.hp;
      const stacks: number[] = [];
      for (let i = 0; i < 7; i++) { scene.combat.hitEnemy(target, 1, sword); stacks.push(target.status.swordMarkStacks); }
      const result = { level, nonSword, stacks, duration: target.status.swordMarkMs,
        target: targetHp - target.hp, near: nearHp - near.hp, far: farHp - far.hp };
      for (const e of [...scene.enemies.active]) scene.enemies.damage(e, Infinity);
      return result;
    });
  }, ARTIFACTS.qinggang_sword);
  for (const result of results) {
    expect(result.nonSword).toBe(0); expect(result.stacks).toEqual([1, 2, 3, 4, 5, 6, 0]);
    const blast = 7 * (20 + 10 * result.level);
    expect(result.target).toBeCloseTo(7 + blast); expect(result.near).toBeCloseTo(blast);
    expect(result.far).toBe(0); expect(result.duration).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('第七次剑命中致死仍对周围引爆，触发伤害不叠加剑痕', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(sword => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [], techniques: [{ id: 'qingxiao_sword_art', level: 1 }], artifactSlots: 2, techniqueSlots: 2 });
    scene.stats.critChance = 0;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 300, scene.player.y, 1000);
    const target = scene.enemies.active.at(-1)!;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 350, scene.player.y, 1000);
    const near = scene.enemies.active.at(-1)!;
    scene.enemies.grid.clear(); for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    for (let i = 0; i < 6; i++) scene.combat.hitEnemy(target, 1, sword);
    const before = near.hp; target.hp = 1; scene.combat.hitEnemy(target, 1, sword);
    return { alive: scene.enemies.isAlive(target), damage: before - near.hp, marks: near.status.swordMarkStacks };
  }, ARTIFACTS.qinggang_sword);
  expect(result).toEqual({ alive: false, damage: 210, marks: 0 }); expect(errors).toEqual([]);
});

test('御剑术在同样一秒中移动出手更多，静止不加速', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [{ id: 'qinggang_sword', level: 5 }], techniques: [{ id: 'yujian_art', level: 5 }], artifactSlots: 2, techniqueSlots: 2 });
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 450, scene.player.y, 10000);
    const fire = scene.projectiles.fire.bind(scene.projectiles); let shots = 0;
    scene.projectiles.fire = (...args: Parameters<typeof fire>) => { shots++; return fire(...args); };
    const sample = (moving: boolean) => {
      (scene as unknown as { controls: { vector: { x: number; y: number } } }).controls = { vector: { x: moving ? 1 : 0, y: 0 } };
      scene.artifacts.advance(Infinity); const before = shots;
      for (let i = 0; i < 20; i++) scene.update(0, 50);
      return shots - before;
    };
    return { stationary: sample(false), moving: sample(true), bonus: scene.stats.movingCooldownPct };
  });
  expect(result.bonus).toBeCloseTo(0.4); expect(result.stationary).toBe(10);
  expect(result.moving).toBeGreaterThan(result.stationary); expect(errors).toEqual([]);
});

test('分光化影精确在二百像素分裂，伤害偏角正确且分裂体不再分裂', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(source => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [], techniques: [{ id: 'fenguang_art', level: 3 }], artifactSlots: 2, techniqueSlots: 2 });
    const pool = scene.projectiles as unknown as { items: { alive: boolean; x: number; y: number; vx: number; vy: number; damage: number; canSplit: boolean }[] };
    const alive = () => pool.items.filter(p => p.alive);
    const { x, y } = scene.player;
    scene.projectiles.fire(source, x, y, { angle: 0, speed: 1000, range: 800, damage: 100, pierce: 2 });
    scene.projectiles.update(0.199, scene.combat); const before = alive().length;
    scene.projectiles.update(0.001, scene.combat);
    const children = alive().map(p => ({ x: p.x - x, y: p.y - y, damage: p.damage, angle: Math.atan2(p.vy, p.vx), canSplit: p.canSplit }));
    scene.projectiles.update(0.25, scene.combat);
    return { before, children, after: alive().length };
  }, ARTIFACTS.qinggang_sword);
  expect(result.before).toBe(1); expect(result.children).toHaveLength(2);
  result.children.forEach((child, i) => {
    expect(child.x).toBeCloseTo(200); expect(child.y).toBeCloseTo(0); expect(child.damage).toBeCloseTo(60);
    expect(child.angle).toBeCloseTo(i === 0 ? -0.25 : 0.25); expect(child.canSplit).toBe(false);
  });
  expect(result.after).toBe(2); expect(errors).toEqual([]);
});

test('分裂池满时原飞剑继续飞行，不创建半组分裂体', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(source => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [], techniques: [{ id: 'fenguang_art', level: 1 }], artifactSlots: 2, techniqueSlots: 2 });
    const options = { angle: 0, speed: 1000, range: 800, damage: 100, pierce: 1 };
    scene.projectiles.fire(source, scene.player.x, scene.player.y, options);
    while (scene.projectiles.fire(source, scene.player.x, scene.player.y, { ...options, canSplit: false })) { /* 填满固定池 */ }
    const pool = scene.projectiles as unknown as { items: { alive: boolean; damage: number }[] };
    scene.projectiles.update(0.2, scene.combat);
    return { count: pool.items.filter(p => p.alive).length, capacity: pool.items.length, firstDamage: pool.items[0].damage };
  }, ARTIFACTS.qinggang_sword);
  expect(result.count).toBe(result.capacity); expect(result.firstDamage).toBe(100); expect(errors).toEqual([]);
});

test('九转金身受伤推进每层二百毫秒冷却，五百毫秒内不重复', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [{ id: 'qinggang_sword', level: 1 }], techniques: [{ id: 'jiuzhuan_body_art', level: 3 }], artifactSlots: 2, techniqueSlots: 2 });
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 200, scene.player.y, 1000);
    scene.enemies.grid.clear(); for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    scene.artifacts.update(1000, scene.combat);
    const system = scene.artifacts as unknown as { slots: Map<string, { behavior: { timerMs: number } }> };
    const timer = () => system.slots.get('qinggang_sword')!.behavior.timerMs;
    const before = timer(); scene.damagePlayer(1); const first = timer();
    scene.damagePlayer(1); const second = timer();
    scene.triggers.update(499); scene.damagePlayer(1); const blocked = timer();
    scene.triggers.update(1); scene.damagePlayer(1);
    return { before, first, second, blocked, ready: timer(), reduction: scene.stats.damageTakenMul };
  });
  expect(result.before - result.first).toBe(600); expect(result.second).toBe(result.first);
  expect(result.blocked).toBe(result.first); expect(result.ready).toBe(0); expect(result.reduction).toBeCloseTo(0.85);
  expect(errors).toEqual([]);
});

test('铜皮铁骨反震半径一百二十，每层十五伤害，受六百毫秒冷却限制', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ artifacts: [], techniques: [{ id: 'tongpi_art', level: 3 }], artifactSlots: 2, techniqueSlots: 2 });
    scene.stats.critChance = 0;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 100, scene.player.y, 1000);
    const near = scene.enemies.active.at(-1)!;
    scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + 200, scene.player.y, 1000);
    const far = scene.enemies.active.at(-1)!;
    scene.enemies.grid.clear(); for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    const nearHp = near.hp, farHp = far.hp;
    scene.damagePlayer(1); const first = nearHp - near.hp;
    scene.damagePlayer(1); const blocked = nearHp - near.hp;
    scene.triggers.update(600); scene.damagePlayer(1);
    return { first, blocked, after: nearHp - near.hp, far: farHp - far.hp };
  });
  expect(result).toEqual({ first: 45, blocked: 45, after: 90, far: 0 }); expect(errors).toEqual([]);
});
