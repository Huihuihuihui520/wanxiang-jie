// v3.0 招式出手令牌、命中反馈与回调接口（严守 isDerived 防死循环）

import type { ArtifactTier, Element, SkillId } from '../data/types';
import type { EnemyInstance, EnemyKillCallback } from './EnemyManager';

export interface CastToken {
  readonly slotIndex: number;
  readonly skillId: SkillId;
  readonly tier: ArtifactTier;
  readonly element: Element;
  readonly pressure: number;
  readonly areaMul: number;
  readonly batchId: number | null;
  readonly spirit: number;
  readonly strength: number;
  readonly maxHp: number;
  readonly critRate: number;
  readonly critMult: number;
  readonly colorHex: number;
  readonly colorCss: string;
  readonly isDerived: boolean;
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
  readonly isCrit?: boolean;
}

export interface AttackCallbacks {
  readonly getPlayerPos: () => { x: number; y: number };
  readonly closeRangeMul: number;
  readonly closeRangePx: number;
  readonly onHit: (hit: HitTelemetry) => void;
  readonly onKill: EnemyKillCallback;
  readonly onTryAnnihilate: (batchId: number, hitX: number, hitY: number) => void;
  readonly onReleaseBatch: (batchId: number) => void;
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

export const DERIVED_TOKEN_BASE: CastToken = {
  slotIndex: 0,
  skillId: 'W04',
  tier: 1,
  element: 'metal',
  pressure: 0,
  areaMul: 1,
  batchId: null,
  spirit: 10,
  strength: 10,
  maxHp: 100,
  critRate: 0.05,
  critMult: 1.5,
  colorHex: 0xf6c84c,
  colorCss: '#f6c84c',
  isDerived: true,
};
