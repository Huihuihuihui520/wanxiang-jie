// 像素技能特效对象池管理器：支持 1:1 范围校准缩放、循环精灵绑定与五行染色播放

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { computeAreaVfxScale, VFX_BY_ID, type VfxId } from '../data/vfxCatalog';

export interface PixelVfxPlayOpts {
  readonly scale?: number;
  readonly tint?: number;
  readonly rotation?: number;
  readonly depth?: number;
  readonly alpha?: number;
}

export type PlayPixelVfxFn = (id: VfxId, x: number, y: number, opts?: PixelVfxPlayOpts) => void;

/** 为持久化投射物/场域精灵绑定像素动画并同步混合模式与五行染色 */
export function applySpriteVfx(sprite: Phaser.GameObjects.Sprite, id: VfxId, tint?: number): void {
  const spec = VFX_BY_ID[id];
  const animKey = `vfx_${id}`;
  sprite
    .setOrigin(spec.originX, spec.originY)
    .setBlendMode(spec.additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
  if (tint !== undefined) sprite.setTint(tint);
  else sprite.clearTint();
  if (sprite.scene.textures.exists(spec.key) && sprite.scene.anims.exists(animKey)) {
    sprite.setTexture(spec.key, 0).play(animKey);
  }
}

export class PixelVfxManager {
  private readonly scene: Phaser.Scene;
  private readonly pool: Phaser.GameObjects.Sprite[] = [];
  private cursor = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  play(id: VfxId, x: number, y: number, opts?: PixelVfxPlayOpts): void {
    const spec = VFX_BY_ID[id];
    const animKey = `vfx_${id}`;
    if (!this.scene.textures.exists(spec.key) || !this.scene.anims.exists(animKey)) return;

    const sprite = this.acquireSprite(spec.key, x, y);
    sprite.stop();
    sprite.setTexture(spec.key, 0);
    sprite
      .setPosition(x, y)
      .setOrigin(spec.originX, spec.originY)
      .setScale((opts?.scale ?? 1) * spec.baseScale)
      .setRotation(opts?.rotation ?? 0)
      .setDepth(opts?.depth ?? (spec.groundLayer ? DEPTH.domainGround + 1 : DEPTH.playerVfx))
      .setAlpha(opts?.alpha ?? 0.95)
      .setBlendMode(spec.additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
      .setVisible(true);

    if (opts?.tint !== undefined) sprite.setTint(opts.tint);
    else sprite.clearTint();

    sprite.play(animKey);
  }

  /** 按真实命中半径 1:1 校准缩放播放区域/反应像素特效 */
  playArea(id: VfxId, x: number, y: number, targetRadius: number, opts?: Omit<PixelVfxPlayOpts, 'scale'>): void {
    const spec = VFX_BY_ID[id];
    const scale = computeAreaVfxScale(targetRadius, spec);
    this.play(id, x, y, { ...opts, scale });
  }

  clearAll(): void {
    for (const s of this.pool) {
      s.stop();
      s.setVisible(false);
    }
  }

  private acquireSprite(textureKey: string, x: number, y: number): Phaser.GameObjects.Sprite {
    const free = this.pool.find((s) => !s.visible);
    if (free) return free;

    if (this.pool.length < LIMITS.maxPixelVfxSprites) {
      const created = this.scene.add.sprite(x, y, textureKey, 0).setVisible(false);
      created.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        created.setVisible(false);
      });
      this.pool.push(created);
      return created;
    }

    const reused = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    return reused;
  }
}
