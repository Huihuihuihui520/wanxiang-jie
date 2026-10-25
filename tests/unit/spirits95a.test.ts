import { expect, it } from 'vitest';
import { SPIRITS_BY_ID } from '../../src/data/spirits';
import { TAIBAI_SWORD_ART, WANZHANG_POISON_ART } from '../../src/data/techniques';
import { CATALOG } from '../../src/game/catalog';
import { effectiveAttack } from '../../src/systems/attackParams';
import { createBuild, socketBlocker } from '../../src/systems/build';
import { rollChestOffers } from '../../src/systems/chestRewards';
import { createRng } from '../../src/systems/rng';
import { orbitExpired, orbitRetirement } from '../../src/systems/temporaryOrbit';

it('周天跨来源最多6个，4000ms到期不补发', () => {
  const queue: number[] = [];
  for (let i = 0; i < 30; i++) { for (const old of orbitRetirement(queue)) queue.splice(queue.indexOf(old), 1); queue.push(i); expect(queue.length).toBeLessThanOrEqual(6); }
  expect(queue).toEqual([24, 25, 26, 27, 28, 29]);
  expect(orbitRetirement([1, 2, 3, 4, 5], 3)).toEqual([1, 2]);
  expect(orbitExpired(4999, 1000, 4000)).toBe(false); expect(orbitExpired(5000, 1000, 4000)).toBe(true);
});
it('周天保留原出手冷却并支持毒云半径与区域标签转换', () => {
  const r = effectiveAttack(WANZHANG_POISON_ART, 1, { spirits: [SPIRITS_BY_ID.zhoutian], nascent: false })!;
  expect(r.params).toMatchObject({ kind: 'orbit', count: 1, radius: 110 });
  expect(r.tags).toContain('orbit'); expect(r.tags).not.toContain('zone');
  expect(r.extras.zhoutian).toMatchObject({ lifetimeMs: 4000, cooldownMs: 1800, zoneRadius: 75 });
});
it('惊鸿保留飞行物标签、350ms悬停、速度3倍与命中+2；连珠最后改为1次命中', () => {
  const a = effectiveAttack(TAIBAI_SWORD_ART, 1, { spirits: [SPIRITS_BY_ID.jinghong], nascent: false })!;
  expect(a.params).toMatchObject({ kind: 'projectile', cooldownMs: 1320, speed: 2700, pierce: 3 });
  expect(a.extras.flash).toEqual({ holdMs: 350 }); expect(a.tags).toContain('missile');
  const b = effectiveAttack(TAIBAI_SWORD_ART, 1, { spirits: [SPIRITS_BY_ID.jinghong, SPIRITS_BY_ID.lianzhu], nascent: false })!;
  expect(b.params).toMatchObject({ pierce: 0 });
});
it('惊鸿只装剑专精兼容法宝，同一法宝主要形态互斥', () => {
  const s = { ...createBuild('sword', 'taibai_sword_art', 'liuyun_sword'), realm: 'jindan' as const, second: 'specialist' as const };
  expect(socketBlocker(s, 'main', 'jinghong', CATALOG)).toBeNull();
  expect(socketBlocker({ ...s, second: undefined }, 'main', 'jinghong', CATALOG)).not.toBeNull();
  expect(socketBlocker({ ...s, treasures: { main: { id: 'liuyun_sword', spirits: ['zhoutian'] } } }, 'main', 'jinghong', CATALOG)).not.toBeNull();
});
it('护宝阵只给器灵且不重复；无器灵可给时与普通宝箱结果相同', () => {
  const s = { ...createBuild('sword', 'taibai_sword_art', 'liuyun_sword'), realm: 'jindan' as const, second: 'specialist' as const };
  const offers = rollChestOffers(s, CATALOG, createRng(42), 3, true);
  expect(offers).toHaveLength(3); expect(offers.every(o => o.kind === 'spirit')).toBe(true);
  expect(new Set(offers.map(o => o.id)).size).toBe(3);
  const exhausted = { ...s, reserve: Object.keys(CATALOG.spirits) };
  expect(rollChestOffers(exhausted, CATALOG, createRng(42), 3, true))
    .toEqual(rollChestOffers(exhausted, CATALOG, createRng(42)));
});
