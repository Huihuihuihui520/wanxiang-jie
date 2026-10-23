import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';

/** 单个可复用的屏幕横幅，重新显示时替换旧计时器。 */
export class Banner {
  private readonly text: Phaser.GameObjects.Text;
  private timer?: Phaser.Time.TimerEvent;

  constructor(private readonly scene: Phaser.Scene) {
    this.text = scene.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '', {
      fontSize: '32px', fontFamily: 'sans-serif', color: '#ffe699', backgroundColor: '#202638',
      padding: { x: 16, y: 12 }, wordWrap: { width: GAME_WIDTH - 64 }, align: 'center',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(2500).setVisible(false).setName('event-banner');
  }

  show(message: string): void {
    this.timer?.remove(false);
    this.text.setText(message).setVisible(true);
    this.timer = this.scene.time.delayedCall(2000, () => this.text.setVisible(false));
  }

  destroy(): void {
    this.timer?.remove(false);
    this.text.destroy();
  }
}
