import { describe, expect, it } from 'vitest';
import { ELEMENTS_ORDER } from '../../src/data/elements';
import { createRng, generateDynamicSeed, normalizeSeed, parseSeedFromSearch, resolveRunSeed } from '../../src/systems/rng';
import { rollStarterChoices } from '../../src/systems/shop';

describe('随机数与动态种子', () => {
  it('相同种子产生相同序列', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
  });

  it('取值在 [0, 1) 内', () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('normalizeSeed 规范化为无符号 32 位整数', () => {
    expect(normalizeSeed(0)).toBe(0);
    expect(normalizeSeed(20260601)).toBe(20260601);
    expect(normalizeSeed(-1)).toBe(0xffffffff);
    expect(normalizeSeed(42.9)).toBe(42);
  });

  it('parseSeedFromSearch 正确解析或拒绝查询参数', () => {
    expect(parseSeedFromSearch('?seed=12345')).toBe(12345);
    expect(parseSeedFromSearch('?foo=1&seed=0&bar=2')).toBe(0);
    expect(parseSeedFromSearch('?seed=-7')).toBe(normalizeSeed(-7));
    expect(parseSeedFromSearch('')).toBeNull();
    expect(parseSeedFromSearch('?foo=bar')).toBeNull();
    expect(parseSeedFromSearch('?seed=')).toBeNull();
    expect(parseSeedFromSearch('?seed=abc')).toBeNull();
    expect(parseSeedFromSearch('?seed=12.34')).toBeNull();
    expect(parseSeedFromSearch('?seed=9007199254740993')).toBeNull();
  });

  it('generateDynamicSeed 避免同毫秒重开碰撞并生成不同种子', () => {
    const s1 = generateDynamicSeed(undefined, 1700000000000, 0.25);
    const s2 = generateDynamicSeed(s1, 1700000000000, 0.25);
    const s3 = generateDynamicSeed(s1, 1700000000000, 0.75);
    expect(s2).not.toBe(s1);
    expect(s3).not.toBe(s1);
  });

  it('resolveRunSeed 优先级为 explicitSeed > URL ?seed= > 动态种子', () => {
    expect(resolveRunSeed({ explicitSeed: 99, search: '?seed=123', nowMs: 1000, randomUnit: 0.5 })).toBe(99);
    expect(resolveRunSeed({ search: '?seed=123', nowMs: 1000, randomUnit: 0.5 })).toBe(123);
    const dyn = resolveRunSeed({ search: '?seed=bad', previousSeed: 123, nowMs: 1000, randomUnit: 0.5 });
    expect(dyn).toBe(generateDynamicSeed(123, 1000, 0.5));
  });

  it('连续动态种子能产生多样化初始三招式与随机五行', () => {
    const elements = new Set<string>();
    const combos = new Set<string>();
    let prev: number | undefined;
    for (let i = 0; i < 20; i++) {
      const seed = resolveRunSeed({ previousSeed: prev, nowMs: 1700000000000 + i * 17, randomUnit: (i * 0.137 + 0.05) % 1 });
      prev = seed;
      const rng = createRng(seed);
      const choices = rollStarterChoices(rng).map((c) => c.id).join(',');
      const el = ELEMENTS_ORDER[Math.floor(rng() * ELEMENTS_ORDER.length)];
      combos.add(choices);
      elements.add(el);
    }
    expect(combos.size).toBeGreaterThan(3);
    expect(elements.size).toBeGreaterThan(2);
  });
});
