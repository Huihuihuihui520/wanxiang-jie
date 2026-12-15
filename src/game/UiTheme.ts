// 统一高分清晰字体与文本构建辅助（resolution=2 消除文字模糊，提升功法与心法可读性）

import Phaser from 'phaser';

export const UI_FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, -apple-system, sans-serif';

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
