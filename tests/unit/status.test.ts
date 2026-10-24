import { describe, expect, it } from 'vitest';
import { STATUS_PARAMS as P } from '../../src/data/statuses';
import { applyStatus, copyStatus, createStatusState, hasStatus, isArmorBroken, isParalyzed, tickStatus } from '../../src/systems/status';

describe('状态系统', () => {
  it('灼烧不叠层，刷新时间并取较高每秒伤害', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'burn', chance: 1, value: 4 }, P);
    applyStatus(s, { status: 'burn', chance: 1, value: 2 }, P);
    expect(s.burnDps).toBe(4);
    expect(tickStatus(s, 1000, P)).toBeCloseTo(4);
  });

  it('灼烧到期后不再造成伤害', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'burn', chance: 1, value: 10 }, P);
    tickStatus(s, P.burn.durationMs, P);
    expect(tickStatus(s, 1000, P)).toBe(0);
  });

  it('中毒可叠层，伤害随层数增加，且有层数上限', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'poison', chance: 1, value: 3 }, P);
    expect(tickStatus(s, 1000, P)).toBeCloseTo(3 * P.poison.dpsPerStack);
    applyStatus(s, { status: 'poison', chance: 1, value: 999 }, P);
    expect(s.poisonStacks).toBe(P.poison.maxStacks);
  });

  it('中毒到期后层数清零', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'poison', chance: 1, value: 3 }, P);
    tickStatus(s, P.poison.durationMs + 1, P);
    expect(s.poisonStacks).toBe(0);
  });

  it('麻痹与破甲按持续时间生效后消失', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'paralyze', chance: 1, value: 500 }, P);
    applyStatus(s, { status: 'armorBreak', chance: 1, value: 1000 }, P);
    expect(isParalyzed(s)).toBe(true);
    tickStatus(s, 600, P);
    expect(isParalyzed(s)).toBe(false);
    expect(isArmorBroken(s)).toBe(true);
    tickStatus(s, 600, P);
    expect(isArmorBroken(s)).toBe(false);
  });

  it('hasStatus 判定四种状态', () => {
    const s = createStatusState();
    expect(['burn', 'poison', 'paralyze', 'armorBreak'].some((k) => hasStatus(s, k as never))).toBe(false);
    applyStatus(s, { status: 'poison', chance: 1, value: 1 }, P);
    expect(hasStatus(s, 'poison')).toBe(true);
    expect(hasStatus(s, 'burn')).toBe(false);
  });

  it('copyStatus 复制全部字段且互不影响', () => {
    const a = createStatusState();
    applyStatus(a, { status: 'burn', chance: 1, value: 5 }, P);
    const b = createStatusState();
    copyStatus(a, b);
    expect(b).toEqual(a);
    a.burnMs = 0;
    expect(b.burnMs).toBe(P.burn.durationMs);
  });
});


describe('剑痕', () => {
  it('持续五秒、上限七层，每次命中刷新，到期清空且不造成持续伤害', () => {
    const s = createStatusState();
    expect(P.swordMark).toEqual({ durationMs: 5000, maxStacks: 7 });
    applyStatus(s, { status: 'swordMark', chance: 1, value: 6 }, P);
    expect(tickStatus(s, 4999, P)).toBe(0);
    expect(hasStatus(s, 'swordMark')).toBe(true);
    applyStatus(s, { status: 'swordMark', chance: 1, value: 2 }, P);
    expect(s.swordMarkStacks).toBe(7); expect(s.swordMarkMs).toBe(5000);
    expect(tickStatus(s, 5000, P)).toBe(0);
    expect(s.swordMarkStacks).toBe(0); expect(hasStatus(s, 'swordMark')).toBe(false);
  });
  it('快照复制与对象池重置包含剑痕', async () => {
    const { resetStatus } = await import('../../src/systems/status');
    const s = createStatusState(); applyStatus(s, { status: 'swordMark', chance: 1, value: 3 }, P);
    const snapshot = createStatusState(); copyStatus(s, snapshot);
    expect(snapshot.swordMarkStacks).toBe(3); expect(snapshot.swordMarkMs).toBe(5000);
    resetStatus(s); expect(s).toEqual(createStatusState()); expect(snapshot.swordMarkStacks).toBe(3);
  });
});
