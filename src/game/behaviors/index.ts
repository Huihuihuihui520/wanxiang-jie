import type Phaser from 'phaser';
import type { AttackParams } from '../../data/types';
import type { AttackSource } from '../CombatContext';
import type { AttackBehavior } from './AttackBehavior';
import { OrbitBehavior } from './OrbitBehavior';
import { ProjectileBehavior } from './ProjectileBehavior';
import { PulseBehavior } from './PulseBehavior';
import { SweepBehavior } from './SweepBehavior';

export type { AttackBehavior } from './AttackBehavior';

/** 按参数类型创建攻击行为。新增行为类型时在这里加一个分支；地面区域（zone）在 S3 接入 */
export function createBehavior(scene: Phaser.Scene, source: AttackSource, params: AttackParams): AttackBehavior {
  switch (params.kind) {
    case 'projectile':
      return new ProjectileBehavior(source, params);
    case 'orbit':
      return new OrbitBehavior(scene, source, params);
    case 'sweep':
      return new SweepBehavior(scene, source, params);
    case 'pulse':
      return new PulseBehavior(scene, source, params);
    case 'zone':
      throw new Error('地面区域行为尚未接入');
  }
}
