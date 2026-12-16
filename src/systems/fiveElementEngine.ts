// v3.0 5 槽并发「五行本命阵」纯逻辑引擎（正五边形外环、相生喂招、相克装填/湮灭爆、同源加速、isDerived 防死循环）

import { COUNTERS, GENERATES } from '../data/elements';
import { SKILL_BY_ID } from '../data/skillsData';
import type { ArtifactTier, Element, PentagonEdgeKind, SkillId, SlotArtifact } from '../data/types';

export const PENTAGON_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 0],
];

export const ENGINE_PARAMS = {
  slotCount: 5,
  defaultMaxPressure: 5,
  pressureDmgBonus: 0.15,
  pressureAreaBonus: 0.06,
  feedRemainingCdMul: 0.85,
  sameElemAtkSpeedBonus: 0.12,
  minCdFloorMs: 150,
  minCdFloorRatio: 0.35,
  minAtkSpeedDivisor: 0.4,
  annihilationRadiusPx: 95,
  annihilationBaseDmg: 20,
  annihilationSpiritRatio: 1.35,
  annihilationCritMult: 1.5,
  annihilationKnockback: 220,
  overflowBoltSpiritRatio: 0.6,
} as const;

export interface FormationSlotConfig {
  readonly element: Element;
  readonly skillId: SkillId | null;
  readonly tier: ArtifactTier;
}

export interface PentagonEdgeInfo {
  readonly u: number;
  readonly v: number;
  readonly kind: PentagonEdgeKind;
  readonly from: number;
  readonly to: number;
  readonly active: boolean;
}

export interface SlotRuntimeState {
  remainingCD: number;
  elapsedInCycleMs: number;
  baseCdSnapshot: number;
  minCdFloor: number;
  pressure: number;
  annihilationLoaded: boolean;
  annihilationSourceElement: Element | null;
}

export interface PendingAnnihilationBatch {
  readonly batchId: number;
  readonly slotIndex: number;
  readonly element: Element;
  readonly partnerElement: Element;
  consumed: boolean;
}

export interface FiveElementEngineState {
  readonly slots: SlotRuntimeState[];
  nextBatchId: number;
  readonly pendingBatches: Map<number, PendingAnnihilationBatch>;
}

export interface FiveElementCastEvent {
  readonly slotIndex: number;
  readonly skillId: SkillId;
  readonly tier: ArtifactTier;
  readonly element: Element;
  readonly pressure: number;
  readonly damageMul: number;
  readonly areaMul: number;
  readonly batchId: number | null;
  readonly isDerived: false;
}

export interface EdgePulseEvent {
  readonly from: number;
  readonly to: number;
  readonly kind: 'generate' | 'counter';
  readonly element: Element;
}

export interface PressureOverflowEvent {
  readonly slotIndex: number;
  readonly sourceSlotIndex: number;
  readonly element: Element;
}

export interface EngineStepResult {
  readonly casts: readonly FiveElementCastEvent[];
  readonly pulses: readonly EdgePulseEvent[];
  readonly overflows: readonly PressureOverflowEvent[];
  readonly edges: readonly PentagonEdgeInfo[];
}

export interface EngineStepOptions {
  readonly globalAtkSpeedBonus?: number;
  readonly maxPressure?: number;
  readonly slot0CdMul?: number;
  readonly canFire?: (slotIndex: number, skillId: SkillId) => boolean;
  readonly onPressureOverflow?: (slotIndex: number, element: Element) => void;
}

export interface AnnihilationConsumeResult {
  readonly slotIndex: number;
  readonly element: Element;
  readonly partnerElement: Element;
}

export interface AnnihilationBlastSpec {
  readonly radius: number;
  readonly damage: number;
  readonly isCrit: boolean;
  readonly isDerived: true;
}

/** 将 (SlotArtifact | null)[] 与 5 阵眼五行数组转换为引擎配置 */
export function toFormationConfigs(
  slots: readonly (SlotArtifact | null)[],
  slotElements: readonly Element[],
): FormationSlotConfig[] {
  const out: FormationSlotConfig[] = [];
  for (let i = 0; i < ENGINE_PARAMS.slotCount; i++) {
    const s = slots[i];
    const el = s?.element ?? slotElements[i] ?? 'metal';
    const validSkill = s && SKILL_BY_ID[s.defId] ? (s.defId as SkillId) : null;
    out.push({ element: el, skillId: validSkill, tier: s?.tier ?? 1 });
  }
  return out;
}

/** 判定正五边形外环 5 条相邻边的静态与动态属性关系 */
export function analyzePentagonEdges(slots: readonly FormationSlotConfig[]): PentagonEdgeInfo[] {
  return PENTAGON_EDGES.map(([u, v]) => {
    const su = slots[u];
    const sv = slots[v];
    const active = Boolean(su?.skillId && sv?.skillId);
    if (!su || !sv) return { u, v, kind: 'none', from: u, to: v, active: false };
    if (su.element === sv.element) return { u, v, kind: 'same', from: u, to: v, active };
    if (GENERATES[su.element] === sv.element) return { u, v, kind: 'generate', from: u, to: v, active };
    if (GENERATES[sv.element] === su.element) return { u, v, kind: 'generate', from: v, to: u, active };
    if (COUNTERS[su.element] === sv.element || COUNTERS[sv.element] === su.element) {
      return { u, v, kind: 'counter', from: u, to: v, active };
    }
    return { u, v, kind: 'none', from: u, to: v, active };
  });
}

/** 计算单槽从激活同源边获得的独立攻速加成（每条 +12%，两边均同源则 +24%） */
export function getSlotSameElemBonus(slotIndex: number, edges: readonly PentagonEdgeInfo[]): number {
  let count = 0;
  for (const e of edges) {
    if (e.active && e.kind === 'same' && (e.u === slotIndex || e.v === slotIndex)) count += 1;
  }
  return count * ENGINE_PARAMS.sameElemAtkSpeedBonus;
}

/** 计算单槽有效基础冷却与冷却硬底线 */
export function computeSlotCooldown(
  baseCdMs: number,
  globalAtkSpeedBonus: number,
  sameElemBonus: number,
  slotCdMul = 1,
): { effectiveBaseCD: number; minCdFloor: number } {
  const minCdFloor = Math.max(ENGINE_PARAMS.minCdFloorMs, baseCdMs * ENGINE_PARAMS.minCdFloorRatio);
  const divisor = Math.max(ENGINE_PARAMS.minAtkSpeedDivisor, 1 + globalAtkSpeedBonus + sameElemBonus);
  const effectiveBaseCD = Math.max(minCdFloor, (baseCdMs * slotCdMul) / divisor);
  return { effectiveBaseCD, minCdFloor };
}

export function createFiveElementState(
  slots: readonly FormationSlotConfig[],
  initialRemainingRatio = 0.2,
  globalAtkSpeedBonus = 0,
  slot0CdMul = 1,
): FiveElementEngineState {
  const edges = analyzePentagonEdges(slots);
  const runtime: SlotRuntimeState[] = [];
  for (let i = 0; i < ENGINE_PARAMS.slotCount; i++) {
    const cfg = slots[i];
    const def = cfg?.skillId ? SKILL_BY_ID[cfg.skillId] : undefined;
    if (!def) {
      runtime.push({ remainingCD: 0, elapsedInCycleMs: 0, baseCdSnapshot: 0, minCdFloor: 0, pressure: 0, annihilationLoaded: false, annihilationSourceElement: null });
      continue;
    }
    const { effectiveBaseCD, minCdFloor } = computeSlotCooldown(
      def.cooldownMs,
      globalAtkSpeedBonus,
      getSlotSameElemBonus(i, edges),
      i === 0 ? slot0CdMul : 1,
    );
    runtime.push({
      remainingCD: effectiveBaseCD * initialRemainingRatio,
      elapsedInCycleMs: 0,
      baseCdSnapshot: effectiveBaseCD,
      minCdFloor,
      pressure: 0,
      annihilationLoaded: false,
      annihilationSourceElement: null,
    });
  }
  return { slots: runtime, nextBatchId: 1, pendingBatches: new Map() };
}

export function resetWaveEngine(
  state: FiveElementEngineState,
  slots: readonly FormationSlotConfig[],
  initialRemainingRatio = 0.2,
  globalAtkSpeedBonus = 0,
  slot0CdMul = 1,
): void {
  const fresh = createFiveElementState(slots, initialRemainingRatio, globalAtkSpeedBonus, slot0CdMul);
  for (let i = 0; i < ENGINE_PARAMS.slotCount; i++) state.slots[i] = fresh.slots[i];
  state.pendingBatches.clear();
}

/** 推进 5 槽并发引擎一帧，返回本帧触发的主攻击、边脉冲与满层灵压溢出 */
export function stepFiveElementEngine(
  state: FiveElementEngineState,
  slots: readonly FormationSlotConfig[],
  dtMs: number,
  options: EngineStepOptions = {},
): EngineStepResult {
  const edges = analyzePentagonEdges(slots);
  const casts: FiveElementCastEvent[] = [];
  const pulses: EdgePulseEvent[] = [];
  const overflows: PressureOverflowEvent[] = [];
  const globalSpd = options.globalAtkSpeedBonus ?? 0;
  const maxPressure = options.maxPressure ?? ENGINE_PARAMS.defaultMaxPressure;

  for (let i = 0; i < ENGINE_PARAMS.slotCount; i++) {
    const cfg = slots[i];
    const rt = state.slots[i];
    const def = cfg?.skillId ? SKILL_BY_ID[cfg.skillId] : undefined;
    if (!cfg || !def) {
      rt.remainingCD = 0; rt.elapsedInCycleMs = 0; rt.baseCdSnapshot = 0; rt.minCdFloor = 0;
      rt.pressure = 0; rt.annihilationLoaded = false; rt.annihilationSourceElement = null;
      continue;
    }

    const slotCdMul = i === 0 ? (options.slot0CdMul ?? 1) : 1;
    const { effectiveBaseCD, minCdFloor } = computeSlotCooldown(def.cooldownMs, globalSpd, getSlotSameElemBonus(i, edges), slotCdMul);
    if (rt.baseCdSnapshot <= 0) rt.remainingCD = effectiveBaseCD;
    rt.baseCdSnapshot = effectiveBaseCD;
    rt.minCdFloor = minCdFloor;

    rt.elapsedInCycleMs += dtMs;
    rt.remainingCD -= dtMs;
    if (rt.remainingCD > 0) continue;

    if (options.canFire && !options.canFire(i, def.id)) {
      rt.remainingCD = 0;
      continue;
    }

    const consumedPressure = rt.pressure;
    rt.pressure = 0;

    let batchId: number | null = null;
    if (rt.annihilationLoaded) {
      batchId = state.nextBatchId++;
      state.pendingBatches.set(batchId, {
        batchId,
        slotIndex: i,
        element: cfg.element,
        partnerElement: rt.annihilationSourceElement ?? cfg.element,
        consumed: false,
      });
    }

    casts.push({
      slotIndex: i,
      skillId: def.id,
      tier: cfg.tier,
      element: cfg.element,
      pressure: consumedPressure,
      damageMul: 1 + consumedPressure * ENGINE_PARAMS.pressureDmgBonus,
      areaMul: 1 + consumedPressure * ENGINE_PARAMS.pressureAreaBonus,
      batchId,
      isDerived: false,
    });

    rt.elapsedInCycleMs = 0;
    rt.remainingCD = effectiveBaseCD;

    applyOutgoingEdgeEffects(state, slots, edges, i, maxPressure, pulses, overflows, options.onPressureOverflow);
  }

  return { casts, pulses, overflows, edges };
}

function applyOutgoingEdgeEffects(
  state: FiveElementEngineState,
  slots: readonly FormationSlotConfig[],
  edges: readonly PentagonEdgeInfo[],
  sourceIdx: number,
  maxPressure: number,
  pulses: EdgePulseEvent[],
  overflows: PressureOverflowEvent[],
  onOverflow?: (slotIndex: number, element: Element) => void,
): void {
  const sourceEl = slots[sourceIdx].element;
  for (const edge of edges) {
    if (!edge.active) continue;
    if (edge.kind === 'generate' && edge.from === sourceIdx) {
      const targetIdx = edge.to;
      const targetRt = state.slots[targetIdx];
      const minRemainingAllowed = Math.max(0, targetRt.minCdFloor - targetRt.elapsedInCycleMs);
      targetRt.remainingCD = Math.max(minRemainingAllowed, targetRt.remainingCD * ENGINE_PARAMS.feedRemainingCdMul);

      if (targetRt.pressure < maxPressure) {
        targetRt.pressure += 1;
      } else {
        const targetEl = slots[targetIdx].element;
        overflows.push({ slotIndex: targetIdx, sourceSlotIndex: sourceIdx, element: targetEl });
        onOverflow?.(targetIdx, targetEl);
      }
      pulses.push({ from: sourceIdx, to: targetIdx, kind: 'generate', element: sourceEl });
    } else if (edge.kind === 'counter' && (edge.u === sourceIdx || edge.v === sourceIdx)) {
      const partnerIdx = edge.u === sourceIdx ? edge.v : edge.u;
      const partnerRt = state.slots[partnerIdx];
      partnerRt.annihilationLoaded = true;
      partnerRt.annihilationSourceElement = sourceEl;
      pulses.push({ from: sourceIdx, to: partnerIdx, kind: 'counter', element: sourceEl });
    }
  }
}

/** 防无限循环底线：派生伤害严禁触发相生喂招、相克装填/引爆或二次衍生 */
export function canTriggerEngineReaction(isDerived: boolean): boolean {
  return !isDerived;
}

/** 仅当主攻击（isDerived === false）首次命中敌人时消耗引爆载荷并触发湮灭爆；空挥则通过 releaseAnnihilationBatch 保留载荷 */
export function tryConsumeAnnihilation(
  state: FiveElementEngineState,
  batchId: number | null | undefined,
  isDerived: boolean,
): AnnihilationConsumeResult | null {
  if (isDerived || !batchId) return null;
  const batch = state.pendingBatches.get(batchId);
  if (!batch || batch.consumed) return null;
  const rt = state.slots[batch.slotIndex];
  if (!rt?.annihilationLoaded) {
    batch.consumed = true;
    state.pendingBatches.delete(batchId);
    return null;
  }
  rt.annihilationLoaded = false;
  rt.annihilationSourceElement = null;
  batch.consumed = true;
  state.pendingBatches.delete(batchId);
  return { slotIndex: batch.slotIndex, element: batch.element, partnerElement: batch.partnerElement };
}

/** 攻击结束或完全空挥时清理批次元数据，但不清除 annihilationLoaded（空挥保留载荷） */
export function releaseAnnihilationBatch(
  state: FiveElementEngineState,
  batchId: number | null | undefined,
): void {
  if (!batchId) return;
  state.pendingBatches.delete(batchId);
}

/** 计算「五行湮灭爆」伤害与范围（强制 isDerived = true） */
export function calcAnnihilationBlast(
  spirit: number,
  critRate: number,
  rngVal: number,
  radiusMul = 1,
  damageMul = 1,
): AnnihilationBlastSpec {
  const isCrit = rngVal < critRate;
  const raw = (ENGINE_PARAMS.annihilationBaseDmg + ENGINE_PARAMS.annihilationSpiritRatio * spirit) * damageMul;
  const damage = Math.max(1, Math.round(raw * (isCrit ? ENGINE_PARAMS.annihilationCritMult : 1)));
  return {
    radius: Math.round(ENGINE_PARAMS.annihilationRadiusPx * radiusMul),
    damage,
    isCrit,
    isDerived: true,
  };
}
