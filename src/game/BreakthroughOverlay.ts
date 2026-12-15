// 第 4/9/14 波通关后「破境赐法（仙品心法三选一）」全屏选择面板

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { XINFA_CATEGORY_LABELS } from '../data/xinfa';
import type { XinfaDef } from '../data/types';
import { createLegacyScaledOverlay, LEGACY_HEIGHT, LEGACY_WIDTH, uiText } from './UiTheme';

export interface BreakthroughCallbacks {
  readonly onPick: (def: XinfaDef) => void;
}

const CARD_X = [280, 640, 1000] as const;

export class BreakthroughOverlay {
  private readonly root: Phaser.GameObjects.Container;
  private readonly container: Phaser.GameObjects.Container;
  private readonly subtitle: Phaser.GameObjects.Text;
  private readonly cards: {
    readonly bg: Phaser.GameObjects.Rectangle;
    readonly nameText: Phaser.GameObjects.Text;
    readonly tagText: Phaser.GameObjects.Text;
    readonly descText: Phaser.GameObjects.Text;
    readonly pickBtn: Phaser.GameObjects.Rectangle;
    readonly pickText: Phaser.GameObjects.Text;
    def: XinfaDef | null;
  }[] = [];

  constructor(scene: Phaser.Scene, callbacks: BreakthroughCallbacks) {
    const scaled = createLegacyScaledOverlay(scene, DEPTH.overlay + 5, 'breakthrough-overlay', 0.9);
    this.root = scaled.root;
    this.container = scaled.content;

    const panel = scene.add.rectangle(LEGACY_WIDTH / 2, LEGACY_HEIGHT / 2, 1180, 620, 0x050814, 0.96).setStrokeStyle(2, 0xfbbf24, 0.45);
    const title = uiText(scene, LEGACY_WIDTH / 2, 104, '破境赐法 · 仙品心法三选一', {
      fontSize: '32px', color: '#fde68a', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.subtitle = uiText(scene, LEGACY_WIDTH / 2, 150, '境界突破！择一道心法铭刻周天，随后前往坊市整备', {
      fontSize: '17px', color: '#e2e8f0',
    }).setOrigin(0.5);

    this.container.add([panel, title, this.subtitle]);

    for (let i = 0; i < 3; i++) {
      const x = CARD_X[i];
      const y = 370;
      const bg = scene.add.rectangle(x, y, 310, 320, 0x1e1b4b, 0.96).setStrokeStyle(2.5, 0xfbbf24, 0.9);
      const nameText = uiText(scene, x, y - 122, '', { fontSize: '24px', color: '#fef08a', fontStyle: 'bold' }).setOrigin(0.5);
      const tagText = uiText(scene, x, y - 84, '', { fontSize: '14px', color: '#a5b4fc', fontStyle: 'bold' }).setOrigin(0.5);
      const descText = uiText(scene, x, y - 8, '', {
        fontSize: '17px', color: '#f8fafc', align: 'center', wordWrap: { width: 274, useAdvancedWrap: true }, lineSpacing: 7,
      }).setOrigin(0.5);

      const pickBtn = scene.add.rectangle(x, y + 114, 210, 46, 0xd97706, 1)
        .setStrokeStyle(2, 0xfde68a, 1)
        .setInteractive({ useHandCursor: true });
      const pickText = uiText(scene, x, y + 114, '择此仙法', { fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);

      const card = { bg, nameText, tagText, descText, pickBtn, pickText, def: null as XinfaDef | null };
      pickBtn.on('pointerdown', () => {
        if (card.def) {
          const picked = card.def;
          this.hide();
          callbacks.onPick(picked);
        }
      });
      this.cards.push(card);
      this.container.add([bg, nameText, tagText, descText, pickBtn, pickText]);
    }
  }

  show(waveCleared: number, choices: readonly XinfaDef[]): void {
    this.subtitle.setText(`第 ${waveCleared} 波突破！择一仙品心法铭刻周天，随后前往坊市整备`);
    for (let i = 0; i < this.cards.length; i++) {
      const c = this.cards[i];
      const def = choices[i] ?? null;
      c.def = def;
      const vis = def !== null;
      c.bg.setVisible(vis);
      c.nameText.setVisible(vis);
      c.tagText.setVisible(vis);
      c.descText.setVisible(vis);
      c.pickBtn.setVisible(vis);
      c.pickText.setVisible(vis);
      if (!def) continue;
      c.nameText.setText(def.name);
      const cat = XINFA_CATEGORY_LABELS[def.category];
      const mutex = def.mutuallyExclusiveIds?.length ? ' · 互斥路径' : '';
      c.tagText.setText(`仙品 · ${cat}${mutex}`);
      c.descText.setText(def.desc);
    }
    this.root.setVisible(true);
  }

  hide(): void {
    this.root.setVisible(false);
  }
}
