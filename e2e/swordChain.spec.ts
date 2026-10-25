import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, reportFailures } from './helpers';
import { installSwordBranch } from './swordBranchHelpers';

reportFailures();

for (const scenario of [
  { realm: 'jindan', rank: 'boss', level: 1, bounce: true, expected: 1 },
  { realm: 'yuanying', rank: undefined, level: 1, bounce: false, expected: 1 },
  { realm: 'yuanying', rank: 'elite', level: 1, bounce: false, expected: 2 },
  { realm: 'yuanying', rank: 'boss', level: 1, bounce: true, expected: 2 },
  { realm: 'yuanying', rank: 'boss', level: 5, bounce: false, expected: 2 },
] as const) {
  test(`连锁 ${scenario.realm}/${scenario.rank ?? 'normal'}/L${scenario.level}/连珠${scenario.bounce}：真实投射物往返、250ms与单波两次上限`, async ({ page }) => {
    const errors = collectErrors(page);
    await installSwordBranch(page, 'sword_chain', scenario.realm, scenario.level, scenario.bounce ? ['lianzhu'] : []);
    const r = await page.evaluate(({ rank }) => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      s.enemies.spawn({ ...s.enemies.defaultDef, rank, xpValue: 0 }, s.player.x + 80, s.player.y, 10000);
      const target = s.enemies.active.at(-1)!;
      s.enemies.grid.clear(); s.enemies.grid.insert(target);
      const hits: { at: number; damage: number }[] = [];
      const off = s.runEvents.on('hit', e => { if (e.source.id === 'taibai_sword_art' && e.enemy === target) hits.push({ at: s.elapsedMs, damage: e.damage }); });
      s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
      const items = s.projectiles as unknown as { items: { alive: boolean; source: { id: string } | null; bouncesLeft: number }[] };
      const initialBounces = items.items.filter(p => p.alive && p.source?.id === 'taibai_sword_art').map(p => p.bouncesLeft);
      for (let i = 0; i < 180; i++) { s.elapsedMs += 16; s.projectiles.update(0.016, s.combat); }
      off(); return { hits, initialBounces, alive: items.items.filter(p => p.alive && p.source?.id === 'taibai_sword_art').length };
    }, { rank: scenario.rank });
    expect(r.hits).toHaveLength(scenario.expected);
    expect(r.initialBounces.every(n => n <= 4)).toBe(true); expect(r.alive).toBe(0);
    if (scenario.expected === 2 && scenario.level === 1) {
      expect(r.hits[1].at - r.hits[0].at).toBeGreaterThanOrEqual(250);
      expect(r.hits[1].damage / r.hits[0].damage).toBeCloseTo(0.75);
    }
    expect(errors).toEqual([]);
  });
}

test('连锁往返不命中对象池新生命，取消分支立即终止待返程弹丸', async ({ page }) => {
  const errors = collectErrors(page);
  await installSwordBranch(page, 'sword_chain', 'yuanying', 1, ['lianzhu']);
  const r = await page.evaluate(() => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    const spawn = () => { s.enemies.spawn({ ...s.enemies.defaultDef, rank: 'boss', xpValue: 0 }, s.player.x + 80, s.player.y, 10000); return s.enemies.active.at(-1)!; };
    const first = spawn(); s.enemies.grid.clear(); s.enemies.grid.insert(first);
    s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
    for (let i = 0; i < 5; i++) { s.elapsedMs += 16; s.projectiles.update(0.016, s.combat); }
    const firstHit = first.maxHp - first.hp;
    s.combat.hitEnemy(first, first.hp * 2, { id: 'cleanup', school: 'sword', source: 'trigger', fromTrigger: true,
      hpDamagePct: 0, color: 0, poisonStacks: 0, poisonSource: 0 });
    const next = spawn(); s.enemies.grid.clear(); s.enemies.grid.insert(next);
    for (let i = 0; i < 100; i++) { s.elapsedMs += 16; s.projectiles.update(0.016, s.combat); }
    const recycledDamage = next.maxHp - next.hp;
    s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
    for (let i = 0; i < 5; i++) { s.elapsedMs += 16; s.projectiles.update(0.016, s.combat); }
    const beforeDisable = next.hp;
    s.debugSetBuild({ ...s.build, branch: undefined });
    for (let i = 0; i < 100; i++) { s.elapsedMs += 16; s.projectiles.update(0.016, s.combat); }
    return { firstHit, recycledDamage, afterDisable: beforeDisable - next.hp };
  });
  expect(r.firstHit).toBeGreaterThan(0); expect(r.recycledDamage).toBe(0); expect(r.afterDisable).toBe(0);
  expect(errors).toEqual([]);
});
