import type Phaser from 'phaser';
import type { AttackParams } from '../../data/types';
import type { AttackExtras } from '../../systems/attackParams';
import type { AttackSource } from '../CombatContext';
import type { AttackBehavior } from './AttackBehavior';
import { AuraBehavior } from './AuraBehavior';
import { OrbitBehavior } from './OrbitBehavior';
import { TemporaryOrbitBehavior } from './TemporaryOrbitBehavior';
import { ProjectileBehavior } from './ProjectileBehavior';
import { PulseBehavior } from './PulseBehavior';
import { SweepBehavior } from './SweepBehavior';
import { ZoneBehavior } from './ZoneBehavior';

export type { AttackBehavior } from './AttackBehavior';

/** 按参数类型创建攻击行为。新增行为类型时在这里加一个分支 */
export function createBehavior(scene: Phaser.Scene, source: AttackSource, params: AttackParams, extras: AttackExtras): AttackBehavior {
  switch (params.kind) {
    case 'projectile':
      return new ProjectileBehavior(source, params, extras);
    case 'orbit':
      if (extras.zhoutian) return new TemporaryOrbitBehavior(scene, source, params, extras);
      return new OrbitBehavior(scene, source, params, extras);
    case 'sweep':
      return new SweepBehavior(scene, source, params, extras);
    case 'pulse':
      return new PulseBehavior(scene, source, params, extras);
    case 'zone':
      return new ZoneBehavior(scene, source, params, extras);
    case 'aura':
      return new AuraBehavior(scene, source, params);
  }
}
