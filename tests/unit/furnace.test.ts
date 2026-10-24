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
