import { describe, expect, it } from 'vitest';
import { BRANCHES_BY_ID } from '../../../src/data/v4/branches';
import {
  addSpirit, chooseBranch, chooseSecond, createBuild, equipTreasure, learnBlocker, learnTechnique, setRealm,
  socketBlocker, spiritsFor, upgradeTechnique, type Build,
} from '../../../src/systems/v4/build';
import * as F from './fixtures';

const C = F.CATALOG_V4;

function swordBuild(): Build {
  return createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id);
}

function swordBodyAtZhuji(): Build {
  return chooseSecond(setRealm(swordBuild(), 'zhuji'), 'body', F.TR_BODY_FAN.id);
}

describe('v4 路线', () => {
  it('筑基前不能选副修；副修必须是不同流派；只能选一次', () => {
    expect(() => chooseSecond(swordBuild(), 'body', F.TR_BODY_FAN.id)).toThrow();
    const zhuji = setRealm(swordBuild(), 'zhuji');
    expect(() => chooseSecond(zhuji, 'sword', F.TR_SWORD_FAN.id)).toThrow();
    const b = chooseSecond(zhuji, 'body', F.TR_BODY_FAN.id);
    expect(b.treasures.sub?.id).toBe(F.TR_BODY_FAN.id);
    expect(() => chooseSecond(b, 'specialist')).toThrow();
  });

  it('专精不赠送第二件法宝', () => {
    const b = chooseSecond(setRealm(swordBuild(), 'zhuji'), 'specialist');
    expect(b.treasures.sub).toBeUndefined();
  });
});

describe('v4 功法学习', () => {
  it('炼气 3 个槽（含核心）；核心不能再学；不属于主副修的不能学', () => {
    let b = swordBuild();
    expect(learnBlocker(b, F.SWORD_CORE, C)).toBe('已学会');
    expect(learnBlocker(b, F.BODY_AUX1, C)).toBe('不属于主修或副修流派');
    b = learnTechnique(b, F.SWORD_AUX1, C);
    b = learnTechnique(b, F.SWORD_AUX2, C);
    expect(learnBlocker(b, F.SWORD_AUX3, C)).toBe('功法槽已满');
  });

  it('副修功法（含联动）最多 2 部', () => {
    let b = setRealm(swordBodyAtZhuji(), 'jindan');
    b = learnTechnique(b, F.BODY_AUX1, C);
    b = learnTechnique(b, F.LINK_SWORD_BODY, C);
    expect(learnBlocker(b, F.BODY_AUX2, C)).toBe('副修功法已达上限');
    expect(learnBlocker(b, F.SWORD_AUX1, C)).toBeNull();
  });

  it('联动功法只在对应主副组合下可学', () => {
    const spec = chooseSecond(setRealm(swordBuild(), 'zhuji'), 'specialist');
    expect(learnBlocker(spec, F.LINK_SWORD_BODY, C)).toBe('主副组合不符');
    expect(learnBlocker(swordBodyAtZhuji(), F.LINK_SWORD_BODY, C)).toBeNull();
  });

  it('升层到 5 层为止', () => {
    let b = swordBuild();
    for (let i = 0; i < 4; i++) b = upgradeTechnique(b, F.SWORD_CORE.id);
    expect(() => upgradeTechnique(b, F.SWORD_CORE.id)).toThrow();
  });
});

describe('v4 金丹分支', () => {
  it('金丹前不能选；专精分支只给专精；只能选一次', () => {
    const general = BRANCHES_BY_ID.sword_chain;
    const special = BRANCHES_BY_ID.sword_follow;
    expect(() => chooseBranch(swordBodyAtZhuji(), general)).toThrow();
    const jindan = setRealm(swordBodyAtZhuji(), 'jindan');
    expect(() => chooseBranch(jindan, special)).toThrow();
    expect(() => chooseBranch(jindan, BRANCHES_BY_ID.body_counter)).toThrow();
    const chosen = chooseBranch(jindan, general);
    expect(chosen.branch).toBe('sword_chain');
    expect(() => chooseBranch(chosen, general)).toThrow();
    const spec = setRealm(chooseSecond(setRealm(swordBuild(), 'zhuji'), 'specialist'), 'jindan');
    expect(chooseBranch(spec, special).branch).toBe('sword_follow');
  });
});

describe('v4 器灵', () => {
  it('自动镶到兼容的法宝；孔满或不兼容时进入储备', () => {
    let b = swordBodyAtZhuji();
    let r = addSpirit(b, F.SP_BOUNCE.id, C);
    expect(r.placed).toBe('main');
    b = r.build;
    // 范围器灵只兼容范围功法：还没学体修功法时进储备，学会后自动镶到副修法宝
    r = addSpirit(b, F.SP_ENLARGE.id, C);
    expect(r.placed).toBeNull();
    expect(socketBlocker(r.build, 'sub', F.SP_ENLARGE.id, C)).toBe('没有适配的功法');
    b = learnTechnique(r.build, F.BODY_AUX1, C);
    expect(b.treasures.sub?.spirits).toEqual([F.SP_ENLARGE.id]);
    expect(b.reserve).toEqual([]);
    // 凡品 1 孔已满
    r = addSpirit(b, F.SP_SPLIT.id, C);
    expect(r.placed).toBeNull();
    expect(r.build.reserve).toEqual([F.SP_SPLIT.id]);
    expect(() => addSpirit(r.build, F.SP_SPLIT.id, C)).toThrow();
  });

  it('同一法宝最多一个主要形态；专精器灵只在专精时生效', () => {
    let b = equipTreasure(swordBuild(), F.TR_SWORD_XIAN.id, C);
    b = addSpirit(b, F.SP_ORBIT.id, C).build;
    expect(socketBlocker(b, 'main', F.SP_ZONE.id, C)).toBe('已有主要形态器灵');
    expect(socketBlocker(b, 'main', F.SP_SWORD_SPEC.id, C)).toBe('只在专精时生效');
  });

  it('换法宝时器灵迁移到新法宝，孔不够的进储备，补孔后自动镶回', () => {
    let b = equipTreasure(swordBuild(), F.TR_SWORD_XIAN.id, C);
    b = addSpirit(b, F.SP_BOUNCE.id, C).build;
    b = addSpirit(b, F.SP_SPLIT.id, C).build;
    expect(b.treasures.main.spirits).toEqual([F.SP_BOUNCE.id, F.SP_SPLIT.id]);
    b = equipTreasure(b, F.TR_SWORD_FAN.id, C);
    expect(b.treasures.main).toEqual({ id: F.TR_SWORD_FAN.id, spirits: [F.SP_BOUNCE.id] });
    expect(b.reserve).toEqual([F.SP_SPLIT.id]);
    b = equipTreasure(b, F.TR_SWORD_SHEN.id, C);
    expect(b.treasures.main.spirits).toEqual([F.SP_BOUNCE.id, F.SP_SPLIT.id]);
    expect(b.reserve).toEqual([]);
  });

  it('器灵只影响所在法宝对应流派的功法', () => {
    let b = addSpirit(swordBodyAtZhuji(), F.SP_BOUNCE.id, C).build;
    b = learnTechnique(b, F.BODY_AUX1, C);
    expect(spiritsFor(b, F.SWORD_CORE, C).map((s) => s.id)).toEqual([F.SP_BOUNCE.id]);
    expect(spiritsFor(b, F.BODY_AUX1, C)).toEqual([]);
  });
});
