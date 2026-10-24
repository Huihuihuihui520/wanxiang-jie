import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { ArtifactDef, BehaviorParams } from '../src/data/artifacts/types';
import type { ArtifactBehavior } from '../src/game/behaviors';
import type { CombatContext } from '../src/game/CombatContext';
import type { EnemyManager } from '../src/game/EnemyManager';
import type { GameScene } from '../src/scenes/GameScene';
import type { Loadout } from '../src/systems/loadout';

type Kind = 'orbit' | 'sweep' | 'pulse';
type HarnessScene = Phaser.Scene & {
  debugEquip(def: ArtifactDef): void;
  debugState(): ReturnType<GameScene['debugState']>;
  enemies: EnemyManager;
  combat: CombatContext;
  loadout: Loadout;
  artifacts: { slots: Map<string, { behavior: ArtifactBehavior }>; sync(loadout: Loadout): void };
};

const PARAMS: Record<Kind, BehaviorParams> = {
  orbit: { kind: 'orbit', damage: 2, count: 3, radius: 90, angularSpeed: 2, hitIntervalMs: 500 },
  sweep: { kind: 'sweep', damage: 2, cooldownMs: 800, range: 180, arcRad: Math.PI / 2, knockback: 20 },
  pulse: { kind: 'pulse', damage: 2, cooldownMs: 800, radius: 180 },
};

function temporaryDef(kind: Kind, params = PARAMS[kind]): ArtifactDef {
  return {
    id: `test-${kind}`, name: `测试-${kind}`, school: 'general', desc: '仅冒烟测试使用',
    tags: [], color: 0x66ddff, levels: Array.from({ length: 8 }, () => ({ ...params })),
  };
}

async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || (msg.type() === 'warning' && msg.text().includes('WebGL: INVALID'))) {
      errors.push(msg.text());
    }
  });
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene') === true);
  return errors;
}

for (const kind of ['orbit', 'sweep', 'pulse'] as const) {
  test(`${kind} 临时法宝创建并运行 3 秒，无报错且实际造成伤害`, async ({ page }) => {
    const errors = await openGame(page);
    const before = await page.evaluate((def) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
      const { x, y } = scene.debugState();
      scene.enemies.spawn(scene.enemies.defaultDef, x + 100, y, 1000);
      const enemy = scene.enemies.active.at(-1)!;
      const counts = {
        images: scene.children.list.filter((child) => child.type === 'Image').length,
        graphics: scene.children.list.filter((child) => child.type === 'Graphics').length,
      };
      scene.debugEquip(def);
      return { ...counts, hp: enemy.hp, enemyId: enemy.id };
    }, temporaryDef(kind));
    await page.waitForTimeout(3000);
    const after = await page.evaluate((enemyId) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
      return {
        state: scene.debugState(),
        hp: scene.enemies.active.find((enemy) => enemy.id === enemyId)!.hp,
        images: scene.children.list.filter((child) => child.type === 'Image').length,
        graphics: scene.children.list.filter((child) => child.type === 'Graphics').length,
      };
    }, before.enemyId);
    expect(after.state.mode).toBe('play');
    expect(after.state.loadout.artifacts).toContainEqual({ id: `test-${kind}`, level: 1 });
    expect(after.hp).toBeLessThan(before.hp);
    expect(after.images - before.images).toBe(kind === 'orbit' ? 3 : 0);
    expect(after.graphics - before.graphics).toBe(kind === 'orbit' ? 0 : 1);
    await page.screenshot({ path: `test-results/behavior-${kind}.png` });
    expect(errors).toEqual([]);
  });
}

test('环绕物独立限频、属性加成、重新配置与销毁', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate((def) => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.scene.pause();
    const before = new Set(scene.children.list);
    scene.debugEquip(def);
    const behavior = scene.artifacts.slots.get(def.id)!.behavior;
    const hits: { id: number; damage: number; source: string }[] = [];
    const ctx: CombatContext = {
      scene, player: scene.combat.player,
      stats: { ...scene.combat.stats, areaMul: 2, extraProjectiles: 1, cooldownMul: 0.5, damageMul: 3 },
      enemies: scene.enemies, projectiles: scene.combat.projectiles, rng: scene.combat.rng,
      hitEnemy: (enemy, damage, source) => {
        hits.push({ id: enemy.id, damage, source: source.id });
        return 0; // 此桩只记录命中，不扣血。
      },
      healPlayer: (amount) => scene.combat.healPlayer(amount),
    };
    scene.enemies.grid.clear();
    scene.enemies.spawn(scene.enemies.defaultDef, ctx.player.x, ctx.player.y + 100, 1000);
    const enemy = scene.enemies.active.at(-1)!;
    enemy.radius = 400; // 同一个目标同时接触两个环绕物，验证两者独立计时。
    scene.enemies.grid.insert(enemy);
    behavior.update(0, ctx);
    const images = scene.children.list.filter((child) => !before.has(child)) as Phaser.GameObjects.Image[];
    const first = {
      hits: hits.length, count: images.length,
      radii: images.map((image) => Math.hypot(image.x - ctx.player.x, image.y - ctx.player.y)),
      rotation: images[0].rotation,
    };
    behavior.update(999, ctx);
    const beforeInterval = hits.length;
    behavior.update(1, ctx);
    const atInterval = hits.length;
    behavior.configure({ kind: 'orbit', damage: 2, count: 1, radius: 50, angularSpeed: -2, hitIntervalMs: 1000 });
    behavior.update(0, { ...ctx, stats: { ...ctx.stats, extraProjectiles: 0, areaMul: 1 } });
    const remaining = scene.children.list.filter((child) => !before.has(child)) as Phaser.GameObjects.Image[];
    const resized = {
      count: remaining.length, reused: remaining[0] === images[0],
      radius: Math.hypot(remaining[0].x - ctx.player.x, remaining[0].y - ctx.player.y),
      rotation: remaining[0].rotation,
    };
    behavior.update(500, ctx);
    const rotated = scene.children.list.filter((child) => !before.has(child)) as Phaser.GameObjects.Image[];
    const phase = Math.atan2(rotated[0].y - ctx.player.y, rotated[0].x - ctx.player.x);
    scene.artifacts.sync({ ...scene.loadout, artifacts: scene.loadout.artifacts.filter((item) => item.id !== def.id) });
    return { first, beforeInterval, atInterval, resized, phase, hits, leaked: scene.children.list.some((c) => !before.has(c)) };
  }, temporaryDef('orbit', { kind: 'orbit', damage: 2, count: 1, radius: 100, angularSpeed: 0, hitIntervalMs: 1000 }));
  expect(result.first.hits).toBe(2);
  expect(result.first.count).toBe(2);
  for (const radius of result.first.radii) expect(radius).toBeCloseTo(200);
  expect(result.first.rotation).toBeCloseTo(Math.PI / 2);
  expect(result.beforeInterval).toBe(2);
  expect(result.atInterval).toBe(4);
  expect(result.resized).toMatchObject({ count: 1, reused: true });
  expect(result.resized.radius).toBeCloseTo(50);
  expect(result.resized.rotation).toBeCloseTo(-Math.PI / 2);
  expect(result.phase).toBeCloseTo(-1);
  expect(result.hits.every((hit) => hit.damage === 2 && hit.source === 'test-orbit')).toBe(true);
  expect(result.leaked).toBe(false);
  expect(errors).toEqual([]);
});

for (const kind of ['sweep', 'pulse'] as const) {
  test(`${kind} 范围、冷却、空场释放、动画复用和销毁`, async ({ page }) => {
    const errors = await openGame(page);
    const result = await page.evaluate(({ def, kind }) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
      scene.scene.pause();
      const before = new Set(scene.children.list);
      scene.debugEquip(def);
      const behavior = scene.artifacts.slots.get(def.id)!.behavior;
      const graphics = scene.children.list.find((child) => !before.has(child)) as Phaser.GameObjects.Graphics;
      const hits: number[] = [];
      const ctx: CombatContext = {
        scene, player: scene.combat.player,
        stats: { ...scene.combat.stats, areaMul: 2, cooldownMul: 0.5 },
        enemies: scene.enemies, projectiles: scene.combat.projectiles, rng: scene.combat.rng,
        hitEnemy: (enemy, damage) => {
          const actualDamage = Math.min(enemy.hp, damage);
          hits.push(enemy.id);
          scene.enemies.damage(enemy, damage);
          return actualDamage;
        },
        healPlayer: (amount) => scene.combat.healPlayer(amount),
      };
      scene.enemies.grid.clear();
      behavior.update(0, ctx);
      const emptyVisible = graphics.visible;
      behavior.update(125, ctx);
      const emptyHalf = { alpha: graphics.alpha, scale: graphics.scaleX };
      behavior.update(125, ctx);
      const emptyEnded = graphics.visible;
      const positions = kind === 'sweep'
        ? [[100, 0], [180, 30], [210, 0], [-150, 0], [240, 0], [160, -20]]
        : [[100, 0], [-150, 0], [210, 0], [190, 190], [240, 0]];
      const enemies = positions.map(([dx, dy], i) => {
        scene.enemies.spawn(scene.enemies.defaultDef, ctx.player.x + dx, ctx.player.y + dy, 1000);
        const enemy = scene.enemies.active.at(-1)!;
        enemy.radius = 10;
        if (kind === 'sweep' && i === 5) enemy.hp = 1;
        scene.enemies.grid.insert(enemy);
        return enemy;
      });
      // 空场挥击每 100ms 重试；空场脉冲则已经进入 500ms 冷却。
      behavior.update(kind === 'sweep' ? 99 : 249, ctx);
      const beforeCast = hits.length;
      behavior.update(1, ctx);
      const firstHits = [...hits];
      const firstVisual = { alpha: graphics.alpha, scale: graphics.scaleX, visible: graphics.visible };
      const displacement = enemies.map((enemy, i) => Math.hypot(
        enemy.x - ctx.player.x - positions[i][0], enemy.y - ctx.player.y - positions[i][1],
      ));
      behavior.update(100, ctx);
      const halfAlpha = graphics.alpha;
      behavior.update(150, ctx);
      const ended = { visible: graphics.visible, scale: graphics.scaleX };
      behavior.update(249, ctx);
      const beforeCooldown = hits.length;
      behavior.update(1, ctx);
      const afterCooldown = hits.length;
      const secondVisual = graphics.visible;
      const objects = scene.children.list.filter((child) => !before.has(child));
      const reused = objects.length === 1 && objects[0] === graphics;
      scene.artifacts.sync({ ...scene.loadout, artifacts: scene.loadout.artifacts.filter((item) => item.id !== def.id) });
      return {
        emptyVisible, emptyHalf, emptyEnded, beforeCast, firstHits, ids: enemies.map((enemy) => enemy.id),
        firstVisual, displacement, halfAlpha, ended, beforeCooldown, afterCooldown, secondVisual, reused,
        dead: kind === 'sweep' && !scene.enemies.isAlive(enemies[5]),
        leaked: scene.children.list.some((child) => !before.has(child)),
      };
    }, { kind, def: temporaryDef(kind, kind === 'sweep'
      ? { kind, damage: 7, cooldownMs: 1000, range: 100, arcRad: Math.PI / 2, knockback: 20 }
      : { kind, damage: 7, cooldownMs: 1000, radius: 100 }) });
    expect(result.emptyVisible).toBe(kind === 'pulse');
    expect(result.emptyEnded).toBe(false);
    if (kind === 'pulse') {
      expect(result.emptyHalf.alpha).toBeCloseTo(0.5);
      expect(result.emptyHalf.scale).toBeCloseTo(0.65);
    }
    expect(result.beforeCast).toBe(0);
    const expected = kind === 'sweep' ? [0, 1, 2, 5] : [0, 1, 2];
    expect([...result.firstHits].sort()).toEqual(expected.map((i) => result.ids[i]).sort());
    expect(result.firstVisual.visible).toBe(true);
    expect(result.firstVisual.alpha).toBeCloseTo(kind === 'sweep' ? 0.35 : 1);
    expect(result.firstVisual.scale).toBeCloseTo(kind === 'sweep' ? 1 : 0.3);
    expect(result.halfAlpha).toBeCloseTo(kind === 'sweep' ? 0.175 : 0.6);
    expect(result.ended.visible).toBe(false);
    expect(result.ended.scale).toBeCloseTo(1);
    expect(result.beforeCooldown).toBe(expected.length);
    expect(result.afterCooldown).toBe(expected.length + (kind === 'sweep' ? 2 : 3));
    result.displacement.forEach((distance, i) => expect(distance).toBeCloseTo(kind === 'sweep' && i < 3 ? 20 : 0));
    if (kind === 'sweep') expect(result.dead).toBe(true);
    expect(result.secondVisual).toBe(true);
    expect(result.reused).toBe(true);
    expect(result.leaked).toBe(false);
    expect(errors).toEqual([]);
  });
}
