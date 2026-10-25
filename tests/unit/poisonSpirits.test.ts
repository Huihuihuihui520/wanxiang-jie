import { expect, it } from 'vitest';
import { SPIRITS_BY_ID } from '../../src/data/spirits';
import { WANZHANG_POISON_ART } from '../../src/data/techniques';
import { CATALOG } from '../../src/game/catalog';
import { effectiveAttack } from '../../src/systems/attackParams';
import { createBuild, socketBlocker } from '../../src/systems/build';
import { canMergeClouds, crawl, dewQueue, refreshedPoisonMs, reservePoisonPearl, swarmTarget } from '../../src/systems/poisonSpirits';

it('噬魂追最高有效毒层；同层选最近，无目标为空，75px/s且不越过目标', () => {
  const near = { x: 20, y: 0, poison: { stacks: 10, ms: 100 } }, high = { x: 200, y: 0, poison: { stacks: 20, ms: 100 } };
  expect(swarmTarget({ x: 0, y: 0 }, [near, high])).toBe(high);
  expect(swarmTarget({ x: 0, y: 0 }, [near, { ...high, poison: { stacks: 20, ms: 0 } }])).toBe(near);
  expect(swarmTarget({ x: 0, y: 0 }, [])).toBeNull();
  expect(crawl({ x: 0, y: 0 }, high, 75, 1000)).toEqual({ x: 75, y: 0 });
  expect(crawl({ x: 0, y: 0 }, near, 75, 1000)).toEqual({ x: 20, y: 0 });
});
it('母云全场最多3团，已存在母云吸收云团不增加数量；频率1.3、半径1.4', () => {
  for (let n = 0; n < 3; n++) expect(canMergeClouds(n, false)).toBe(true);
  expect(canMergeClouds(3, false)).toBe(false); expect(canMergeClouds(3, true)).toBe(true);
  expect(SPIRITS_BY_ID.shihun.rule).toEqual({ kind: 'swarm', speed: 75, radiusMul: 1.4, frequencyMul: 1.3 });
});
it('凝露毒珠和待结束记录均有6容量，满时替换最旧', () => {
  const pearls: number[] = []; let pending: number[] = [];
  for (let i = 0; i < 20; i++) { reservePoisonPearl(pearls); pearls.push(i); pending = dewQueue(pending, i); expect(pearls.length).toBeLessThanOrEqual(6); }
  expect(pearls).toEqual([14, 15, 16, 17, 18, 19]); expect(pending).toEqual(pearls);
  expect(SPIRITS_BY_ID.ninglu.rule).toMatchObject({ lifetimeMs: 5000, stacks: 10, refreshRadius: 150 });
});
it('只刷新有效毒，保留更长延时，不复活到期毒层', () => {
  expect(refreshedPoisonMs({ stacks: 7, ms: 100, sources: 1 }, 4000)).toBe(4000);
  expect(refreshedPoisonMs({ stacks: 7, ms: 6000, sources: 1 }, 4000)).toBe(6000);
  expect(refreshedPoisonMs({ stacks: 20, ms: 0, sources: 1 }, 4000)).toBe(0);
});
it('噬魂与凝露传入最终区域行为，专精兼容和主要形态互斥', () => {
  const r = effectiveAttack(WANZHANG_POISON_ART, 1, { spirits: [SPIRITS_BY_ID.shihun, SPIRITS_BY_ID.ninglu], nascent: false })!;
  expect(r.extras.swarm).toMatchObject({ speed: 75 }); expect(r.extras.dew).toMatchObject({ lifetimeMs: 5000 });
  const b = { ...createBuild('poison', 'wanzhang_poison_art', 'wucai_banner'), second: 'specialist' as const, realm: 'jindan' as const };
  expect(socketBlocker(b, 'main', 'shihun', CATALOG)).toBeNull();
  expect(socketBlocker({ ...b, second: undefined }, 'main', 'shihun', CATALOG)).not.toBeNull();
  expect(socketBlocker({ ...b, treasures: { main: { id: 'wucai_banner', spirits: ['zhoutian'] } } }, 'main', 'shihun', CATALOG)).not.toBeNull();
});
