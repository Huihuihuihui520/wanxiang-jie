import { describe, expect, it } from 'vitest';
import { BRANCH_PARAMS } from '../../src/data/branches';
import { WANZHANG_POISON_ART } from '../../src/data/techniques';
import { effectiveAttack } from '../../src/systems/attackParams';
import { appendTrailPoint, inPoisonMud, poisonTrailLoop, poisonTrailRadius, reservePoisonMud } from '../../src/systems/poisonTrail';
import { passCooldown } from '../../src/systems/rateLimit';

describe('毒径分支', () => {
  it('宽80、持续6秒、30段；元婴两侧缓慢扩张并受寿命约束', () => {
    const attack = effectiveAttack(WANZHANG_POISON_ART, 1, { branch: 'poison_trail', nascent: true, spirits: [] })!;
    expect(attack.params).toMatchObject({ kind: 'zone', trail: { radius: 40, lifetimeMs: 6000, maxActive: 30 } });
    expect(attack.extras.poisonTrail).toEqual({ nascent: true });
    expect(poisonTrailRadius(3000, false)).toBe(40); expect(poisonTrailRadius(3000, true)).toBe(55);
    expect(poisonTrailRadius(100000, true)).toBe(70);
    let points: { x: number; y: number; atMs: number }[] = [];
    for (let i = 0; i < 100; i++) points = appendTrailPoint(points, { x: i, y: 0, atMs: i });
    expect(points).toHaveLength(30); expect(points[0].x).toBe(70);
  });
  it('2秒前路径首尾相接与线段交叉生成多边形，拒绝共线折返和抖动', () => {
    const square = [{ x: 0, y: 0, atMs: 0 }, { x: 140, y: 0, atMs: 600 }, { x: 140, y: 140, atMs: 1200 }, { x: 0, y: 140, atMs: 1800 }];
    const closed = poisonTrailLoop(square, { x: 0, y: 0, atMs: 2400 })!;
    expect(closed.length).toBeGreaterThanOrEqual(3); expect(inPoisonMud(closed, 70, 70)).toBe(true);
    expect(inPoisonMud(closed, 250, 70)).toBe(false); expect(inPoisonMud(closed, 141, 70, 2)).toBe(true);
    expect(poisonTrailLoop(square, { x: 0, y: 0, atMs: 1999 })).toBeNull();
    expect(poisonTrailLoop(square.map(p => ({ ...p, y: 0 })), { x: 0, y: 0, atMs: 2400 })).toBeNull();
    const cross = poisonTrailLoop(square, { x: 70, y: -50, atMs: 2400 })!;
    expect(cross.length).toBeGreaterThanOrEqual(3); expect(inPoisonMud(cross, 100, 70)).toBe(true);
  });
  it('泥潭最多三片，超额替换最旧；任意闭环共用2秒间隔', () => {
    const muds: number[] = [], retired: number[] = [];
    for (let i = 0; i < 12; i++) { const old = reservePoisonMud(muds); if (old !== undefined) retired.push(old); muds.push(i); expect(muds.length).toBeLessThanOrEqual(3); }
    expect(muds).toEqual([9, 10, 11]); expect(retired).toHaveLength(9);
    const cd = { readyAtMs: 0 }, interval = BRANCH_PARAMS.poison_trail.mudIntervalMs;
    expect(passCooldown(cd, 1000, interval)).toBe(true); expect(passCooldown(cd, 2999, interval)).toBe(false);
    expect(passCooldown(cd, 3000, interval)).toBe(true);
  });
});
