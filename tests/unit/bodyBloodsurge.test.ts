import { describe, expect, it } from 'vitest';
import { bloodsurgeHeal, bloodsurgeMode } from '../../src/systems/bodyBloodsurge';
import { createRecoveryBudget, grantRecovery } from '../../src/systems/recovery';

describe('血涌', () => {
  it('严格按50%区分高低，恰好50%不耗血、不吸血', () => {
    expect(bloodsurgeMode(50.01, 100)).toBe('high');
    expect(bloodsurgeMode(50, 100)).toBe('neutral');
    expect(bloodsurgeMode(49.99, 100)).toBe('low');
  });

  it('单拳多个目标每次申请2点，合计最多4点，额外命中作废', () => {
    let used = 0;
    const grants = Array.from({ length: 20 }, () => { const heal = bloodsurgeHeal(used); used += heal; return heal; });
    expect(grants.slice(0, 3)).toEqual([2, 2, 0]);
    expect(used).toBe(4);
    expect(grants.slice(2).every(n => n === 0)).toBe(true);
  });

  it('单拳上限与全局每秒4%预算同时生效，其他来源先回复也会占预算', () => {
    const budget = createRecoveryBudget();
    expect(grantRecovery(budget, 3, 1000, 100)).toBe(3);
    expect(grantRecovery(budget, bloodsurgeHeal(0), 1100, 100)).toBe(1);
    expect(grantRecovery(budget, bloodsurgeHeal(2), 1100, 100)).toBe(0);
    expect(grantRecovery(budget, bloodsurgeHeal(0), 2000, 100)).toBe(2);
  });
});
