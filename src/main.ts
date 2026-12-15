import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config/display';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { UiScene } from './scenes/UiScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#0b0d14',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, GameScene, UiScene],
});

// 供冒烟测试读取运行状态
declare global {
  interface Window {
    __GAME__?: Phaser.Game;
  }
}
window.__GAME__ = game;
