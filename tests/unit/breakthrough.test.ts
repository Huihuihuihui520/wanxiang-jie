import { describe, expect, it } from 'vitest';
import { getBreakthroughChoicesForWave } from '../../src/data/breakthroughData';
import {
  calcEffectivePierce,
  calcSwordWaveDamage,
  calcTotalAnnihilationDamageMul,
  computeBreakthroughModifiers,
  createBlastHealThrottler,
  getSlotSameElemCritBonus,
  resolveDeathSave,
  stepNascentAura,
  tryTriggerBlastHeal,
} from '../../src/systems/breakthrough';
import {
  analyzePentagonEdges,
  createFiveElementState,
  stepFiveElementEngine,
  type FormationSlotConfig,
} from '../../src/systems/fiveElementEngine';

describe('v3.0 Step 5 三次大境界破境（筑基/金丹/元婴）纯逻辑', () => {
  it('第 4/9/14 波各精确产出 3 个所属境界破境，非破境波返回空', () => {
    const w4 = getBreakthroughChoicesForWave(4);
    expect(w4.map((b) => b.id)).toEqual(['BT_SWORD_WAVE', 'BT_PIERCE_PLUS', 'BT_BLAST_MASTER']);
    const w9 = getBreakthroughChoicesForWave(9);
    expect(w9.map((b) => b.id)).toEqual(['BT_DEEP_PRESSURE', 'BT_BLAST_HEAL', 'BT_SAME_CRIT']);
    const w14 = getBreakthroughChoicesForWave(14);
    expect(w14.map((b) => b.id)).toEqual(['BT_SLOT0_HASTE', 'BT_DEATH_SAVE', 'BT_NASCENT_AURA']);
    expect(getBreakthroughChoicesForWave(3)).toEqual([]);
    expect(getBreakthroughChoicesForWave(10)).toEqual([]);
  });

  it('筑基：剑气纵横 50% 威力、穿杨破军仅远程 +1 穿、煞爆精通 +45% 叠乘 R02', () => {
    const mods = computeBreakthroughModifiers(['BT_SWORD_WAVE', 'BT_PIERCE_PLUS', 'BT_BLAST_MASTER']);
    expect(mods.meleeSwordWave).toBe(true);
    expect(calcSwordWaveDamage(45)).toBe(23);
    expect(calcEffectivePierce('ranged', 0, mods.rangedBonusPierce)).toBe(1);
    expect(calcEffectivePierce('ranged', 3, mods.rangedBonusPierce)).toBe(4);
    expect(calcEffectivePierce('melee', 999, mods.rangedBonusPierce)).toBe(999);
    expect(calcEffectivePierce('magic', 999, mods.rangedBonusPierce)).toBe(999);
    expect(calcTotalAnnihilationDamageMul(1.25, mods.annihilationDamageBonus)).toBeCloseTo(1.7);
  });

  it('金丹：浩瀚灵压上限升至 8 层、同源化极每条激活同源边 +12% 会心率', () => {
    const mods = computeBreakthroughModifiers(['BT_DEEP_PRESSURE', 'BT_SAME_CRIT']);
    expect(mods.maxPressure).toBe(8);

    const formation: FormationSlotConfig[] = [
      { element: 'metal', skillId: 'W04', tier: 1 },
      { element: 'water', skillId: 'W05', tier: 1 },
      { element: 'metal', skillId: 'W01', tier: 1 },
      { element: 'metal', skillId: 'W02', tier: 1 },
      { element: 'metal', skillId: 'W03', tier: 1 },
    ];
    const edges = analyzePentagonEdges(formation);
    expect(getSlotSameElemCritBonus(3, edges, mods.sameEdgeCritBonus)).toBeCloseTo(0.24);
    expect(getSlotSameElemCritBonus(2, edges, mods.sameEdgeCritBonus)).toBeCloseTo(0.12);
    expect(getSlotSameElemCritBonus(0, edges, mods.sameEdgeCritBonus)).toBeCloseTo(0.12);
    expect(getSlotSameElemCritBonus(1, edges, mods.sameEdgeCritBonus)).toBe(0);

    const inactiveEdges = analyzePentagonEdges([
      { element: 'metal', skillId: 'W04', tier: 1 },
      { element: 'metal', skillId: null, tier: 1 },
      { element: 'water', skillId: null, tier: 1 },
      { element: 'fire', skillId: null, tier: 1 },
      { element: 'earth', skillId: null, tier: 1 },
    ]);
    expect(getSlotSameElemCritBonus(0, inactiveEdges, mods.sameEdgeCritBonus)).toBe(0);

    const state = createFiveElementState(formation, 0);
    // 仅允许 0 号位开火喂招 1 号位：前 8 次叠至 8 层不溢出，第 9 次触发满层溢出
    let overflowCount = 0;
    for (let t = 0; t < 8; t++) {
      const res = stepFiveElementEngine(state, formation, 310, {
        maxPressure: mods.maxPressure,
        canFire: (idx) => idx === 0,
      });
      overflowCount += res.overflows.length;
    }
    expect(state.slots[1].pressure).toBe(8);
    expect(overflowCount).toBe(0);

    const overflowRes = stepFiveElementEngine(state, formation, 310, {
      maxPressure: mods.maxPressure,
      canFire: (idx) => idx === 0,
    });
    expect(state.slots[1].pressure).toBe(8);
    expect(overflowRes.overflows).toHaveLength(1);
  });

  it('金丹：以杀养元每次湮灭爆回 2 血，每秒滑动窗口硬上限 6 血', () => {
    const state = createBlastHealThrottler();
    let hp = 50;
    const maxHp = 100;

    for (let i = 0; i < 5; i++) {
      const res = tryTriggerBlastHeal(state, 100 + i * 100, 2, 6, hp, maxHp);
      hp = res.nextHp;
    }
    // 前 3 次回满 6 血，第 4/5 次被每秒 6 血上限拦截
    expect(hp).toBe(56);

    // 窗口滑出 1000ms 后可继续回血
    const afterWindow = tryTriggerBlastHeal(state, 1150, 2, 6, hp, maxHp);
    expect(afterWindow.healed).toBe(2);
    expect(afterWindow.nextHp).toBe(58);
  });

  it('元婴：主阵极速 0 号位冷却 -30%（仍受硬底线约束）、脱壳保命每波一次、元婴威压每 8s 减速', () => {
    const mods = computeBreakthroughModifiers(['BT_SLOT0_HASTE', 'BT_DEATH_SAVE', 'BT_NASCENT_AURA']);
    expect(mods.slot0CdMul).toBeCloseTo(0.7);

    const formation: FormationSlotConfig[] = [
      { element: 'metal', skillId: 'W05', tier: 1 },
      { element: 'wood', skillId: 'W05', tier: 1 },
      { element: 'water', skillId: 'null' as never, tier: 1 },
      { element: 'fire', skillId: null, tier: 1 },
      { element: 'earth', skillId: null, tier: 1 },
    ];
    const state = createFiveElementState(formation, 1, 0, mods.slot0CdMul);
    expect(state.slots[0].baseCdSnapshot).toBeCloseTo(1300 * 0.7);
    expect(state.slots[1].baseCdSnapshot).toBe(1300);

    const saved = resolveDeathSave(0, 120, mods.deathSavePerWave, false);
    expect(saved).toEqual({ triggered: true, nextHp: 48, invulnMs: 1500, clearBullets: true });
    const secondTry = resolveDeathSave(0, 120, mods.deathSavePerWave, true);
    expect(secondTry.triggered).toBe(false);

    const a1 = stepNascentAura(7500, 500, mods.nascentAuraEnabled);
    expect(a1.triggered).toBe(true);
    expect(a1.slowFactor).toBe(0.5);
    expect(a1.durationMs).toBe(3000);
    expect(a1.nextTimerMs).toBe(0);
  });
});
