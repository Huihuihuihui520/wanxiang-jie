import { expect, test } from '@playwright/test';
import type { Zone } from '../src/game/ZonePool';
import { collectErrors, reportFailures } from './helpers';
import { installPoisonBranch } from './poisonBranchHelpers';

reportFailures();
for (const realm of ['jindan', 'yuanying'] as const) test(`毒径 ${realm}：真实移动闭环、泥潭、站立属性、30段与6秒回收`, async ({ page }) => {
  const errors = collectErrors(page); await installPoisonBranch(page, 'poison_trail', realm);
  const r = await page.evaluate(() => {
    const { scene: s, spawn } = window.__poisonSetup__!([]);
    const x = s.player.x, y = s.player.y;
    const move = (dx: number, dy: number, ms: number) => {
      s.elapsedMs += ms; s.player.setPosition(x + dx, y + dy); s.techniques.update(ms, s.combat); s.effects.update(ms);
    };
    const speed = s.stats.moveSpeed;
    move(-35, 0, 1); move(0, 0, 100); move(140, 0, 600); move(140, 140, 600); move(0, 140, 600);
    const target = spawn(70, -70); // 玩家当前在左下角，故相对坐标指向圈内中心。
    let mud: { damage: number; stacks: number; crit: boolean; trigger: boolean } | undefined;
    s.runEvents.on('hit', e => { if (e.source.id === 'poison_trail:mud' && e.enemy === target)
      mud = { damage: e.damage, stacks: e.enemy.poison.stacks, crit: e.crit, trigger: !!e.source.fromTrigger }; });
    move(0, 0, 600);
    const standing = { speed: s.stats.moveSpeed, dr: s.stats.damageReduction };
    s.hp = 10; move(0, 0, 500); const healed = s.hp;
    type Inspect = { trail: Zone[]; counts: { trail: number } };
    const slots = s.techniques as unknown as { slots: Map<string, { behavior: Inspect }> };
    const behavior = slots.slots.get('wanzhang_poison_art')!.behavior;
    const grown = Math.max(...behavior.trail.map(z => z.radius));
    for (let i = 1; i <= 40; i++) move(i * 36, 0, 20);
    const count = behavior.counts.trail;
    // 静止推进真实时间，所有毒径到期并撤销站立属性。
    move(2000, 0, 1); move(2000, 0, 6001);
    const expired = behavior.counts.trail, finalSpeed = s.stats.moveSpeed;
    s.debugSetBuild({ ...s.build, branch: 'poison_contagion' });
    return { mud, standing, healed, grown, count, expired, finalSpeed, speed,
      drAfter: s.stats.damageReduction, mul: (1 + s.stats.schoolAmp.poison) * s.stats.levelDamageMul };
  });
  expect(r.mud).toMatchObject({ stacks: 6, crit: false, trigger: true });
  expect(r.mud!.damage).toBeCloseTo((realm === 'yuanying' ? 70 : 35) * r.mul);
  expect(r.standing.speed).toBeCloseTo(r.speed * 1.15); expect(r.standing.dr).toBe(realm === 'yuanying' ? 0.25 : 0);
  expect(r.healed).toBe(realm === 'yuanying' ? 11 : 10); expect(r.grown).toBeGreaterThanOrEqual(40);
  if (realm === 'yuanying') expect(r.grown).toBeGreaterThan(40);
  expect(r.count).toBe(30); expect(r.expired).toBe(0); expect(r.finalSpeed).toBe(r.speed); expect(r.drAfter).toBe(0);
  expect(errors).toEqual([]);
});
