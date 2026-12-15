// 屏外红光「危」字边缘指示器：精英/Boss 在视口外蓄力时，于屏幕安全边距内侧闪烁红色箭头与「危」徽章

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { computeOffscreenIndicator, type ViewportRect } from '../systems/offscreenWarning';
import { uiText } from './UiTheme';

interface WarningIndicatorSlot {
  readonly arrow: Phaser.GameObjects.Triangle;
  readonly badge: Phaser.GameObjects.Arc;
  readonly label: Phaser.GameObjects.Text;
}

const EDGE_MARGIN = 26;
const TOP_HUD_INSET = 112;

export class OffscreenWarningView {
  private readonly slots: WarningIndicatorSlot[] = [];
  private pulsePhase = 0;

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxTelegraphs; i++) {
      // 朝向 +X 的等腰箭头，随后按 angleRad 旋转指向屏外威胁
      const arrow = scene.add
        .triangle(0, 0, -10, -9, 13, 0, -10, 9, 0xff1e3c, 1)
        .setStrokeStyle(2, 0xffffff, 0.95)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud + 5)
        .setVisible(false);
      const badge = scene.add
        .circle(0, 0, 14, 0xb91c1c, 0.96)
        .setStrokeStyle(2, 0xff1e3c, 1)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud + 5)
        .setVisible(false);
      const label = uiText(scene, 0, 0, '危', {
        fontSize: '15px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud + 6)
        .setVisible(false);
      this.slots.push({ arrow, badge, label });
    }
  }

  update(origins: readonly { x: number; y: number }[], view: ViewportRect, dtMs: number): void {
    this.pulsePhase += dtMs * 0.015;
    const blinkAlpha = 0.62 + 0.38 * Math.sin(this.pulsePhase);
    const pulseScale = 0.94 + 0.14 * Math.sin(this.pulsePhase);

    let used = 0;
    for (const origin of origins) {
      if (used >= this.slots.length) break;
      const pt = computeOffscreenIndicator(origin.x, origin.y, view, GAME_WIDTH, GAME_HEIGHT, EDGE_MARGIN, TOP_HUD_INSET);
      if (!pt) continue;

      const slot = this.slots[used++];
      const cos = Math.cos(pt.angleRad);
      const sin = Math.sin(pt.angleRad);
      // 箭头贴近边缘，徽章略微退向屏内避免压边
      slot.arrow
        .setPosition(pt.screenX + cos * 6, pt.screenY + sin * 6)
        .setRotation(pt.angleRad)
        .setScale(pulseScale)
        .setAlpha(blinkAlpha)
        .setVisible(true);
      slot.badge
        .setPosition(pt.screenX - cos * 14, pt.screenY - sin * 14)
        .setScale(pulseScale)
        .setAlpha(blinkAlpha)
        .setVisible(true);
      slot.label
        .setPosition(pt.screenX - cos * 14, pt.screenY - sin * 14)
        .setScale(pulseScale)
        .setAlpha(blinkAlpha)
        .setVisible(true);
    }

    for (let i = used; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.arrow.setVisible(false);
      slot.badge.setVisible(false);
      slot.label.setVisible(false);
    }
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.arrow.setVisible(false);
      slot.badge.setVisible(false);
      slot.label.setVisible(false);
    }
  }
}
