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

describe('功法五行生克轮转与节拍互动', () => {
  it('正确判定五组相生、双向五组相克与平放', () => {
    expect(getElementRelation('metal', 'water')).toBe('generate');
    expect(getElementRelation('water', 'wood')).toBe('generate');
    expect(getElementRelation('wood', 'fire')).toBe('generate');
    expect(getElementRelation('fire', 'earth')).toBe('generate');
    expect(getElementRelation('earth', 'metal')).toBe('generate');

    expect(getElementRelation('metal', 'wood')).toBe('counter');
    expect(getElementRelation('wood', 'metal')).toBe('counter');
    expect(getElementRelation('water', 'fire')).toBe('counter');
    expect(getElementRelation('fire', 'water')).toBe('counter');

    expect(getElementRelation('metal', 'metal')).toBe('neutral');
  });

  it('5槽首尾相连判定大周天闭环；太极转与前后皆相生但不计入大周天', () => {
    const grandSlots: (SlotArtifact | null)[] = [
      { defId: 'flying_sword', tier: 1, element: 'metal' },
      { defId: 'qi_ring', tier: 2, element: 'water' },
      { defId: 'sword_rain', tier: 1, element: 'wood' },
      { defId: 'heaven_smite', tier: 1, element: 'fire' },
      { defId: 'bagua_array', tier: 1, element: 'earth' },
    ];
    expect(getSlotLinkRelations(grandSlots)).toEqual([
      'generate', 'generate', 'generate', 'generate', 'generate',
    ]);
    expect(isGrandCycle(grandSlots)).toBe(true);

    const taijiSlots: (SlotArtifact | null)[] = [
      { defId: 'flying_sword', tier: 1, element: 'metal' },
      { defId: 'taiji_turn', tier: 1, element: 'fire' },
      { defId: 'sword_rain', tier: 1, element: 'metal' },
      { defId: 'qi_ring', tier: 1, element: 'water' },
      { defId: 'mystic_shield', tier: 1, element: 'wood' },
    ];
    expect(getSlotLinkRelations(taijiSlots)[0]).toBe('generate');
    expect(getSlotLinkRelations(taijiSlots)[1]).toBe('generate');
    expect(isGrandCycle(taijiSlots)).toBe(false);
  });

  it('灵压系数区分高吃层终结技与零系数稳态技；缚灵索承接下拍范围功法+30%伤', () => {
    const state = createCycleState();
    const slots: (SlotArtifact | null)[] = [
      { defId: 'spirit_chain', tier: 1, element: 'metal' }, // +缚灵索承接
      { defId: 'sword_rain', tier: 1, element: 'water' },   // 相生(+1压) + 范围吃承接
      { defId: 'heaven_smite', tier: 1, element: 'wood' },  // 相生(+2压) * 2.0 灵压系数
      { defId: 'taiji_turn', tier: 1, element: 'earth' },   // 0 灵压系数
      null,
    ];

    stepCycle(state, slots, 600, 1); // 槽0 缚灵索
    const r2 = stepCycle(state, slots, 600, 1); // 槽1 剑雨诀
    expect(r2.casts[0].aoeBonusMul).toBeCloseTo(1.3);

    const r3 = stepCycle(state, slots, 600, 1); // 槽2 天罚诀（2层灵压 × 2.0系数）
    expect(r3.casts[0].damageMul).toBeCloseTo(1 + 2 * CYCLE_PARAMS.pressureDamageBonus * 2.0);

    const r4 = stepCycle(state, slots, 600, 1); // 槽3 太极转（与木必算相生，0灵压增伤）
    expect(r4.casts[0].relation).toBe('generate');
    expect(r4.casts[0].damageMul).toBe(1);
  });

  it('回响诀记录并复刻上一拍功法，且不会无限递归复制回响诀自身', () => {
    const state = createCycleState();
    const slots: (SlotArtifact | null)[] = [
      { defId: 'heaven_smite', tier: 2, element: 'metal' },
      { defId: 'echo_chant', tier: 1, element: 'water' },
      null,
      null,
      null,
    ];
    stepCycle(state, slots, 600, 1);
    const r2 = stepCycle(state, slots, 600, 1);
    expect(r2.casts[0].defId).toBe('echo_chant');
    expect(r2.casts[0].echoSource).toEqual({ defId: 'heaven_smite', tier: 2, element: 'metal' });
  });

  it('相克出招在首段命中时消耗灵压引爆；空挥不消耗灵压', () => {
    const state = createCycleState();
    const slots: (SlotArtifact | null)[] = [
      { defId: 'qi_ring', tier: 1, element: 'water' },
      { defId: 'spirit_chain', tier: 1, element: 'wood' },
      { defId: 'heaven_smite', tier: 1, element: 'fire' },
      { defId: 'spirit_whisk', tier: 1, element: 'water' },
      null,
    ];

    stepCycle(state, slots, 600, 1);
    stepCycle(state, slots, 600, 1);
    stepCycle(state, slots, 600, 1);
    const r4 = stepCycle(state, slots, 600, 1);
    expect(r4.casts[0].relation).toBe('counter');
    expect(r4.casts[0].armedAnnihilate).toBe(true);
    expect(state.pressure).toBe(2);

    const blast = consumeAnnihilation(state, 1);
    expect(blast).not.toBeNull();
    expect(blast!.consumedPressure).toBe(2);
    expect(state.pressure).toBe(0);
    expect(consumeAnnihilation(state, 1)).toBeNull();
  });

  it('大周天每满圈叠加轮转加速', () => {
    const state = createCycleState();
    const grandSlots: (SlotArtifact | null)[] = [
      { defId: 'flying_sword', tier: 1, element: 'metal' },
      { defId: 'qi_ring', tier: 1, element: 'water' },
      { defId: 'sword_rain', tier: 1, element: 'wood' },
      { defId: 'heaven_smite', tier: 1, element: 'fire' },
      { defId: 'bagua_array', tier: 1, element: 'earth' },
    ];
    const res1 = stepCycle(state, grandSlots, 3000, 1);
    expect(res1.revolutions).toHaveLength(1);
    expect(res1.revolutions[0].isGrandCycle).toBe(true);
    expect(state.grandCycleStacks).toBe(1);
  });
});
