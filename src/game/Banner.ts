import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';

/** 单个可复用的屏幕横幅，重新显示时替换旧计时器。 */
export class Banner {
  private readonly text: Phaser.GameObjects.Text;
  private timer?: number;

  constructor(scene: Phaser.Scene) {
    this.text = scene.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '', {
      fontSize: '32px', fontFamily: 'sans-serif', color: '#ffe699', backgroundColor: '#202638',
      padding: { x: 16, y: 12 }, wordWrap: { width: GAME_WIDTH - 64 }, align: 'center',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(2500).setVisible(false).setName('event-banner');
  }

  show(message: string): void {
    window.clearTimeout(this.timer);
    this.text.setText(message).setVisible(true);
    // 提示显示两秒真实时间，不随低帧率或场景的游戏时间缩放延长。
    this.timer = window.setTimeout(() => this.text.setVisible(false), 2000);
  }

  destroy(): void {
    window.clearTimeout(this.timer);
    this.text.destroy();
  }
}
