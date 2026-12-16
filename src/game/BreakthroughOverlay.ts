// 第 4/9/14 波过波「大境界破境（筑基/金丹/元婴）免费 3 选 1」竖屏原生 540×960 弹窗

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import type { BreakthroughDef } from '../data/types';
import { uiText } from './UiTheme';

export interface BreakthroughCallbacks {
  readonly onPick: (def: BreakthroughDef) => void;
}

export const BREAKTHROUGH_CARD_Y = [278, 488, 698] as const;

interface BreakthroughCardView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly tagText: Phaser.GameObjects.Text;
  readonly nameText: Phaser.GameObjects.Text;
  readonly descText: Phaser.GameObjects.Text;
  readonly ctaText: Phaser.GameObjects.Text;
  def: BreakthroughDef | null;
}

export class BreakthroughOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly subtitle: Phaser.GameObjects.Text;
  private readonly cards: BreakthroughCardView[] = [];

  constructor(scene: Phaser.Scene, callbacks: BreakthroughCallbacks) {
    this.container = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay + 5)
      .setVisible(false)
      .setName('breakthrough-overlay')
      .setScrollFactor(0, 0, true);

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.94)
      .setInteractive();
    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 512, 920, 0x0b1020, 1)
      .setStrokeStyle(2.5, 0xfbbf24, 0.85);

    this.titleText = uiText(scene, GAME_WIDTH / 2, 74, '', {
      fontSize: '26px', color: '#fde68a', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.subtitle = uiText(scene, GAME_WIDTH / 2, 122, '', {
      fontSize: '13.5px', color: '#e2e8f0', align: 'center', wordWrap: { width: 468 },
    }).setOrigin(0.5);

    this.container.add([backdrop, panel, this.titleText, this.subtitle]);

    for (let i = 0; i < 3; i++) {
      const x = GAME_WIDTH / 2;
      const y = BREAKTHROUGH_CARD_Y[i];
      const bg = scene.add
        .rectangle(x, y, 476, 182, 0x1e1b4b, 0.96)
        .setStrokeStyle(2.5, 0xfbbf24, 0.9)
        .setInteractive({ useHandCursor: true });
      const tagText = uiText(scene, x - 216, y - 64, '', {
        fontSize: '12.5px', color: '#a5b4fc', fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const ctaText = uiText(scene, x + 216, y - 64, '免费铭刻 ▶', {
        fontSize: '14px', color: '#fde68a', fontStyle: 'bold',
      }).setOrigin(1, 0.5);
      const nameText = uiText(scene, x - 216, y - 26, '', {
        fontSize: '23px', color: '#fef08a', fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const descText = uiText(scene, x - 216, y + 26, '', {
        fontSize: '14.5px', color: '#f8fafc', lineSpacing: 5, wordWrap: { width: 432 },
      }).setOrigin(0, 0.5);

      const card: BreakthroughCardView = { bg, tagText, nameText, descText, ctaText, def: null };
      bg.on('pointerover', () => bg.setFillStyle(0x2e286b, 1).setScale(1.015));
      bg.on('pointerout', () => bg.setFillStyle(0x1e1b4b, 0.96).setScale(1));
      bg.on('pointerdown', () => {
        if (!card.def) return;
        const picked = card.def;
        this.hide();
        callbacks.onPick(picked);
      });

      this.cards.push(card);
      this.container.add([bg, tagText, ctaText, nameText, descText]);
    }

    const footer = uiText(scene, GAME_WIDTH / 2, 864, '大境界破境为永久免费规则增益，铭刻后自动进入坊市', {
      fontSize: '12.5px', color: '#94a3b8',
    }).setOrigin(0.5);
    this.container.add(footer);
  }

  show(waveCleared: number, choices: readonly BreakthroughDef[]): void {
    const realmLabel = choices[0]?.realmName ?? '大境界';
    this.titleText.setText(`${realmLabel}破境 · 大境界三选一`);
    this.subtitle.setText(`第 ${waveCleared} 波突破成功！免费择 1 项规则真意铭刻本命阵`);

    for (let i = 0; i < this.cards.length; i++) {
      const c = this.cards[i];
      const def = choices[i] ?? null;
      c.def = def;
      const vis = def !== null;
      c.bg.setVisible(vis).setScale(1);
      c.tagText.setVisible(vis);
      c.nameText.setVisible(vis);
      c.descText.setVisible(vis);
      c.ctaText.setVisible(vis);
      if (!def) continue;
      c.tagText.setText(def.tag);
      c.nameText.setText(def.name);
      c.descText.setText(def.desc);
    }

    this.container.setVisible(true);
  }

  hide(): void {
    this.container.setVisible(false);
  }
}
