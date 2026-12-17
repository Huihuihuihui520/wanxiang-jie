import { describe, expect, it } from 'vitest';
import { ITEM_BY_ID, ITEMS, RULE_ITEM_PARAMS, RULE_ITEMS, STAT_ITEMS } from '../../src/data/itemsData';
import { PLAYER_BASE, STAT_UPGRADE_BASE, UPGRADE_RARITY_MULT } from '../../src/data/shop';
import type { StatKey } from '../../src/data/types';
import {
  calcArmorDamageMultiplier,
  calcCloseRangeDamageMul,
  calcOverflowBoltDamage,
  calcSkillHitDamage,
  resolveAnnihilationPair,
  resolveIncomingDamage,
  resolveWaveHeal,
} from '../../src/systems/combat';
import { SKILL_BY_ID } from '../../src/data/skillsData';
import {
  applyArmorBreak,
  applyBurn,
  applySeed,
  applyWallStun,
  createEnemyStatus,
  stepEnemyStatus,
  tickEarthPoise,
} from '../../src/systems/enemyStatus';
import {
  analyzePentagonEdges,
  calcAnnihilationBlast,
  canTriggerEngineReaction,
  computeSlotCooldown,
  createFiveElementState,
  stepFiveElementEngine,
  tryConsumeAnnihilation,
  type FormationSlotConfig,
} from '../../src/systems/fiveElementEngine';
import {
  applyStatUpgrade,
  calcStatUpgradeValue,
  computePlayerStats,
  computeRuleModifiers,
  createLifestealThrottler,
  createStatUpgrades,
  tryTriggerLifesteal,
} from '../../src/systems/stats';

describe('v3.0 Step 3：8 维淬脉属性、线性 EHP 护体、噬灵节流器与 24 商店道具', () => {
  it('玩家初始 8 维白板严格匹配冻结数值，且升级倍率 1×/1.5×/2.2× 正确', () => {
    const base = computePlayerStats({});
    expect(base.maxHp).toBe(100);
    expect(base.armor).toBe(0);
    expect(base.moveSpeed).toBe(225);
    expect(base.strength).toBe(10);
    expect(base.spirit).toBe(10);
    expect(base.atkSpeedPct).toBe(0);
    expect(base.critRate).toBeCloseTo(0.05);
    expect(base.lifestealRate).toBe(0);
    expect(base.orbDropMul).toBe(1);
    expect(base.pickupRadius).toBe(PLAYER_BASE.pickupRadius);
    expect(base.enemySpeedMul).toBe(1);
    expect(base.shieldCap).toBe(50);

    const keys: StatKey[] = ['maxHp', 'armor', 'moveSpeedPct', 'strength', 'spirit', 'atkSpeedPct', 'critRatePct', 'lifestealPct'];
    const intKeys = new Set<StatKey>(['maxHp', 'armor', 'strength', 'spirit']);
    for (const key of keys) {
      for (const rarity of [1, 2, 3] as const) {
        const expected = STAT_UPGRADE_BASE[key] * UPGRADE_RARITY_MULT[rarity];
        if (intKeys.has(key)) expect(calcStatUpgradeValue(key, rarity)).toBe(Math.round(expected));
        else expect(calcStatUpgradeValue(key, rarity)).toBeCloseTo(expected);
      }
    }

    const upgrades = createStatUpgrades();
    applyStatUpgrade(upgrades, 'maxHp', 2); // +15
    applyStatUpgrade(upgrades, 'armor', 3); // +4
    applyStatUpgrade(upgrades, 'moveSpeedPct', 1); // +6%
    applyStatUpgrade(upgrades, 'strength', 2); // +6
    applyStatUpgrade(upgrades, 'spirit', 3); // +9
    applyStatUpgrade(upgrades, 'atkSpeedPct', 2); // +12%
    applyStatUpgrade(upgrades, 'critRatePct', 1); // +5%
    applyStatUpgrade(upgrades, 'lifestealPct', 2); // +4.5%
    const upgraded = computePlayerStats({}, upgrades);
    expect(upgraded.maxHp).toBe(115);
    expect(upgraded.armor).toBe(4);
    expect(upgraded.moveSpeed).toBeCloseTo(225 * 1.06);
    expect(upgraded.strength).toBe(16);
    expect(upgraded.spirit).toBe(19);
    expect(upgraded.atkSpeedPct).toBeCloseTo(0.12);
    expect(upgraded.critRate).toBeCloseTo(0.1);
    expect(upgraded.lifestealRate).toBeCloseTo(0.045);
  });

  it('线性 EHP 护体减伤与负护体增伤公式正确，且先破护盾后扣血', () => {
    expect(calcArmorDamageMultiplier(0)).toBeCloseTo(1);
    expect(calcArmorDamageMultiplier(15)).toBeCloseTo(100 / (100 + 15 * 6.67));
    expect(calcArmorDamageMultiplier(-10)).toBeCloseTo(1.5);

    const mitigated = resolveIncomingDamage(100, 0, 100, 15);
    expect(mitigated.hpLost).toBe(Math.round(100 * (100 / (100 + 15 * 6.67))));
    expect(mitigated.hp).toBe(100 - mitigated.hpLost);

    const amplified = resolveIncomingDamage(100, 0, 20, -10);
    expect(amplified.hpLost).toBe(30);
    expect(amplified.hp).toBe(70);

    const broken = resolveIncomingDamage(100, 10, 18, 0);
    expect(broken.shieldBroken).toBe(true);
    expect(broken.shield).toBe(0);
    expect(broken.hp).toBe(92);
  });

  it('噬灵吸血节流器：非持续按概率回 1 血、DoT/满血不耗配额、1s 上限 10 血并随滑窗恢复', () => {
    const throttler = createLifestealThrottler();
    let hp = 50;
    const maxHp = 100;

    // DoT 与满血均不触发、不消耗 10 血配额
    expect(tryTriggerLifesteal(throttler, 100, 1, 0, hp, maxHp, true)).toEqual({ healed: 0, nextHp: 50 });
    expect(tryTriggerLifesteal(throttler, 100, 1, 0, maxHp, maxHp, false)).toEqual({ healed: 0, nextHp: 100 });
    expect(throttler.timestampsMs).toHaveLength(0);

    // 未命中概率（rngVal >= rate）不回血也不占配额
    expect(tryTriggerLifesteal(throttler, 100, 0.3, 0.3, hp, maxHp, false)).toEqual({ healed: 0, nextHp: 50 });
    expect(throttler.timestampsMs).toHaveLength(0);

    // 连续触发 12 次，第 11/12 次被每秒 10 血硬上限拦截
    for (let i = 0; i < 12; i++) {
      const res = tryTriggerLifesteal(throttler, 200 + i * 20, 1, 0.1, hp, maxHp, false);
      hp = res.nextHp;
    }
    expect(hp).toBe(60);
    expect(throttler.timestampsMs).toHaveLength(10);

    // 1000ms 滑动窗口过期后恢复触发
    const afterWindow = tryTriggerLifesteal(throttler, 1200, 1, 0.1, hp, maxHp, false);
    expect(afterWindow.healed).toBe(1);
    expect(afterWindow.nextHp).toBe(61);
  });

  it('27 个商店道具冻结表完整（23 个数值道具含 I16 上限 3 层与 I21–I23 防御丹药 + 4 本唯一心法）', () => {
    expect(ITEMS).toHaveLength(27);
    expect(STAT_ITEMS).toHaveLength(23);
    expect(RULE_ITEMS).toHaveLength(4);
    expect(ITEM_BY_ID.I16.maxStacks).toBe(3);
    expect(ITEM_BY_ID.I21.consText).toEqual([]);
    for (const item of STAT_ITEMS) {
      expect(item.kind).toBe('stat');
      expect(item.maxStacks).toBe(item.id === 'I16' ? 3 : null);
      expect(item.prosText.length).toBeGreaterThan(0);
      if (item.id !== 'I21') expect(item.consText.length).toBeGreaterThan(0);
    }
    for (const rule of RULE_ITEMS) {
      expect(rule.kind).toBe('rule');
      expect(rule.maxStacks).toBe(1);
    }
    expect(ITEM_BY_ID.I16.price).toBe(22);
    expect(ITEM_BY_ID.R01.price).toBe(44);

    // 多层正负叠加 + 气血保底 20
    const stacked = computePlayerStats({ I01: 2, I16: 2, I20: 5, R04: 1 });
    expect(stacked.strength).toBe(10 + 16 - 8);
    expect(stacked.maxHp).toBe(20); // 100 + 20 + 20 - 125 = -5 -> clamp 20
    expect(stacked.orbDropMul).toBeCloseTo(1 + 0.4 + 0.3);
    expect(stacked.pickupRadius).toBe(Math.round(72 * 1.4));
    expect(stacked.enemySpeedMul).toBeCloseTo(1.1);

    // I21–I23 生存防御丹药数值校验
    const defBuild = computePlayerStats({ I21: 1, I22: 1, I23: 1 });
    expect(defBuild.maxHp).toBe(100 + 22 + 30 + 45);
    expect(defBuild.armor).toBe(2 + 4 + 6);
    expect(defBuild.atkSpeedPct).toBeCloseTo(-0.03);
    expect(defBuild.lifestealRate).toBeCloseTo(0.04);
    expect(defBuild.moveSpeed).toBe(Number((225 * 0.95).toFixed(2)));
  });

  it('R01–R04 规则心法数值准确且严守 isDerived=true 防无限循环底线', () => {
    const rules = computeRuleModifiers({ R01: 1, R02: 1, R03: 1, R04: 1 });
    expect(rules.overflowBoltOn).toBe(true);
    expect(rules.annihilationRadiusMul).toBeCloseTo(1.3);
    expect(rules.annihilationDamageMul).toBeCloseTo(1.25);
    expect(rules.closeRangeDamageMul).toBeCloseTo(1.25);
    expect(rules.enemySpeedMul).toBeCloseTo(1.1);
    expect(rules.pickupRadiusMul).toBeCloseTo(1.4);

    // R01 灵压满层溢出与派生灵弹
    const formation: FormationSlotConfig[] = [
      { element: 'metal', skillId: 'W04', tier: 1 }, // 0.3s 极快攻速，生 1:水
      { element: 'water', skillId: 'W05', tier: 1 }, // 1.3s
      { element: 'wood', skillId: null, tier: 1 },
      { element: 'fire', skillId: null, tier: 1 },
      { element: 'earth', skillId: null, tier: 1 },
    ];
    const state = createFiveElementState(formation, 0);
    state.slots[1].pressure = 5;
    let overflowCount = 0;
    stepFiveElementEngine(state, formation, 10, {
      onPressureOverflow: () => { overflowCount += 1; },
    });
    expect(overflowCount).toBe(1);
    expect(calcOverflowBoltDamage(25)).toBe(Math.round(25 * RULE_ITEM_PARAMS.R01.boltSpiritRatio));
    expect(canTriggerEngineReaction(true)).toBe(false);
    expect(tryConsumeAnnihilation(state, 1, true)).toBeNull();

    // R02 连爆余震：半径 +30%、伤害 +25% 且强制 isDerived=true
    const baseBlast = calcAnnihilationBlast(20, 0, 0.99, 1, 1);
    const r02Blast = calcAnnihilationBlast(20, 0, 0.99, rules.annihilationRadiusMul, rules.annihilationDamageMul);
    expect(r02Blast.isDerived).toBe(true);
    expect(r02Blast.radius).toBe(Math.round(baseBlast.radius * 1.3));
    expect(r02Blast.damage).toBe(Math.round((20 + 20 * 1.35) * 1.25));

    // R03 近身破甲：<=180px 非派生 +25%，>180px 或 isDerived=true 严格不触发
    expect(calcCloseRangeDamageMul(0, 0, 180, 0, false, rules.closeRangeDamageMul)).toBeCloseTo(1.25);
    expect(calcCloseRangeDamageMul(0, 0, 181, 0, false, rules.closeRangeDamageMul)).toBe(1);
    expect(calcCloseRangeDamageMul(0, 0, 50, 0, true, rules.closeRangeDamageMul)).toBe(1);
    expect(analyzePentagonEdges(formation)).toHaveLength(5);
  });

  it('五行异常状态机、湮灭反应对与单波治疗软上限正常', () => {
    const s = createEnemyStatus();
    for (let i = 0; i < 8; i++) applyArmorBreak(s, 1, 4000);
    expect(s.armorBreakStacks).toBe(5);
    expect(applySeed(s)).toBe(false);
    expect(applySeed(s)).toBe(false);
    expect(applySeed(s)).toBe(true);

    applyBurn(s, 2, 1600);
    expect(stepEnemyStatus(s, 1000).burnTickCount).toBe(2);
    expect(tickEarthPoise(s)).toBe(false);
    expect(tickEarthPoise(s)).toBe(false);
    expect(tickEarthPoise(s)).toBe(true);
    expect(applyWallStun(s, 500, 1500)).toBe(true);
    expect(applyWallStun(s, 500, 1500)).toBe(false);

    const first = resolveWaveHeal(50, 100, 60, 0, 0.6);
    expect(first.healed).toBe(50);
    expect(resolveWaveHeal(80, 100, 20, 60, 0.6).healed).toBe(5);
    expect(resolveAnnihilationPair('water', 'fire')).toBe('water_fire');
    expect(resolveAnnihilationPair('earth', 'water')).toBe('earth_water');
  });

  it('8 维属性完整接入战斗结算，且同帧噬灵吸血与受击结算顺序不互相覆盖', () => {
    const stats = computePlayerStats({ I09: 2, I11: 1, I12: 1 }); // +10%噬灵, +8力, +8灵, +26%攻速, +8%会心, -4护体
    expect(stats.lifestealRate).toBeCloseTo(0.1);
    expect(stats.strength).toBe(18);
    expect(stats.spirit).toBe(18);
    expect(stats.atkSpeedPct).toBeCloseTo(0.26);
    expect(stats.critRate).toBeCloseTo(0.13);
    expect(stats.armor).toBe(-4);

    // 力道/灵力/攻速生效
    expect(calcSkillHitDamage(SKILL_BY_ID.W01, 1, stats.strength, stats.spirit, stats.maxHp, 1)).toBe(Math.round(8 + 18 * 0.65));
    expect(calcSkillHitDamage(SKILL_BY_ID.W04, 1, stats.strength, stats.spirit, stats.maxHp, 1)).toBe(Math.round(7 + 18 * 0.55));
    expect(computeSlotCooldown(SKILL_BY_ID.W04.cooldownMs, stats.atkSpeedPct, 0).effectiveBaseCD).toBeCloseTo(300 / 1.26);

    // 模拟单帧先噬灵命中回血、后受击扣血：回血必须保留而不能被外部旧 hp 覆盖
    const throttler = createLifestealThrottler();
    let hp = 50;
    for (let i = 0; i < 3; i++) {
      const ls = tryTriggerLifesteal(throttler, 100 + i * 10, stats.lifestealRate, 0.05, hp, stats.maxHp, false);
      hp = ls.nextHp;
    }
    expect(hp).toBe(53);
    const hit = resolveIncomingDamage(hp, 0, 10, stats.armor);
    expect(hit.hpLost).toBe(12); // -4 护体 -> 1.2x 伤害
    expect(hit.hp).toBe(41);
  });
});
