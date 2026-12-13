// 五行生克轮转状态机（纯函数，不依赖 Phaser）

import { ARTIFACT_BY_ID } from '../data/artifacts';
import { COUNTERS, CYCLE_PARAMS, GENERATES } from '../data/elements';
import type { Element, ElementRelation, SlotArtifact } from '../data/types';

export interface CycleState {
  cursor: number;
  elapsedMs: number;
  pressure: number;
  lastElement: Element | null;
  pendingNeutralCd: boolean;
  revolutions: number;
  grandCycleStacks: number;
}

export interface CycleCastEvent {
  readonly slotIndex: number;
  readonly defId: string;
  readonly tier: SlotArtifact['tier'];
  readonly element: Element;
  readonly relation: ElementRelation;
  readonly pressure: number;
  readonly damageMul: number;
  readonly areaMul: number;
  readonly armedAnnihilate: boolean;
}

export interface CycleRevolutionEvent {
  readonly isGrandCycle: boolean;
  readonly maxPressure: number;
  readonly grandCycleStacks: number;
}

export interface CycleStepResult {
  readonly casts: readonly CycleCastEvent[];
  readonly revolutions: readonly CycleRevolutionEvent[];
}

export interface AnnihilationResult {
  readonly consumedPressure: number;
  readonly damage: number;
  readonly radius: number;
  readonly knockback: number;
}

/** 判断相邻两槽的五行关系（含双向相克判定） */
export function getElementRelation(prev: Element, next: Element): ElementRelation {
  if (GENERATES[prev] === next) return 'generate';
  if (COUNTERS[prev] === next || COUNTERS[next] === prev) return 'counter';
  return 'neutral';
}

/** 返回 5 槽环形队列每条边 (i -> (i + 1) % 5) 的生克关系；任一端为空则返回 null */
export function getSlotLinkRelations(
  slots: readonly (SlotArtifact | null)[],
): (ElementRelation | null)[] {
  const links: (ElementRelation | null)[] = [];
  for (let i = 0; i < 5; i++) {
    const a = slots[i];
    const b = slots[(i + 1) % 5];
    if (!a || !b) {
      links.push(null);
      continue;
    }
    const defA = ARTIFACT_BY_ID[a.defId];
    const defB = ARTIFACT_BY_ID[b.defId];
    links.push(defA && defB ? getElementRelation(defA.element, defB.element) : null);
  }
  return links;
}

/** 判断 5 槽是否首尾相连全部构成相生（大周天闭环） */
export function isGrandCycle(slots: readonly (SlotArtifact | null)[]): boolean {
  const links = getSlotLinkRelations(slots);
  return links.length === 5 && links.every((rel) => rel === 'generate');
}

export function createCycleState(): CycleState {
  return {
    cursor: 0,
    elapsedMs: 0,
    pressure: 0,
    lastElement: null,
    pendingNeutralCd: false,
    revolutions: 0,
    grandCycleStacks: 0,
  };
}

/** 波次开始时重置轮转计时与灵压，避免跨波残留 */
export function resetWaveCycle(state: CycleState): void {
  state.cursor = 0;
  state.elapsedMs = 0;
  state.pressure = 0;
  state.lastElement = null;
  state.pendingNeutralCd = false;
  state.revolutions = 0;
  state.grandCycleStacks = 0;
}

/** 计算当前轮转总加速倍率 */
export function currentRotationMul(state: CycleState, agilityRotationMul: number): number {
  const haste = Math.min(
    CYCLE_PARAMS.grandCycleMaxHaste,
    state.grandCycleStacks * CYCLE_PARAMS.grandCycleHasteStep,
  );
  return agilityRotationMul * (1 + haste);
}

/** 获取当前指针槽位所需等待时间（ms） */
export function currentSlotIntervalMs(
  state: CycleState,
  slots: readonly (SlotArtifact | null)[],
): number {
  const item = slots[state.cursor];
  if (!item) return CYCLE_PARAMS.emptySlotIntervalMs;
  const cdFactor = state.pendingNeutralCd ? 1 - CYCLE_PARAMS.neutralCdReduction : 1;
  return CYCLE_PARAMS.baseIntervalMs * cdFactor;
}

/** 推进周天轮转状态机，产出本帧触发的出招与满圈事件 */
export function stepCycle(
  state: CycleState,
  slots: readonly (SlotArtifact | null)[],
  dtMs: number,
  agilityRotationMul: number,
): CycleStepResult {
  const casts: CycleCastEvent[] = [];
  const revolutions: CycleRevolutionEvent[] = [];
  if (dtMs <= 0) return { casts, revolutions };

  state.elapsedMs += dtMs * currentRotationMul(state, agilityRotationMul);
  let safety = 0;
  while (safety < 10) {
    safety++;
    const needed = currentSlotIntervalMs(state, slots);
    if (state.elapsedMs < needed) break;
    state.elapsedMs -= needed;

    const slotIndex = state.cursor;
    const item = slots[slotIndex];
    if (item) {
      const def = ARTIFACT_BY_ID[item.defId];
      if (def) {
        const element = def.element;
        const relation: ElementRelation = state.lastElement
          ? getElementRelation(state.lastElement, element)
          : 'neutral';

        if (relation === 'generate') {
          state.pressure = Math.min(CYCLE_PARAMS.maxPressure, state.pressure + 1);
        }
        state.pendingNeutralCd = state.lastElement !== null && relation === 'neutral';
        state.lastElement = element;

        const pressure = state.pressure;
        casts.push({
          slotIndex,
          defId: item.defId,
          tier: item.tier,
          element,
          relation,
          pressure,
          damageMul: 1 + pressure * CYCLE_PARAMS.pressureDamageBonus,
          areaMul: 1 + pressure * CYCLE_PARAMS.pressureAreaBonus,
          armedAnnihilate: relation === 'counter' && pressure > 0,
        });
      }
    } else {
      state.pendingNeutralCd = false;
    }

    state.cursor = (slotIndex + 1) % 5;
    if (state.cursor === 0) {
      state.revolutions += 1;
      const grand = isGrandCycle(slots);
      if (grand) {
        const maxStacks = Math.floor((CYCLE_PARAMS.grandCycleMaxHaste + 1e-6) / CYCLE_PARAMS.grandCycleHasteStep);
        state.grandCycleStacks = Math.min(maxStacks, state.grandCycleStacks + 1);
      }
      revolutions.push({
        isGrandCycle: grand,
        maxPressure: state.pressure,
        grandCycleStacks: state.grandCycleStacks,
      });
    }
  }

  return { casts, revolutions };
}

/** 相克攻击首段命中时消耗全部灵压并结算湮灭爆参数；若当前无灵压则返回 null */
export function consumeAnnihilation(
  state: CycleState,
  playerDamageMul: number,
): AnnihilationResult | null {
  if (state.pressure <= 0) return null;
  const consumed = state.pressure;
  state.pressure = 0;
  return {
    consumedPressure: consumed,
    damage:
      (CYCLE_PARAMS.annihilateBaseDamage + consumed * CYCLE_PARAMS.annihilatePerStackDamage) *
      playerDamageMul,
    radius: CYCLE_PARAMS.annihilateBaseRadius + consumed * CYCLE_PARAMS.annihilatePerStackRadius,
    knockback: CYCLE_PARAMS.annihilateKnockback,
  };
}
