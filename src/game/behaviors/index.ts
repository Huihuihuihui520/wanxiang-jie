import type Phaser from 'phaser';
import type { ArtifactDef, BehaviorParams } from '../../data/artifacts/types';
import type { ArtifactBehavior } from './ArtifactBehavior';
import { ProjectileBehavior } from './ProjectileBehavior';
import { OrbitBehavior } from './OrbitBehavior';
import { SweepBehavior } from './SweepBehavior';
import { PulseBehavior } from './PulseBehavior';
import { SwordArrayBehavior } from './SwordArrayBehavior';
import { QuakeBehavior } from './QuakeBehavior';

export type { ArtifactBehavior } from './ArtifactBehavior';

/** 按参数类型创建法宝行为。新增行为类型时在这里加一个分支 */
export function createBehavior(scene: Phaser.Scene, def: ArtifactDef, params: BehaviorParams): ArtifactBehavior {
  switch (params.kind) {
    case 'projectile':
      return new ProjectileBehavior(def, params);
    case 'orbit':
      return new OrbitBehavior(scene, def, params);
    case 'sweep':
      return new SweepBehavior(scene, def, params);
    case 'pulse':
      return new PulseBehavior(scene, def, params);
    case 'swordArray':
      return new SwordArrayBehavior(scene, def, params);
    case 'quake':
      return new QuakeBehavior(scene, def, params);
  }
}
