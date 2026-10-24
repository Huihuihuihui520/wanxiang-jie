import { describe, expect, it } from 'vitest';
import { STATUS_COLORS } from '../../src/data/statuses';
import { createStatusState } from '../../src/systems/status';
import { statusTint } from '../../src/systems/statusVisual';

describe('状态染色', () => {
  it('无状态返回 null', () => {
    const s = createStatusState();
    expect(statusTint(s, STATUS_COLORS)).toBeNull();
  });

  it('单一状态返回对应颜色', () => {
    const paralyzeState = { ...createStatusState(), paralyzeMs: 500 };
    expect(statusTint(paralyzeState, STATUS_COLORS)).toBe(STATUS_COLORS.paralyze);

    const poisonState = { ...createStatusState(), poisonStacks: 2 };
    expect(statusTint(poisonState, STATUS_COLORS)).toBe(STATUS_COLORS.poison);

    const burnState = { ...createStatusState(), burnMs: 1000 };
    expect(statusTint(burnState, STATUS_COLORS)).toBe(STATUS_COLORS.burn);

    const armorBreakState = { ...createStatusState(), armorBreakMs: 800 };
    expect(statusTint(armorBreakState, STATUS_COLORS)).toBe(STATUS_COLORS.armorBreak);
  });

  it('同时中毒与麻痹时返回麻痹颜色', () => {
    const s = { ...createStatusState(), paralyzeMs: 500, poisonStacks: 3 };
    expect(statusTint(s, STATUS_COLORS)).toBe(STATUS_COLORS.paralyze);
  });

  it('同时灼烧与破甲时返回灼烧颜色', () => {
    const s = { ...createStatusState(), burnMs: 1000, armorBreakMs: 800 };
    expect(statusTint(s, STATUS_COLORS)).toBe(STATUS_COLORS.burn);
  });

  it('全部状态同时存在时按最高优先级（麻痹）返回', () => {
    const s = {
      ...createStatusState(),
      paralyzeMs: 300,
      poisonStacks: 5,
      burnMs: 2000,
      armorBreakMs: 1500,
    };
    expect(statusTint(s, STATUS_COLORS)).toBe(STATUS_COLORS.paralyze);
  });
});


it('剑痕作为最低优先级状态染色，既有状态优先级不变', () => {
  const s = { ...createStatusState(), swordMarkMs: 5000, swordMarkStacks: 1 };
  expect(statusTint(s)).toBe(STATUS_COLORS.swordMark);
  expect(statusTint({ ...s, paralyzeMs: 100 })).toBe(STATUS_COLORS.paralyze);
});
