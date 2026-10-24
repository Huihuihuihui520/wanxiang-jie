import { describe, expect, it } from 'vitest';
import { ELITE_MATERIALS, FURNACE_BREW_MS, FURNACE_CAPACITY, PILL_RECIPES, SECT_MATERIALS } from '../../src/data/furnace';

describe('乾坤鼎丹方数据', () => {
  it('六条丹方 id 唯一且顺序与策划表一致', () => {
    const ids = PILL_RECIPES.map(recipe => recipe.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
    expect(ids).toEqual(['wanbing_sword_embryo', 'tihu_pill', 'pozhang_pill', 'taibai_pill', 'xuanhuang_pill', 'peiyuan_pill']);
  });
  it('仅最后一条为兜底配方', () => {
    expect(PILL_RECIPES.at(-1)?.match).toEqual({ kind: 'any' });
    expect(PILL_RECIPES.slice(0, -1).every(recipe => recipe.match.kind !== 'any')).toBe(true);
  });
  it('容量、熬炼时间、精英和宗门材料数精确匹配', () => {
    expect(FURNACE_CAPACITY).toBe(3);
    expect(FURNACE_BREW_MS).toBe(15000);
    expect(ELITE_MATERIALS).toBe(1);
    expect(SECT_MATERIALS).toBe(2);
  });
  it('属性类丹药至少有一项属性，数值均为正数', () => {
    for (const recipe of PILL_RECIPES) {
      if (recipe.effect.kind !== 'stats') continue;
      const values = Object.values(recipe.effect.stats);
      expect(values.length, recipe.id).toBeGreaterThan(0);
      for (const value of values) expect(value, recipe.id).toBeGreaterThan(0);
    }
  });
  it('名称、说明、配方与效果逐项对应原始表格', () => {
    expect(PILL_RECIPES.map(({ name, desc }) => [name, desc])).toEqual([
      ['万兵剑胎', '辅孔最少的主位法宝增加 1 个辅孔'], ['醍醐灌顶丹', '已有功法全部提升 1 层'],
      ['破障丹', '对宗门掌门、界域主宰的伤害 +40%'], ['太白庚金丹', '飞剑与环绕物数量 +1，飞剑穿透 +1'],
      ['玄黄不灭丹', '气血上限 +40，受到的伤害 -10%'], ['培元丹', '伤害 +15%'],
    ]);
    expect(PILL_RECIPES.map(recipe => recipe.match)).toEqual([
      { kind: 'allArtifact' }, { kind: 'allTechnique' }, { kind: 'allMaterial' },
      { kind: 'school', school: 'sword', min: 2 }, { kind: 'school', school: 'body', min: 2 }, { kind: 'any' },
    ]);
    expect(PILL_RECIPES.map(recipe => recipe.effect)).toEqual([
      { kind: 'addSocket' }, { kind: 'techniquesUp' }, { kind: 'stats', stats: { bossDamagePct: 0.4 } },
      { kind: 'stats', stats: { extraProjectiles: 1, extraPierce: 1 } },
      { kind: 'stats', stats: { maxHp: 40, damageReductionPct: 0.1 } }, { kind: 'stats', stats: { damagePct: 0.15 } },
    ]);
  });
});


describe('乾坤鼎匹配与熬炼规则', () => {
  const artifact = (school: 'sword' | 'body' = 'sword') => ({ kind: 'artifact', school }) as const;
  const technique = (school: 'sword' | 'body' = 'body') => ({ kind: 'technique', school }) as const;
  const material = { kind: 'material' } as const;
  it('每条丹方均能匹配，同类三张优先于流派配方', async () => {
    const { matchRecipe } = await import('../../src/systems/furnace');
    const inputs = [
      [artifact(), artifact(), artifact()], [technique('sword'), technique('sword'), technique('sword')],
      [material, material, material], [artifact(), technique('sword'), material],
      [artifact('body'), technique(), material], [artifact(), technique(), material],
    ];
    expect(inputs.map(items => matchRecipe(items)?.id)).toEqual(PILL_RECIPES.map(recipe => recipe.id));
    expect(matchRecipe([])).toBeNull(); expect(matchRecipe([material])).toBeNull();
    expect(matchRecipe(inputs[0], [...PILL_RECIPES].reverse())?.id).toBe('peiyuan_pill');
    expect(matchRecipe([artifact(), material, material])?.id).toBe('peiyuan_pill');
  });
  it('第三份药引自动开始熬炼，熬炼中的药引留在下一炉', async () => {
    const { addIngredient, createFurnaceState, stepFurnace } = await import('../../src/systems/furnace');
    let state = createFurnaceState();
    state = addIngredient(state, artifact()); state = addIngredient(state, artifact());
    expect(state.pending).toHaveLength(2); expect(state.brewing).toBeNull();
    state = addIngredient(state, artifact());
    expect(state.pending).toHaveLength(0); expect(state.brewing?.remainingMs).toBe(15000);
    state = addIngredient(state, material);
    const before = structuredClone(state); Object.freeze(state); Object.freeze(state.pending); Object.freeze(state.brewing);
    const first = stepFurnace(state, 14999);
    expect(first.done).toBeNull(); expect(first.state.brewing?.remainingMs).toBe(1); expect(state).toEqual(before);
    const result = stepFurnace(first.state, 1);
    expect(result.done?.id).toBe('wanbing_sword_embryo');
    expect(result.state).toEqual({ pending: [material], brewing: null });
  });
  it('跨过完成时刻立即开始下一炉，并保留多余时间', async () => {
    const { addIngredient, createFurnaceState, stepFurnace } = await import('../../src/systems/furnace');
    let state = createFurnaceState();
    for (let i = 0; i < 6; i++) state = addIngredient(state, material);
    const result = stepFurnace(state, 16000);
    expect(result.done?.id).toBe('pozhang_pill'); expect(result.state.pending).toHaveLength(0);
    expect(result.state.brewing?.remainingMs).toBe(14000);
    expect(stepFurnace(result.state, 14000).done?.id).toBe('pozhang_pill');
  });
  it('大步长每次只返回一颗丹，零步长后续调用仍兑现时间债', async () => {
    const { addIngredient, createFurnaceState, stepFurnace } = await import('../../src/systems/furnace');
    let state = createFurnaceState();
    for (let i = 0; i < 9; i++) state = addIngredient(state, material);
    const first = stepFurnace(state, 45000);
    const second = stepFurnace(first.state, 0);
    const third = stepFurnace(second.state, 0);
    expect([first.done?.id, second.done?.id, third.done?.id]).toEqual(['pozhang_pill', 'pozhang_pill', 'pozhang_pill']);
    expect(third.state).toEqual(createFurnaceState());
    expect(stepFurnace(third.state, 0).done).toBeNull();
  });
});

describe('丹药配装效果', () => {
  it('选辅孔最少的主位，同孔数选等级高者，不改入参', async () => {
    const { applyPill } = await import('../../src/systems/furnace');
    const loadout = { artifacts: [{ id: 'a', level: 1, sockets: 1 }, { id: 'b', level: 5, sockets: 1 },
      { id: 'c', level: 5, sockets: 2 }, { id: 's', level: 5, host: 'a' }], techniques: [], artifactSlots: 3, techniqueSlots: 2 };
    const result = applyPill(loadout, PILL_RECIPES[0]);
    expect(result.loadout.artifacts.find(item => item.id === 'b')?.sockets).toBe(2);
    expect(loadout.artifacts.find(item => item.id === 'b')?.sockets).toBe(1);
    expect(result.statPill).toBeNull();
  });
  it('辅孔最多三个，全部达上限后回退培元丹', async () => {
    const { applyPill } = await import('../../src/systems/furnace');
    const loadout = { artifacts: [{ id: 'a', level: 1, sockets: 2 }], techniques: [], artifactSlots: 1, techniqueSlots: 2 };
    const first = applyPill(loadout, PILL_RECIPES[0]);
    expect(first.loadout.artifacts[0].sockets).toBe(3);
    const next = applyPill(first.loadout, PILL_RECIPES[0]);
    expect(next.loadout.artifacts[0].sockets).toBe(3); expect(next.statPill?.id).toBe('peiyuan_pill');
  });
  it('已有功法提升一层，五层跳过，不改变槽位和原配装', async () => {
    const { applyPill } = await import('../../src/systems/furnace');
    const loadout = { artifacts: [], techniques: [{ id: 'a', level: 4 }, { id: 'b', level: 5 }], artifactSlots: 2, techniqueSlots: 2 };
    const result = applyPill(loadout, PILL_RECIPES[1]);
    expect(result.loadout.techniques).toEqual([{ id: 'a', level: 5 }, { id: 'b', level: 5 }]);
    expect(result.loadout.techniqueSlots).toBe(2); expect(loadout.techniques[0].level).toBe(4);
  });
});
