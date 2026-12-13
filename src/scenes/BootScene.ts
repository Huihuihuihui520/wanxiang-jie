import Phaser from 'phaser';

// 启动场景：预加载 Flow Music 仙侠纯音乐 BGM 后进入主场景
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    this.load.on('loaderror', () => {
      // 音频加载失败时不阻塞进入游戏
    });
    this.load.audio('bgm_battle', 'audio/bgm-battle.m4a');
    this.load.audio('bgm_shop', 'audio/bgm-shop.m4a');
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
