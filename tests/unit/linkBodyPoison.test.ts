import { describe, expect, it } from 'vitest';
import { FUGU_HUAXUE_PALM } from '../../src/data/techniques/body';
import { WENSHEN_BUHUAI_BODY } from '../../src/data/techniques/poison';
import { TECHNIQUES_V4 } from '../../src/data/techniques';
import { chooseSecond, createBuild, learnBlocker, setRealm, type Build } from '../../src/systems/build';
import { listChoicesV4, type ChoiceCatalogV4 } from '../../src/systems/choices';
import {
  calculateFuguHeal,
  calculateWenshenBurstDamage,
  calculateWenshenDr,
  isFuguPoisonTrigger,
} from '../../src/systems/linkTechniques';
import * as F from './fixtures';

const CATALOG: ChoiceCatalogV4 = {
  ...F.CATALOG_V4,
  techniques: {
    ...F.CATALOG_V4.techniques,
    [FUGU_HUAXUE_PALM.id]: FUGU_HUAXUE_PALM,
    [WENSHEN_BUHUAI_BODY.id]: WENSHEN_BUHUAI_BODY,
  },
};

describe('联动功法第3批纯规则计算', () => {
  describe('腐骨化血掌', () => {
    it('触发判定：体修范围攻击或反震命中返回 true，非触发直接伤害生效', () => {
      expect(isFuguPoisonTrigger({ school: 'body', kind: 'sweep', source: 'direct', fromTrigger: false })).toBe(true);
      expect(isFuguPoisonTrigger({ school: 'body', kind: 'pulse', source: 'direct', fromTrigger: false })).toBe(true);
      expect(isFuguPoisonTrigger({ school: 'body', kind: 'aura', source: 'direct', fromTrigger: false })).toBe(true);
      expect(isFuguPoisonTrigger({ school: 'body', kind: 'zone', source: 'direct', fromTrigger: false })).toBe(true);
      expect(isFuguPoisonTrigger({ school: 'body', source: 'counter' })).toBe(true);
      expect(isFuguPoisonTrigger({ school: 'sword', source: 'counter' })).toBe(true);

      // 触发伤害不再引发叠毒
      expect(isFuguPoisonTrigger({ school: 'body', kind: 'sweep', source: 'trigger', fromTrigger: true })).toBe(false);
      // 剑修/毒修直接攻击不触发体修范围叠毒
      expect(isFuguPoisonTrigger({ school: 'sword', kind: 'projectile', source: 'direct', fromTrigger: false })).toBe(false);
      expect(isFuguPoisonTrigger({ school: 'poison', kind: 'zone', source: 'direct', fromTrigger: false })).toBe(false);
    });

    it('回复计算：站在毒液带或周围有染毒敌人时返回回复量，否则为0', () => {
      expect(calculateFuguHeal(2.0, true, false)).toBe(2.0);
      expect(calculateFuguHeal(2.0, false, true)).toBe(2.0);
      expect(calculateFuguHeal(2.0, true, true)).toBe(2.0);
      expect(calculateFuguHeal(2.0, false, false)).toBe(0);
    });
  });

  describe('瘟神不坏体', () => {
    it('毒爆伤害计算：基础伤害 + 气血上限 × 8%', () => {
      expect(calculateWenshenBurstDamage(12, 1000, 0.08)).toBe(92);
      expect(calculateWenshenBurstDamage(18, 1200, 0.08)).toBe(114);
      expect(calculateWenshenBurstDamage(45, 2500, 0.08)).toBe(245);
    });

    it('减伤计算：站在毒修持续区域内返回减伤率，否则返回0', () => {
      expect(calculateWenshenDr(0.12, true)).toBe(0.12);
      expect(calculateWenshenDr(0.26, true)).toBe(0.26);
      expect(calculateWenshenDr(0.12, false)).toBe(0);
    });
  });
});

describe('联动功法第3批构筑与卡池规则', () => {
  function makeBuild(main: 'sword' | 'body' | 'poison', second?: 'sword' | 'body' | 'poison' | 'specialist'): Build {
    const core = main === 'sword' ? F.SWORD_CORE.id : main === 'body' ? 'bengshan_fist' : 'wanzhang_poison_art';
    let b = createBuild(main, core, F.TR_SWORD_FAN.id);
    b = setRealm(b, 'zhuji');
    if (second) {
      b = chooseSecond(b, second, second === 'specialist' ? undefined : F.TR_BODY_FAN.id);
    }
    return b;
  }

  it('腐骨化血掌：仅在主体副毒构筑下可学，专精或其他副修均不可学', () => {
    const bodyPoison = makeBuild('body', 'poison');
    expect(learnBlocker(bodyPoison, FUGU_HUAXUE_PALM, CATALOG)).toBeNull();
    const choices = listChoicesV4(bodyPoison, CATALOG);
    expect(choices.some((c) => c.choice.kind === 'learn' && c.choice.id === 'fugu_huaxue_palm')).toBe(true);

    const pureBody = makeBuild('body');
    expect(learnBlocker(pureBody, FUGU_HUAXUE_PALM, CATALOG)).toBe('主副组合不符');

    const bodySword = makeBuild('body', 'sword');
    expect(learnBlocker(bodySword, FUGU_HUAXUE_PALM, CATALOG)).toBe('主副组合不符');

    const poisonBody = makeBuild('poison', 'body');
    expect(learnBlocker(poisonBody, FUGU_HUAXUE_PALM, CATALOG)).toBe('主副组合不符');
  });

  it('瘟神不坏体：仅在主毒副体构筑下可学，专精或其他副修均不可学', () => {
    const poisonBody = makeBuild('poison', 'body');
    expect(learnBlocker(poisonBody, WENSHEN_BUHUAI_BODY, CATALOG)).toBeNull();
    const choices = listChoicesV4(poisonBody, CATALOG);
    expect(choices.some((c) => c.choice.kind === 'learn' && c.choice.id === 'wenshen_buhuai_body')).toBe(true);

    const purePoison = makeBuild('poison');
    expect(learnBlocker(purePoison, WENSHEN_BUHUAI_BODY, CATALOG)).toBe('主副组合不符');

    const poisonSword = makeBuild('poison', 'sword');
    expect(learnBlocker(poisonSword, WENSHEN_BUHUAI_BODY, CATALOG)).toBe('主副组合不符');

    const bodyPoison = makeBuild('body', 'poison');
    expect(learnBlocker(bodyPoison, WENSHEN_BUHUAI_BODY, CATALOG)).toBe('主副组合不符');
  });

  it('副修功法达上限（2部）时，不可再选联动功法', () => {
    let b = makeBuild('body', 'poison');
    b = {
      ...b,
      techniques: [
        ...b.techniques,
        { id: 'fugu_poison_swamp', level: 1 },
        { id: 'duanchang_curse', level: 1 },
      ],
    };
    expect(learnBlocker(b, FUGU_HUAXUE_PALM, CATALOG)).toBe('副修功法已达上限');
  });
});

describe('联动功法第3批数据一致性', () => {
  it('腐骨化血掌：5层数值与目录完全一致', () => {
    const def = TECHNIQUES_V4.fugu_huaxue_palm;
    expect(def).toBeDefined();
    expect(def.role).toBe('link');
    expect(def.tags).toContain('passive');
    expect(def.link).toEqual({ main: 'body', sub: 'poison' });
    expect(def.levels).toHaveLength(5);

    const expectedStacks = [2, 3, 3, 4, 5];
    const expectedDamage = [8, 12, 16, 22, 30];
    const expectedHeal = [1.0, 1.5, 2.0, 2.5, 3.5];

    for (let i = 0; i < 5; i++) {
      const fugu = def.levels[i].fuguPalm!;
      expect(fugu.poisonStacks).toBe(expectedStacks[i]);
      expect(fugu.trailDamage).toBe(expectedDamage[i]);
      expect(fugu.healPerSec).toBe(expectedHeal[i]);
      expect(fugu.trailDurationMs).toBe(2500);
      expect(fugu.trailTickMs).toBe(500);
      expect(fugu.maxTrailsPerWave).toBe(4);
    }
  });

  it('瘟神不坏体：5层数值与目录完全一致', () => {
    const def = TECHNIQUES_V4.wenshen_buhuai_body;
    expect(def).toBeDefined();
    expect(def.role).toBe('link');
    expect(def.tags).toContain('passive');
    expect(def.link).toEqual({ main: 'poison', sub: 'body' });
    expect(def.levels).toHaveLength(5);

    const expectedDr = [0.12, 0.15, 0.18, 0.22, 0.26];
    const expectedBurst = [12, 18, 25, 34, 45];

    for (let i = 0; i < 5; i++) {
      const wenshen = def.levels[i].wenshen!;
      expect(wenshen.damageReductionPct).toBeCloseTo(expectedDr[i], 4);
      expect(wenshen.burstDamage).toBe(expectedBurst[i]);
      expect(wenshen.hpRatio).toBe(0.08);
      expect(wenshen.burstRadius).toBe(140);
      expect(wenshen.burstPoisonStacks).toBe(4);
      expect(wenshen.burstIntervalMs).toBe(500);
    }
  });
});
