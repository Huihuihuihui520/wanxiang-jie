// 五行生克轮转状态机：功法节拍、太极转、回响诀、缚灵索承接与词条传递（纯函数）

import { ARTIFACT_BY_ID } from '../data/artifacts';
import { COUNTERS, CYCLE_PARAMS, GENERATES } from '../data/elements';
import type { ArtifactTier, Element, ElementRelation, GongfaRole, SlotArtifact } from '../data/types';

export interface LastCastRef {
  readonly defId: string;
  readonly tier: ArtifactTier;
  readonly element: Element;
}

export interface CycleState {
  cursor: number;
  elapsedMs: number;
  pressure: number;
  lastElement: Element | null;
  lastDefId: string | null;
  lastCast: LastCastRef | null;
  pendingNeutralCd: boolean;
  aoeBonusPending: boolean;
  nextBulletClear: boolean;
  nextBurn: boolean;
  annihilateHasteMs: number;
  revolutions: number;
  grandCycleStacks: number;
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
  readonly aoeBonusMul: number;
  readonly armedAnnihilate: boolean;
  readonly inheritedBulletClear: boolean;
  readonly inheritedBurn: boolean;
  readonly echoSource: LastCastRef | null;
  readonly retriggerPrevElement: Element | null;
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

const AOE_FORMS = new Set(['sword_rain', 'qi_ring', 'bagua_array', 'soul_palm']);

/** 判断相邻两槽的五行关系（含双向相克判定） */
export function getElementRelation(prev: Element, next: Element): ElementRelation {
  if (GENERATES[prev] === next) return 'generate';
  if (COUNTERS[prev] === next || COUNTERS[next] === prev) return 'counter';
  return 'neutral';
}

/** 返回 5 槽环形队列每条边 (i -> (i + 1) % 5) 的生克关系；太极转与前后皆为相生 */
export function getSlotLinkRelations(
  slots: readonly (SlotArtifact | null)[],
): (ElementRelation | null)[] {
  const links: (ElementRelation | null)[] = [];
  for (let i = 0; i < 5; i++) {
    const a = slots[i];
    const b = slots[(i + 1) % 5];
    if (!a || !b || !ARTIFACT_BY_ID[a.defId] || !ARTIFACT_BY_ID[b.defId]) {
      links.push(null);
      continue;
    }
    if (a.defId === 'taiji_turn' || b.defId === 'taiji_turn') {
      links.push('generate');
      continue;
    }
    links.push(getElementRelation(a.element, b.element));
  }
  return links;
}

/** 判断 5 槽是否首尾相连全部构成相生（含太极转时不计入大周天闭环） */
export function isGrandCycle(slots: readonly (SlotArtifact | null)[]): boolean {
  if (slots.some((s) => s === null || s.defId === 'taiji_turn')) return false;
  const links = getSlotLinkRelations(slots);
  return links.length === 5 && links.every((rel) => rel === 'generate');
}

export function createCycleState(): CycleState {
  return {
    cursor: 0,
    elapsedMs: 0,
    pressure: 0,
    lastElement: null,
    lastDefId: null,
    lastCast: null,
    pendingNeutralCd: false,
    aoeBonusPending: false,
    nextBulletClear: false,
    nextBurn: false,
    annihilateHasteMs: 0,
    revolutions: 0,
    grandCycleStacks: 0,
  };
}

/** 波次开始时重置轮转计时、灵压与节拍承接，避免跨波残留 */
export function resetWaveCycle(state: CycleState): void {
  state.cursor = 0;
  state.elapsedMs = 0;
  state.pressure = 0;
  state.lastElement = null;
  state.lastDefId = null;
  state.lastCast = null;
  state.pendingNeutralCd = false;
  state.aoeBonusPending = false;
  state.nextBulletClear = false;
  state.nextBurn = false;
  state.annihilateHasteMs = 0;
  state.revolutions = 0;
  state.grandCycleStacks = 0;
}

export function currentRotationMul(state: CycleState, baseRotationMul: number): number {
  const haste = Math.min(
    CYCLE_PARAMS.grandCycleMaxHaste,
    state.grandCycleStacks * CYCLE_PARAMS.grandCycleHasteStep,
  );
  const annihilateBonus = state.annihilateHasteMs > 0 ? 0.25 : 0;
  return baseRotationMul * (1 + haste + annihilateBonus);
}

export function currentSlotIntervalMs(
  state: CycleState,
  slots: readonly (SlotArtifact | null)[],
): number {
  const item = slots[state.cursor];
  if (!item) return CYCLE_PARAMS.emptySlotIntervalMs;
  const cdFactor = state.pendingNeutralCd ? 1 - CYCLE_PARAMS.neutralCdReduction : 1;
  return CYCLE_PARAMS.baseIntervalMs * cdFactor;
}

/** 推进周天轮转状态机，产出出招与满圈事件 */
export function stepCycle(
  state: CycleState,
  slots: readonly (SlotArtifact | null)[],
  dtMs: number,
  baseRotationMul: number,
  extraPressureBonus = 0,
  controlAoeExtra = 0,
): CycleStepResult {
  const casts: CycleCastEvent[] = [];
  const revolutions: CycleRevolutionEvent[] = [];
  if (dtMs <= 0) return { casts, revolutions };

  if (state.annihilateHasteMs > 0) {
    state.annihilateHasteMs = Math.max(0, state.annihilateHasteMs - dtMs);
  }
  state.elapsedMs += dtMs * currentRotationMul(state, baseRotationMul);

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
        const element = item.element;
        let relation: ElementRelation = state.lastElement
          ? getElementRelation(state.lastElement, element)
          : 'neutral';
        if (state.lastElement && (def.form === 'taiji_turn' || state.lastDefId === 'taiji_turn')) {
          relation = 'generate';
        }

        if (relation === 'generate') {
          state.pressure = Math.min(CYCLE_PARAMS.maxPressure, state.pressure + 1);
        }
        if (def.form === 'taiji_turn' && item.tier >= 3) {
          state.pressure = Math.min(CYCLE_PARAMS.maxPressure, state.pressure + 1);
        }

        state.pendingNeutralCd = state.lastElement !== null && relation === 'neutral';

        const pressure = state.pressure;
        const perStackDmg = CYCLE_PARAMS.pressureDamageBonus + extraPressureBonus;
        const damageMul = 1 + pressure * perStackDmg * def.pressureScale;
        const areaMul = 1 + pressure * CYCLE_PARAMS.pressureAreaBonus * (def.pressureScale > 0 ? 1 : 0);

        let aoeBonusMul = 1;
        if (state.aoeBonusPending && AOE_FORMS.has(def.form)) {
          aoeBonusMul = 1.3 + controlAoeExtra;
          state.aoeBonusPending = false;
        }
        if (def.form === 'spirit_chain') {
          state.aoeBonusPending = true;
        }

        const inheritedBulletClear = def.isAttack && state.nextBulletClear;
        const inheritedBurn = def.isAttack && state.nextBurn;
        if (def.isAttack) {
          state.nextBulletClear = false;
          state.nextBurn = false;
        } else {
          if (element === 'metal') state.nextBulletClear = true;
          if (element === 'fire') state.nextBurn = true;
        }

        const echoSource =
          def.form === 'echo_chant' && state.lastCast && state.lastCast.defId !== 'echo_chant'
            ? state.lastCast
            : null;
        const retriggerPrevElement =
          def.form === 'taiji_turn' && item.tier >= 4 ? state.lastElement : null;

        state.lastElement = element;
        state.lastDefId = item.defId;
        if (def.form !== 'echo_chant') {
          state.lastCast = { defId: item.defId, tier: item.tier, element };
        }

        casts.push({
          slotIndex,
          defId: item.defId,
          tier: item.tier,
          element,
          role: def.role,
          relation,
          pressure,
          damageMul,
          areaMul,
          aoeBonusMul,
          armedAnnihilate: relation === 'counter' && pressure > 0,
          inheritedBulletClear,
          inheritedBurn,
          echoSource,
          retriggerPrevElement,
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
        const maxStacks = Math.floor(
          (CYCLE_PARAMS.grandCycleMaxHaste + 1e-6) / CYCLE_PARAMS.grandCycleHasteStep,
        );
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
