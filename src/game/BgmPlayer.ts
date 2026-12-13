// 仙侠背景音乐控制器：管理 Flow Music 战斗/坊市双曲平滑切换、浏览器解锁与静音

import Phaser from 'phaser';

export type BgmMode = 'battle' | 'shop';

const BGM_VOLUME: Record<BgmMode, number> = {
  battle: 0.34,
  shop: 0.3,
};

const BGM_KEY: Record<BgmMode, string> = {
  battle: 'bgm_battle',
  shop: 'bgm_shop',
};

export class BgmPlayer {
  private readonly scene: Phaser.Scene;
  private current: Phaser.Sound.BaseSound | null = null;
  private currentMode: BgmMode | null = null;
  private desiredMode: BgmMode = 'battle';
  private muted = false;
  private readonly onUnlocked: () => void;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.onUnlocked = () => {
      this.applyDesired();
    };
    if (scene.sound?.locked) {
      scene.sound.once('unlocked', this.onUnlocked);
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  playMode(mode: BgmMode): void {
    this.desiredMode = mode;
    this.applyDesired();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopCurrent();
      return;
    }
    this.applyDesired();
  }

  destroy(): void {
    this.scene.sound?.off('unlocked', this.onUnlocked);
    this.stopCurrent();
  }

  private applyDesired(): void {
    if (this.muted || !this.scene.sound || this.scene.sound.locked) return;
    if (this.currentMode === this.desiredMode && this.current?.isPlaying) return;

    const key = BGM_KEY[this.desiredMode];
    if (!this.scene.cache?.audio?.exists(key)) return;

    this.stopCurrent();
    try {
      const sound = this.scene.sound.add(key, { loop: true, volume: 0 });
      sound.play();
      this.current = sound;
      this.currentMode = this.desiredMode;
      this.scene.tweens?.add({
        targets: sound,
        volume: BGM_VOLUME[this.desiredMode],
        duration: 450,
      });
    } catch {
      // 音频上下文受限环境静默跳过
    }
  }

  private stopCurrent(): void {
    if (!this.current) {
      this.currentMode = null;
      return;
    }
    try {
      this.scene.tweens?.killTweensOf(this.current);
      this.current.stop();
      this.current.destroy();
    } catch {
      // ignore
    }
    this.current = null;
    this.currentMode = null;
  }
}
