// 横屏通关 / 战败结算遮罩（1280×720，显示本局构筑统计并支持重开一局）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import type { RunStatsSummary } from '../data/types';
import { MVP_WAVES } from '../data/waves';

export class ResultOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private visibleFlag = false;

  constructor(scene: Phaser.Scene, onRestart: () => void) {
    this.container = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay)
      .setVisible(false)
      .setName('result-overlay');

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.84)
      .setInteractive();

    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 620, 470, 0x111827, 1)
      .setStrokeStyle(2.5, 0x38bdf8, 1);

    this.titleText = scene.add
      .text(GAME_WIDTH / 2, 190, '', {
        fontSize: '36px',
        color: '#f8fafc',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    this.bodyText = scene.add
      .text(GAME_WIDTH / 2, 345, '', {
        fontSize: '22px',
        color: '#cbd5e1',
        lineSpacing: 14,
        align: 'center',
      })
      .setOrigin(0.5);

    const btnBg = scene.add
      .rectangle(GAME_WIDTH / 2, 520, 260, 64, 0x0284c7, 1)
      .setStrokeStyle(2, 0x7dd3fc, 1)
      .setInteractive({ useHandCursor: true });
    const btnLabel = scene.add
      .text(GAME_WIDTH / 2, 520, '再来一局', {
        fontSize: '26px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    btnBg.on('pointerover', () => btnBg.setFillStyle(0x0ea5e9, 1));
    btnBg.on('pointerout', () => btnBg.setFillStyle(0x0284c7, 1));
    btnBg.on('pointerdown', () => onRestart());

    this.container.add([backdrop, panel, this.titleText, this.bodyText, btnBg, btnLabel]);
    this.container.setScrollFactor(0, 0, true);
  }

  get isOpen(): boolean {
    return this.visibleFlag;
  }

  show(victory: boolean, summary: RunStatsSummary): void {
    this.visibleFlag = true;
    this.titleText
      .setText(victory ? '试炼通关 · 金丹大道' : '道消身陨')
      .setColor(victory ? '#fbbf24' : '#f87171');
    this.bodyText.setText([
      `渡过波次：${summary.wavesCleared} / ${MVP_WAVES.length}`,
      `斩妖总数：${summary.kills}`,
      `五行湮灭：${summary.annihilations} 次`,
      `大周天满圈：${summary.grandCycles} 次`,
      `累计灵珠：${summary.totalOrbsEarned}`,
    ].join('\n'));
    this.container.setVisible(true);
  }

  hide(): void {
    this.visibleFlag = false;
    this.container.setVisible(false);
  }
}
