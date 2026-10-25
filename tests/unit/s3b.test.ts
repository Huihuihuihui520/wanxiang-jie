import { describe, expect, it } from 'vitest';
import { BRANCH_PARAMS, BRANCHES_BY_ID } from '../../src/data/branches';
import { BENGSHAN_FIST, TAIBAI_SWORD_ART, WANZHANG_POISON_ART } from '../../src/data/techniques';
import { effectiveAttack } from '../../src/systems/attackParams';
import { contagionTargets, executeBonus, offeredBranches, shouldExecute } from '../../src/systems/branchRules';
import { addSpirit, chooseSecond, createBuild, ownsSpirit, setRealm, type Build } from '../../src/systems/build';
import { listChestOffers, previewEquip, rollChestOffers, treasureOffered } from '../../src/systems/chestRewards';
import { createRng } from '../../src/systems/rng';
import * as F from './fixtures';

// S3b：宝箱奖励与换装预览、金丹分支（斩首、余震、传染）的规则

const C = F.CATALOG_V4;

function swordAt(realm: Build['realm']): Build {
  return setRealm(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), realm);
}

describe('宝箱：法宝或器灵', () => {
  it('高阶法宝按境界开放：仙品要金丹，神品要元婴；不给当前装备', () => {
    expect(treasureOffered(swordAt('zhuji'), F.TR_SWORD_XIAN.id, C)).toBe(false);
    expect(treasureOffered(swordAt('jindan'), F.TR_SWORD_XIAN.id, C)).toBe(true);
    expect(treasureOffered(swordAt('jindan'), F.TR_SWORD_SHEN.id, C)).toBe(false);
    expect(treasureOffered(swordAt('yuanying'), F.TR_SWORD_SHEN.id, C)).toBe(true);
    expect(treasureOffered(swordAt('yuanying'), F.TR_SWORD_FAN.id, C)).toBe(false);
  });

  it('没有对应流派法宝槽的法宝不出现；选了副修后副修法宝可以出现', () => {
    expect(treasureOffered(swordAt('jindan'), F.TR_BODY_FAN.id, C)).toBe(false);
    const sub = chooseSecond(swordAt('zhuji'), 'body', F.TR_BODY_FAN.id);
    expect(treasureOffered(sub, F.TR_BODY_FAN.id, C)).toBe(false);
    expect(treasureOffered(sub, F.TR_SWORD_FAN.id, C)).toBe(false);
  });

  it('不出现品阶低于当前法宝的法宝', () => {
    const xian = { ...swordAt('yuanying'), treasures: { main: { id: F.TR_SWORD_XIAN.id, spirits: [] } } };
    expect(treasureOffered(xian, F.TR_SWORD_FAN.id, C)).toBe(false);
    expect(treasureOffered(xian, F.TR_SWORD_SHEN.id, C)).toBe(true);
  });

  it('器灵沿用三选一的出现条件；炼气没有器灵；选项不重复', () => {
    expect(listChestOffers(swordAt('lianqi'), C)).toEqual([]);
    const offers = rollChestOffers(swordAt('jindan'), C, createRng(1), 10);
    expect(offers.some((o) => o.kind === 'spirit')).toBe(true);
    expect(offers.some((o) => o.kind === 'treasure' && o.id === F.TR_SWORD_XIAN.id)).toBe(true);
    expect(new Set(offers.map((o) => `${o.kind}:${o.id}`)).size).toBe(offers.length);
  });
});

describe('换装预览与器灵迁移', () => {
  it('预览不改原构筑；确认后旧法宝移除，器灵迁到新法宝', () => {
    const before = addSpirit(swordAt('jindan'), F.SP_SPLIT.id, C).build;
    const preview = previewEquip(before, F.TR_SWORD_XIAN.id, C);
    expect(before.treasures.main).toEqual({ id: F.TR_SWORD_FAN.id, spirits: [F.SP_SPLIT.id] });
    expect(preview.replaced).toBe(F.TR_SWORD_FAN.id);
    expect(preview.build.treasures.main).toEqual({ id: F.TR_SWORD_XIAN.id, spirits: [F.SP_SPLIT.id] });
    expect(preview.kept).toEqual([F.SP_SPLIT.id]);
    expect(preview.reserved).toEqual([]);
  });

  it('换装、取消都不会复制或丢失器灵', () => {
    let b = addSpirit(swordAt('yuanying'), F.SP_SPLIT.id, C).build;
    b = { ...b, treasures: { main: { id: F.TR_SWORD_SHEN.id, spirits: [F.SP_SPLIT.id, F.SP_BOUNCE.id, F.SP_ORBIT.id] } } };
    // 换成只有 2 孔的仙品：第三个器灵进入储备
    const preview = previewEquip(b, F.TR_SWORD_XIAN.id, C);
    const all = [...preview.build.treasures.main.spirits, ...preview.build.reserve];
    expect(all.sort()).toEqual([F.SP_BOUNCE.id, F.SP_ORBIT.id, F.SP_SPLIT.id].sort());
    expect(preview.reserved).toHaveLength(1);
    for (const id of [F.SP_SPLIT.id, F.SP_BOUNCE.id, F.SP_ORBIT.id]) expect(ownsSpirit(preview.build, id)).toBe(true);
    // 取消就是丢弃预览：原构筑不变
    expect(b.treasures.main.spirits).toHaveLength(3);
    expect(b.reserve).toEqual([]);
  });
});

describe('金丹分支', () => {
  it('面板只给出已接入运行时的分支', () => {
    expect(offeredBranches(swordAt('jindan')).map((b) => b.id)).toEqual(['sword_chain', 'sword_execute', 'sword_shadow', 'sword_volley']);
    expect(offeredBranches({ ...swordAt('jindan'), main: 'body' }).map((b) => b.id)).toEqual(['body_counter', 'body_aftershock', 'body_bloodsurge', 'body_combo']);
    expect(offeredBranches({ ...swordAt('jindan'), main: 'poison' }).map((b) => b.id)).toEqual(['poison_contagion', 'poison_detonate', 'poison_trail', 'poison_corpse']);
  });

  const E = BRANCH_PARAMS.sword_execute;

  it('斩首：普通敌人命中后气血低于 25% 直接处决；精英、首领不能被处决', () => {
    expect(shouldExecute('normal', 24, 100, E)).toBe(true);
    expect(shouldExecute('normal', 25, 100, E)).toBe(false);
    expect(shouldExecute('normal', 0, 100, E)).toBe(false);
    expect(shouldExecute('elite', 1, 100, E)).toBe(false);
    expect(shouldExecute('boss', 1, 100, E)).toBe(false);
  });

  it('斩首：精英、首领额外伤害 35%，半血以下 60%，单次不超过 200；普通敌人没有额外伤害', () => {
    expect(executeBonus('elite', 100, 100, 100, E)).toBeCloseTo(35);
    expect(executeBonus('boss', 49, 100, 100, E)).toBeCloseTo(60);
    expect(executeBonus('boss', 10, 100, 1000, E)).toBe(200);
    expect(executeBonus('normal', 10, 100, 100, E)).toBe(0);
  });

  it('斩首只改核心功法：冷却 +50%，并带处决线', () => {
    const core = effectiveAttack(TAIBAI_SWORD_ART, 1, { branch: BRANCHES_BY_ID.sword_execute.id, nascent: false, spirits: [] })!;
    expect(core.extras.executePct).toBe(E.executePct);
    expect('cooldownMs' in core.params && core.params.cooldownMs).toBeCloseTo(1100 * E.cooldownMul);
  });

  it('余震只作用于挥击核心；传染只作用于区域核心，并区分元婴', () => {
    expect(effectiveAttack(BENGSHAN_FIST, 1, { branch: 'body_aftershock', nascent: false, spirits: [] })!.extras.aftershock).toBe(true);
    expect(effectiveAttack(BENGSHAN_FIST, 1, { nascent: false, spirits: [] })!.extras.aftershock).toBe(false);
    expect(effectiveAttack(WANZHANG_POISON_ART, 1, { branch: 'poison_contagion', nascent: true, spirits: [] })!.extras.contagion)
      .toEqual({ nascent: true });
    expect(effectiveAttack(WANZHANG_POISON_ART, 1, { nascent: false, spirits: [] })!.extras.contagion).toBeNull();
  });

  it('传染目标：范围内毒层更少的敌人，由近到远最多 3 个', () => {
    const candidates = [
      { id: 1, stacks: 0, dist: 90 }, { id: 2, stacks: 10, dist: 10 }, { id: 3, stacks: 2, dist: 30 },
      { id: 4, stacks: 1, dist: 50 }, { id: 5, stacks: 0, dist: 120 }, { id: 6, stacks: 0, dist: 70 },
    ];
    expect(contagionTargets(10, candidates, 100, 3)).toEqual([3, 4, 6]);
    expect(contagionTargets(0, candidates, 100, 3)).toEqual([]);
  });
});
