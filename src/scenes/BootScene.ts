import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { getRealm, getSlotCount } from '../systems/realm';

// M0 占位场景：几何色块 + 中文标签，验证工程、CI、APK 流水线可用
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    this.add
      .text(cx, 160, '修仙幸存者', { fontSize: '64px', color: '#f4e4b0', fontFamily: 'sans-serif' })
      .setOrigin(0.5);
    this.add
      .text(cx, 240, 'M0 工程骨架', { fontSize: '32px', color: '#9aa4c0', fontFamily: 'sans-serif' })
      .setOrigin(0.5);

    const player = this.add.circle(cx, cy, 28, 0x5ad1ff);
    this.add
      .text(cx, cy + 50, '主角', { fontSize: '24px', color: '#ffffff', fontFamily: 'sans-serif' })
      .setOrigin(0.5);

    const realm = getRealm('lianqi');
    const slots = getSlotCount(realm.id);
    this.add
      .text(cx, GAME_HEIGHT - 200, `境界：${realm.name}  槽位：${slots.artifacts}+${slots.techniques}`, {
        fontSize: '28px',
        color: '#c8d0e8',
        fontFamily: 'sans-serif',
      })
      .setOrigin(0.5);

    // 呼吸动画，便于肉眼确认渲染循环在运行
    this.tweens.add({
      targets: player,
      scale: 1.2,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}
