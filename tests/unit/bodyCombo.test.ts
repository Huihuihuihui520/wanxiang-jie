import { describe, expect, it } from 'vitest';
import { BRANCH_PARAMS } from '../../src/data/branches';
import { BENGSHAN_FIST } from '../../src/data/techniques/body';
import { effectiveAttack } from '../../src/systems/attackParams';
import { addComboMark, comboStacks, comboStages } from '../../src/systems/bodyCombo';
import { passCooldown } from '../../src/systems/rateLimit';

describe('连击', () => {
  it('金丹两段各65%，元婴第三段100%且必暴击；冷却缩短25%', () => {
    expect(comboStages(false)).toEqual([{ delayMs: 0, power: 0.65, crit: false }, { delayMs: 120, power: 0.65, crit: false }]);
    expect(comboStages(true)).toEqual([...comboStages(false), { delayMs: 240, power: 1, crit: true }]);
    expect(effectiveAttack(BENGSHAN_FIST, 1, { branch: 'body_combo', nascent: false, spirits: [] })!.params)
      .toMatchObject({ cooldownMs: 900 });
  });

  it('易伤最多五层，命中刷新四秒；到期、对象池新生命不继承', () => {
    let mark = addComboMark(undefined, 1, 0);
    for (let i = 0; i < 20; i++) mark = addComboMark(mark, 1, i * 100);
    expect(mark.stacks).toBe(5);
    expect(comboStacks(mark, 1, 5899)).toBe(5);
    expect(comboStacks(mark, 1, 5900)).toBe(0);
    expect(comboStacks(mark, 2, 2000)).toBe(0);
    expect(addComboMark(mark, 2, 2000).stacks).toBe(1);
    expect(addComboMark(mark, 1, 5900).stacks).toBe(1);
  });

  it('精英、首领震荡共用两秒门闸，不能靠多个目标绕过', () => {
    const cd = { readyAtMs: 0 };
    expect(passCooldown(cd, 1000, BRANCH_PARAMS.body_combo.quakeIntervalMs)).toBe(true);
    expect(passCooldown(cd, 2999, BRANCH_PARAMS.body_combo.quakeIntervalMs)).toBe(false);
    expect(passCooldown(cd, 3000, BRANCH_PARAMS.body_combo.quakeIntervalMs)).toBe(true);
  });
});
