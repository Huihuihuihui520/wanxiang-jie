import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/config/limits';
import { acquirePoolSlot, type PoolableSlot } from '../../src/systems/poolEvict';

interface MockProj extends PoolableSlot {
  readonly id: number;
  isDerived: boolean;
}

describe('投射物对象池满载回收与性能上限守恒', () => {
  it('冻结硬上限：己方投射物上限 160、敌方弹幕上限 120', () => {
    expect(LIMITS.maxProjectiles).toBe(160);
    expect(LIMITS.maxEnemyBullets).toBe(120);
  });

  it('连续生成 500 发弹道时，160 上限池始终保持活跃队列零泄漏且无重复引用', () => {
    const cap = LIMITS.maxProjectiles;
    const pool: MockProj[] = Array.from({ length: cap }, (_, id) => ({
      id,
      active: false,
      isDerived: false,
    }));
    const activeList: MockProj[] = [];

    for (let i = 0; i < 500; i++) {
      const { slot, evicted } = acquirePoolSlot(pool, activeList, (s) => s.isDerived);
      expect(slot).not.toBeNull();
      expect(evicted).toBe(i >= cap);
      slot!.active = true;
      slot!.isDerived = i % 3 !== 0;

      const uniqueIds = new Set(activeList.map((s) => s.id));
      expect(activeList.length).toBe(Math.min(cap, i + 1));
      expect(uniqueIds.size).toBe(activeList.length);
      expect(pool.filter((s) => s.active).every((s) => uniqueIds.has(s.id))).toBe(true);
    }
  });

  it('池满回收时优先按 FIFO 淘汰最早的衍生弹幕而非主功法本体', () => {
    const pool: MockProj[] = [
      { id: 0, active: true, isDerived: false },
      { id: 1, active: true, isDerived: true },
      { id: 2, active: true, isDerived: true },
      { id: 3, active: true, isDerived: false },
    ];
    const activeList: MockProj[] = [pool[0], pool[1], pool[2], pool[3]];

    const res = acquirePoolSlot(pool, activeList, (s) => s.isDerived);
    expect(res.evicted).toBe(true);
    expect(res.slot?.id).toBe(1);
    expect(activeList.map((s) => s.id)).toEqual([0, 2, 3, 1]);
  });
});
