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
    expect(describeChoice({ type: 'new', kind: 'artifact', id: 'a2' }, l, CATALOG, 30).badge).toBe('新法宝 · 主位');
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

describe('宗门定向顿悟', () => {
  it('focus 为新法宝、新功法和两类升级都加权，不影响其他流派', () => {
    const loadout = addItem(createLoadout(4, 4, 'a1'), 'technique', 'key');
    const zeroWeights = { upgrade: 0, newBase: 0, perSameSchool: 0 };
    const choices = rollChoices(loadout, CATALOG, createRng(7), 99, zeroWeights, { school: 'sword', bonus: 6 }).map(key);
    expect(new Set(choices)).toEqual(new Set([
      'upgrade:artifact:a1', 'upgrade:technique:key', 'new:artifact:a2', 'new:artifact:a3',
    ]));
    const newTechnique = rollChoices(createLoadout(4, 4, 'a1'), CATALOG, createRng(7), 99,
      zeroWeights, { school: 'sword', bonus: 6 }).map(key);
    expect(newTechnique).toContain('new:technique:key');
    expect(newTechnique).not.toContain('new:technique:t1');
  });
  it('固定种子四千次抽样，定向流派选中频率显著提高', () => {
    const catalog: typeof CATALOG = { ...CATALOG, artifacts: {
      ...CATALOG.artifacts,
      a2: { ...CATALOG.artifacts.a2, school: 'body' as const },
      a3: { ...CATALOG.artifacts.a3, school: 'body' as const },
    } };
    const loadout = createLoadout(4, 4, 'a1');
    const weights = { upgrade: 1, newBase: 1, perSameSchool: 0 };
    const sample = (focused: boolean) => {
      const rng = createRng(38);
      let matches = 0;
      for (let i = 0; i < 4000; i++) {
        const choice = rollChoices(loadout, catalog, rng, 1, weights,
          focused ? { school: 'sword', bonus: 6 } : undefined)[0];
        if (choice.type !== 'heal') {
          const def = choice.kind === 'artifact' ? catalog.artifacts[choice.id] : catalog.techniques[choice.id];
          if (def.school === 'sword') matches++;
        }
      }
      return matches;
    };
    expect(sample(true)).toBeGreaterThan(sample(false) * 2);
  });
  it('省略 focus 与 bonus 为零时保持原始种子序列', () => {
    const loadout = createLoadout(4, 4, 'a1');
    expect(rollChoices(loadout, CATALOG, createRng(13), 3))
      .toEqual(rollChoices(loadout, CATALOG, createRng(13), 3, INSIGHT_WEIGHTS, { school: 'sword', bonus: 0 }));
  });
});

describe('主辅镶嵌的顿悟', () => {
  it('主位满但有空辅孔时仍出现新法宝，默认镶入第一个有空辅孔的主法宝', () => {
    const l: Loadout = { artifacts: [{ id: 'a1', level: 1 }], techniques: [], artifactSlots: 1, techniqueSlots: 0, socketsPerMain: 1 };
    const keys = listChoices(l, CATALOG).map(key);
    expect(keys).toContain('new:artifact:a2');
    const next = applyChoice(l, { type: 'new', kind: 'artifact', id: 'a2' }, CATALOG);
    expect(next.artifacts).toContainEqual({ id: 'a2', level: 1, host: 'a1' });
    expect(describeChoice({ type: 'new', kind: 'artifact', id: 'a2' }, l, CATALOG, 30).badge).toBe('新法宝 · 镶入a1');
  });

  it('主位与辅孔都满时不再出现新法宝；辅孔里的法宝仍可升级', () => {
    const l: Loadout = {
      artifacts: [{ id: 'a1', level: 8 }, { id: 'a2', level: 1, host: 'a1' }], techniques: [],
      artifactSlots: 1, techniqueSlots: 0, socketsPerMain: 1,
    };
    expect(listChoices(l, CATALOG).map(key)).toEqual(['upgrade:artifact:a2']);
    expect(describeChoice({ type: 'upgrade', kind: 'artifact', id: 'a2' }, l, CATALOG, 30).badge).toBe('器灵 1→2');
  });

  it('有空主位时可指定镶入辅孔', () => {
    const l = createLoadout(2, 2, 'a1', 1);
    const next = applyChoice(l, { type: 'new', kind: 'artifact', id: 'a2' }, CATALOG, { host: 'a1' });
    expect(next.artifacts).toContainEqual({ id: 'a2', level: 1, host: 'a1' });
    expect(applyChoice(l, { type: 'new', kind: 'artifact', id: 'a2' }, CATALOG).artifacts).toContainEqual({ id: 'a2', level: 1 });
  });
});



describe('主辅去处与双形态说明', () => {
  it('列出主位和有空辅孔的宿主，不包含辅孔中的法宝', async () => {
    const { placementOptions } = await import('../../src/systems/insightChoices');
    const empty: Loadout = { artifacts: [], techniques: [], artifactSlots: 2, techniqueSlots: 2, socketsPerMain: 1 };
    expect(placementOptions(empty)).toEqual({ main: true, hosts: [] });
    const one = { ...empty, artifacts: [{ id: 'a1', level: 1 }] };
    expect(placementOptions(one)).toEqual({ main: true, hosts: ['a1'] });
    const two = { ...one, artifacts: [...one.artifacts, { id: 'a2', level: 1 }] };
    expect(placementOptions(two)).toEqual({ main: false, hosts: ['a1', 'a2'] });
    const filled = { ...two, artifacts: [...two.artifacts, { id: 'a3', level: 1, host: 'a1' }] };
    expect(placementOptions(filled)).toEqual({ main: false, hosts: ['a2'] });
    expect(two.artifacts).toHaveLength(2);
    expect(placementOptions({ ...filled, socketsPerMain: 0 })).toEqual({ main: false, hosts: [] });
  });
  it('法宝新项和升级均显示两种形态，功法和吐纳文案保持', () => {
    const artifact = { ...CATALOG.artifacts.a2, desc: '飞剑', spirit: { name: '分裂', desc: '数量增加', levels: [{ countAdd: 1 }] } };
    const catalog = { ...CATALOG, artifacts: { ...CATALOG.artifacts, a2: artifact } };
    const loadout = createLoadout(2, 2, 'a1');
    expect(describeChoice({ type: 'new', kind: 'artifact', id: 'a2' }, loadout, catalog, 30).desc)
      .toBe('主位：飞剑\n器灵【分裂】：数量增加');
    const owned = { ...loadout, artifacts: [...loadout.artifacts, { id: 'a2', level: 1, host: 'a1' }] };
    expect(describeChoice({ type: 'upgrade', kind: 'artifact', id: 'a2' }, owned, catalog, 30)).toMatchObject({
      desc: '主位：飞剑\n器灵【分裂】：数量增加', badge: '器灵 1→2',
    });
    expect(describeChoice({ type: 'new', kind: 'technique', id: 't1' }, loadout, catalog, 30).desc).toBe(CATALOG.techniques.t1.desc);
    expect(describeChoice({ type: 'heal' }, loadout, catalog, 30).desc).toBe('回复 30 气血');
  });
});
