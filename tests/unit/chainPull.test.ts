import { expect, it } from 'vitest';
import { SPIRITS_BY_ID } from '../../src/data/spirits';
import { TAIBAI_SWORD_ART, WANZHANG_POISON_ART } from '../../src/data/techniques';
import { effectiveAttack } from '../../src/systems/attackParams';
import { admitPull, chainNodes, chainSegments, onZoneEdge, pullRequest } from '../../src/systems/chainPull';

it('锁龙最多5个唯一节点、5条邻近线，不生成零长或重复边', () => {
  const nodes = Array.from({ length: 20 }, (_, i) => ({ x: i * 10, y: i % 2 * 20 }));
  expect(chainNodes(nodes)).toHaveLength(5); expect(chainNodes([nodes[0], nodes[0]])).toHaveLength(1);
  const edges = chainSegments(nodes); expect(edges).toHaveLength(5);
  expect(new Set(edges.map(e => `${e.a.x}:${e.b.x}`)).size).toBe(5);
  expect(edges.every(e => nodes.slice(0, 5).includes(e.a) && nodes.slice(0, 5).includes(e.b))).toBe(true);
  expect(chainSegments(nodes.slice(0, 2))).toHaveLength(1); expect(chainSegments([nodes[0], nodes[0]])).toHaveLength(0);
});
it('锁龙连接孤立节点，使用最短连通骨架和少量近边，避免两两全连', () => {
  const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1000, y: 0 }];
  const edges = chainSegments(points);
  expect(edges.some(e => e.a === points[4] || e.b === points[4])).toBe(true); expect(edges.length).toBe(5);
});
it('归元跨功法每帧30名，同一目标不重复吸引；下一帧与新生命代次独立', () => {
  const b = { at: -1, seen: new Set<string>() };
  for (let i = 0; i < 30; i++) expect(admitPull(b, 1000, `${i}:1`)).toBe(true);
  expect(admitPull(b, 1000, '31:1')).toBe(false); expect(admitPull(b, 1000, '0:1')).toBe(false);
  expect(admitPull(b, 1001, '0:1')).toBe(true); expect(admitPull(b, 1001, '0:1')).toBe(false);
  expect(admitPull(b, 1001, '0:2')).toBe(true); expect(b.seen.size).toBe(2);
});
it('归元请求避免越过中心，精英交给唯一位移入口减半，首领请求为0', () => {
  expect(pullRequest(80, 'normal', 40)).toBe(40); expect(pullRequest(10, 'normal', 40)).toBe(10);
  expect(pullRequest(80, 'elite', 40) / 2).toBe(20); expect(pullRequest(10, 'elite', 40) / 2).toBe(10);
  expect(pullRequest(80, 'boss', 40)).toBe(0);
  expect(onZoneEdge(49.9, 75, 10, 25)).toBe(false); expect(onZoneEdge(50, 75, 10, 25)).toBe(true);
  expect(onZoneEdge(85, 75, 10, 25)).toBe(true); expect(onZoneEdge(85.01, 75, 10, 25)).toBe(false);
});
it('最终形态兼容：周天后允许锁龙，飞行物不允许；持续区域允许两种修饰', () => {
  const a = effectiveAttack(TAIBAI_SWORD_ART, 1, { spirits: [SPIRITS_BY_ID.suolong], nascent: false })!;
  expect(a.extras.chain).toBeUndefined();
  const b = effectiveAttack(TAIBAI_SWORD_ART, 1, { spirits: [SPIRITS_BY_ID.zhoutian, SPIRITS_BY_ID.suolong], nascent: false })!;
  expect(b.extras.chain).toMatchObject({ damageMul: 0.35, intervalMs: 400, width: 12 });
  const c = effectiveAttack(WANZHANG_POISON_ART, 1, { spirits: [SPIRITS_BY_ID.suolong, SPIRITS_BY_ID.guiyuan], nascent: false })!;
  expect(c.extras.pull).toMatchObject({ distance: 40, zoneSpeed: 25 }); expect(c.extras.chain).toBeDefined();
});
