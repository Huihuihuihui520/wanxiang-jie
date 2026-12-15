import { describe, expect, it } from 'vitest';
import { SKILL_BY_ID, SKILL_TIER_BASE_MUL, SKILL_TIER_PRICES, SKILL_TIER_SCALE_MUL, SKILLS, getEffectiveSkillParams } from '../../src/data/skillsData';
import { calcSkillHitDamage } from '../../src/systems/combat';
import {
  analyzePentagonEdges,
  calcAnnihilationBlast,
  canTriggerEngineReaction,
  computeSlotCooldown,
  createFiveElementState,
  ENGINE_PARAMS,
  getSlotSameElemBonus,
  releaseAnnihilationBatch,
  stepFiveElementEngine,
  tryConsumeAnnihilation,
  type FormationSlotConfig,
} from '../../src/systems/fiveElementEngine';
import { artifactSellValue } from '../../src/systems/shop';

describe('v3.0 5槽并发五行本命阵引擎与 W01–W08 招式数据', () => {
  it('正五边形外环仅判定 5 条相邻边，且仅两槽均有招式时激活生克同源', () => {
    const formation: FormationSlotConfig[] = [
      { element: 'metal', skillId: 'W01', tier: 1 },
      { element: 'water', skillId: 'W04', tier: 1 },
      { element: 'wood', skillId: null, tier: 1 },
      { element: 'wood', skillId: 'W02', tier: 1 },
      { element: 'fire', skillId: 'W07', tier: 1 },
    ];
    const edges = analyzePentagonEdges(formation);
    expect(edges).toHaveLength(5);
    // (0,1) 金->水 相生且激活
    expect(edges[0]).toMatchObject({ u: 0, v: 1, kind: 'generate', from: 0, to: 1, active: true });
    // (1,2) 水->木 但 2 号空槽，未激活
    expect(edges[1]).toMatchObject({ u: 1, v: 2, kind: 'generate', active: false });
    // (2,3) 木-木 但 2 号空槽，未激活
    expect(edges[2]).toMatchObject({ u: 2, v: 3, kind: 'same', active: false });
    // (3,4) 木->火 相生且激活
    expect(edges[3]).toMatchObject({ u: 3, v: 4, kind: 'generate', from: 3, to: 4, active: true });
    // (4,0) 火↔金 相克且激活
    expect(edges[4]).toMatchObject({ u: 4, v: 0, kind: 'counter', active: true });
  });

  it('相生喂招支持顺逆双向判定：削减目标15%剩余CD、叠加灵压并在满层溢出触发钩子，且严守冷却硬底线', () => {
    // 槽 1 为金，槽 0 为水 -> 逆时针边 (0,1) 上由槽 1 喂招给槽 0
    const formation: FormationSlotConfig[] = [
      { element: 'water', skillId: 'W05', tier: 1 }, // baseCD 1300, minCdFloor = 455
      { element: 'metal', skillId: 'W04', tier: 1 }, // baseCD 300
      { element: 'earth', skillId: null, tier: 1 },
      { element: 'fire', skillId: null, tier: 1 },
      { element: 'wood', skillId: null, tier: 1 },
    ];
    const state = createFiveElementState(formation, 1);
    const overflows: number[] = [];

    // 先推进 300ms：槽 1 触发并喂招给槽 0（remainingCD 1000 * 0.85 = 850，pressure = 1）
    const r1 = stepFiveElementEngine(state, formation, 300, {
      onPressureOverflow: (idx) => overflows.push(idx),
    });
    expect(r1.casts.map((c) => c.slotIndex)).toEqual([1]);
    expect(state.slots[0].pressure).toBe(1);
    expect(state.slots[0].remainingCD).toBeCloseTo(850, 4);

    // 暂停槽 0 开火，让槽 1 连续喂招 6 次，验证灵压上限 5 与溢出钩子，以及 455ms 硬底线
    for (let k = 0; k < 6; k++) {
      stepFiveElementEngine(state, formation, 300, {
        canFire: (idx) => idx !== 0,
        onPressureOverflow: (idx) => overflows.push(idx),
      });
    }
    expect(state.slots[0].pressure).toBe(5);
    expect(overflows.length).toBeGreaterThanOrEqual(2);

    // 验证冷却硬底线 Math.max(150, baseCD * 0.35)
    const fast = computeSlotCooldown(300, 5.0, 0.24);
    expect(fast.minCdFloor).toBe(150);
    expect(fast.effectiveBaseCD).toBe(150);
    const slow = computeSlotCooldown(1000, 4.0, 0);
    expect(slow.minCdFloor).toBe(350);
    expect(slow.effectiveBaseCD).toBe(350);

    // 槽 0 正常开火：一次性消耗 5 层灵压，提供 +75% 伤与 +30% 范围
    const rFire = stepFiveElementEngine(state, formation, 1);
    expect(rFire.casts[0].slotIndex).toBe(0);
    expect(rFire.casts[0].pressure).toBe(5);
    expect(rFire.casts[0].damageMul).toBeCloseTo(1.75);
    expect(rFire.casts[0].areaMul).toBeCloseTo(1.3);
    expect(state.slots[0].pressure).toBe(0);
  });

  it('相克装填与引爆：命中首敌消耗载荷触发 95px 湮灭爆 (isDerived=true)，空挥保留载荷', () => {
    const formation: FormationSlotConfig[] = [
      { element: 'water', skillId: 'W04', tier: 1 }, // CD 300
      { element: 'fire', skillId: 'W05', tier: 1 },  // CD 1300
      { element: 'wood', skillId: null, tier: 1 },
      { element: 'metal', skillId: null, tier: 1 },
      { element: 'earth', skillId: null, tier: 1 },
    ];
    const state = createFiveElementState(formation, 0);
    state.slots[0].remainingCD = 300;
    state.slots[1].remainingCD = 600;

    // 槽 0 开火 -> 给相克槽 1 装填 1 层载荷（不可叠多层）
    stepFiveElementEngine(state, formation, 300);
    stepFiveElementEngine(state, formation, 200);
    expect(state.slots[1].annihilationLoaded).toBe(true);

    // 槽 1 开火但空挥（releaseAnnihilationBatch）：保留载荷不浪费
    const missCast = stepFiveElementEngine(state, formation, 100);
    const slot1Miss = missCast.casts.find((c) => c.slotIndex === 1);
    const bid1 = slot1Miss?.batchId ?? null;
    expect(bid1).not.toBeNull();
    releaseAnnihilationBatch(state, bid1);
    expect(state.slots[1].annihilationLoaded).toBe(true);

    // 再次装填后槽 1 命中首个敌人 -> 消耗载荷并生成 isDerived=true 湮灭爆
    state.slots[1].remainingCD = 100;
    const hitCast = stepFiveElementEngine(state, formation, 100);
    const slot1Hit = hitCast.casts.find((c) => c.slotIndex === 1);
    const bid2 = slot1Hit?.batchId ?? null;
    expect(tryConsumeAnnihilation(state, bid2, true)).toBeNull(); // 派生伤严禁触发！
    const consumed = tryConsumeAnnihilation(state, bid2, false);
    expect(consumed).toEqual({ slotIndex: 1, element: 'fire', partnerElement: 'water' });
    expect(state.slots[1].annihilationLoaded).toBe(false);
    expect(tryConsumeAnnihilation(state, bid2, false)).toBeNull();

    const blast = calcAnnihilationBlast(20, 0.2, 0.1);
    expect(blast.radius).toBe(ENGINE_PARAMS.annihilationRadiusPx);
    expect(blast.isCrit).toBe(true);
    expect(blast.damage).toBe(Math.round((20 + 1.35 * 20) * 1.5));
    expect(blast.isDerived).toBe(true);
    expect(canTriggerEngineReaction(blast.isDerived)).toBe(false);
  });

  it('同源边相邻各加 +12% 攻速，两边均同源叠加 +24%', () => {
    const formation: FormationSlotConfig[] = [
      { element: 'fire', skillId: 'W01', tier: 1 },
      { element: 'fire', skillId: 'W02', tier: 1 },
      { element: 'fire', skillId: 'W03', tier: 1 },
      { element: 'water', skillId: null, tier: 1 },
      { element: 'earth', skillId: null, tier: 1 },
    ];
    const edges = analyzePentagonEdges(formation);
    expect(getSlotSameElemBonus(0, edges)).toBeCloseTo(0.12);
    expect(getSlotSameElemBonus(1, edges)).toBeCloseTo(0.24);
    expect(getSlotSameElemBonus(2, edges)).toBeCloseTo(0.12);
  });

  it('8 个基础招式 W01–W08 冻结数值、1–4阶缩放、4阶福利与60%散功退款准确', () => {
    expect(SKILLS).toHaveLength(8);
    expect(SKILLS.map((s) => s.id)).toEqual(['W01', 'W02', 'W03', 'W04', 'W05', 'W06', 'W07', 'W08']);
    expect(SKILL_TIER_BASE_MUL).toEqual({ 1: 1.0, 2: 1.5, 3: 2.2, 4: 3.2 });
    expect(SKILL_TIER_SCALE_MUL).toEqual({ 1: 1.0, 2: 1.2, 3: 1.45, 4: 1.75 });
    expect(SKILL_TIER_PRICES).toEqual({ 1: 12, 2: 24, 3: 44, 4: 76 });
    expect(artifactSellValue('W01', 1)).toBe(7);
    expect(artifactSellValue('W01', 4)).toBe(45);

    const w03 = SKILL_BY_ID.W03;
    expect(calcSkillHitDamage(w03, 1, 10, 10, 100, 1, 1)).toBe(52);
    expect(getEffectiveSkillParams(SKILL_BY_ID.W01, 4).range).toBe(156);
    expect(getEffectiveSkillParams(SKILL_BY_ID.W05, 4).basePierce).toBe(5);
    expect(getEffectiveSkillParams(SKILL_BY_ID.W06, 4).projectileCount).toBe(7);
    expect(getEffectiveSkillParams(SKILL_BY_ID.W07, 4).widthOrRadius).toBe(70);
    expect(getEffectiveSkillParams(SKILL_BY_ID.W08, 4).widthOrRadius).toBe(90);
  });
});
