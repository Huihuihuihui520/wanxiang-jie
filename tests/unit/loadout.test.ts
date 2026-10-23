import { describe, expect, it } from 'vitest';
import { addItem, createLoadout, hasFreeSlot, levelOf, replaceArtifact, upgradeItem } from '../../src/systems/loadout';

describe('配装', () => {
  it('开局带 1 件 1 级法宝，无功法', () => {
    const l = createLoadout(4, 4, 'a1');
    expect(l.artifacts).toEqual([{ id: 'a1', level: 1 }]);
    expect(l.techniques).toEqual([]);
  });

  it('装入新项目为 1 级，且不修改原对象', () => {
    const l = createLoadout(4, 4, 'a1');
    const next = addItem(l, 'technique', 't1');
    expect(levelOf(next, 'technique', 't1')).toBe(1);
    expect(levelOf(l, 'technique', 't1')).toBe(0);
  });

  it('槽位满时不能再装入', () => {
    let l = createLoadout(2, 1, 'a1');
    l = addItem(l, 'artifact', 'a2');
    expect(hasFreeSlot(l, 'artifact')).toBe(false);
    expect(() => addItem(l, 'artifact', 'a3')).toThrow();
  });

  it('不能重复装入', () => {
    const l = createLoadout(4, 4, 'a1');
    expect(() => addItem(l, 'artifact', 'a1')).toThrow();
  });

  it('升级到上限后不能再升', () => {
    let l = createLoadout(4, 4, 'a1');
    l = upgradeItem(l, 'artifact', 'a1', 2);
    expect(levelOf(l, 'artifact', 'a1')).toBe(2);
    expect(() => upgradeItem(l, 'artifact', 'a1', 2)).toThrow();
  });

  it('替换法宝保留槽位位置', () => {
    let l = createLoadout(4, 4, 'a1');
    l = addItem(l, 'artifact', 'a2');
    l = replaceArtifact(l, 'a1', 'evo', 1);
    expect(l.artifacts.map((a) => a.id)).toEqual(['evo', 'a2']);
  });
});
