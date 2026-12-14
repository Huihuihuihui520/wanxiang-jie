import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/config/limits';
import { CYCLE_PARAMS } from '../../src/data/elements';
import type { SlotArtifact } from '../../src/data/types';
import {
  createCycleState,
  getElementRelation,
  getSlotLinkRelations,
  isGrandCycle,
  registerBatchEntity,
  releaseBatchEntity,
  stepCycle,
  triggerBatchAnnihilation,
} from '../../src/systems/cycle';
import { EMPTY_XINFA_MODS } from '../../src/systems/xinfa';

describe('v2.0 周天五行轮转、硬下限溢出、回响与 B03 单批湮灭', () => {
  it('正确判定正逆相生与 5 组双向相克', () => {
    expect(getElementRelation('metal', 'water')).toBe('generate');
    expect(getElementRelation('water', 'wood')).toBe('generate');
    expect(getElementRelation('metal', 'earth', true)).toBe('generate');
    expect(getElementRelation('earth', 'fire', true)).toBe('generate');
    expect(getElementRelation('earth', 'metal', true)).toBe('neutral');

    expect(getElementRelation('metal', 'wood')).toBe('counter');
    expect(getElementRelation('wood', 'metal')).toBe('counter');
    expect(getElementRelation('water', 'fire')).toBe('counter');
    expect(getElementRelation('earth', 'water')).toBe('counter');
    expect(getElementRelation('fire', 'fire')).toBe('neutral');
  });

  it('5槽首尾相连判定大周天；逆周天闭环同样识别', () => {
    const forward: (SlotArtifact | null)[] = [
      { defId: 'S01', tier: 1, element: 'metal' },
      { defId: 'S02', tier: 1, element: 'water' },
      { defId: 'S03', tier: 1, element: 'wood' },
      { defId: 'S04', tier: 1, element: 'fire' },
      { defId: 'S05', tier: 1, element: 'earth' },
    ];
    expect(getSlotLinkRelations(forward)).toEqual(['generate', 'generate', 'generate', 'generate', 'generate']);
    expect(isGrandCycle(forward)).toBe(true);
    expect(isGrandCycle(forward, true)).toBe(false);

    const reversed: (SlotArtifact | null)[] = [...forward].reverse();
    expect(isGrandCycle(reversed, true)).toBe(true);
  });

  it('S14 回响印复刻上一非空功法且 4 阶叠双词条不改写 lastCast', () => {
    const state = createCycleState();
    const slots: (SlotArtifact | null)[] = [
      { defId: 'S05', tier: 2, element: 'fire' },
      { defId: 'S14', tier: 4, element: 'metal' },
      null,
      null,
      null,
    ];
    stepCycle(state, slots, 600, 1);
    const r2 = stepCycle(state, slots, 600, 1);
    expect(r2.casts[0].defId).toBe('S14');
    expect(r2.casts[0].echoSource).toEqual({ defId: 'S05', tier: 2, element: 'fire' });
    expect(r2.casts[0].dualTraitElement).toBe('fire');
    expect(state.lastCast?.defId).toBe('S05');
  });

  it('A07 槽位触发硬下限 180ms/120ms 生效，且溢出攻速转化为 overflowDmgBonus', () => {
    const state = createCycleState();
    const slots: (SlotArtifact | null)[] = [
      { defId: 'S01', tier: 1, element: 'metal' },
      { defId: 'S02', tier: 1, element: 'water' },
      { defId: 'S03', tier: 1, element: 'wood' },
      null,
      null,
    ];
    const res = stepCycle(state, slots, 600, 5.0, 1, EMPTY_XINFA_MODS);
    expect(res.casts.length).toBeLessThanOrEqual(4);
    expect(LIMITS.minSlotIntervalMs).toBe(180);
    expect(LIMITS.minEmptySlotIntervalMs).toBe(120);
    expect(state.overflowHasteDmgBonus).toBeGreaterThan(0);
  });

  it('A04 少槽惩罚与 B03 单批相克锁：触发一次后同批不再二次引爆，全空挥归 0 退还灵压', () => {
    const state = createCycleState();
    const sparse: (SlotArtifact | null)[] = [
      { defId: 'S01', tier: 1, element: 'metal' },
      { defId: 'S02', tier: 1, element: 'water' },
      null,
      null,
      null,
    ];
    expect(stepCycle(state, sparse, 600, 1, 3, EMPTY_XINFA_MODS).casts).toHaveLength(0);
    expect(stepCycle(state, sparse, 250, 1, 3, EMPTY_XINFA_MODS).casts).toHaveLength(1);

    const bState = createCycleState();
    const slots: (SlotArtifact | null)[] = [
      { defId: 'S01', tier: 1, element: 'water' },
      { defId: 'S02', tier: 1, element: 'wood' },
      { defId: 'S03', tier: 1, element: 'fire' },
      { defId: 'S04', tier: 1, element: 'water' },
      null,
    ];
    stepCycle(bState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    stepCycle(bState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    stepCycle(bState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    const r4 = stepCycle(bState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    const bid = r4.casts[0].batchId;
    expect(bid).not.toBeNull();
    registerBatchEntity(bState, bid);
    const batch = triggerBatchAnnihilation(bState, bid);
    expect(batch?.pressureSnapshot).toBe(2);
    expect(triggerBatchAnnihilation(bState, bid)).toBeNull();

    const refundState = createCycleState();
    stepCycle(refundState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    stepCycle(refundState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    stepCycle(refundState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    const r4b = stepCycle(refundState, slots, CYCLE_PARAMS.baseIntervalMs, 1);
    registerBatchEntity(refundState, r4b.casts[0].batchId);
    releaseBatchEntity(refundState, r4b.casts[0].batchId);
    expect(refundState.pressure).toBe(2);
  });
});
