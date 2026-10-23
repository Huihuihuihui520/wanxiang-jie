import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { ArtifactDef } from '../src/data/artifacts/types';
import type { TechniqueDef } from '../src/data/techniques/types';
import type { Combat } from '../src/game/Combat';
import type { EnemyManager } from '../src/game/EnemyManager';

// 条件型功法的接线测试：用临时功法验证事件 → 触发 → 效果，以及防连锁

type HarnessScene = Phaser.Scene & {
  debugLearn(def: TechniqueDef, level?: number): void;
  debugState(): { hp: number; mode: string };
  healPlayer(amount: number): void;
  enemies: EnemyManager;
  combat: Combat;
  hp: number;
  projectiles: { items: { alive: boolean; source: ArtifactDef | null }[] };
  update(time: number, delta: number): void;
};

async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene') === true);
  return errors;
}

const SWORD: ArtifactDef = { id: 'test-sword', name: '测试剑', school: 'sword', desc: '', tags: ['sword'], color: 0, levels: [] };

test('击杀回血：法宝击杀与持续伤害击杀都会触发，并受内置冷却限制', async ({ page }) => {
  const errors = await openGame(page);
  const r = await page.evaluate((sword) => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.scene.pause();
    scene.debugLearn(
      { id: 't-heal', name: '测试回血', school: 'body', desc: '', perLevel: {},
        triggers: [{ on: 'kill', cooldownMs: 200, effect: { kind: 'heal', amountPerLevel: 5 } }] },
      2,
    );
    scene.hp = 50;
    const spawn = () => {
      scene.enemies.spawn(scene.enemies.defaultDef, scene.combat.player.x + 300, scene.combat.player.y, 1);
      return scene.enemies.active.at(-1)!;
    };
    scene.combat.hitEnemy(spawn(), 9999, sword);
    const afterFirst = scene.hp;
    scene.combat.hitEnemy(spawn(), 9999, sword); // 冷却中
    const afterSecond = scene.hp;
    scene.update(0, 50);
    scene.update(0, 50);
    scene.update(0, 50);
    scene.update(0, 50);
    scene.update(0, 50); // 推进 250ms，冷却结束
    const dot = spawn();
    dot.hp = 0.5;
    dot.status.burnMs = 1000;
    dot.status.burnDps = 100;
    const beforeDot = scene.hp;
    scene.update(0, 50); // 灼烧致死，走非 Combat 击杀路径
    return { afterFirst, afterSecond, beforeDot, afterDot: scene.hp };
  }, SWORD);
  expect(r.afterFirst).toBe(60);
  expect(r.afterSecond).toBe(60);
  expect(r.afterDot - r.beforeDot).toBeGreaterThanOrEqual(10);
  expect(errors).toEqual([]);
});

test('剑气击杀麻痹目标时迸发飞剑；飞剑自身的击杀不再迸发', async ({ page }) => {
  const errors = await openGame(page);
  const r = await page.evaluate((sword) => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.scene.pause();
    scene.debugLearn({
      id: 't-burst', name: '测试迸发', school: 'sword', desc: '', perLevel: {},
      triggers: [{ on: 'kill', when: { sourceTag: 'sword', targetStatus: 'paralyze' },
        effect: { kind: 'burst', count: 3, damagePerLevel: 9999, range: 300, speed: 600, tags: ['sword'] } }],
    });
    const fromTrigger = () => scene.projectiles.items.filter((p) => p.alive && p.source?.triggerSource).length;
    const { x, y } = scene.combat.player;
    scene.enemies.spawn(scene.enemies.defaultDef, x + 400, y, 1);
    const plain = scene.enemies.active.at(-1)!;
    scene.combat.hitEnemy(plain, 9999, sword); // 未麻痹：不迸发
    const afterPlain = fromTrigger();
    // 在麻痹目标的位置预先放一只同样麻痹的敌人：迸发飞剑下一帧就会击杀它
    scene.enemies.spawn(scene.enemies.defaultDef, x + 400, y, 1);
    const victim = scene.enemies.active.at(-1)!;
    victim.status.paralyzeMs = 1000;
    scene.enemies.spawn(scene.enemies.defaultDef, x + 400, y, 1);
    const stunned = scene.enemies.active.at(-1)!;
    stunned.status.paralyzeMs = 1000;
    scene.combat.hitEnemy(stunned, 9999, sword);
    const afterStunned = fromTrigger();
    victim.x = stunned.x;
    victim.y = stunned.y;
    scene.enemies.grid.clear();
    scene.enemies.grid.insert(victim);
    scene.update(0, 16);
    // 若发生连锁，会在剩余 2 道之外再新增 3 道
    return { afterPlain, afterStunned, victimAlive: scene.enemies.isAlive(victim), afterChain: fromTrigger() };
  }, SWORD);
  expect(r.afterPlain).toBe(0);
  expect(r.afterStunned).toBe(3);
  expect(r.victimAlive).toBe(false);
  expect(r.afterChain).toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('命中触发的震荡冲击不会打乱同一次命中的其他触发器（重入保护）', async ({ page }) => {
  const errors = await openGame(page);
  const r = await page.evaluate((sword) => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.scene.pause();
    // 第一个触发器的效果会对周围敌人调用 hitEnemy，改写共享事件；第二个触发器必须仍按原事件判定
    scene.debugLearn({
      id: 't-wave', name: '测试震荡', school: 'body', desc: '', perLevel: {},
      triggers: [{ on: 'hit', effect: { kind: 'shockwave', radius: 200, damagePerLevel: 1, tags: ['blunt'] } }],
    });
    scene.debugLearn({
      id: 't-mark', name: '测试标记', school: 'sword', desc: '', perLevel: {},
      triggers: [{ on: 'hit', when: { sourceTag: 'sword' }, effect: { kind: 'applyStatus', status: 'armorBreak', value: 5000 } }],
    });
    const { x, y } = scene.combat.player;
    scene.enemies.spawn(scene.enemies.defaultDef, x + 300, y, 1000);
    const target = scene.enemies.active.at(-1)!;
    scene.enemies.spawn(scene.enemies.defaultDef, x + 320, y, 1000);
    scene.enemies.grid.clear();
    for (const e of scene.enemies.active) scene.enemies.grid.insert(e);
    scene.combat.hitEnemy(target, 1, sword);
    return { marked: target.status.armorBreakMs > 0 };
  }, SWORD);
  expect(r.marked).toBe(true);
  expect(errors).toEqual([]);
});
