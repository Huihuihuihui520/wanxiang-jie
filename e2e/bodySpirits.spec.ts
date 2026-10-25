import { expect, test, type Page } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, openGame, reportFailures } from './helpers';

reportFailures();
async function install(page: Page, spirits: string[], techniques = ['bengshan_fist'], branch?: string) {
  await openGame(page, 'body');
  await page.evaluate(({ spirits, techniques, branch }) => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.techniques.destroy(); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, second: 'specialist', realm: 'jindan', branch,
      techniques: techniques.map(id => ({ id, level: 1 })), treasures: { main: { id: 'iron_gauntlet', spirits } } });
    s.stats.critChance = 0;
  }, { spirits, techniques, branch });
}
test('山岳：方印角落命中、背后不命中，完整伤害135%，定身500ms/2秒且精英首领只减速', async ({ page }) => {
  const errors = collectErrors(page); await install(page, ['shanyue']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.combat.addKnockbackModifier(() => 0); // 此例只测形状与定身间隔，避免击退改变后续索敌方向。
    const spawn = (dx: number, dy: number, rank?: 'elite' | 'boss') => {
      s.enemies.spawn({ ...s.enemies.defaultDef, rank, xpValue: 0 }, s.player.x + dx, s.player.y + dy, 10000);
      const e = s.enemies.active.at(-1)!; e.hp = 1e6; e.radius = 1; return e;
    };
    const aim = spawn(20, 0), corner = spawn(139, 69), back = spawn(-100, 0), elite = spawn(100, -30, 'elite'), boss = spawn(100, 30, 'boss');
    s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
    // 实际源参数直接从TechniqueSystem读取，避免把气血系数和被动倍率算两遍。
    const slot = s.techniques['slots'].get('bengshan_fist')!;
    const p = (slot.behavior as unknown as { params: { damage: number } }).params;
    const expected = (p.damage + s.stats.maxHp * (slot.source.hpDamagePct + s.stats.bodyHpDamagePct))
      * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul * (1 + s.stats.directDamagePct) * 1.35;
    s.techniques.update(1, s.combat);
    const first = { damage: 1e6 - aim.hp, corner: corner.hp < 1e6, back: back.hp, root: aim.debuffs.rootMs,
      eliteRoot: elite.debuffs.rootMs, eliteSlow: elite.debuffs.slowPct, bossRoot: boss.debuffs.rootMs, bossSlow: boss.debuffs.slowPct };
    aim.debuffs.rootMs = 0; s.elapsedMs += 1999; s.techniques.advance(Infinity); s.techniques.update(1, s.combat); const early = aim.debuffs.rootMs;
    s.elapsedMs++; s.techniques.advance(Infinity); s.techniques.update(1, s.combat);
    return { first, early, next: aim.debuffs.rootMs, expected };
  });
  expect(r.first.damage).toBeCloseTo(r.expected); expect(r.first).toMatchObject({ corner: true, back: 1e6, root: 500,
    eliteRoot: 0, eliteSlow: 0.3, bossRoot: 0, bossSlow: 0.3 });
  expect(r.early).toBe(0); expect(r.next).toBe(500); expect(errors).toEqual([]);
});

test('山岳支持圆形范围功法，移除后恢复圆形命中', async ({ page }) => {
  await install(page, ['shanyue'], ['handi_stomp']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const targets = [50, -80].map(dx => {
      s.enemies.spawn(s.enemies.defaultDef, s.player.x + dx, s.player.y, 10000);
      const e = s.enemies.active.at(-1)!; e.hp = 1e6; e.radius = 1; return e;
    });
    s.enemies.grid.clear(); for (const e of targets) s.enemies.grid.insert(e);
    s.techniques.update(1, s.combat); const first = targets.map(e => e.hp < 1e6);
    s.debugSetBuild({ ...s.build, treasures: { main: { id: 'iron_gauntlet', spirits: [] } } });
    s.techniques.advance(Infinity); s.techniques.update(1, s.combat);
    return { first, circular: targets[1].hp < 1e6 };
  });
  expect(r.first).toEqual([true, false]); expect(r.circular).toBe(true);
});

test('山岳不增幅同法宝上不兼容的裂地罡风', async ({ page }) => {
  await install(page, ['shanyue'], ['bengshan_fist', 'liedi_gale']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.enemies.spawn(s.enemies.defaultDef, s.player.x + 200, s.player.y, 10000);
    const e = s.enemies.active[0]; e.hp = 1e6;
    const source = s.techniques['slots'].get('liedi_gale')!.source;
    const expected = (10 + s.stats.maxHp * (source.hpDamagePct + s.stats.bodyHpDamagePct))
      * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul * (1 + s.stats.directDamagePct);
    s.combat.hitEnemy(e, 10, source);
    return { damage: 1e6 - e.hp, expected };
  });
  expect(r.damage).toBeCloseTo(r.expected);
});

test('怒目：出手先震慑、反震也震慑；同目标2秒，冲击波60/30且5次预算无递归', async ({ page }) => {
  const errors = collectErrors(page); await install(page, ['numu'], ['bengshan_fist'], 'body_counter');
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const spawn = (dx: number, dy = 0, hp = 1e6, rank?: 'elite' | 'boss') => {
      s.enemies.spawn({ ...s.enemies.defaultDef, xpValue: 0, rank }, s.player.x + dx, s.player.y + dy, 10000);
      const e = s.enemies.active.at(-1)!; e.hp = hp; e.radius = 2; return e;
    };
    const first = spawn(60), edge = spawn(170), elite = spawn(150, 10, 1e6, 'elite'), boss = spawn(150, -10, 1e6, 'boss');
    s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
    s.techniques.update(1, s.combat); const roots = [first, edge, elite, boss].map(e => e.debuffs.rootMs);
    edge.debuffs.rootMs = 0; s.elapsedMs += 1999; s.techniques.advance(Infinity); s.techniques.update(1, s.combat); const early = edge.debuffs.rootMs;
    s.elapsedMs++; s.runEvents.emit('hurt', { amount: 1, hpLost: 0, contact: true }); const counter = edge.debuffs.rootMs;
    // 独立窗口，普通敌人死亡才触发，冲击波击杀不递归。
    s.debugKillAll(); s.elapsedMs += 1000;
    const victims = Array.from({ length: 8 }, (_, i) => spawn(130 * Math.cos(i * Math.PI / 4), 130 * Math.sin(i * Math.PI / 4), 1));
    const sentinels = victims.map(e => spawn(e.x - s.player.x, e.y - s.player.y));
    let waves = 0; const flags: boolean[] = [], damage: number[] = [];
    s.runEvents.on('hit', e => { if (sentinels.includes(e.enemy) && e.source.id === 'spirit:numu') {
      waves++; damage.push(e.damage); flags.push(!!e.source.fromTrigger && !e.crit); } });
    const source = { id: 'bengshan_fist', school: 'body' as const, source: 'direct' as const, color: 0, hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 };
    // 只做出手的范围震慑，随后逐个直伤击杀，以精确测量5次预算。
    s.runEvents.emit('hurt', { amount: 1, hpLost: 0, contact: true });
    for (const e of victims) s.combat.hitEnemy(e, 1e7, source);
    return { roots, early, counter, waves, flags, damage, expected: 30 * (1 + s.stats.schoolAmp.body) * s.stats.levelDamageMul };
  });
  expect(r.roots).toEqual([300, 300, 0, 0]); expect(r.early).toBe(0); expect(r.counter).toBe(300);
  expect(r.waves).toBe(5); expect(r.flags.every(Boolean)).toBe(true); expect(errors).toEqual([]);
  for (const damage of r.damage) expect(damage).toBeCloseTo(r.expected);
});
