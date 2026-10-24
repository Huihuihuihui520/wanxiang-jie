import type Phaser from 'phaser';
import { COMPASS_MARGIN, COMPASS_TOP_INSET } from '../data/compass';
import { SECTS, SECTS_PER_RUN } from '../data/sects';
import { compassArrow } from '../systems/compass';
import type { SectView } from './SectSystem';

interface Arrow {
  graphic: Phaser.GameObjects.Graphics;
  stars: Phaser.GameObjects.Text;
}

/** 固定数量的屏幕罗盘对象，每帧只改变位置和可见性。 */
export class Compass {
  private readonly arrows: Arrow[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < Math.min(SECTS_PER_RUN, SECTS.length); i++) {
      const graphic = scene.add.graphics().setScrollFactor(0).setDepth(1600).setVisible(false)
        .setName(`sect-compass-${i}`);
      graphic.fillStyle(0xffe699, 1).fillTriangle(16, 0, -12, -10, -12, 10);
      const stars = scene.add.text(0, 0, '', { fontSize: '24px', color: '#ffe699', fontFamily: 'sans-serif' })
        .setOrigin(0.5, 0).setScrollFactor(0).setDepth(1600).setVisible(false);
      this.arrows.push({ graphic, stars });
    }
  }

  /** 镜头不缩放（zoom = 1）：视野坐标与屏幕像素一一对应。顶部 HUD 区域不放箭头。 */
  update(camera: Phaser.Cameras.Scene2D.Camera, sects: readonly SectView[]): void {
    const v = camera.worldView;
    const view = { x: v.x, y: v.y + COMPASS_TOP_INSET, width: v.width, height: v.height - COMPASS_TOP_INSET };
    for (let i = 0; i < this.arrows.length; i++) {
      const arrow = this.arrows[i];
      const sect = sects[i];
      const target = sect && sect.phase !== 'cleared' ? compassArrow(view, sect, COMPASS_MARGIN) : null;
      const def = sect && SECTS.find(entry => entry.id === sect.id);
      arrow.graphic.setVisible(target !== null && !!def);
      arrow.stars.setVisible(target !== null && !!def);
      if (!target || !def) continue;
      const y = target.y + COMPASS_TOP_INSET;
      arrow.graphic.setPosition(target.x, y).setRotation(target.angle);
      arrow.stars.setPosition(target.x, y + 16).setText('★'.repeat(def.stars));
    }
  }

  destroy(): void {
    for (const arrow of this.arrows) { arrow.graphic.destroy(); arrow.stars.destroy(); }
    this.arrows.length = 0;
  }
}
