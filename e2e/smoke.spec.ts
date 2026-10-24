import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { ArtifactSystem } from '../src/game/ArtifactSystem';
import type { ChestManager } from '../src/game/ChestManager';
import type { Combat } from '../src/game/Combat';
import type { EnemyManager } from '../src/game/EnemyManager';
import type { GameScene } from '../src/scenes/GameScene';
import type { PlayerStats } from '../src/systems/playerStats';
import { ENEMY_DEMON_DISCIPLE, ENEMY_ELITE, SPAWN_CURVE } from '../src/data/enemies';
import { enemyHpMultiplier } from '../src/systems/spawn';
import { ORB_VALUE_GROWTH } from '../src/data/cultivation';

interface DebugState {
  x: number;
  y: number;
  hp: number;
  level: number;
  enemies: number;
  chests: number;
  kills: number;
  mode: string;
  picks: number;
}

type HarnessScene = Phaser.Scene & {
  debugState(): ReturnType<GameScene['debugState']>;
  debugSpawnElite(): void;
  debugKillAll(): void;
  debugOpenChests(): void;
  debugSetLoadout: GameScene['debugSetLoadout'];
  enemies: EnemyManager;
  artifacts: ArtifactSystem;
  combat: Combat;
  chests: ChestManager;
  player: Phaser.GameObjects.Image;
  stats: PlayerStats;
  pendingInsights: number;
  elapsedMs: number;
  orbs: { orbs: { alive: boolean; value: number }[] };
  update(time: number, delta: number): void;
  updateContact(dt: number): void;
  updateSpawning(dtMs: number): void;
};

test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) return;
  // 输出 Actions 注释，日志下载域名受限时仍可通过 Checks API 读取失败详情。
  for (const error of info.errors) {
    const details = `${info.title}\n${error.stack ?? error.message ?? '未知错误'}`
      .replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    console.log(`::error title=Playwright failure::${details}`);
  }
  await page.screenshot({ path: info.outputPath('failure.png') }).catch((error: Error) => console.log(error.message));
});

function readState(page: Page): Promise<DebugState> {
  return page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as { debugState(): DebugState };
    return scene.debugState();
  });
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    // WebGL 的 INVALID 类警告（如纹理超出尺寸）同样视为错误
    if (msg.type() === 'error' || (msg.type() === 'warning' && msg.text().includes('WebGL: INVALID'))) {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function openGame(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene') === true);
  // 场景激活早于首帧 update；精英回归测试需要已生成的杂兵定义。
  await page.waitForFunction(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    return scene.debugState().enemies > 0;
  });
}

// 冒烟测试：打开游戏运行 10 秒，断言无控制台报错，并保存截图
test('游戏启动并稳定运行 10 秒', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.waitForTimeout(10_000);

  await page.screenshot({ path: 'test-results/smoke.png' });
  const state = await readState(page);
  expect(state.enemies).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('在屏幕下方拖动浮动摇杆，主角向右移动', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height * 0.8;

  const before = await readState(page);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + box.width * 0.15, startY, { steps: 5 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/joystick.png' });
  await page.mouse.up();
  const after = await readState(page);

  expect(after.x).toBeGreaterThan(before.x + 50);
  expect(Math.abs(after.y - before.y)).toBeLessThan(20);
  expect(errors).toEqual([]);
});

test('灵气满槽后弹出顿悟三选一，点选后继续游戏', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as { debugGrantXp(n: number): void };
    scene.debugGrantXp(5);
  });
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/insight.png' });

  // 点击中间那张卡片（画面正中略偏下）。卡片在面板出现后短暂延迟才可点，因此重复点击直到生效
  const box = (await page.locator('#game canvas').boundingBox())!;
  await expect
    .poll(async () => {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height * (680 / 1280));
      return (await readState(page)).mode;
    })
    .toBe('play');
  const state = await readState(page);
  expect(state.level).toBe(2);
  expect(state.picks).toBe(1);
  expect(errors).toEqual([]);
});

test('精英死亡掉落宝箱，开箱显示横幅并进入顿悟', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.debugSpawnElite();
    scene.debugKillAll();
  });
  await expect.poll(async () => (await readState(page)).chests).toBe(1);
  expect((await readState(page)).mode).toBe('play');
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.time.timeScale = 0; // 暂停场景计时，横幅仍应在两秒真实时间后消失。
    scene.debugOpenChests();
  });
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  expect((await readState(page)).chests).toBe(0);
  expect((await readState(page)).level).toBe(1);
  const banner = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const text = scene.children.getByName('event-banner') as Phaser.GameObjects.Text;
    return { text: text.text, visible: text.visible };
  });
  expect(banner).toEqual({ text: '宝箱：顿悟一次', visible: true });
  await page.screenshot({ path: 'test-results/elite-chest.png' });
  await expect.poll(() => page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    return (scene.children.getByName('event-banner') as Phaser.GameObjects.Text).visible;
  })).toBe(false);
  expect(errors).toEqual([]);
});

test('主角实际碰到宝箱时自动开启', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.debugSpawnElite();
    const elite = scene.enemies.active.at(-1)!;
    const { x, y } = elite;
    scene.debugKillAll();
    scene.player.setPosition(x, y);
  });
  await expect.poll(async () => (await readState(page)).chests).toBe(0);
  await expect.poll(async () => (await readState(page)).mode).toBe('insight');
  expect(await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    return (scene.children.getByName('event-banner') as Phaser.GameObjects.Text).text;
  })).toBe('宝箱：顿悟一次');
  expect(errors).toEqual([]);
});

test('法宝、持续伤害与接触反伤击杀精英均掉落对应灵气和宝箱', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.scene.pause();
    const normalDef = scene.enemies.active.find((e) => e.def.id === 'demon_disciple')!.def;
    const xpBefore = scene.orbs.orbs.reduce((sum, orb) => sum + (orb.alive ? orb.value : 0), 0);
    const elapsedAtSpawn = scene.elapsedMs;
    scene.debugSpawnElite();
    const first = scene.enemies.active.at(-1)!;
    const elite = { hp: first.hp, radius: first.radius, texture: first.sprite.texture.key };
    scene.combat.hitEnemy(first, 10_000, {
      id: 'test-kill', name: '测试', school: 'general', desc: '', tags: [], color: 0, levels: [],
    });
    const afterHit = scene.chests.count;
    scene.debugSpawnElite();
    const dot = scene.enemies.active.at(-1)!;
    dot.hp = 1;
    dot.status.burnMs = 1000;
    dot.status.burnDps = 100;
    scene.update(0, 50);
    const afterDot = scene.chests.count;
    scene.debugSpawnElite();
    const contact = scene.enemies.active.at(-1)!;
    contact.x = scene.player.x + 50; // 超出杂兵接触距离 40，但在精英接触距离 52 内。
    contact.y = scene.player.y;
    contact.hp = 1;
    scene.enemies.grid.clear();
    scene.enemies.grid.insert(contact);
    scene.stats.contactDps = 100;
    const hpBefore = scene.debugState().hp;
    scene.updateContact(0.05);
    const damageTaken = hpBefore - scene.debugState().hp;
    const afterContact = scene.chests.count;
    const xp = scene.orbs.orbs.reduce((sum, orb) => sum + (orb.alive ? orb.value : 0), 0) - xpBefore;
    scene.enemies.spawn(normalDef, scene.player.x + 500, scene.player.y, 1);
    const reused = scene.enemies.active.at(-1)!;
    return {
      elite, elapsedAtSpawn, afterHit, afterDot, afterContact, damageTaken, xp,
      reused: reused === contact,
      normal: { hp: reused.hp, radius: reused.radius, texture: reused.sprite.texture.key, burnMs: reused.status.burnMs },
    };
  });
  expect(result.elite).toMatchObject({ radius: ENEMY_ELITE.radius, texture: `tex-enemy-${ENEMY_ELITE.id}` });
  expect(result.elite.hp).toBeCloseTo(ENEMY_ELITE.hp * enemyHpMultiplier(result.elapsedAtSpawn, SPAWN_CURVE));
  expect([result.afterHit, result.afterDot, result.afterContact]).toEqual([1, 2, 3]);
  expect(result.damageTaken).toBe(15);
  expect(result.xp).toBeCloseTo(3 * ENEMY_ELITE.xpValue * (1 + ORB_VALUE_GROWTH.perMin * result.elapsedAtSpawn / 60_000), 1);
  expect(result.reused).toBe(true);
  expect(result.normal).toEqual({
    hp: ENEMY_DEMON_DISCIPLE.hp, radius: ENEMY_DEMON_DISCIPLE.radius, texture: `tex-enemy-${ENEMY_DEMON_DISCIPLE.id}`, burnMs: 0,
  });
  expect(errors).toEqual([]);
});

test('精英按 60 秒和 150 秒刷新，池满后补刷且不会重复生成', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.scene.pause();
    const normalDef = scene.enemies.active[0].def;
    const count = () => scene.enemies.active.filter((enemy) => enemy.def.dropsChest).length;
    const advance = (time: number) => { scene.elapsedMs = time; scene.updateSpawning(0); };
    advance(59_999);
    const before = count();
    advance(60_000);
    const atMinute = count();
    const elite = scene.enemies.active.find((enemy) => enemy.def.dropsChest)!;
    const hp = elite.hp;
    const distance = Math.hypot(elite.x - scene.player.x, elite.y - scene.player.y);
    advance(60_000);
    const repeated = count();
    advance(150_000);
    const at150 = count();
    while (scene.enemies.spawn(normalDef, scene.player.x + 800, scene.player.y, 1)) { /* 填满共享池 */ }
    advance(240_000);
    const full = count();
    const normal = scene.enemies.active.find((enemy) => !enemy.def.dropsChest)!;
    scene.enemies.damage(normal, normal.hp);
    advance(240_000);
    const recovered = count();
    advance(240_000);
    return { before, atMinute, repeated, at150, full, recovered, final: count(), hp, distance };
  });
  expect(result).toMatchObject({ before: 0, atMinute: 1, repeated: 1, at150: 2, full: 2, recovered: 3, final: 3 });
  // 精英第 60 秒刷出时的气血 = 基础气血 × 当时的气血倍率（随数据表变化）
  expect(result.hp).toBeCloseTo(ENEMY_ELITE.hp * enemyHpMultiplier(60_000, SPAWN_CURVE));
  expect(result.distance).toBeGreaterThanOrEqual(780);
  expect(result.distance).toBeLessThanOrEqual(900);
  expect(errors).toEqual([]);
});

test('宝箱上限为五个，池满时新宝箱立即开启，开箱后复用对象且重复开箱不额外奖励', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
    scene.scene.pause();
    const before = new Set(scene.children.list);
    for (let i = 0; i < 6; i++) {
      scene.debugSpawnElite();
      scene.debugKillAll();
    }
    const full = scene.chests.count;
    scene.debugOpenChests();
    const first = { chests: scene.chests.count, insights: scene.pendingInsights };
    scene.debugOpenChests();
    const duplicate = scene.pendingInsights;
    for (let i = 0; i < 2; i++) {
      scene.debugSpawnElite();
      scene.debugKillAll();
    }
    const refilled = scene.chests.count;
    scene.debugOpenChests();
    return {
      full, first, duplicate, refilled, final: scene.pendingInsights,
      allocated: scene.children.list.some((child) => !before.has(child)),
      banners: scene.children.list.filter((child) => child.name === 'event-banner').length,
    };
  });
  expect(result).toEqual({
    full: 5, first: { chests: 0, insights: 6 }, duplicate: 6, refilled: 2, final: 8, allocated: false, banners: 1,
  });
  expect(errors).toEqual([]);
});

for (const route of [
  { base: 'qinggang_sword', key: 'qingxiao_sword_art', result: 'gengjin_sword_array' },
  { base: 'zhenyue_ruler', key: 'jiuzhuan_body_art', result: 'bumie_ruler' },
]) {
  test(`${route.result} 开箱进化并运行三秒，验证战斗和资源回收`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page);
    const setup = await page.evaluate((route) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
      scene.debugSetLoadout({ ...scene.debugState().loadout,
        artifacts: [{ id: route.base, level: 8 }], techniques: [{ id: route.key, level: 1 }],
      }, 20);
      const before = scene.debugState().loadout;
      scene.debugSpawnElite(); scene.debugKillAll(); scene.debugOpenChests();
      const targets = [110, 300, -220].map((distance, i) => {
        scene.debugSpawnElite();
        const enemy = scene.enemies.active.at(-1)!;
        enemy.x = scene.player.x + distance; enemy.y = scene.player.y;
        enemy.hp = i === 1 ? 100_000 : 10_000; enemy.status.paralyzeMs = 10_000;
        return enemy.id;
      });
      scene.stats.critChance = 0;
      scene.enemies.grid.clear();
      for (const enemy of scene.enemies.active) scene.enemies.grid.insert(enemy);
      scene.artifacts.update(0, scene.combat);
      const firstDamage = targets.slice(0, 2).map((id, i) =>
        (i === 0 ? 10_000 : 100_000) - scene.enemies.active.find((enemy) => enemy.id === id)!.hp);
      return { before, loadout: scene.debugState().loadout, targets, firstDamage,
        firstHp: scene.debugState().hp, children: scene.children.list.length };
    }, route);
    expect(setup.before.artifacts).toContainEqual({ id: route.base, level: 8 });
    expect(setup.before.techniques).toContainEqual({ id: route.key, level: 1 });
    expect(setup.loadout.artifacts).toContainEqual({ id: route.result, level: 1 });
    expect(setup.loadout.artifacts.some((item) => item.id === route.base)).toBe(false);
    expect(setup.firstDamage).toEqual(route.result === 'gengjin_sword_array' ? [65, 390] : [77.5, 38.75]);
    expect(setup.firstHp).toBe(route.result === 'bumie_ruler' ? 26.25 : 20);
    await page.waitForTimeout(3000);
    const after = await page.evaluate(({ route, setup }) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as unknown as HarnessScene;
      const weak = scene.enemies.active.find((enemy) => enemy.id === setup.targets[0])!;
      const thick = scene.enemies.active.find((enemy) => enemy.id === setup.targets[1])!;
      const state = scene.debugState();
      const damage = [10_000 - weak.hp, 100_000 - thick.hp];
      const children = scene.children.list.length;
      const graphics = scene.children.list.filter((child) => child.name.startsWith(`${route.result}-`)).length;
      weak.hp = 3;
      const source = { id: 'test-hit', name: '', school: 'general', desc: '', tags: [], color: 0, levels: [] } as const;
      const dealt = scene.combat.hitEnemy(weak, 1_000_000, source);
      const dead = scene.combat.hitEnemy(weak, 1_000_000, source);
      scene.combat.healPlayer(-20);
      const unchanged = scene.debugState().hp === state.hp;
      scene.combat.healPlayer(1_000_000);
      const capped = scene.debugState().hp === scene.stats.maxHp;
      scene.debugSetLoadout({ ...state.loadout, artifacts: [] });
      const leaked = scene.children.list.some((child) => child.name.startsWith(`${route.result}-`));
      return { state, damage, children, graphics, dealt, dead, unchanged, capped, leaked };
    }, { route, setup });
    expect(after.state.mode).toBe('play');
    expect(after.state.loadout.artifacts).toContainEqual({ id: route.result, level: 1 });
    expect(after.damage[0]).toBeGreaterThan(0);
    expect(after.damage[1]).toBeGreaterThan(0);
    if (route.result === 'gengjin_sword_array') expect(after.damage[1]).toBeGreaterThan(after.damage[0]);
    else expect(after.state.hp).toBeGreaterThan(20);
    expect(after.children).toBe(setup.children);
    expect(after.graphics).toBe(2);
    expect(after).toMatchObject({ dealt: 3, dead: 0, unchanged: true, capped: true, leaked: false });
    expect(errors).toEqual([]);
  });
}

test('重新顿悟仅消耗次数，用完后隐藏按钮', async ({ page }) => {
  const errors = collectErrors(page); await openGame(page); await page.evaluate(() => (window.__GAME__!.scene.getScene('GameScene') as GameScene).debugGrantXp(5));
  const state = () => page.evaluate(() => { const s = window.__GAME__!.scene.getScene('GameScene') as GameScene; const panel = s.children.getByName('insight-panel') as Phaser.GameObjects.Container; return { rerolls: s.debugState().rerolls, mode: s.debugState().mode, button: !!panel?.getByName('insight-reroll') }; });
  await expect.poll(state).toEqual({ rerolls: 2, mode: 'insight', button: true }); const box = (await page.locator('#game canvas').boundingBox())!;
  for (const n of [1, 0]) await expect.poll(async () => { await page.mouse.click(box.x + box.width / 2, box.y + box.height * (1035 / 1280)); return state(); }).toEqual({ rerolls: n, mode: 'insight', button: n > 0 });
  expect(errors).toEqual([]);
});
