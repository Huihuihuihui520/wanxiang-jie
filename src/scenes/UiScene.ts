// 独立顶层 UI 场景（zoom = 1, 540×960）：承载 HUD、下半屏 40% 浮动摇杆、屏外危字预警与弹窗，与主战场镜头解耦

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import type { BreakthroughDef, Element } from '../data/types';
import { BreakthroughOverlay } from '../game/BreakthroughOverlay';
import { CodexModal } from '../game/CodexModal';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { Hud } from '../game/Hud';
import { OffscreenWarningView } from '../game/OffscreenWarningView';
import { ResultOverlay } from '../game/ResultOverlay';
import { ShopOverlay, type ShopCallbacks } from '../game/ShopOverlay';
import { StartOverlay } from '../game/StartOverlay';
import { UpgradeOverlay, type UpgradeCallbacks } from '../game/UpgradeOverlay';

export interface UiSceneInitData {
  readonly onToggleMute: () => void;
  readonly onPickStarter: (defId: string, element: Element) => void;
  readonly upgradeCallbacks: UpgradeCallbacks;
  readonly onPickBreakthrough: (def: BreakthroughDef) => void;
  readonly shopCallbacks: ShopCallbacks;
  readonly onRestart: () => void;
  readonly onReady: (ui: UiScene) => void;
}

export class UiScene extends Phaser.Scene {
  hud!: Hud;
  joystick!: FloatingJoystick;
  offscreenWarnings!: OffscreenWarningView;
  codexModal!: CodexModal;
  startOverlay!: StartOverlay;
  upgradeOverlay!: UpgradeOverlay;
  breakthroughOverlay!: BreakthroughOverlay;
  shopOverlay!: ShopOverlay;
  resultOverlay!: ResultOverlay;
  private hurtBorder!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('UiScene');
  }

  create(data: UiSceneInitData): void {
    this.cameras.main.setZoom(1).setScroll(0, 0);
    this.scene.bringToTop('UiScene');

    this.hurtBorder = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH - 10, GAME_HEIGHT - 10, 0xef4444, 0)
      .setStrokeStyle(18, 0xef4444, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1)
      .setAlpha(0);

    this.hud = new Hud(this, data.onToggleMute);
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.joystick.setEnabled(false);
    this.offscreenWarnings = new OffscreenWarningView(this);

    this.codexModal = new CodexModal(this);
    this.startOverlay = new StartOverlay(
      this,
      data.onPickStarter,
      (tab) => this.codexModal.open(tab, false),
    );
    this.upgradeOverlay = new UpgradeOverlay(this, data.upgradeCallbacks);
    this.breakthroughOverlay = new BreakthroughOverlay(this, {
      onPick: data.onPickBreakthrough,
    });
    this.shopOverlay = new ShopOverlay(this, {
      ...data.shopCallbacks,
      onOpenCodex: (tab) => this.codexModal.open(tab, false),
    });
    this.resultOverlay = new ResultOverlay(this, data.onRestart);

    this.events.once('shutdown', () => {
      this.tweens?.killAll();
      this.joystick?.destroy();
      this.offscreenWarnings?.clear();
    });

    data.onReady(this);
  }

  setHurtAlpha(alpha: number): void {
    this.hurtBorder?.setAlpha(alpha);
  }
}
