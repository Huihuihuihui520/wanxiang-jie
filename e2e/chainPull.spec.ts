import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import type { OrbitBehavior } from '../src/game/behaviors/OrbitBehavior';
import type { ZoneBehavior } from '../src/game/behaviors/ZoneBehavior';
import { collectErrors, reportFailures } from './helpers';
import { installChainPull } from './chainPullHelpers';

reportFailures();
test('锁龙环绕：5节点/5线、399/400ms、35%触发伤害不暴击且同波不重叠', async ({ page }) => {
  const errors = collectErrors(page); await installChainPull(page, 'sword', ['youlong_sword_guard'], ['suolong'], 5);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const slot = s.techniques['slots'].get('youlong_sword_guard')!, b = slot.behavior as OrbitBehavior;
    s.techniques.update(0, s.combat);
    const images = b['images'], x = (images[0].x + images[1].x) / 2, y = (images[0].y + images[1].y) / 2;
    s.enemies.spawn(s.enemies.defaultDef, x, y, 10000); const enemy = s.enemies.active[0]; enemy.hp = 1e6; enemy.radius = 1;
    s.enemies.grid.clear(); s.enemies.grid.insert(enemy); s.stats.critChance = 1;
    const hits: { damage: number; trigger: boolean; crit: boolean }[] = [];
    s.runEvents.on('hit', e => { if (e.source.id.endsWith(':suolong')) hits.push({ damage: e.damage, trigger: !!e.source.fromTrigger, crit: e.crit }); });
    s.elapsedMs += 399; s.techniques.update(0, s.combat); const early = hits.length;
    s.elapsedMs++; s.techniques.update(0, s.combat); const first = hits.length;
    s.elapsedMs += 399; s.techniques.update(0, s.combat); const within = hits.length;
    s.elapsedMs++; s.techniques.update(0, s.combat);
    const p = b['params'];
    // 临时提高行为实体数，验证运行时气链仍受独立上限约束。
    p.count = 10; s.techniques.update(0, s.combat);
    return { early, first, within, hits, counts: b['links'].counts,
      expected: (p.damage + s.stats.maxHp * slot.source.hpDamagePct) * 0.35 * (1 + s.stats.schoolAmp.sword) * s.stats.levelDamageMul };
  });
  expect(r).toMatchObject({ early: 0, first: 1, within: 1, counts: { nodes: 5, lines: 5 } }); expect(r.hits).toHaveLength(2);
  for (const hit of r.hits) { expect(hit).toMatchObject({ trigger: true, crit: false }); expect(hit.damage).toBeCloseTo(r.expected); }
  expect(errors).toEqual([]);
});

test('锁龙持续区域：连接原功法区域，移除后不再结算', async ({ page }) => {
  await installChainPull(page, 'sword', ['luoxing_sword_array'], ['suolong']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.enemies.spawn(s.enemies.defaultDef, s.player.x + 100, s.player.y, 10000);
    const enemy = s.enemies.active[0]; enemy.hp = 1e6;
    s.enemies.grid.clear(); s.enemies.grid.insert(enemy); s.techniques.update(1, s.combat);
    const b = s.techniques['slots'].get('luoxing_sword_array')!.behavior as ZoneBehavior;
    b['clouds'][0].x = s.player.x - 200; s.techniques.advance(Infinity); s.techniques.update(1, s.combat);
    b['clouds'][1].x = s.player.x + 200;
    enemy.x = s.player.x; enemy.y = s.player.y; enemy.radius = 1; enemy.hp = 1e6;
    s.enemies.grid.clear(); s.enemies.grid.insert(enemy);
    s.elapsedMs += 400; s.techniques.update(0, s.combat); const damage = 1e6 - enemy.hp;
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'liuyun_sword', spirits: [] } } });
    s.elapsedMs += 800; s.techniques.update(0, s.combat);
    return { damage, after: 1e6 - enemy.hp, counts: b['links'].counts,
      expected: b['params'].damage * 0.35 * (1 + s.stats.schoolAmp.sword) * s.stats.levelDamageMul };
  });
  expect(r.damage).toBeCloseTo(r.expected); expect(r.after).toBeCloseTo(r.damage); expect(r.counts.lines).toBe(0);
});

test('锁龙接入真实限时周天：出手积累节点，结束/卸下后清理且不重复注册', async ({ page }) => {
  await installChainPull(page, 'sword', ['taibai_sword_art'], ['zhoutian', 'suolong']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.enemies.spawn(s.enemies.defaultDef, s.player.x, s.player.y, 10000);
    const e = s.enemies.active[0]; e.hp = 1e6; e.radius = 1;
    const source = s.techniques['slots'].get('taibai_sword_art')!.source;
    const points = [{ x: s.player.x - 100, y: s.player.y }, { x: s.player.x + 100, y: s.player.y }];
    const effect = s.effects.get('spirit:temporary-chains') as unknown as { trackerCount: number };
    let endEvents = 0; s.events.on('temporary-orbit-ended', () => endEvents++);
    s.techniques.update(0, s.combat); s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
    const active = effect.trackerCount, damage = 1e6 - e.hp;
    s.elapsedMs += 399; s.techniques.update(0, s.combat); const early = 1e6 - e.hp;
    s.elapsedMs++; s.techniques.update(0, s.combat); const twice = 1e6 - e.hp;
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'liuyun_sword', spirits: [] } } });
    const ended = effect.trackerCount;
    s.elapsedMs += 400; s.events.emit('temporary-orbit-nodes', s.combat, source, points, 14);
    return { active, ended, endEvents, final: effect.trackerCount, damage, early, twice, after: 1e6 - e.hp,
      listeners: s.events.listenerCount('temporary-orbit-nodes') };
  });
  expect(r).toMatchObject({ active: 1, ended: 0, endEvents: 1, final: 0, listeners: 1 }); expect(r.damage).toBeGreaterThan(0);
  expect(r.early).toBe(r.damage); expect(r.twice).toBeCloseTo(r.damage * 2); expect(r.after).toBe(r.twice);
});

test('归元扇形取代击退：普通40、精英20、首领0，不吃重压的击退增幅', async ({ page }) => {
  await installChainPull(page, 'body', ['bengshan_fist'], ['guiyuan']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const targets = [undefined, 'elite', 'boss'].map((rank, i) => {
      s.enemies.spawn({ ...s.enemies.defaultDef, rank: rank as 'elite' | 'boss' | undefined }, s.player.x + 80, s.player.y + (i - 1) * 25, 10000);
      const e = s.enemies.active.at(-1)!; e.hp = 1e6; e.radius = 1; return e;
    });
    const distance = () => targets.map(e => Math.hypot(e.x - s.player.x, e.y - s.player.y));
    const before = distance(); s.enemies.grid.clear(); for (const e of targets) s.enemies.grid.insert(e);
    s.techniques.update(1, s.combat);
    return distance().map((d, i) => before[i] - d);
  });
  expect(r[0]).toBeCloseTo(40); expect(r[1]).toBeCloseTo(20); expect(r[2]).toBe(0);
});

test('归元圆形范围：60个命中只吸引30名，近距离不越过玩家', async ({ page }) => {
  await installChainPull(page, 'body', ['handi_stomp'], ['guiyuan']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    for (let i = 0; i < 60; i++) { s.enemies.spawn(s.enemies.defaultDef, s.player.x + (i === 0 ? 10 : 80), s.player.y, 10000);
      const e = s.enemies.active.at(-1)!; e.hp = 1e6; e.radius = 1; }
    const before = s.enemies.active.map(e => e.x); s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
    s.techniques.update(1, s.combat);
    return { moved: s.enemies.active.filter((e, i) => e.x !== before[i]).length,
      overshot: s.enemies.active.some(e => e.x < s.player.x) };
  });
  expect(r).toEqual({ moved: 30, overshot: false });
});

test('归元持续区域：外25像素吸引25px/s，精英减半、首领/内圈无效', async ({ page }) => {
  const errors = collectErrors(page); await installChainPull(page, 'poison', ['wanzhang_poison_art'], ['guiyuan']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const targets = [[70, 0, undefined], [0, 70, 'elite'], [-70, 0, 'boss'], [30, 0, undefined]].map(([dx, dy, rank]) => {
      s.enemies.spawn({ ...s.enemies.defaultDef, rank: rank as 'elite' | 'boss' | undefined }, s.player.x + Number(dx), s.player.y + Number(dy), 10000);
      const e = s.enemies.active.at(-1)!; e.hp = 1e6; e.radius = 1; return e;
    });
    s.enemies.grid.clear(); for (const e of targets) s.enemies.grid.insert(e); s.techniques.update(1, s.combat);
    const b = s.techniques['slots'].get('wanzhang_poison_art')!.behavior as ZoneBehavior;
    Object.assign(b['clouds'][0], { x: s.player.x, y: s.player.y });
    const before = targets.map(e => Math.hypot(e.x - s.player.x, e.y - s.player.y));
    s.elapsedMs += 1000; s.techniques.update(1, s.combat);
    return targets.map((e, i) => before[i] - Math.hypot(e.x - s.player.x, e.y - s.player.y));
  });
  expect(r[0]).toBeCloseTo(25); expect(r[1]).toBeCloseTo(12.5); expect(r[2]).toBe(0); expect(r[3]).toBe(0); expect(errors).toEqual([]);
});
