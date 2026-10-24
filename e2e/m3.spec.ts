import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import { COMPASS_TOP_INSET } from '../src/data/compass';
import { ENEMY_DOMAIN_LORD, ENEMY_QINGXIAO_MASTER } from '../src/data/enemies';
import type { GameScene } from '../src/scenes/GameScene';

// M3 接入：宗门战、寻龙罗盘、界域主宰、天道清算与结算面板

async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || (message.type() === 'warning' && message.text().includes('WebGL: INVALID'))) {
      errors.push(message.text());
    }
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('GameScene'));
  await expect(page.locator('#game canvas')).toBeVisible();
  return errors;
}

/** 结算面板中的全部文字；未显示时返回 null */
function readResult(page: Page): Promise<string[] | null> {
  return page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const panel = scene.children.getByName('result-overlay') as Phaser.GameObjects.Container | null;
    return panel ? panel.list.filter((c) => c.type === 'Text').map((c) => (c as Phaser.GameObjects.Text).text) : null;
  });
}

test('破阵 20 秒后掌门现身，预警圈扣血，击杀后宗门覆灭并获得两次宗门顿悟', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    const sect = scene.debugState().sects[0];
    scene.player.setPosition(sect.x, sect.y);
    scene.sects.update(16, scene.elapsedMs);
    const entered = scene.debugState().sects[0].phase;
    const before = scene.enemies.count;
    scene.sects.update(20_000, scene.elapsedMs);
    const master = scene.enemies.active.find((e) => e.def.id === 'qingxiao_master')!;
    const afterBreach = { phase: scene.debugState().sects[0].phase, spawned: scene.enemies.count - before, hp: master.hp };
    // 首次施法在现身 3 秒后：剑落落在主角脚下，预警 1 秒后扣血
    const hpBefore = scene.hp;
    scene.sects.update(3000, scene.elapsedMs + 3000);
    const warnings = scene.children.list.filter((c) => c.name.startsWith('sect-telegraph-') && (c as Phaser.GameObjects.Graphics).visible).length;
    // 与预警到期时刻 (now + 3000) + 1000 按同样顺序相加：elapsedMs 带小数时 now + 4000 可能差 1 个浮点精度而晚一帧结算
    scene.sects.update(1000, scene.elapsedMs + 3000 + 1000);
    const lost = hpBefore - scene.hp;
    const pendingBefore = scene.pendingInsights;
    const { x, y, def } = master;
    if (scene.enemies.damage(master, master.hp)) scene.onEnemyKilled(x, y, def, null);
    scene.flow.flushRewards();
    const state = scene.debugState();
    scene.flow.open();
    const panel = scene.children.getByName('insight-panel') as Phaser.GameObjects.Container;
    const title = panel.list.filter((c) => c.type === 'Text').map((c) => (c as Phaser.GameObjects.Text).text);
    return {
      entered, afterBreach, warnings, lost, damageTakenMul: scene.stats.damageTakenMul,
      phase: state.sects[0].phase, cleared: state.sectsCleared, gained: scene.pendingInsights - pendingBefore, title,
    };
  });
  expect(result.entered).toBe('breaching');
  expect(result.afterBreach.phase).toBe('master');
  expect(result.afterBreach.hp).toBe(ENEMY_QINGXIAO_MASTER.hp);
  expect(result.afterBreach.spawned).toBeGreaterThan(1);
  expect(result.warnings).toBe(1);
  expect(result.lost).toBeCloseTo(25 * result.damageTakenMul);
  expect(result).toMatchObject({ phase: 'cleared', cleared: 1, gained: 2 });
  expect(result.title).toContain('宗门 · 顿悟');
  expect(errors).toEqual([]);
});

test('罗盘箭头指向未覆灭的宗门，不进入顶部 HUD 区域；宗门进入视野后隐藏', async ({ page }) => {
  const errors = await openGame(page);
  const arrow = () => page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene');
    const g = scene.children.getByName('sect-compass-0') as Phaser.GameObjects.Graphics;
    return { visible: g.visible, y: g.y };
  });
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const sect = scene.debugState().sects[0];
    // 主角放到宗门正下方很远处，箭头应朝上并贴着 HUD 下沿
    scene.player.setPosition(sect.x, Math.min(sect.y + 3000, 10_000));
  });
  await expect.poll(arrow).toMatchObject({ visible: true });
  expect((await arrow()).y).toBeGreaterThanOrEqual(COMPASS_TOP_INSET);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const sect = scene.debugState().sects[0];
    scene.player.setPosition(sect.x, sect.y + 300);
  });
  await expect.poll(async () => (await arrow()).visible).toBe(false);
  expect(errors).toEqual([]);
});

test('第 15 分钟界域主宰降临，固定气血；击杀后结算显示通关', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.elapsedMs = 899_990;
    scene.update(0, 16);
    const lord = scene.enemies.active.find((e) => e.def.id === 'domain_lord')!;
    const spawned = { ...scene.debugState().runEnd, hp: lord.hp };
    const { x, y, def } = lord;
    if (scene.enemies.damage(lord, lord.hp)) scene.onEnemyKilled(x, y, def, null);
    scene.update(0, 16);
    return { spawned, mode: scene.debugState().mode };
  });
  expect(result.spawned).toMatchObject({ lordSpawned: true, lordKilled: false, hp: ENEMY_DOMAIN_LORD.hp });
  expect(result.mode).toBe('ended');
  const texts = (await readResult(page))!;
  expect(texts).toContain('斩灭界域主宰');
  expect(texts.join('\n')).toContain('通关：40');
  expect(errors).toEqual([]);
});

test('第 20 分钟天道清算强制结算；镜头滚动后点击“再入轮回”可以重开', async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.elapsedMs = 1_199_990;
    scene.hp = 1e9;
  });
  await expect.poll(async () => (await readResult(page))?.[0]).toBe('天道清算');
  const texts = (await readResult(page))!;
  expect(texts.join('\n')).toContain('存活：40');
  expect(texts.join('\n')).toContain('通关：0');
  const scroll = await page.evaluate(() => window.__GAME__!.scene.getScene('GameScene').cameras.main.scrollY);
  expect(scroll).toBeGreaterThan(0);
  const box = (await page.locator('#game canvas').boundingBox())!;
  // 按钮位于逻辑坐标 (360, 1280 × 0.78)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.78);
  await expect.poll(() => page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    return scene.debugState().mode === 'play' && scene.elapsedMs < 60_000;
  })).toBe(true);
  expect(await readResult(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('气血归零显示身死道消与悟道点结算', async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.hp = 0;
  });
  await expect.poll(async () => (await readResult(page))?.[0]).toBe('身死道消');
  const texts = (await readResult(page))!;
  expect(texts.some((t) => t.startsWith('第 1 周天'))).toBe(true);
  expect(texts.some((t) => t.startsWith('合计悟道点'))).toBe(true);
  expect(errors).toEqual([]);
});

test('法宝攻击击杀掌门且满足进化条件时，宗门奖励直接进化为本命仙器，不报错', async ({ page }) => {
  const errors = await openGame(page);
  const result = await page.evaluate(() => {
    const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    scene.scene.pause();
    scene.debugSetLoadout({ ...scene.debugState().loadout,
      artifacts: [{ id: 'zhenyue_ruler', level: 5 }, { id: 'handi_hammer', level: 1, host: 'zhenyue_ruler' }],
      techniques: [{ id: 'jiuzhuan_body_art', level: 1 }] });
    const sect = scene.debugState().sects[0];
    scene.player.setPosition(sect.x, sect.y);
    scene.sects.update(16, scene.elapsedMs);
    scene.sects.update(20_000, scene.elapsedMs);
    for (const enemy of [...scene.enemies.active]) {
      if (enemy.def.id === 'qingxiao_master') { enemy.hp = 1; enemy.x = sect.x + 60; enemy.y = sect.y; }
      else scene.enemies.damage(enemy, enemy.hp);
    }
    scene.stats.critChance = 0;
    for (let i = 0; i < 5 && scene.debugState().sects[0].phase !== 'cleared'; i++) scene.update(0, 16);
    return { phase: scene.debugState().sects[0].phase, artifacts: scene.debugState().loadout.artifacts };
  });
  expect(result.phase).toBe('cleared');
  expect(result.artifacts).toEqual([{ id: 'bumie_ruler', level: 1 }, { id: 'handi_hammer', level: 1, host: 'bumie_ruler' }]);
  expect(errors).toEqual([]);
});
