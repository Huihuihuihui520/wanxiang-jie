import { describe, expect, it } from 'vitest';
import { chestReward } from '../../src/systems/chest';
import { applyEvolution } from '../../src/systems/evolution';
import type { Loadout } from '../../src/systems/loadout';
import { EVOLUTION } from './fixtures';

const ready: Loadout = {
  artifacts: [{ id: EVOLUTION.base, level: 8 }, { id: EVOLUTION.spirit, level: 1, host: EVOLUTION.base }],
  techniques: [{ id: EVOLUTION.key, level: 1 }],
  artifactSlots: 4,
  techniqueSlots: 4,
};

describe('宝箱奖励', () => {
  it('满级法宝与一层钥匙功法齐备时优先进化，且不修改配装', () => {
    const original = structuredClone(ready);
    expect(chestReward(ready, [EVOLUTION], 8)).toEqual({ type: 'evolve', evo: EVOLUTION });
    expect(ready).toEqual(original);
  });

  it('法宝未满级时获得顿悟', () => {
    const loadout = { ...ready, artifacts: [{ id: EVOLUTION.base, level: 7 }] };
    expect(chestReward(loadout, [EVOLUTION], 8)).toEqual({ type: 'insight' });
  });

  it('缺少钥匙功法或钥匙为零层时获得顿悟', () => {
    expect(chestReward({ ...ready, techniques: [] }, [EVOLUTION], 8)).toEqual({ type: 'insight' });
    const zeroKey = { ...ready, techniques: [{ id: EVOLUTION.key, level: 0 }] };
    expect(chestReward(zeroKey, [EVOLUTION], 8)).toEqual({ type: 'insight' });
  });

  it('没有基础法宝或进化表为空时获得顿悟', () => {
    expect(chestReward({ ...ready, artifacts: [] }, [EVOLUTION], 8)).toEqual({ type: 'insight' });
    expect(chestReward(ready, [], 8)).toEqual({ type: 'insight' });
  });

  it('采用传入的法宝等级上限', () => {
    const loadout = { ...ready, artifacts: [{ id: EVOLUTION.base, level: 3 }, ready.artifacts[1]] };
    expect(chestReward(loadout, [EVOLUTION], 3)).toEqual({ type: 'evolve', evo: EVOLUTION });
  });

  it('已经进化的法宝不会从同一宝箱条件再次进化', () => {
    const evolved = applyEvolution(ready, EVOLUTION);
    expect(chestReward(evolved, [EVOLUTION], 8)).toEqual({ type: 'insight' });
  });

  it('多个进化条件齐备时遵循进化表顺序', () => {
    const other = { base: 'second', spirit: 'third', key: EVOLUTION.key, result: 'second-evolved' };
    const loadout = { ...ready, artifacts: [...ready.artifacts, { id: other.base, level: 8 }, { id: 'third', level: 1, host: 'second' }] };
    expect(chestReward(loadout, [other, EVOLUTION], 8)).toEqual({ type: 'evolve', evo: other });
  });

  it('指定器灵不在基础法宝的辅孔里时不能进化', () => {
    const elsewhere = { ...ready, artifacts: [ready.artifacts[0], { id: EVOLUTION.spirit, level: 1 }] };
    expect(chestReward(elsewhere, [EVOLUTION], 8)).toEqual({ type: 'insight' });
    const socketedBase = { ...ready, artifacts: [{ id: 'host', level: 1 }, { id: EVOLUTION.base, level: 8, host: 'host' }, { id: EVOLUTION.spirit, level: 1, host: EVOLUTION.base }] };
    expect(chestReward(socketedBase, [EVOLUTION], 8)).toEqual({ type: 'insight' });
  });
});
