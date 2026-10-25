import { describe, expect, it } from 'vitest';
import { ENEMY_DEMON_DISCIPLE } from '../../src/data/enemies';
import { BRANCHES, branchesFor } from '../../src/data/branches';
import { MAX_LEVEL_V4, XP_TO_NEXT } from '../../src/data/progression';
import { SPIRITS_V4 } from '../../src/data/spirits';
import { CORE_TECHNIQUE, POISON_SOURCE_INDEX, TECHNIQUES_V4 } from '../../src/data/techniques';
import { STARTING_TREASURE, TIER_PARAMS, TREASURES_BY_ID } from '../../src/data/treasures';
import { SCHOOLS, TECHNIQUE_MAX_LEVEL_V4 } from '../../src/data/types';
import { MAX_POISON_SOURCES, POISON_V4 } from '../../src/systems/poison';

// v4 数据格式与强度锚点（docs/techniques-v4.md 0.3 节，替代 v3 平衡护栏的起点）

describe('v4 功法数据', () => {
  it('每部功法 5 层，攻击功法每层的攻击方式一致', () => {
    for (const def of Object.values(TECHNIQUES_V4)) {
      expect(def.levels, def.id).toHaveLength(TECHNIQUE_MAX_LEVEL_V4);
      const kinds = new Set(def.levels.map((l) => l.attack?.kind ?? 'none'));
      expect(kinds.size, def.id).toBe(1);
    }
  });

  it('每系有且只有 1 部核心功法，且核心功法都是攻击功法', () => {
    for (const school of SCHOOLS) {
      const cores = Object.values(TECHNIQUES_V4).filter((t) => t.school === school && t.role === 'core');
      expect(cores.map((c) => c.id)).toEqual([CORE_TECHNIQUE[school]]);
      expect(cores[0].levels[0].attack).toBeDefined();
    }
  });

  it('被动功法不带攻击参数，攻击功法不带 passive 标签', () => {
    for (const def of Object.values(TECHNIQUES_V4)) {
      expect(def.tags.includes('passive'), def.id).toBe(def.levels[0].attack === undefined);
    }
  });

  it('功法 id 唯一；叠毒功法的毒来源编号不超出位掩码容量', () => {
    const all = Object.values(TECHNIQUES_V4);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    for (const index of Object.values(POISON_SOURCE_INDEX)) expect(index).toBeLessThan(MAX_POISON_SOURCES);
  });

  it('联动功法写明主副组合且两系不同', () => {
    for (const def of Object.values(TECHNIQUES_V4).filter((t) => t.role === 'link')) {
      expect(def.link, def.id).toBeDefined();
      expect(def.link!.main).not.toBe(def.link!.sub);
    }
  });
});

describe('v4 分支、器灵、法宝', () => {
  it('每个主修 4 个通用分支 + 1 个专精分支；兼修可选 4 个，专精可选 5 个', () => {
    expect(BRANCHES).toHaveLength(15);
    for (const school of SCHOOLS) {
      expect(branchesFor(school, false)).toHaveLength(4);
      expect(branchesFor(school, true)).toHaveLength(5);
    }
  });

  it('每系 2 种专精器灵；器灵 id 不重复', () => {
    for (const school of SCHOOLS) expect(SPIRITS_V4.filter((s) => s.specialistOf === school)).toHaveLength(2);
    expect(new Set(SPIRITS_V4.map((s) => s.id)).size).toBe(SPIRITS_V4.length);
  });

  it('器灵孔数按已确认的表：凡 1、灵 1、仙 2、神 3', () => {
    expect([TIER_PARAMS.fan.sockets, TIER_PARAMS.ling.sockets, TIER_PARAMS.xian.sockets, TIER_PARAMS.shen.sockets]).toEqual([1, 1, 2, 3]);
  });

  it('每系的开局法宝存在且属于该系', () => {
    for (const school of SCHOOLS) expect(TREASURES_BY_ID[STARTING_TREASURE[school]].school).toBe(school);
  });
});

describe('v4 修为表', () => {
  it('39 条修为条，逐级不减', () => {
    expect(XP_TO_NEXT).toHaveLength(MAX_LEVEL_V4 - 1);
    for (let i = 1; i < XP_TO_NEXT.length; i++) expect(XP_TO_NEXT[i]).toBeGreaterThanOrEqual(XP_TO_NEXT[i - 1]);
  });
});

// 2026-10-25 用户采用方案乙：开局杂兵气血 ×3（12→36），不再一击秒杀，好让毒层、控制等机制有时间生效。
// 下列锚点按同一倍数 HP_FACTOR 同比放宽：一击→三击、两击→六击、3 秒→9 秒
const HP_FACTOR = 3;

describe('v4 强度锚点（开局杂兵）', () => {
  const hp = ENEMY_DEMON_DISCIPLE.hp;
  const first = (id: string) => TECHNIQUES_V4[id].levels[0];

  it('剑、体核心功法 1 层最多 3 击杀死开局杂兵（体修含气血系数，按开局气血 100 + 炼气体修路线 20）', () => {
    expect(first(CORE_TECHNIQUE.sword).attack!.damage * HP_FACTOR).toBeGreaterThanOrEqual(hp);
    const body = first(CORE_TECHNIQUE.body);
    expect((body.attack!.damage + 120 * (body.hpDamagePct ?? 0)) * HP_FACTOR).toBeGreaterThanOrEqual(hp);
  });

  it('剑、体其他攻击功法 1 层最多 6 击杀死开局杂兵', () => {
    for (const def of Object.values(TECHNIQUES_V4)) {
      if (def.role === 'core' || def.school === 'poison' || !def.levels[0].attack) continue;
      if (def.levels[0].attack.damage === 0 && def.levels[0].debuff) continue;
      expect(def.levels[0].attack.damage * 2 * HP_FACTOR, def.id).toBeGreaterThanOrEqual(hp);
    }
  });

  it('攻击伤害为零的纯控制功法每层确实带减益', () => {
    const controls = Object.values(TECHNIQUES_V4).filter((def) => def.levels[0].attack?.damage === 0
      && !def.levels[0].poison && !def.levels[0].poisonBurst);
    expect(controls.length).toBeGreaterThan(0);
    for (const def of controls) for (const level of def.levels) {
      expect(level.debuff, def.id).toBeDefined();
      expect(Object.values(level.debuff!).some((value) => value > 0), def.id).toBe(true);
    }
  });

  it('毒修核心 1 层 9 秒内毒死；其他毒系攻击 1 层命中 2 次后 9 秒内毒死', () => {
    const killTime = (direct: number, stacks: number) => (hp - direct) / (stacks * POISON_V4.dpsPerStack);
    const core = first(CORE_TECHNIQUE.poison);
    const coreDirect = core.attack!.kind === 'zone' ? core.attack!.burstDamage ?? 0 : core.attack!.damage;
    expect(killTime(coreDirect, core.poison!.stacks)).toBeLessThanOrEqual(3 * HP_FACTOR);
    for (const def of Object.values(TECHNIQUES_V4)) {
      const l = def.levels[0];
      if (def.role === 'core' || def.school !== 'poison' || !l.attack) continue;
      // 用户在PR #89明确授权：按已有毒伤结算的咒术由专门机制测试覆盖，普通攻击锚点保留。
      if (l.poisonBurst) continue;
      expect(killTime(l.attack.damage * 2, (l.poison?.stacks ?? 0) * 2), def.id).toBeLessThanOrEqual(3 * HP_FACTOR);
    }
  });
});
