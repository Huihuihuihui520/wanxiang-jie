import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';

// 死亡结算遮罩：显示本局周天与斩杀数，点击后重来
export function showDeathOverlay(scene: Phaser.Scene, level: number, kills: number, onRestart: () => void): void {
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;
  scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.7).setOrigin(0, 0).setScrollFactor(0).setDepth(3000);
  scene.add
    .text(cx, cy - 60, '身死道消', { fontSize: '64px', color: '#d9534f', fontFamily: 'sans-serif' })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(3001);
  scene.add
    .text(cx, cy + 40, `第 ${level} 周天 · 斩 ${kills}\n点击屏幕重来`, {
      fontSize: '32px',
      color: '#ffffff',
      fontFamily: 'sans-serif',
      align: 'center',
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(3001);
  scene.time.delayedCall(800, () => scene.input.once('pointerup', onRestart));
}
