// v2.0 进攻轴功法、五行词条与批次快照共享运行时类型

import type { ArtifactTier, Element, GongfaRole } from '../data/types';
import type { EnemyInstance, EnemyKillCallback } from './EnemyManager';

export interface CastClearBudget {
  left: number;
}

export interface CastToken {
  readonly slotIndex: number;
  readonly defId: string;
  readonly tier: ArtifactTier;
  readonly element: Element;
  readonly dualTraitElement: Element | null;
  readonly role: GongfaRole;
  readonly pressure: number;
  readonly speedMul: number;
  readonly areaMul: number;
  readonly batchId: number | null;
  readonly spiritPower: number;
  readonly playerDamageMul: number;
  readonly critRate: number;
  readonly critMult: number;
  readonly colorHex: number;
  readonly colorCss: string;
  readonly isDerived: boolean;
  readonly shieldCannonBonusDmg: number;
  readonly shieldCannonExtraPierce: number;
  readonly clearBudget: CastClearBudget;
}

export interface HitTelemetry {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly damage: number;
  readonly pressure: number;
  readonly colorHex: number;
  readonly colorCss: string;
}

export interface ShieldGrant {
  readonly amount: number;
  readonly fromMystic?: boolean;
}

export interface AttackCallbacks {
  readonly onHit: (hit: HitTelemetry) => void;
  readonly onKill: EnemyKillCallback;
  readonly onAnnihilateBatch: (batchId: number, x: number, y: number) => void;
  readonly onReleaseBatchEntity: (batchId: number) => void;
  readonly onHeal: (amount: number, creditOverflow?: boolean) => void;
  readonly onAddShield: (grant: ShieldGrant) => void;
  readonly onBulletCleared: (x: number, y: number, count: number) => void;
  readonly onWhiff: () => void;
  readonly onApplySpeedBuff: (ratio: number, durationMs: number) => void;
}

export type HitEnemyFn = (
  enemy: EnemyInstance,
  damage: number,
  fromX: number,
  fromY: number,
  knockback: number,
  token: CastToken,
  isProjectileHit?: boolean,
) => boolean;

export type RingVfxFn = (
  x: number,
  y: number,
  radius: number,
  fillColor: number,
  fillAlpha: number,
  strokeColor: number,
  durationMs: number,
) => void;

export const DUMMY_CAST_TOKEN: CastToken = {
  slotIndex: 0,
  defId: 'S01',
  tier: 1,
  element: 'metal',
  dualTraitElement: null,
  role: 'aoe',
  pressure: 0,
  speedMul: 1,
  areaMul: 1,
  batchId: null,
  spiritPower: 20,
  playerDamageMul: 1,
  critRate: 0.05,
  critMult: 1.65,
  colorHex: 0xf6c84c,
  colorCss: '#f6c84c',
  isDerived: true,
  shieldCannonBonusDmg: 0,
  shieldCannonExtraPierce: 0,
  clearBudget: { left: 0 },
};
