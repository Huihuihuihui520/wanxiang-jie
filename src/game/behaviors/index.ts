import type Phaser from 'phaser';
import type { ArtifactDef, BehaviorParams } from '../../data/artifacts/types';
import type { ArtifactBehavior } from './ArtifactBehavior';
import { ProjectileBehavior } from './ProjectileBehavior';

export type { ArtifactBehavior } from './ArtifactBehavior';

/** 按参数类型创建法宝行为。新增行为类型时在这里加一个分支 */
export function createBehavior(_scene: Phaser.Scene, def: ArtifactDef, params: BehaviorParams): ArtifactBehavior {
  switch (params.kind) {
    case 'projectile':
      return new ProjectileBehavior(def, params);
    case 'orbit':
    case 'sweep':
    case 'pulse':
      throw new Error(`法宝行为尚未实现: ${params.kind}（${def.id}）`);
  }
}
