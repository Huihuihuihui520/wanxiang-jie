// 竖屏波末「8 维淬脉升级 4 选 1 + 灵珠刷新」原生 540×960 单手弹窗

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ITEM_RARITY_META } from '../data/itemsData';
import { STAT_HINTS, STAT_LABELS, UPGRADE_RARITY_MULT } from '../data/shop';
import type { PlayerStats } from '../systems/stats';
import {
  formatStatAfterUpgrade,
  formatStatDelta,
  formatStatValue,
  upgradeRefreshCost,
  type UpgradeDisplayMeta,
  type UpgradeState,
} from '../systems/upgrade';
import { uiText } from './UiTheme';

export interface UpgradeCallbacks {
  readonly onPick: (index: number) => void;
  readonly onRefresh: () => void;
}

export const UPGRADE_CARD_Y = [204, 366, 528, 690] as const;
export const UPGRADE_REFRESH_BTN = { x: 270, y: 838 } as const;

interface UpgradeCardView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly badge: Phaser.GameObjects.Text;
  readonly title: Phaser.GameObjects.Text;
  readonly preview: Phaser.GameObjects.Text;
  readonly hint: Phaser.GameObjects.Text;
  readonly cta: Phaser.GameObjects.Text;
}

export class UpgradeOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly subText: Phaser.GameObjects.Text;
  private readonly orbsText: Phaser.GameObjects.Text;
  private readonly toastText: Phaser.GameObjects.Text;
  private readonly cards: UpgradeCardView[] = [];
  private readonly refreshBg: Phaser.GameObjects.Rectangle;
  private readonly refreshText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, private readonly cb: UpgradeCallbacks) {
    this.container = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay + 4)
      .setVisible(false)
      .setName('upgrade-overlay')
      .setScrollFactor(0, 0, true);

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.94)
      .setInteractive();
    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 512, 920, 0x0f172a, 1)
      .setStrokeStyle(2, 0x334155, 1);

    this.titleText = uiText(scene, 32, 46, '', {
      fontSize: '21px', color: '#f8fafc', fontStyle: 'bold',
    }).setOrigin(0, 0.5);
    this.orbsText = uiText(scene, 508, 46, '', {
      fontSize: '20px', color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(1, 0.5);
    this.subText = uiText(scene, GAME_WIDTH / 2, 82, '择 1 项 8 维淬脉属性强化，随后前往坊市整备', {
      fontSize: '13px', color: '#94a3b8',
    }).setOrigin(0.5);
    this.toastText = uiText(scene, GAME_WIDTH / 2, 108, '', {
      fontSize: '13px', color: '#fde68a', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.container.add([backdrop, panel, this.titleText, this.orbsText, this.subText, this.toastText]);

    for (let i = 0; i < 4; i++) {
      const x = GAME_WIDTH / 2;
      const y = UPGRADE_CARD_Y[i];
      const bg = scene.add
        .rectangle(x, y, 476, 146, 0x1e293b, 1)
        .setStrokeStyle(2.2, 0x475569, 1)
        .setInteractive({ useHandCursor: true });
      const badge = uiText(scene, x - 216, y - 48, '', {
        fontSize: '13px', fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const cta = uiText(scene, x + 216, y - 48, '选择 ▶', {
        fontSize: '14px', color: '#fde68a', fontStyle: 'bold',
      }).setOrigin(1, 0.5);
      const title = uiText(scene, x - 216, y - 16, '', {
        fontSize: '22px', color: '#f8fafc', fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const preview = uiText(scene, x - 216, y + 18, '', {
        fontSize: '14px', color: '#cbd5e1', fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const hint = uiText(scene, x - 216, y + 46, '', {
        fontSize: '12.5px', color: '#94a3b8', wordWrap: { width: 432 },
      }).setOrigin(0, 0.5);

      bg.on('pointerover', () => bg.setFillStyle(0x273549, 1).setScale(1.015));
      bg.on('pointerout', () => bg.setFillStyle(0x1e293b, 1).setScale(1));
      bg.on('pointerdown', () => this.cb.onPick(i));

      this.container.add([bg, badge, cta, title, preview, hint]);
      this.cards.push({ bg, badge, title, preview, hint, cta });
    }

    this.refreshBg = scene.add
      .rectangle(UPGRADE_REFRESH_BTN.x, UPGRADE_REFRESH_BTN.y, 476, 58, 0x1e3a5f, 1)
      .setStrokeStyle(2, 0x3b82f6, 1)
      .setInteractive({ useHandCursor: true });
    this.refreshText = uiText(scene, UPGRADE_REFRESH_BTN.x, UPGRADE_REFRESH_BTN.y, '', {
      fontSize: '18px', color: '#f8fafc', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.refreshBg.on('pointerover', () => this.refreshBg.setFillStyle(0x254b7c, 1).setScale(1.015));
    this.refreshBg.on('pointerout', () => this.refreshBg.setFillStyle(0x1e3a5f, 1).setScale(1));
    this.refreshBg.on('pointerdown', () => this.cb.onRefresh());

    const footer = uiText(scene, GAME_WIDTH / 2, 892, '对属性不满意可消耗灵珠刷新（同波每次 +3 珠）', {
      fontSize: '12px', color: '#64748b',
    }).setOrigin(0.5);

    this.container.add([this.refreshBg, this.refreshText, footer]);
  }

  show(
    completedWave: number,
    state: UpgradeState,
    orbs: number,
    stats: PlayerStats,
    meta: UpgradeDisplayMeta = { source: 'wave', stepIndex: 1, stepTotal: 1 },
  ): void {
    this.toastText.setText('');
    this.container.setVisible(true);
    this.refresh(completedWave, state, orbs, stats, undefined, meta);
  }

  refresh(
    completedWave: number,
    state: UpgradeState,
    orbs: number,
    stats: PlayerStats,
    toast?: string,
    meta: UpgradeDisplayMeta = { source: 'wave', stepIndex: 1, stepTotal: 1 },
  ): void {
    if (toast !== undefined) this.toastText.setText(toast);
    if (meta.source === 'shop') {
      this.titleText.setText('坊市 · 灵珠淬脉');
      this.subText.setText('消耗灵珠额外淬脉 1 次（选完自动返回坊市）');
    } else {
      const stepLabel = meta.stepTotal > 1 ? ` (${meta.stepIndex}/${meta.stepTotal})` : '';
      this.titleText.setText(`第 ${completedWave} 波清空 · 淬脉升级${stepLabel}`);
      this.subText.setText(
        meta.stepTotal > 1
          ? `修为晋升加赐淬脉：第 ${meta.stepIndex}/${meta.stepTotal} 次，选满后前往坊市`
          : '择 1 项 8 维淬脉属性强化，随后前往坊市整备',
      );
    }
    this.orbsText.setText(`灵珠 ${orbs}`);

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const choice = state.choices[i];
      if (!choice) continue;
      const rMeta = ITEM_RARITY_META[choice.rarity];
      const mult = UPGRADE_RARITY_MULT[choice.rarity];
      const label = STAT_LABELS[choice.key];
      const deltaStr = formatStatDelta(choice.key, choice.delta);
      const curStr = formatStatValue(choice.key, stats);
      const nextStr = formatStatAfterUpgrade(choice.key, choice.delta, stats);

      card.bg.setStrokeStyle(2.2, rMeta.hex, 1).setScale(1);
      card.badge.setText(`${rMeta.label} ${mult}×`).setColor(rMeta.css);
      card.title.setText(`${label} ${deltaStr}`).setColor('#f8fafc');
      card.preview.setText(`当前 ${curStr}  →  强化后 ${nextStr}`).setColor('#7dd3fc');
      card.hint.setText(STAT_HINTS[choice.key]);
    }

    const cost = upgradeRefreshCost(state.refreshCount, completedWave);
    const affordable = orbs >= cost;
    this.refreshBg
      .setFillStyle(affordable ? 0x1e3a5f : 0x1e293b, 1)
      .setStrokeStyle(2, affordable ? 0x3b82f6 : 0x475569, 1)
      .setScale(1);
    this.refreshText
      .setText(`刷新淬脉 (${cost} 灵珠)`)
      .setColor(affordable ? '#f8fafc' : '#f87171');
  }

  hide(): void {
    this.container.setVisible(false);
  }
}
