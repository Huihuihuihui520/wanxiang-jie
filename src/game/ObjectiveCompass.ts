import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import { COMPASS_MARGIN, COMPASS_TOP_INSET } from '../data/compass';
import type { ObjectiveKind } from '../data/run';
import { compassArrow } from '../systems/compass';
import type { Vec2 } from '../systems/vec';

export const OBJECTIVE_STYLE = {
  vein: { color: 0x48e5da, name: '灵脉', glyph: '脉' },
  array: { color: 0xffd45c, name: '聚灵阵', glyph: '阵' },
  vault: { color: 0xc48aff, name: '护宝阵', glyph: '宝' },
} as const;

interface Arrow {
  graphic: Phaser.GameObjects.Triangle;
  label: Phaser.GameObjects.Text;
}

/** 与宗门罗盘独立；固定数量对象，只更新颜色、位置和可见性，不在 update 创建显示对象。 */
export class ObjectiveCompass {
  private readonly arrows: Arrow[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxMapObjectives; i++) {
      const graphic = scene.add.triangle(0, 0, 16, 0, -12, -10, -12, 10, 0xffffff).setOrigin(0, 0)
        .setScrollFactor(0).setDepth(1590).setVisible(false)
        .setName(`objective-compass-${i}`);
      const label = scene.add.text(0, 0, '', { fontSize: '24px', fontFamily: 'sans-serif' })
        .setOrigin(0.5, 0).setScrollFactor(0).setDepth(1590).setVisible(false);
      this.arrows.push({ graphic, label });
    }
  }

  update(camera: Phaser.Cameras.Scene2D.Camera, targets: readonly (Vec2 & { kind: ObjectiveKind })[]): void {
    const view = camera.worldView;
    // 用完整视野判定隐藏；只有边缘投射避开顶部 HUD。
    const insetView = { x: view.x, y: view.y + COMPASS_TOP_INSET, width: view.width, height: view.height - COMPASS_TOP_INSET };
    for (let i = 0; i < this.arrows.length; i++) {
      const arrow = this.arrows[i];
      const target = targets[i];
      const offscreen = target && compassArrow(view, target, 0);
      const position = offscreen ? compassArrow(insetView, target, COMPASS_MARGIN) : null;
      arrow.graphic.setVisible(!!position);
      arrow.label.setVisible(!!position);
      if (!position) continue;
      const style = OBJECTIVE_STYLE[target.kind];
      const y = position.y + COMPASS_TOP_INSET;
      arrow.graphic.setPosition(position.x, y).setRotation(position.angle).setFillStyle(style.color);
      arrow.label.setPosition(position.x, y + 16).setText(style.glyph).setColor(`#${style.color.toString(16)}`);
    }
  }

  destroy(): void {
    for (const arrow of this.arrows) { arrow.graphic.destroy(); arrow.label.destroy(); }
    this.arrows.length = 0;
  }
}
