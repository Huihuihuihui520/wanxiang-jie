import Phaser from 'phaser';
import { HERO_SPRITE_SPEC, VFX_CATALOG } from '../data/vfxCatalog';

// 启动场景：预加载 BGM、主角精灵表与像素技能特效后进入主场景
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    this.load.on('loaderror', () => {
      // 资源加载失败时不阻塞进入游戏（保留几何占位回退）
    });
    this.load.audio('bgm_battle', 'audio/bgm-battle.m4a');
    this.load.audio('bgm_shop', 'audio/bgm-shop.m4a');

    this.load.spritesheet(HERO_SPRITE_SPEC.key, HERO_SPRITE_SPEC.url, {
      frameWidth: HERO_SPRITE_SPEC.frameWidth,
      frameHeight: HERO_SPRITE_SPEC.frameHeight,
    });
    for (const spec of VFX_CATALOG) {
      this.load.spritesheet(spec.key, spec.url, {
        frameWidth: spec.frameWidth,
        frameHeight: spec.frameHeight,
      });
    }
  }

  create(): void {
    this.registerHeroAnims();
    this.registerVfxAnims();
    this.scene.start('GameScene');
  }

  private registerHeroAnims(): void {
    if (!this.textures.exists(HERO_SPRITE_SPEC.key)) return;
    this.textures.get(HERO_SPRITE_SPEC.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    HERO_SPRITE_SPEC.rowOrder.forEach((dir, rowIdx) => {
      const animKey = `hero_walk_${dir}`;
      if (this.anims.exists(animKey)) return;
      const start = rowIdx * HERO_SPRITE_SPEC.framesPerRow;
      this.anims.create({
        key: animKey,
        frames: this.anims.generateFrameNumbers(HERO_SPRITE_SPEC.key, {
          start,
          end: start + HERO_SPRITE_SPEC.framesPerRow - 1,
        }),
        frameRate: HERO_SPRITE_SPEC.fps,
        repeat: -1,
      });
    });
  }

  private registerVfxAnims(): void {
    for (const spec of VFX_CATALOG) {
      if (!this.textures.exists(spec.key)) continue;
      this.textures.get(spec.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      const animKey = `vfx_${spec.id}`;
      if (this.anims.exists(animKey)) continue;
      this.anims.create({
        key: animKey,
        frames: this.anims.generateFrameNumbers(spec.key, {
          start: 0,
          end: spec.frameCount - 1,
        }),
        frameRate: spec.fps,
        repeat: spec.loop ? -1 : 0,
        hideOnComplete: !spec.loop,
      });
    }
  }
}
