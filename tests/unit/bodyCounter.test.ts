import { describe, expect, it } from 'vitest';
import { BRANCH_PARAMS } from '../../src/data/branches';
import { PLAYER_BASE, STAT_CAPS } from '../../src/data/player';
import { countPunchKnockback } from '../../src/systems/bodyCounter';
import { passCooldown } from '../../src/systems/rateLimit';
import { createRecoveryBudget, grantRecovery } from '../../src/systems/recovery';
import { addBuff, applyBuffs, createBuffs, pruneBuffs } from '../../src/systems/timedBuffs';
import { computeStatsV4 } from '../../src/systems/stats';
import { createBuild } from '../../src/systems/build';
import * as F from './fixtures';

describe('反震分支护栏', () => {
  it('受伤与击退申请共享 500ms 间隔，长帧不补发', () => {
    const cd = { readyAtMs: 0 };
    expect(passCooldown(cd, 1000, BRANCH_PARAMS.body_counter.intervalMs)).toBe(true);
    expect(passCooldown(cd, 1499, BRANCH_PARAMS.body_counter.intervalMs)).toBe(false);
    expect(passCooldown(cd, 1500, BRANCH_PARAMS.body_counter.intervalMs)).toBe(true);
    expect(passCooldown(cd, 10000, BRANCH_PARAMS.body_counter.intervalMs)).toBe(true);
    expect(passCooldown(cd, 10000, BRANCH_PARAMS.body_counter.intervalMs)).toBe(false);
  });

  it('仅第五个不同生命触发，计数饱和；重复击退不重复计数', () => {
    const seen = new Set<string>();
    for (let id = 0; id < 4; id++) {
      expect(countPunchKnockback(seen, id, 1)).toBe(false);
      expect(countPunchKnockback(seen, id, 1)).toBe(false);
    }
    expect(countPunchKnockback(seen, 0, 2)).toBe(true);
    for (let id = 5; id < 100; id++) expect(countPunchKnockback(seen, id, 1)).toBe(false);
    expect(seen.size).toBe(5);
    seen.clear();
    expect(countPunchKnockback(seen, 0, 2)).toBe(false);
  });

  it('元婴反震回复与其他来源共用每秒 4% 的上限', () => {
    const budget = createRecoveryBudget();
    expect(grantRecovery(budget, 3, 1000, 100)).toBe(3);
    expect(grantRecovery(budget, BRANCH_PARAMS.body_counter.heal, 1500, 100)).toBe(1);
    expect(grantRecovery(budget, 3, 1999, 100)).toBe(0);
    expect(grantRecovery(budget, 3, 2000, 100)).toBe(3);
  });

  it('反震减伤乘法合并、两秒到期，总量封顶 60%', () => {
    const stats = computeStatsV4(PLAYER_BASE,
      createBuild('body', F.BODY_CORE.id, F.TR_BODY_FAN.id), F.CATALOG_V4, STAT_CAPS);
    const buffs = createBuffs();
    const b = BRANCH_PARAMS.body_counter;
    addBuff(buffs, { id: 'counter', durationMs: b.buffMs, damageReductionPct: b.damageReductionPct }, 1000);
    expect(applyBuffs({ ...stats, damageReduction: 0.5 }, buffs, { damageReduction: 0.6 }).damageReduction).toBeCloseTo(0.55);
    expect(applyBuffs({ ...stats, damageReduction: 0.59 }, buffs, { damageReduction: 0.6 }).damageReduction).toBe(0.6);
    expect(pruneBuffs(buffs, 2999)).toBe(false);
    expect(pruneBuffs(buffs, 3000)).toBe(true);
    expect(buffs.size).toBe(0);
  });
});
