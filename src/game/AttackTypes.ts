// 进攻轴功法与五行词条共享运行时类型

import type { ArtifactTier, Element, GongfaRole } from '../data/types';
import type { EnemyInstance, EnemyKillCallback } from './EnemyManager';

export interface CastToken {
  readonly element: Element;
  readonly tier: ArtifactTier;
  readonly role: GongfaRole;
  readonly armedAnnihilate: boolean;
  readonly pressure: number;
  readonly bulletClear: boolean;
  readonly burnOnHit: boolean;
  readonly woodHealCap: number;
  woodHealed: number;
  readonly colorHex: number;
  readonly colorCss: string;
  consumed: boolean;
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
  readonly slotIndex?: number;
  readonly deflectBullets?: boolean;
  readonly breakShockwave?: boolean;
}

export interface AttackCallbacks {
  readonly onHit: (hit: HitTelemetry) => void;
  readonly onKill: EnemyKillCallback;
  readonly onAnnihilate: (x: number, y: number, element: Element) => void;
  readonly onHeal: (amount: number, overhealToShield?: boolean) => void;
  readonly onAddShield: (grant: ShieldGrant) => void;
  readonly onBulletCleared: (x: number, y: number) => void;
}

export type HitEnemyFn = (
  enemy: EnemyInstance,
  damage: number,
  fromX: number,
  fromY: number,
  knockback: number,
  token: CastToken,
) => void;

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
  element: 'metal',
  tier: 1,
  role: 'snipe',
  armedAnnihilate: false,
  pressure: 0,
  bulletClear: false,
  burnOnHit: false,
  woodHealCap: 4,
  woodHealed: 0,
  colorHex: 0xf5d061,
  colorCss: '#f5d061',
  consumed: false,
};
