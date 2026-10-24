import { describe, expect, it } from 'vitest';
import { sectReward } from '../../src/systems/sectReward';
import { createLoadout, type Loadout } from '../../src/systems/loadout';
import { EVOLUTION } from './fixtures';

const reward = Object.freeze({ insights: 2, focusBonus: 6 });
const ready: Loadout = {
  artifacts: [{ id: 'a1', level: 8 }, { id: 'a2', level: 1, host: 'a1' }], techniques: [{ id: 'key', level: 1 }],
  artifactSlots: 4, techniqueSlots: 4,
};

describe('宗门奖励', () => {
  it('基础法宝满级且拥有钥匙时优先进化', () => {
    expect(sectReward(ready, [EVOLUTION], 8, reward)).toEqual({ type: 'evolve', evo: EVOLUTION });
  });
  it('未满级、缺钥匙或没有进化表时返回双次定向顿悟', () => {
    for (const loadout of [createLoadout(4, 4, 'a1'), { ...ready, techniques: [] },
      { ...ready, artifacts: [{ id: 'a1', level: 7 }] }]) {
      expect(sectReward(loadout, [EVOLUTION], 8, reward)).toEqual({ type: 'insight', count: 2, focusBonus: 6 });
    }
    expect(sectReward(ready, [], 8, { insights: 3, focusBonus: 9 })).toEqual({ type: 'insight', count: 3, focusBonus: 9 });
  });
  it('尊重传入等级上限并且不修改配装和奖励', () => {
    const snapshot = structuredClone(ready);
    expect(sectReward(ready, [EVOLUTION], 9, reward).type).toBe('insight');
    expect(ready).toEqual(snapshot);
    expect(reward).toEqual({ insights: 2, focusBonus: 6 });
  });
});
