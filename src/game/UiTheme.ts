// 统一高分清晰字体、文本构建辅助与旧横屏遮罩竖屏自适应缩放容器

import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';

export const UI_FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, -apple-system, sans-serif';

export const LEGACY_WIDTH = 1280;
export const LEGACY_HEIGHT = 720;
export const LEGACY_SCALE = GAME_WIDTH / LEGACY_WIDTH;
export const LEGACY_OFFSET_Y = (GAME_HEIGHT - LEGACY_HEIGHT * LEGACY_SCALE) / 2;

export function uiText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string | string[],
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: UI_FONT,
    ...style,
  });
  t.setResolution(2);
  return t;
}

export interface LegacyScaledOverlay {
  readonly root: Phaser.GameObjects.Container;
  readonly content: Phaser.GameObjects.Container;
}

/** 将未改造的 1280×720 弹窗等比缩放居中嵌入 540×960 竖屏，保持功能完整可用 */
export function createLegacyScaledOverlay(
  scene: Phaser.Scene,
  depth: number,
  name: string,
  backdropAlpha = 0.92,
): LegacyScaledOverlay {
  const root = scene.add.container(0, 0).setDepth(depth).setVisible(false).setName(name);
  const backdrop = scene.add
    .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, backdropAlpha)
    .setInteractive();
  const content = scene.add.container(0, LEGACY_OFFSET_Y).setScale(LEGACY_SCALE);
  root.add([backdrop, content]);
  root.setScrollFactor(0, 0, true);
  return { root, content };
}
