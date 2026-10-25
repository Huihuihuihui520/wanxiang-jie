import { describe, expect, it } from 'vitest';
import { BILUO_POISON_SWORD } from '../../src/data/techniques/sword';
import { QIANJI_BONE_NEEDLE } from '../../src/data/techniques/poison';
import { TECHNIQUES_V4 } from '../../src/data/techniques';
import { chooseSecond, createBuild, learnBlocker, setRealm, type Build } from '../../src/systems/build';
import { listChoicesV4, type ChoiceCatalogV4 } from '../../src/systems/choices';
import {
  calculateBiluoDetonate,
  canBiluoDetonate,
  isQianjiTrigger,
  selectQianjiTarget,
  type QianjiCandidate,
} from '../../src/systems/linkTechniques';
import * as F from './fixtures';

const CATALOG: ChoiceCatalogV4 = {
  ...F.CATALOG_V4,
  techniques: {
    ...F.CATALOG_V4.techniques,
    [BILUO_POISON_SWORD.id]: BILUO_POISON_SWORD,
    [QIANJI_BONE_NEEDLE.id]: QIANJI_BONE_NEEDLE,
  },
};

describe('联动功法纯规则计算', () => {
  describe('碧落凝毒剑', () => {
    it('引爆阈值判定：10层及以上可引爆，不足10层不可引爆', () => {
      expect(canBiluoDetonate(0)).toBe(false);
      expect(canBiluoDetonate(9)).toBe(false);
      expect(canBiluoDetonate(10)).toBe(true);
      expect(canBiluoDetonate(15)).toBe(true);
      expect(canBiluoDetonate(20)).toBe(true);
    });

    it('引爆结算：消耗5层，伤害 = 消耗层数 × 每层伤害，正确计算剩余层数', () => {
      // 10层，1层伤害 10 -> 消耗5层，留5层，伤害 50
      const r1 = calculateBiluoDetonate(10, 10, 5);
      expect(r1.consumed).toBe(5);
      expect(r1.remaining).toBe(5);
      expect(r1.damage).toBe(50);

      // 15层，5层伤害 25 -> 消耗5层，留10层，伤害 125
      const r2 = calculateBiluoDetonate(15, 25, 5);
      expect(r2.consumed).toBe(5);
      expect(r2.remaining).toBe(10);
      expect(r2.damage).toBe(125);

      // 边界情况：层数不足5层时，全额消耗
      const r3 = calculateBiluoDetonate(3, 10, 5);
      expect(r3.consumed).toBe(3);
      expect(r3.remaining).toBe(0);
      expect(r3.damage).toBe(30);
    });
  });

  describe('千机蚀骨针', () => {
    it('触发阈值判定：15层及以上触发，15层以下不触发', () => {
      expect(isQianjiTrigger(0)).toBe(false);
      expect(isQianjiTrigger(14)).toBe(false);
      expect(isQianjiTrigger(15)).toBe(true);
      expect(isQianjiTrigger(20)).toBe(true);
    });

    it('目标选择：优先首领 > 精英 > 普通敌人；同等级优先当前触发者；其次优先最近者', () => {
      const normalFar: QianjiCandidate = { id: 1, rank: 'normal', stacks: 15, distSq: 10000 };
      const normalClose: QianjiCandidate = { id: 2, rank: 'normal', stacks: 15, distSq: 100 };
      const elite: QianjiCandidate = { id: 3, rank: 'elite', stacks: 15, distSq: 5000 };
      const boss: QianjiCandidate = { id: 4, rank: 'boss', stacks: 15, distSq: 8000 };

      // 首领存在时必定优先首领
      expect(selectQianjiTarget([normalClose, elite, boss])?.id).toBe(4);

      // 无首领时优先精英
      expect(selectQianjiTarget([normalClose, elite])?.id).toBe(3);

      // 同为普通敌人，无触发者时优先距离最近者
      expect(selectQianjiTarget([normalFar, normalClose])?.id).toBe(2);

      // 同为普通敌人，指定触发者时优先触发者
      expect(selectQianjiTarget([normalFar, normalClose], 1)?.id).toBe(1);

      // 候选为空时返回 null
      expect(selectQianjiTarget([])).toBeNull();
    });
  });
});

describe('联动功法构筑与卡池规则', () => {
  function makeBuild(main: 'sword' | 'poison', second?: 'sword' | 'body' | 'poison' | 'specialist'): Build {
    let b = createBuild(main, main === 'sword' ? F.SWORD_CORE.id : 'wanzhang_poison_art', F.TR_SWORD_FAN.id);
    b = setRealm(b, 'zhuji');
    if (second) {
      b = chooseSecond(b, second, second === 'specialist' ? undefined : F.TR_BODY_FAN.id);
    }
    return b;
  }

  it('碧落凝毒剑：仅在主剑副毒构筑下可学，专精或其他副修均不可学', () => {
    const swordPoison = makeBuild('sword', 'poison');
    const swordBody = makeBuild('sword', 'body');
    const swordSpec = makeBuild('sword', 'specialist');

    expect(learnBlocker(swordPoison, BILUO_POISON_SWORD, CATALOG)).toBeNull();
    expect(learnBlocker(swordBody, BILUO_POISON_SWORD, CATALOG)).toBe('主副组合不符');
    expect(learnBlocker(swordSpec, BILUO_POISON_SWORD, CATALOG)).toBe('主副组合不符');

    // 只有主剑副毒的卡池会刷出碧落凝毒剑
    const choices = listChoicesV4(swordPoison, CATALOG);
    expect(choices.some((c) => c.choice.kind === 'learn' && c.choice.id === BILUO_POISON_SWORD.id)).toBe(true);

    const wrongChoices = listChoicesV4(swordBody, CATALOG);
    expect(wrongChoices.some((c) => c.choice.kind === 'learn' && c.choice.id === BILUO_POISON_SWORD.id)).toBe(false);
  });

  it('千机蚀骨针：仅在主毒副剑构筑下可学，专精或其他副修均不可学', () => {
    const poisonSword = makeBuild('poison', 'sword');
    const poisonBody = makeBuild('poison', 'body');
    const poisonSpec = makeBuild('poison', 'specialist');

    expect(learnBlocker(poisonSword, QIANJI_BONE_NEEDLE, CATALOG)).toBeNull();
    expect(learnBlocker(poisonBody, QIANJI_BONE_NEEDLE, CATALOG)).toBe('主副组合不符');
    expect(learnBlocker(poisonSpec, QIANJI_BONE_NEEDLE, CATALOG)).toBe('主副组合不符');

    // 只有主毒副剑的卡池会刷出千机蚀骨针
    const choices = listChoicesV4(poisonSword, CATALOG);
    expect(choices.some((c) => c.choice.kind === 'learn' && c.choice.id === QIANJI_BONE_NEEDLE.id)).toBe(true);

    const wrongChoices = listChoicesV4(poisonBody, CATALOG);
    expect(wrongChoices.some((c) => c.choice.kind === 'learn' && c.choice.id === QIANJI_BONE_NEEDLE.id)).toBe(false);
  });
});

describe('联动功法数据一致性', () => {
  it('碧落凝毒剑：5层数值与目录完全一致', () => {
    const def = TECHNIQUES_V4[BILUO_POISON_SWORD.id];
    expect(def).toBeDefined();
    expect(def.levels).toHaveLength(5);
    expect(def.role).toBe('link');
    expect(def.link).toEqual({ main: 'sword', sub: 'poison' });

    const stacks = def.levels.map((l) => l.poison?.stacks);
    expect(stacks).toEqual([2, 2, 3, 3, 4]);

    const damages = def.levels.map((l) => l.biluo?.damagePerStack);
    expect(damages).toEqual([10, 13, 16, 20, 25]);

    for (const l of def.levels) {
      expect(l.biluo?.consumeStacks).toBe(5);
      expect(l.biluo?.thresholdStacks).toBe(10);
      expect(l.biluo?.radius).toBe(70);
      expect(l.biluo?.aoeStacks).toBe(2);
      expect(l.biluo?.intervalMs).toBe(600);
    }
  });

  it('千机蚀骨针：5层数值与目录完全一致', () => {
    const def = TECHNIQUES_V4[QIANJI_BONE_NEEDLE.id];
    expect(def).toBeDefined();
    expect(def.levels).toHaveLength(5);
    expect(def.role).toBe('link');
    expect(def.link).toEqual({ main: 'poison', sub: 'sword' });

    const damages = def.levels.map((l) => l.qianji?.damage);
    expect(damages).toEqual([20, 28, 38, 50, 65]);

    const counts = def.levels.map((l) => l.qianji?.count);
    expect(counts).toEqual([2, 2, 3, 3, 4]);

    const vulns = def.levels.map((l) => l.qianji?.poisonVulnPct);
    expect(vulns).toEqual([0.20, 0.25, 0.30, 0.35, 0.40]);

    for (const l of def.levels) {
      expect(l.qianji?.poisonVulnMs).toBe(3000);
      expect(l.qianji?.thresholdStacks).toBe(15);
      expect(l.qianji?.intervalMs).toBe(400);
      expect(l.qianji?.targetIntervalMs).toBe(1200);
    }
  });
});
