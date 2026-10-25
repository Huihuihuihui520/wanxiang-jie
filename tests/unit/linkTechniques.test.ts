import { describe, expect, it } from 'vitest';
import { BILUO_POISON_SWORD, CHONGJUN_POZHEN_SWORD } from '../../src/data/techniques/sword';
import { JIANGANG_LIETIAN_FIST } from '../../src/data/techniques/body';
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
  calculateChongjunRange,
  calculateChongjunHitRadius,
  calculateChongjunExtraHpDamage,
  isChongjunNearEnemy,
  isJiangangTarget,
  addJiangangStack,
  calculateJiangangBonus,
} from '../../src/systems/linkTechniques';
import * as F from './fixtures';

const CATALOG: ChoiceCatalogV4 = {
  ...F.CATALOG_V4,
  techniques: {
    ...F.CATALOG_V4.techniques,
    [BILUO_POISON_SWORD.id]: BILUO_POISON_SWORD,
    [QIANJI_BONE_NEEDLE.id]: QIANJI_BONE_NEEDLE,
    [CHONGJUN_POZHEN_SWORD.id]: CHONGJUN_POZHEN_SWORD,
    [JIANGANG_LIETIAN_FIST.id]: JIANGANG_LIETIAN_FIST,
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
      const r1 = calculateBiluoDetonate(10, 10, 5);
      expect(r1.consumed).toBe(5);
      expect(r1.remaining).toBe(5);
      expect(r1.damage).toBe(50);

      const r2 = calculateBiluoDetonate(15, 25, 5);
      expect(r2.consumed).toBe(5);
      expect(r2.remaining).toBe(10);
      expect(r2.damage).toBe(125);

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

      expect(selectQianjiTarget([normalClose, elite, boss])?.id).toBe(4);
      expect(selectQianjiTarget([normalClose, elite])?.id).toBe(3);
      expect(selectQianjiTarget([normalFar, normalClose])?.id).toBe(2);
      expect(selectQianjiTarget([normalFar, normalClose], 1)?.id).toBe(1);
      expect(selectQianjiTarget([])).toBeNull();
    });
  });

  describe('重钧破阵剑', () => {
    it('射程与宽度计算：射程缩短30%，宽度翻倍', () => {
      expect(calculateChongjunRange(420, 0.7)).toBe(294);
      expect(calculateChongjunRange(350, 0.7)).toBe(245);
      expect(calculateChongjunHitRadius(10, 2)).toBe(20);
    });

    it('气血附加伤害计算：根据气血上限与功法层比例折算', () => {
      expect(calculateChongjunExtraHpDamage(1000, 0.06)).toBe(60);
      expect(calculateChongjunExtraHpDamage(1000, 0.10)).toBe(100);
      expect(calculateChongjunExtraHpDamage(2500, 0.08)).toBe(200);
    });

    it('身边近距离判定：判断敌人是否处于 130 像素范围内', () => {
      expect(isChongjunNearEnemy(100 * 100, 130, 0)).toBe(true);
      expect(isChongjunNearEnemy(130 * 130, 130, 0)).toBe(true);
      expect(isChongjunNearEnemy(135 * 135, 130, 0)).toBe(false);
      expect(isChongjunNearEnemy(135 * 135, 130, 10)).toBe(true);
    });
  });

  describe('剑罡裂天拳', () => {
    it('目标判定：仅精英与首领计入印记，普通敌人不计', () => {
      expect(isJiangangTarget('boss')).toBe(true);
      expect(isJiangangTarget('elite')).toBe(true);
      expect(isJiangangTarget('normal')).toBe(false);
    });

    it('印记累加：每次命中加 1 层，最多 8 层', () => {
      expect(addJiangangStack(0)).toBe(1);
      expect(addJiangangStack(5)).toBe(6);
      expect(addJiangangStack(7)).toBe(8);
      expect(addJiangangStack(8)).toBe(8);
      expect(addJiangangStack(9)).toBe(8);
    });

    it('下一拳伤害增幅：层数 × 每层加成，受 8 层封顶', () => {
      expect(calculateJiangangBonus(0, 0.08)).toBe(0);
      expect(calculateJiangangBonus(1, 0.08)).toBeCloseTo(0.08);
      expect(calculateJiangangBonus(4, 0.08)).toBeCloseTo(0.32);
      expect(calculateJiangangBonus(8, 0.08)).toBeCloseTo(0.64);
      expect(calculateJiangangBonus(10, 0.08)).toBeCloseTo(0.64);
      expect(calculateJiangangBonus(8, 0.16)).toBeCloseTo(1.28);
    });
  });
});

describe('联动功法构筑与卡池规则', () => {
  function makeBuild(main: 'sword' | 'body' | 'poison', second?: 'sword' | 'body' | 'poison' | 'specialist'): Build {
    const core = main === 'sword' ? F.SWORD_CORE.id : main === 'body' ? 'bengshan_fist' : 'wanzhang_poison_art';
    let b = createBuild(main, core, F.TR_SWORD_FAN.id);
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

    const choices = listChoicesV4(poisonSword, CATALOG);
    expect(choices.some((c) => c.choice.kind === 'learn' && c.choice.id === QIANJI_BONE_NEEDLE.id)).toBe(true);

    const wrongChoices = listChoicesV4(poisonBody, CATALOG);
    expect(wrongChoices.some((c) => c.choice.kind === 'learn' && c.choice.id === QIANJI_BONE_NEEDLE.id)).toBe(false);
  });

  it('重钧破阵剑：仅在主剑副体构筑下可学，专精或其他副修均不可学', () => {
    const swordBody = makeBuild('sword', 'body');
    const swordPoison = makeBuild('sword', 'poison');
    const swordSpec = makeBuild('sword', 'specialist');

    expect(learnBlocker(swordBody, CHONGJUN_POZHEN_SWORD, CATALOG)).toBeNull();
    expect(learnBlocker(swordPoison, CHONGJUN_POZHEN_SWORD, CATALOG)).toBe('主副组合不符');
    expect(learnBlocker(swordSpec, CHONGJUN_POZHEN_SWORD, CATALOG)).toBe('主副组合不符');

    const choices = listChoicesV4(swordBody, CATALOG);
    expect(choices.some((c) => c.choice.kind === 'learn' && c.choice.id === CHONGJUN_POZHEN_SWORD.id)).toBe(true);

    const wrongChoices = listChoicesV4(swordPoison, CATALOG);
    expect(wrongChoices.some((c) => c.choice.kind === 'learn' && c.choice.id === CHONGJUN_POZHEN_SWORD.id)).toBe(false);
  });

  it('剑罡裂天拳：仅在主体副剑构筑下可学，专精或其他副修均不可学', () => {
    const bodySword = makeBuild('body', 'sword');
    const bodyPoison = makeBuild('body', 'poison');
    const bodySpec = makeBuild('body', 'specialist');

    expect(learnBlocker(bodySword, JIANGANG_LIETIAN_FIST, CATALOG)).toBeNull();
    expect(learnBlocker(bodyPoison, JIANGANG_LIETIAN_FIST, CATALOG)).toBe('主副组合不符');
    expect(learnBlocker(bodySpec, JIANGANG_LIETIAN_FIST, CATALOG)).toBe('主副组合不符');

    const choices = listChoicesV4(bodySword, CATALOG);
    expect(choices.some((c) => c.choice.kind === 'learn' && c.choice.id === JIANGANG_LIETIAN_FIST.id)).toBe(true);

    const wrongChoices = listChoicesV4(bodyPoison, CATALOG);
    expect(wrongChoices.some((c) => c.choice.kind === 'learn' && c.choice.id === JIANGANG_LIETIAN_FIST.id)).toBe(false);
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

  it('重钧破阵剑：5层数值与目录完全一致', () => {
    const def = TECHNIQUES_V4[CHONGJUN_POZHEN_SWORD.id];
    expect(def).toBeDefined();
    expect(def.levels).toHaveLength(5);
    expect(def.role).toBe('link');
    expect(def.link).toEqual({ main: 'sword', sub: 'body' });

    const hpRatios = def.levels.map((l) => l.chongjun?.hpRatio);
    expect(hpRatios).toEqual([0.06, 0.07, 0.08, 0.09, 0.10]);

    const damages = def.levels.map((l) => l.chongjun?.swordDamage);
    expect(damages).toEqual([14, 20, 28, 38, 50]);

    for (const l of def.levels) {
      expect(l.chongjun?.rangeMul).toBe(0.7);
      expect(l.chongjun?.widthMul).toBe(2);
      expect(l.chongjun?.nearRadius).toBe(130);
      expect(l.chongjun?.ringSwords).toBe(6);
      expect(l.chongjun?.ringRange).toBe(150);
      expect(l.chongjun?.ringKnockback).toBe(25);
      expect(l.chongjun?.intervalMs).toBe(600);
    }
  });

  it('剑罡裂天拳：5层数值与目录完全一致', () => {
    const def = TECHNIQUES_V4[JIANGANG_LIETIAN_FIST.id];
    expect(def).toBeDefined();
    expect(def.levels).toHaveLength(5);
    expect(def.role).toBe('link');
    expect(def.link).toEqual({ main: 'body', sub: 'sword' });

    const rayDamages = def.levels.map((l) => l.jiangang?.rayDamage);
    expect(rayDamages).toEqual([12, 17, 23, 31, 42]);

    const bonusPcts = def.levels.map((l) => l.jiangang?.bonusPerStack);
    expect(bonusPcts).toEqual([0.08, 0.10, 0.12, 0.14, 0.16]);

    for (const l of def.levels) {
      expect(l.jiangang?.maxStacks).toBe(8);
      expect(l.jiangang?.durationMs).toBe(4000);
      expect(l.jiangang?.rayRange).toBe(240);
      expect(l.jiangang?.rayCount).toBe(3);
    }
  });
});
