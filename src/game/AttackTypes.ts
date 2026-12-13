// 进攻轴攻击系统共享类型定义

import type { EnemyInstance, EnemyKillCallback } from './EnemyManager';

export interface CastToken {
  readonly armedAnnihilate: boolean;
  readonly pressure: number;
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

export interface AttackCallbacks {
  readonly onHit: (hit: HitTelemetry) => void;
  readonly onKill: EnemyKillCallback;
  readonly onAnnihilate: (x: number, y: number) => void;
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
  armedAnnihilate: false,
  pressure: 0,
  colorHex: 0xf5d061,
  colorCss: '#f5d061',
  consumed: false,
};
