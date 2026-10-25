import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/config/limits';
import { BRANCH_PARAMS } from '../../src/data/branches';
import { createBuild } from '../../src/systems/build';
import { offeredBranches } from '../../src/systems/branchRules';
import { detonationCost, detonationTargets, poisonOverflow, countPoisonKinds, overflowRemainder } from '../../src/systems/poisonBranches';
import { enqueuePoisonCorpse, stepFullCorpse } from '../../src/systems/poisonCorpse';
import { nextPlagueDepth } from '../../src/systems/poisonAux';
import { consumeBudget, createBudget, passCooldown } from '../../src/systems/rateLimit';

describe('毒修金丹分支护栏', () => {
  it('专精五项、非专精四项', () => {
    const build = { ...createBuild('poison', 'wanzhang_poison_art', 'qingmu_gourd'), realm: 'jindan' as const };
    expect(offeredBranches(build).map(b => b.id)).toEqual(['poison_contagion', 'poison_detonate', 'poison_trail', 'poison_corpse']);
    expect(offeredBranches({ ...build, second: 'specialist' }).map(b => b.id))
      .toEqual(['poison_contagion', 'poison_detonate', 'poison_trail', 'poison_corpse', 'poison_confluence']);
  });
  it('引爆优先高毒层，每波最多15个；过滤到期、阈值和圆形边界', () => {
    const targets = Array.from({ length: 100 }, (_, id) => ({ id, stacks: 20 - id % 10, ms: 1000, dist: 100, radius: 10 }));
    const chosen = detonationTargets(targets, false);
    expect(chosen).toHaveLength(15); expect(chosen.slice(0, 10).every(t => t.stacks === 20)).toBe(true);
    expect(chosen[0].id).toBe(0); expect(targets).toHaveLength(100);
    const edge = [{ id: 1, stacks: 7, ms: 1000, dist: 230, radius: 10 }];
    expect(detonationTargets(edge, false)).toHaveLength(0); expect(detonationTargets(edge, true)).toHaveLength(1);
    expect(detonationTargets([{ ...edge[0], ms: 0 }], true)).toHaveLength(0);
    expect(detonationTargets([{ ...edge[0], dist: 230.01 }], true)).toHaveLength(0);
  });
  it('消耗层数向下取整；元婴精英首领25%，普通敌人仍50%', () => {
    expect(detonationCost(9, 'normal', false)).toBe(4); expect(detonationCost(20, 'boss', false)).toBe(10);
    expect(detonationCost(20, 'boss', true)).toBe(5); expect(detonationCost(20, 'elite', true)).toBe(5);
    expect(detonationCost(20, 'normal', true)).toBe(10); expect(detonationCost(6, 'boss', true)).toBe(1);
  });
  it('尸爆待处理队列最多10，执行与腐尸瘟疫共用同一秒预算', () => {
    let queue: number[] = [];
    for (let i = 0; i < 30; i++) queue = enqueuePoisonCorpse(queue, i);
    expect(queue).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const budget = createBudget();
    for (let i = 0; i < 10; i++) expect(consumeBudget(budget, 1000, LIMITS.maxCorpseBurstsPerSec)).toBe(true);
    expect(consumeBudget(budget, 1999, LIMITS.maxCorpseBurstsPerSec)).toBe(false);
    expect(consumeBudget(budget, 2000, LIMITS.maxCorpseBurstsPerSec)).toBe(true);
  });
  it('复用瘟疫链深度：仅显式尸爆链可到第二层，其他触发致死不重启', () => {
    expect(nextPlagueDepth(false, null, LIMITS.maxChainDepth)).toBe(1);
    expect(nextPlagueDepth(true, 1, LIMITS.maxChainDepth)).toBe(2);
    expect(nextPlagueDepth(true, 2, LIMITS.maxChainDepth)).toBeNull();
    expect(nextPlagueDepth(true, null, LIMITS.maxChainDepth)).toBeNull();
  });
  it('首领满层持续2秒；2500ms间隔不能通过断毒、重新满层绕过', () => {
    let result = stepFullCorpse(undefined, 1, true, 'boss', 0);
    result = stepFullCorpse(result.state, 1, true, 'boss', 1999); expect(result.burst).toBe(false);
    result = stepFullCorpse(result.state, 1, true, 'boss', 2000); expect(result.burst).toBe(true);
    result = stepFullCorpse(result.state, 1, true, 'boss', 4499); expect(result.burst).toBe(false);
    result = stepFullCorpse(result.state, 1, true, 'boss', 4500); expect(result.burst).toBe(true);
    result = stepFullCorpse(result.state, 1, false, 'boss', 4501);
    result = stepFullCorpse(result.state, 1, true, 'boss', 4501);
    result = stepFullCorpse(result.state, 1, true, 'boss', 6501); expect(result.burst).toBe(false);
    result = stepFullCorpse(result.state, 1, true, 'boss', 7000); expect(result.burst).toBe(true);
    result = stepFullCorpse(result.state, 2, true, 'boss', 7001); expect(result.burst).toBe(false);
    expect(result.state.readyAt).toBe(0);
  });
  it('百毒交汇只结算真正溢出，失效毒层不贡献，余量不足五层保留', () => {
    expect(poisonOverflow(18, 5, 1000)).toBe(3); expect(poisonOverflow(20, 2, 1000)).toBe(2);
    expect(poisonOverflow(20, 5, 0)).toBe(0); expect(poisonOverflow(20, -1, 1000)).toBe(0);
    expect(overflowRemainder(3)).toBe(3); expect(overflowRemainder(5)).toBe(0); expect(overflowRemainder(17)).toBe(2);
    expect(countPoisonKinds((1 << 2) | (1 << 4) | 1, (1 << 2) | (1 << 4))).toBe(2);
  });
  it('溢出每秒最多8次，五脏俱焚对每个目标1500ms一次', () => {
    const budget = createBudget();
    for (let i = 0; i < 8; i++) expect(consumeBudget(budget, 1000, LIMITS.maxPoisonOverflowsPerSec)).toBe(true);
    expect(consumeBudget(budget, 1999, LIMITS.maxPoisonOverflowsPerSec)).toBe(false);
    expect(consumeBudget(budget, 2000, LIMITS.maxPoisonOverflowsPerSec)).toBe(true);
    const gate = { readyAtMs: 0 }, interval = BRANCH_PARAMS.poison_confluence.organsIntervalMs;
    expect(passCooldown(gate, 1000, interval)).toBe(true); expect(passCooldown(gate, 2499, interval)).toBe(false);
    expect(passCooldown(gate, 2500, interval)).toBe(true);
  });
});
