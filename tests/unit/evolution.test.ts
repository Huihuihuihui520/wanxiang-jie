import { describe, expect, it } from 'vitest';
import { applyEvolution, findEvolution } from '../../src/systems/evolution';
import { levelOf, type Loadout } from '../../src/systems/loadout';
import { EVOLUTION } from './fixtures';

function loadout(a1Level: number, keyLevel: number): Loadout {
  return {
    artifacts: [{ id: 'a1', level: a1Level }, { id: 'a2', level: 1, host: 'a1' }],
    techniques: keyLevel > 0 ? [{ id: 'key', level: keyLevel }] : [],
    artifactSlots: 4,
    techniqueSlots: 4,
  };
}

describe('本命仙器进化', () => {
  it('主位法宝满级 + 辅孔镶着指定器灵 + 钥匙功法 ≥1 层时可进化', () => {
    expect(findEvolution(loadout(8, 1), [EVOLUTION], 8)).toBe(EVOLUTION);
  });

  it('法宝未满级不能进化', () => {
    expect(findEvolution(loadout(7, 5), [EVOLUTION], 8)).toBeNull();
  });

  it('没有钥匙功法不能进化', () => {
    expect(findEvolution(loadout(8, 0), [EVOLUTION], 8)).toBeNull();
  });

  it('进化后基础法宝被替换为本命仙器，钥匙功法保留', () => {
    const after = applyEvolution(loadout(8, 1), EVOLUTION);
    expect(levelOf(after, 'artifact', 'a1')).toBe(0);
    expect(levelOf(after, 'artifact', 'evo')).toBe(1);
    expect(levelOf(after, 'technique', 'key')).toBe(1);
  });
});
