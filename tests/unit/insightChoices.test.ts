import { describe, expect, it } from 'vitest';
import { applyChoice, choiceWeight, describeChoice, listChoices, rollChoices } from '../../src/systems/insightChoices';
import { INSIGHT_WEIGHTS } from '../../src/data/insight';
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

describe('顿悟流派权重', () => {
  it('升级固定权重，通用新项不受同流派数量影响', () => {
    const loadout = addItem(createLoadout(4, 4, 'a1'), 'technique', 't2');
    expect(choiceWeight({ type: 'upgrade', kind: 'artifact', id: 'a1' }, loadout, CATALOG, INSIGHT_WEIGHTS)).toBe(3);
    expect(choiceWeight({ type: 'new', kind: 'technique', id: 't1' }, loadout, CATALOG, INSIGHT_WEIGHTS)).toBe(1);
  });

  it('法宝和功法的新同流派项目均获得加成', () => {
    const loadout = createLoadout(4, 4, 'a1');
    expect(choiceWeight({ type: 'new', kind: 'artifact', id: 'a2' }, loadout, CATALOG, INSIGHT_WEIGHTS)).toBe(2);
    expect(choiceWeight({ type: 'new', kind: 'technique', id: 'key' }, loadout, CATALOG, INSIGHT_WEIGHTS)).toBe(2);
  });

  it('多个同流派法宝和功法累加，计项目数而非等级', () => {
    const loadout: Loadout = { ...createLoadout(4, 4, 'a1'),
      artifacts: [{ id: 'a1', level: 8 }, { id: 'a3', level: 2 }], techniques: [{ id: 'key', level: 5 }],
    };
    expect(choiceWeight({ type: 'new', kind: 'artifact', id: 'a2' }, loadout, CATALOG, INSIGHT_WEIGHTS)).toBe(4);
  });

  it('2000 次固定种子抽样中，已有法宝升级显著多于任意无关新项目', () => {
    const rng = createRng(25);
    const counts = new Map<string, number>();
    for (let i = 0; i < 2000; i++) {
      const picked = rollChoices(createLoadout(4, 4, 'a1'), CATALOG, rng, 3).map(key);
      expect(new Set(picked).size).toBe(3);
      for (const choice of picked) counts.set(choice, (counts.get(choice) ?? 0) + 1);
    }
    const unrelated = Math.max(counts.get('new:technique:t1')!, counts.get('new:technique:t2')!);
    expect(counts.get('upgrade:artifact:a1')!).toBeGreaterThan(unrelated * 1.5);
  });

  it('支持自定义权重并保持可复现、不放回和不足数量时返回全部', () => {
    const loadout = createLoadout(4, 4, 'a1');
    const weights = { upgrade: 8, newBase: 2, perSameSchool: 0 };
    expect(rollChoices(loadout, CATALOG, createRng(2), 3, weights))
      .toEqual(rollChoices(loadout, CATALOG, createRng(2), 3, weights));
    const all = rollChoices(loadout, CATALOG, createRng(2), 99, weights).map(key);
    expect(new Set(all)).toEqual(new Set(listChoices(loadout, CATALOG).map(key)));
  });
});
