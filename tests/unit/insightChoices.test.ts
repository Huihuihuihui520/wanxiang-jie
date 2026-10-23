import { describe, expect, it } from 'vitest';
import { applyChoice, describeChoice, listChoices, rollChoices } from '../../src/systems/insightChoices';
import { addItem, createLoadout, levelOf, replaceArtifact, type Loadout } from '../../src/systems/loadout';
import { createRng } from '../../src/systems/rng';
import { CATALOG } from './fixtures';

function key(c: { type: string; kind?: string; id?: string }): string {
  return `${c.type}:${c.kind ?? ''}:${c.id ?? ''}`;
}

describe('顿悟三选一', () => {
  it('包含已有法宝升级、新法宝、新功法；不包含本命仙器', () => {
    const keys = listChoices(createLoadout(4, 4, 'a1'), CATALOG).map(key);
    expect(keys).toContain('upgrade:artifact:a1');
    expect(keys).toContain('new:artifact:a2');
    expect(keys).toContain('new:technique:t1');
    expect(keys).not.toContain('new:artifact:evo');
    expect(keys).not.toContain('new:artifact:a1');
  });

  it('法宝槽满时不再出现新法宝', () => {
    let l = createLoadout(2, 4, 'a1');
    l = addItem(l, 'artifact', 'a2');
    const keys = listChoices(l, CATALOG).map(key);
    expect(keys.some((k) => k.startsWith('new:artifact'))).toBe(false);
    expect(keys).toContain('upgrade:artifact:a2');
  });

  it('满级项目不再出现升级', () => {
    const l: Loadout = { artifacts: [{ id: 'a1', level: 8 }], techniques: [{ id: 't1', level: 5 }], artifactSlots: 1, techniqueSlots: 1 };
    expect(listChoices(l, CATALOG)).toEqual([]);
  });

  it('全部满级时兜底为回血', () => {
    const l: Loadout = { artifacts: [{ id: 'a1', level: 8 }], techniques: [{ id: 't1', level: 5 }], artifactSlots: 1, techniqueSlots: 1 };
    expect(rollChoices(l, CATALOG, createRng(1), 3)).toEqual([{ type: 'heal' }]);
  });

  it('进化后的本命仙器不能升级，其基础法宝也不会再次出现', () => {
    const l = replaceArtifact(createLoadout(4, 4, 'a1'), 'a1', 'evo', 1);
    const keys = listChoices(l, CATALOG).map(key);
    expect(keys).not.toContain('upgrade:artifact:evo');
    expect(keys).not.toContain('new:artifact:a1');
  });

  it('抽取的选项互不相同', () => {
    const rng = createRng(7);
    for (let i = 0; i < 30; i++) {
      const picked = rollChoices(createLoadout(4, 4, 'a1'), CATALOG, rng, 3).map(key);
      expect(picked).toHaveLength(3);
      expect(new Set(picked).size).toBe(3);
    }
  });

  it('应用新功法与升级', () => {
    let l = createLoadout(4, 4, 'a1');
    l = applyChoice(l, { type: 'new', kind: 'technique', id: 't1' }, CATALOG);
    l = applyChoice(l, { type: 'upgrade', kind: 'artifact', id: 'a1' }, CATALOG);
    expect(levelOf(l, 'technique', 't1')).toBe(1);
    expect(levelOf(l, 'artifact', 'a1')).toBe(2);
  });

  it('卡片文字标明新增或等级变化', () => {
    const l = createLoadout(4, 4, 'a1');
    expect(describeChoice({ type: 'new', kind: 'artifact', id: 'a2' }, l, CATALOG, 30).badge).toBe('新法宝');
    expect(describeChoice({ type: 'upgrade', kind: 'artifact', id: 'a1' }, l, CATALOG, 30).badge).toBe('法宝 1→2');
    expect(describeChoice({ type: 'heal' }, l, CATALOG, 30).desc).toBe('回复 30 气血');
  });
});
