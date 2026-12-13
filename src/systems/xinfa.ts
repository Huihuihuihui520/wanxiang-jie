// 心法奇物修饰器汇总与收益计算（纯函数，不依赖 Phaser）

export interface XinfaModifiers {
  readonly metalClearMul: number;
  readonly metalDamageMul: number;
  readonly waterSlowedBonus: number;
  readonly healMul: number;
  readonly woodHealCapBonus: number;
  readonly burnDamageMul: number;
  readonly fireSplashMul: number;
  readonly earthShieldMul: number;
  readonly annihilateHasteOn: boolean;
  readonly grandCycleHeal: number;
  readonly extraPressureDamage: number;
  readonly rotationBonus: number;
  readonly guardBonusMul: number;
  readonly swordDamageMul: number;
  readonly controlDurationMul: number;
  readonly controlAoeExtra: number;
  readonly echoPowerBonus: number;
  readonly taijiShield: number;
  readonly flatArmor: number;
  readonly dodgeChance: number;
  readonly generateShield: number;
  readonly annihilateClearAndHeal: boolean;
  readonly pickupRadiusMul: number;
  readonly waveInterestRate: number;
  readonly orbHealEvery: number;
  readonly maxHpMul: number;
  readonly globalDamageMul: number;
  readonly extraDamageTaken: number;
  readonly moveSpeedBonus: number;
}

export const EMPTY_XINFA_MODS: XinfaModifiers = {
  metalClearMul: 1,
  metalDamageMul: 1,
  waterSlowedBonus: 0,
  healMul: 1,
  woodHealCapBonus: 0,
  burnDamageMul: 1,
  fireSplashMul: 1,
  earthShieldMul: 1,
  annihilateHasteOn: false,
  grandCycleHeal: 0,
  extraPressureDamage: 0,
  rotationBonus: 0,
  guardBonusMul: 1,
  swordDamageMul: 1,
  controlDurationMul: 1,
  controlAoeExtra: 0,
  echoPowerBonus: 0,
  taijiShield: 0,
  flatArmor: 0,
  dodgeChance: 0,
  generateShield: 0,
  annihilateClearAndHeal: false,
  pickupRadiusMul: 1,
  waveInterestRate: 0,
  orbHealEvery: 0,
  maxHpMul: 1,
  globalDamageMul: 1,
  extraDamageTaken: 0,
  moveSpeedBonus: 0,
};

/** 统计当前所持心法总层数 */
export function countOwnedXinfa(owned: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const count of Object.values(owned)) total += count;
  return total;
}

/** 汇总所有已购心法效果 */
export function computeXinfaModifiers(
  owned: Readonly<Record<string, number>>,
  equippedCount: number,
  hpRatio: number,
): XinfaModifiers {
  const n = (id: string): number => owned[id] ?? 0;
  const lowHp = hpRatio < 0.5;
  const lonePeak = n('xf_lone_peak') > 0 && equippedCount <= 3;
  const glass = n('xf_glass_cannon') > 0;
  const bloodBurn = n('xf_blood_burn') > 0;
  const overcharge = n('xf_overcharge') > 0 && lowHp;

  return {
    metalClearMul: 1 + 0.45 * n('xf_sharp_metal'),
    metalDamageMul: 1 + 0.12 * n('xf_sharp_metal'),
    waterSlowedBonus: 0.22 * n('xf_frost_water'),
    healMul: 1 + 0.35 * n('xf_vital_wood'),
    woodHealCapBonus: 2 * n('xf_vital_wood'),
    burnDamageMul: 1 + 0.5 * n('xf_ember_fire'),
    fireSplashMul: 1 + 0.35 * n('xf_ember_fire'),
    earthShieldMul: 1 + 0.4 * n('xf_heavy_earth'),
    annihilateHasteOn: n('xf_cycle_haste') > 0,
    grandCycleHeal: 3 * n('xf_grand_heal'),
    extraPressureDamage: 0.06 * n('xf_pressure_surge'),
    rotationBonus: 0.1 * n('xf_fast_empty') + (glass ? 0.25 : 0),
    guardBonusMul: 1 + 0.3 * n('xf_guard_mantra'),
    swordDamageMul: 1 + 0.28 * n('xf_sword_heart'),
    controlDurationMul: 1 + 0.4 * n('xf_control_master'),
    controlAoeExtra: 0.15 * n('xf_control_master'),
    echoPowerBonus: n('xf_tempo_echo') > 0 ? 0.25 : 0,
    taijiShield: n('xf_tempo_echo') > 0 ? 8 : 0,
    flatArmor: 2 * n('xf_iron_bone'),
    dodgeChance: Math.min(0.5, 0.1 * n('xf_clear_mind')),
    generateShield: 4 * n('xf_turtle_shell'),
    annihilateClearAndHeal: n('xf_taiji_jade') > 0,
    pickupRadiusMul: 1 + 0.45 * n('xf_treasure_magnet'),
    waveInterestRate: n('xf_compound_orb') > 0 ? 0.15 : 0,
    orbHealEvery: n('xf_orb_vitality') > 0 ? 12 : 0,
    maxHpMul: bloodBurn ? 0.8 : 1,
    globalDamageMul:
      1 +
      (bloodBurn ? 0.4 : 0) +
      (lonePeak ? 0.55 : 0) +
      (glass ? 0.25 : 0) +
      (overcharge ? 0.45 : 0),
    extraDamageTaken: glass ? 3 : 0,
    moveSpeedBonus: overcharge ? 0.15 : 0,
  };
}

/** 计算波末持有灵珠生息收益（单波封顶 25） */
export function calcWaveInterest(orbs: number, mods: XinfaModifiers): number {
  if (mods.waveInterestRate <= 0 || orbs <= 0) return 0;
  return Math.min(25, Math.floor(orbs * mods.waveInterestRate));
}
