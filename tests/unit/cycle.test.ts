import { describe, expect, it } from 'vitest';
import { CYCLE_PARAMS } from '../../src/data/elements';
import type { SlotArtifact } from '../../src/data/types';
import {
  consumeAnnihilation,
  createCycleState,
  getElementRelation,
  getSlotLinkRelations,
  isGrandCycle,
  stepCycle,
} from '../../src/systems/cycle';

describe('五行生克轮转', () => {
  it('正确判定五组相生、双向五组相克与平放', () => {
    expect(getElementRelation('metal', 'water')).toBe('generate');
    expect(getElementRelation('water', 'wood')).toBe('generate');
    expect(getElementRelation('wood', 'fire')).toBe('generate');
    expect(getElementRelation('fire', 'earth')).toBe('generate');
    expect(getElementRelation('earth', 'metal')).toBe('generate');

    // 相克包含正向与反向（如 火→水 触发水克火）
    expect(getElementRelation('metal', 'wood')).toBe('counter');
    expect(getElementRelation('wood', 'metal')).toBe('counter');
    expect(getElementRelation('water', 'fire')).toBe('counter');
    expect(getElementRelation('fire', 'water')).toBe('counter');

    expect(getElementRelation('metal', 'metal')).toBe('neutral');
    expect(getElementRelation('water', 'water')).toBe('neutral');
  });

  it('5槽首尾相连判定大周天闭环', () => {
    const grandSlots: (SlotArtifact | null)[] = [
      { defId: 'gengjin_needle', tier: 1 },
      { defId: 'hanquan_orb', tier: 1 },
      { defId: 'qingmu_thorn', tier: 1 },
      { defId: 'chiyan_seal', tier: 1 },
      { defId: 'houtu_stamp', tier: 1 },
    ];
    expect(getSlotLinkRelations(grandSlots)).toEqual([
      'generate', 'generate', 'generate', 'generate', 'generate',
    ]);
    expect(isGrandCycle(grandSlots)).toBe(true);

    const nukeSlots: (SlotArtifact | null)[] = [
      { defId: 'hanquan_orb', tier: 1 },
      { defId: 'qingmu_thorn', tier: 1 },
      { defId: 'chiyan_seal', tier: 1 },
      { defId: 'canglan_wave', tier: 1 },
      null,
    ];
    expect(isGrandCycle(nukeSlots)).toBe(false);
    expect(getSlotLinkRelations(nukeSlots)).toEqual([
      'generate', 'generate', 'counter', null, null,
    ]);
  });

  it('相生蓄势最高叠5层，且大周天每满圈叠加轮转加速', () => {
    const state = createCycleState();
    const grandSlots: (SlotArtifact | null)[] = [
      { defId: 'gengjin_needle', tier: 1 },
      { defId: 'hanquan_orb', tier: 1 },
      { defId: 'qingmu_thorn', tier: 1 },
      { defId: 'chiyan_seal', tier: 1 },
      { defId: 'houtu_stamp', tier: 1 },
    ];

    // 转两整圈
    const res1 = stepCycle(state, grandSlots, 3000, 1);
    expect(res1.casts).toHaveLength(5);
    expect(res1.revolutions).toHaveLength(1);
    expect(res1.revolutions[0].isGrandCycle).toBe(true);
    expect(state.pressure).toBe(4);
    expect(state.grandCycleStacks).toBe(1);

    const res2 = stepCycle(state, grandSlots, 3000, 1);
    expect(res2.casts.length).toBeGreaterThanOrEqual(5);
    expect(state.pressure).toBe(CYCLE_PARAMS.maxPressure);
  });

  it('相克出招在首段命中时消耗灵压引爆；空挥不消耗灵压', () => {
    const state = createCycleState();
    const slots: (SlotArtifact | null)[] = [
      { defId: 'hanquan_orb', tier: 1 },   // 水
      { defId: 'qingmu_thorn', tier: 1 }, // 木（水生木 +1）
      { defId: 'chiyan_seal', tier: 1 },  // 火（木生火 +1 -> 2层）
      { defId: 'canglan_wave', tier: 1 }, // 水（水克火，触发armedAnnihilate）
      null,
    ];

    const r1 = stepCycle(state, slots, 600, 1); // 槽0 水
    expect(r1.casts[0].pressure).toBe(0);
    const r2 = stepCycle(state, slots, 600, 1); // 槽1 木
    expect(r2.casts[0].pressure).toBe(1);
    const r3 = stepCycle(state, slots, 600, 1); // 槽2 火
    expect(r3.casts[0].pressure).toBe(2);

    const r4 = stepCycle(state, slots, 600, 1); // 槽3 水（水克火）
    expect(r4.casts[0].relation).toBe('counter');
    expect(r4.casts[0].armedAnnihilate).toBe(true);
    expect(r4.casts[0].damageMul).toBeCloseTo(1 + 2 * CYCLE_PARAMS.pressureDamageBonus);
    // 空挥未命中前，灵压保留
    expect(state.pressure).toBe(2);

    // 命中后结算湮灭并清零
    const blast = consumeAnnihilation(state, 1);
    expect(blast).not.toBeNull();
    expect(blast!.consumedPressure).toBe(2);
    expect(state.pressure).toBe(0);
    expect(consumeAnnihilation(state, 1)).toBeNull();
  });

  it('空槽按缩短间隔走过，不会跳过成单件无限速射', () => {
    const state = createCycleState();
    const singleSlot: (SlotArtifact | null)[] = [
      { defId: 'gengjin_needle', tier: 1 },
      null,
      null,
      null,
      null,
    ];
    // 1 个实槽 600ms + 4 个空槽各 350ms = 2000ms 一圈
    const res = stepCycle(state, singleSlot, 1999, 1);
    expect(res.casts).toHaveLength(1);
    expect(res.revolutions).toHaveLength(0);
    const res2 = stepCycle(state, singleSlot, 1, 1);
    expect(res2.revolutions).toHaveLength(1);
  });
});
