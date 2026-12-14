// v2.0 周天五行轮转状态机：双向指针、硬下限溢出转伤、空槽清压、批次快照防错乱（纯函数）

import { LIMITS } from '../config/limits';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { COUNTERS, CYCLE_PARAMS, GENERATES, REVERSE_GENERATES } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import type { ArtifactTier, Element, ElementRelation, GongfaRole, SlotArtifact } from '../data/types';
import { EMPTY_XINFA_MODS, type XinfaModifiers } from './xinfa';

export interface LastCastRef {
  readonly defId: string;
  readonly tier: ArtifactTier;
  readonly element: Element;
}

export interface AnnihilationBatch {
  readonly batchId: number;
  readonly elemA: Element;
  readonly elemB: Element;
  readonly pressureSnapshot: number;
  activeEntityCount: number;
  triggered: boolean;
}

export interface CycleState {
  cursor: number;
  direction: 1 | -1;
  elapsedMs: number;
  pressure: number;
  lastElement: Element | null;
  lastSlotIndex: number | null;
  lastCast: LastCastRef | null;
  pendingNeutralCd: boolean;
  nextSlotCdrRatio: number;
  whiffBoostPending: boolean;
  reverseHasteBeats: number;
  revolutions: number;
  grandCycleStacks: number;
  overflowHasteDmgBonus: number;
  pendingBatch: AnnihilationBatch | null;
  nextBatchId: number;
}

export interface CycleCastEvent {
  readonly slotIndex: number;
  readonly defId: string;
  readonly tier: ArtifactTier;
  readonly element: Element;
  readonly role: GongfaRole;
  readonly relation: ElementRelation;
  readonly pressure: number;
  readonly damageMul: number;
  readonly areaMul: number;
  readonly critBonus: number;
  readonly speedMul: number;
  readonly whiffHoming: boolean;
  readonly extraProjFromP02: number;
  readonly overflowArrowsCount: number;
  readonly batchId: number | null;
  readonly echoSource: LastCastRef | null;
  readonly dualTraitElement: Element | null;
}

export interface CycleRevolutionEvent {
  readonly isGrandCycle: boolean;
  readonly reversedDirection: boolean;
  readonly grandCycleStacks: number;
}

export interface CycleStepResult {
  readonly casts: readonly CycleCastEvent[];
  readonly revolutions: readonly CycleRevolutionEvent[];
}

export function getElementRelation(
  prev: Element,
  next: Element,
  reverseGenerate = false,
): ElementRelation {
  const genTable = reverseGenerate ? REVERSE_GENERATES : GENERATES;
  if (genTable[prev] === next) return 'generate';
  if (COUNTERS[prev] === next || COUNTERS[next] === prev) return 'counter';
  return 'neutral';
}

export function getSlotLinkRelations(
  slots: readonly (SlotArtifact | null)[],
  reverseGenerate = false,
): (ElementRelation | null)[] {
  const links: (ElementRelation | null)[] = [];
  for (let i = 0; i < 5; i++) {
    const a = slots[i];
    const b = slots[(i + 1) % 5];
    if (!a || !b || !ARTIFACT_BY_ID[a.defId] || !ARTIFACT_BY_ID[b.defId]) {
      links.push(null);
      continue;
    }
    links.push(getElementRelation(a.element, b.element, reverseGenerate));
  }
  return links;
}

export function isGrandCycle(
  slots: readonly (SlotArtifact | null)[],
  reverseGenerate = false,
): boolean {
  if (slots.some((s) => s === null || !ARTIFACT_BY_ID[s.defId])) return false;
  const links = getSlotLinkRelations(slots, reverseGenerate);
  return links.length === 5 && links.every((rel) => rel === 'generate');
}

export function createCycleState(): CycleState {
  return {
    cursor: 0,
    direction: 1,
    elapsedMs: 0,
    pressure: 0,
    lastElement: null,
    lastSlotIndex: null,
    lastCast: null,
    pendingNeutralCd: false,
    nextSlotCdrRatio: 0,
    whiffBoostPending: false,
    reverseHasteBeats: 0,
    revolutions: 0,
    grandCycleStacks: 0,
    overflowHasteDmgBonus: 0,
    pendingBatch: null,
    nextBatchId: 1,
  };
}

export function resetWaveCycle(state: CycleState): void {
  state.cursor = 0;
  state.direction = 1;
  state.elapsedMs = 0;
  state.pressure = 0;
  state.lastElement = null;
  state.lastSlotIndex = null;
  state.lastCast = null;
  state.pendingNeutralCd = false;
  state.nextSlotCdrRatio = 0;
  state.whiffBoostPending = false;
  state.reverseHasteBeats = 0;
  state.revolutions = 0;
  state.grandCycleStacks = 0;
  state.overflowHasteDmgBonus = 0;
  state.pendingBatch = null;
}

/** 计算当前格实际间隔与 A07 溢出转伤 */
export function computeSlotTiming(
  state: CycleState,
  slots: readonly (SlotArtifact | null)[],
  baseRotationMul: number,
  waveNumber: number,
  mods: XinfaModifiers,
): { intervalMs: number; overflowDmgBonus: number } {
  const item = slots[state.cursor];
  const isEmpty = !item || !ARTIFACT_BY_ID[item.defId];
  const equipped = slots.filter((s) => s !== null && ARTIFACT_BY_ID[s.defId]).length;

  let rawBase = isEmpty ? mods.emptySlotIntervalMs : CYCLE_PARAMS.baseIntervalMs;
  if (!isEmpty) {
    if (waveNumber >= 3 && equipped < 3) rawBase *= 1 + CYCLE_PARAMS.sparseBuildPenaltyRatio;
    if (state.pendingNeutralCd) rawBase *= 1 - CYCLE_PARAMS.neutralCdReduction;
    if (state.nextSlotCdrRatio > 0) rawBase *= Math.max(0.5, 1 - state.nextSlotCdrRatio);
    if (state.whiffBoostPending) rawBase *= 1 - PASSIVE_MECHANIC_PARAMS.P08.whiffNextCdr;
  }

  const grandStep = CYCLE_PARAMS.grandCycleHasteStep * mods.grandCycleHasteMult;
  const grandHaste = Math.min(CYCLE_PARAMS.grandCycleMaxHaste, state.grandCycleStacks * grandStep);
  const reverseHaste = state.reverseHasteBeats > 0 ? PASSIVE_MECHANIC_PARAMS.P07.hasteBonus : 0;
  const totalRotMul = Math.max(0.5, baseRotationMul * (1 + grandHaste + reverseHaste));
  const rawInterval = rawBase / totalRotMul;

  const floorMs = isEmpty ? LIMITS.minEmptySlotIntervalMs : LIMITS.minSlotIntervalMs;
  if (rawInterval >= floorMs) {
    return { intervalMs: rawInterval, overflowDmgBonus: 0 };
  }
  const overflowPct = (floorMs - rawInterval) / floorMs;
  return { intervalMs: floorMs, overflowDmgBonus: overflowPct * 0.5 };
}

export function stepCycle(
  state: CycleState,
  slots: readonly (SlotArtifact | null)[],
  dtMs: number,
  baseRotationMul = 1,
  waveNumber = 1,
  mods: XinfaModifiers = EMPTY_XINFA_MODS,
): CycleStepResult {
  const casts: CycleCastEvent[] = [];
  const revolutions: CycleRevolutionEvent[] = [];
  if (slots.every((s) => s === null)) return { casts, revolutions };

  state.elapsedMs += dtMs;
  let guard = 0;

  while (guard++ < 8) {
    const timing = computeSlotTiming(state, slots, baseRotationMul, waveNumber, mods);
    state.overflowHasteDmgBonus = timing.overflowDmgBonus;
    if (state.elapsedMs < timing.intervalMs) break;
    state.elapsedMs -= timing.intervalMs;

    const slotIdx = state.cursor;
    const item = slots[slotIdx];
    const effectiveReverse = mods.reverseGenerate !== (state.direction < 0);

    if (!item || !ARTIFACT_BY_ID[item.defId]) {
      state.pressure = 0;
      state.pendingBatch = null;
      state.pendingNeutralCd = false;
      state.nextSlotCdrRatio = 0;
    } else {
      const def = ARTIFACT_BY_ID[item.defId];
      const wrappedToZero = state.lastSlotIndex === 4 && slotIdx === 0 && state.direction === 1;
      let relation: ElementRelation = state.lastElement
        ? getElementRelation(state.lastElement, item.element, effectiveReverse)
        : 'neutral';
      let extraProjP02 = 0;
      let extraPressureP02 = 0;

      if (mods.wrapForceGenerate && wrappedToZero) {
        if (relation === 'generate') extraProjP02 = PASSIVE_MECHANIC_PARAMS.P02.naturalGenerateSlot0ExtraProj;
        else { relation = 'generate'; extraPressureP02 = PASSIVE_MECHANIC_PARAMS.P02.wrapExtraPressure; }
      }

      let overflowArrowsCount = 0;
      let batchId: number | null = null;
      let sameElemCrit = 0;
      let sameElemSpeed = 1;
      let castPressure = state.pressure;

      state.pendingNeutralCd = false;
      if (relation === 'generate') {
        state.pendingBatch = null;
        if (state.pressure >= CYCLE_PARAMS.maxPressure && mods.overflowArrowsOn) {
          overflowArrowsCount = Math.min(PASSIVE_MECHANIC_PARAMS.P03.maxArrowsPerCast, PASSIVE_MECHANIC_PARAMS.P03.arrowsPerOverflow);
        }
        state.pressure = Math.min(CYCLE_PARAMS.maxPressure, state.pressure + 1 + extraPressureP02);
        castPressure = state.pressure;
      } else if (relation === 'counter' && state.pressure > 0 && state.lastElement) {
        const snapshot = state.pressure;
        const batch: AnnihilationBatch = {
          batchId: state.nextBatchId++,
          elemA: state.lastElement,
          elemB: item.element,
          pressureSnapshot: snapshot,
          activeEntityCount: 0,
          triggered: false,
        };
        state.pendingBatch = batch;
        batchId = batch.batchId;
        state.pressure = mods.retainPressureOnAnnihilate > 0 ? Math.min(mods.retainPressureOnAnnihilate, snapshot) : 0;
        castPressure = snapshot;
      } else if (relation === 'neutral' && state.lastElement) {
        if (mods.sameElemKeepPressure && state.lastElement === item.element) {
          sameElemCrit = PASSIVE_MECHANIC_PARAMS.P06.sameElementCritRateBonus;
          sameElemSpeed = 1 + PASSIVE_MECHANIC_PARAMS.P06.sameElementSpeedBonus;
        } else {
          state.pendingNeutralCd = true;
        }
      }

      const virtualP = slotIdx === 0 ? mods.slot0VirtualPressure : 0;
      const effectivePressure = castPressure + virtualP;
      const dmgPerStack = CYCLE_PARAMS.pressureDamageBonus + mods.extraPressureDamage;
      const areaPerStack = CYCLE_PARAMS.pressureAreaBonus + mods.extraPressureArea;
      const whiffOn = state.whiffBoostPending;
      state.whiffBoostPending = false;
      if (state.reverseHasteBeats > 0) state.reverseHasteBeats -= 1;

      state.nextSlotCdrRatio = item.defId === 'S04' ? effectivePressure * 0.05 : 0;

      const echoSource = item.defId === 'S14' ? state.lastCast : null;
      const dualTraitElement = item.defId === 'S14' && item.tier >= 4 && echoSource ? echoSource.element : null;

      casts.push({
        slotIndex: slotIdx,
        defId: item.defId,
        tier: item.tier,
        element: item.element,
        role: def.role,
        relation,
        pressure: effectivePressure,
        damageMul: (1 + effectivePressure * dmgPerStack) * (1 + timing.overflowDmgBonus),
        areaMul: 1 + effectivePressure * areaPerStack + mods.emptySlotAreaBonus,
        critBonus: sameElemCrit,
        speedMul: sameElemSpeed * (whiffOn ? 1 + PASSIVE_MECHANIC_PARAMS.P08.whiffNextSpeedBonus : 1),
        whiffHoming: whiffOn,
        extraProjFromP02: extraProjP02,
        overflowArrowsCount,
        batchId,
        echoSource,
        dualTraitElement,
      });

      state.lastElement = item.element;
      state.lastSlotIndex = slotIdx;
      if (item.defId !== 'S14') state.lastCast = { defId: item.defId, tier: item.tier, element: item.element };
    }

    const prevCursor = state.cursor;
    state.cursor = (state.cursor + state.direction + 5) % 5;
    const completedLoop =
      (state.direction === 1 && prevCursor === 4 && state.cursor === 0) ||
      (state.direction === -1 && prevCursor === 0 && state.cursor === 4);

    if (completedLoop) {
      state.revolutions += 1;
      const grand = isGrandCycle(slots, effectiveReverse);
      if (grand) {
        state.grandCycleStacks += 1;
        state.pressure = CYCLE_PARAMS.maxPressure;
      }
      let reversedDirection = false;
      if (mods.reverseEveryLoop) {
        state.direction = state.direction === 1 ? -1 : 1;
        state.reverseHasteBeats = PASSIVE_MECHANIC_PARAMS.P07.hasteBeatsCount;
        reversedDirection = true;
      }
      revolutions.push({ isGrandCycle: grand, reversedDirection, grandCycleStacks: state.grandCycleStacks });
    }
  }

  return { casts, revolutions };
}

export function registerBatchEntity(state: CycleState, batchId: number | null | undefined): void {
  if (!batchId || !state.pendingBatch || state.pendingBatch.batchId !== batchId) return;
  state.pendingBatch.activeEntityCount += 1;
}

export function triggerBatchAnnihilation(
  state: CycleState,
  batchId: number | null | undefined,
): AnnihilationBatch | null {
  if (!batchId || !state.pendingBatch || state.pendingBatch.batchId !== batchId) return null;
  if (state.pendingBatch.triggered) return null;
  const batch = state.pendingBatch;
  batch.triggered = true;
  state.pendingBatch = null;
  return batch;
}

/** A04/B03: 实体销毁时递减批次计数；仅当仍是当前未触发批次且归 0 时退还灵压 */
export function releaseBatchEntity(state: CycleState, batchId: number | null | undefined): void {
  if (!batchId || !state.pendingBatch || state.pendingBatch.batchId !== batchId) return;
  state.pendingBatch.activeEntityCount = Math.max(0, state.pendingBatch.activeEntityCount - 1);
  if (state.pendingBatch.activeEntityCount === 0 && !state.pendingBatch.triggered) {
    state.pressure = Math.min(CYCLE_PARAMS.maxPressure, Math.max(state.pressure, state.pendingBatch.pressureSnapshot));
    state.pendingBatch = null;
  }
}
