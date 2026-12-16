// v2.0 全部 32 本心法修饰器汇总与计算（纯函数，不依赖 Phaser）

import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';

export interface XinfaModifiers {
  readonly reverseGenerate: boolean;
  readonly grandCycleHasteMult: number;
  readonly wrapForceGenerate: boolean;
  readonly overflowArrowsOn: boolean;
  readonly retainPressureOnAnnihilate: number;
  readonly emptySlotProjBonus: number;
  readonly emptySlotAreaBonus: number;
  readonly emptySlotIntervalMs: number;
  readonly sameElemKeepPressure: boolean;
  readonly reverseEveryLoop: boolean;
  readonly whiffBoostOn: boolean;
  readonly slot0VirtualPressure: number;
  readonly wallWrapOnce: boolean;
  readonly wallBounceBonus: number;
  readonly wallBounceNonBouncing: number;
  readonly wallCrashStacks: number;
  readonly clear3ReflectOn: boolean;
  readonly windCurveOn: boolean;
  readonly closeRangeDmgMul: number;
  readonly closeRangeKbMul: number;
  readonly longRangeStacks: number;
  readonly shieldCannonOn: boolean;
  readonly overflowHealArrowsOn: boolean;
  readonly orbPulseOn: boolean;
  readonly iceFireShatterOn: boolean;
  readonly metalWoodSynergyOn: boolean;
  readonly earthWallLightningOn: boolean;
  readonly standRotationBonus: number;
  readonly standSpreadNarrow: number;
  readonly lowHpRotationBonus: number;
  readonly hurtClearOn: boolean;
  readonly bloodSacrificeOn: boolean;
  readonly shieldZeroed: boolean;
  readonly lineAimDirOn: boolean;
  readonly lineDmgMul: number;
  readonly lineSpeedMul: number;
  readonly greedyEnemySpeedMul: number;
  readonly greedyEnemyHpMul: number;
  readonly greedyOrbMul: number;
  readonly pickupRadiusMul: number;
  readonly moveSpeedBonus: number;
  readonly extraPressureDamage: number;
  readonly extraPressureArea: number;
  readonly freeRefreshPerWave: number;
  readonly rerollDiscount: number;
  readonly extraPierce: number;
  readonly pierceNoDecay: boolean;
  readonly waveConvertedShieldDmgBonus: number;
}

export const EMPTY_XINFA_MODS: XinfaModifiers = {
  reverseGenerate: false,
  grandCycleHasteMult: 1,
  wrapForceGenerate: false,
  overflowArrowsOn: false,
  retainPressureOnAnnihilate: 0,
  emptySlotProjBonus: 0,
  emptySlotAreaBonus: 0,
  emptySlotIntervalMs: 300,
  sameElemKeepPressure: false,
  reverseEveryLoop: false,
  whiffBoostOn: false,
  slot0VirtualPressure: 0,
  wallWrapOnce: false,
  wallBounceBonus: 0,
  wallBounceNonBouncing: 0,
  wallCrashStacks: 0,
  clear3ReflectOn: false,
  windCurveOn: false,
  closeRangeDmgMul: 1,
  closeRangeKbMul: 1,
  longRangeStacks: 0,
  shieldCannonOn: false,
  overflowHealArrowsOn: false,
  orbPulseOn: false,
  iceFireShatterOn: false,
  metalWoodSynergyOn: false,
  earthWallLightningOn: false,
  standRotationBonus: 0,
  standSpreadNarrow: 0,
  lowHpRotationBonus: 0,
  hurtClearOn: false,
  bloodSacrificeOn: false,
  shieldZeroed: false,
  lineAimDirOn: false,
  lineDmgMul: 1,
  lineSpeedMul: 1,
  greedyEnemySpeedMul: 1,
  greedyEnemyHpMul: 1,
  greedyOrbMul: 1,
  pickupRadiusMul: 1,
  moveSpeedBonus: 0,
  extraPressureDamage: 0,
  extraPressureArea: 0,
  freeRefreshPerWave: 0,
  rerollDiscount: 0,
  extraPierce: 0,
  pierceNoDecay: false,
  waveConvertedShieldDmgBonus: 0,
};

export function countOwnedXinfa(owned: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const count of Object.values(owned)) total += count;
  return total;
}

export function computeXinfaModifiers(
  owned: Readonly<Record<string, number>>,
  equippedCount: number,
  emptySlotCount: number,
  hpRatio: number,
  isStanding = false,
  isMovingLong = false,
  orbSpeedBuffActive = false,
  waveConvertedShield = 0,
): XinfaModifiers {
  const n = (id: string): number => owned[id] ?? 0;
  const p = PASSIVE_MECHANIC_PARAMS;
  const emptyActive = n('P05') > 0 && equippedCount >= p.P05.minEquippedSkills;
  const countedEmpty = emptyActive ? Math.min(p.P05.maxCountedEmptySlots, emptySlotCount) : 0;
  const missingSteps = Math.max(0, Math.floor((1 - Math.max(0, Math.min(1, hpRatio))) / p.P24.missingHpStepRatio));
  const p29 = n('P29');
  const rawMove = p29 * p.P29.moveSpeedBonusPerStack + (orbSpeedBuffActive ? p29 * p.P29.onOrbSpeedBonusPerStack : 0);
  const p26 = n('P26') > 0;
  const p27 = n('P27') > 0;
  const p28 = n('P28') > 0;

  return {
    reverseGenerate: n('P01') > 0,
    grandCycleHasteMult: n('P01') > 0 ? p.P01.grandCycleLoopHasteMult : 1,
    wrapForceGenerate: n('P02') > 0,
    overflowArrowsOn: n('P03') > 0,
    retainPressureOnAnnihilate: n('P04') > 0 ? p.P04.retainPressureCap : 0,
    emptySlotProjBonus: countedEmpty * p.P05.extraProjPerEmptySlot,
    emptySlotAreaBonus: countedEmpty * p.P05.aoeRadiusBonusPerEmptySlot,
    emptySlotIntervalMs: emptyActive ? p.P05.emptySlotIntervalMs : 300,
    sameElemKeepPressure: n('P06') > 0,
    reverseEveryLoop: n('P07') > 0,
    whiffBoostOn: n('P08') > 0,
    slot0VirtualPressure: n('P09') * p.P09.slot0VirtualPressurePerStack,
    wallWrapOnce: n('P10') > 0,
    wallBounceBonus: n('P11') > 0 ? p.P11.extraBounceForBouncingSkill : 0,
    wallBounceNonBouncing: n('P11') > 0 ? p.P11.grantBounceToNonBouncing : 0,
    wallCrashStacks: n('P12'),
    clear3ReflectOn: n('P13') > 0,
    windCurveOn: n('P14') > 0 && isMovingLong,
    closeRangeDmgMul: 1 + n('P15') * p.P15.dmgBonusPerStack,
    closeRangeKbMul: 1 + n('P15') * p.P15.knockbackBonusPerStack,
    longRangeStacks: n('P16'),
    shieldCannonOn: !p26 && n('P17') > 0,
    overflowHealArrowsOn: n('P18') > 0,
    orbPulseOn: n('P19') > 0,
    iceFireShatterOn: n('P20') > 0,
    metalWoodSynergyOn: n('P21') > 0,
    earthWallLightningOn: n('P22') > 0,
    standRotationBonus: isStanding ? n('P23') * p.P23.hasteBonusPerStack : 0,
    standSpreadNarrow: isStanding ? Math.min(0.65, n('P23') * p.P23.spreadNarrowRatioPerStack) : 0,
    lowHpRotationBonus: n('P24') > 0 ? missingSteps * p.P24.hastePerStep : 0,
    hurtClearOn: n('P24') > 0,
    bloodSacrificeOn: n('P25') > 0,
    shieldZeroed: p26,
    lineAimDirOn: p27,
    lineDmgMul: p27 ? 1 + p.P27.lineProjDmgBonus : 1,
    lineSpeedMul: p27 ? 1 + p.P27.lineProjSpeedBonus : 1,
    greedyEnemySpeedMul: p28 ? p.P28.enemySpeedMult : 1,
    greedyEnemyHpMul: p28 ? p.P28.enemyHpMult : 1,
    greedyOrbMul: p28 ? p.P28.orbDropMult : 1,
    pickupRadiusMul: p28 ? p.P28.pickupRadiusMult : 1,
    moveSpeedBonus: rawMove,
    extraPressureDamage: n('P30') * p.P30.pressureDmgBonusPerStack,
    extraPressureArea: n('P30') * p.P30.pressureAreaBonusPerStack,
    freeRefreshPerWave: n('P31') * p.P31.freeRerollsPerWavePerStack,
    rerollDiscount: n('P31') * p.P31.rerollElementDiscountPerStack,
    extraPierce: n('P32') * p.P32.extraPiercePerStack,
    pierceNoDecay: n('P32') >= p.P32.noDecayAtStacks,
    waveConvertedShieldDmgBonus: p26 ? Math.min(p.P26.maxWaveDmgBonus, waveConvertedShield * p.P26.dmgBonusPerShieldConverted) : 0,
  };
}
