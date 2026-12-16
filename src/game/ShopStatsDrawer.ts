// 坊市下区「8 维属性抽屉」弹窗：完整展示 8 维主属性、护体减伤率与已修丹药心法

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { BREAKTHROUGH_BY_ID } from '../data/breakthroughData';
import { ITEM_BY_ID } from '../data/itemsData';
import { ALL_STAT_KEYS, STAT_HINTS, STAT_LABELS } from '../data/shop';
import type { BreakthroughId } from '../data/types';
import { calcArmorDamageMultiplier } from '../systems/combat';
import { countOwnedItems, type PlayerStats } from '../systems/stats';
import { formatStatValue } from '../systems/upgrade';
import { uiText } from './UiTheme';

export const STATS_DRAWER_CLOSE_POS = { x: 270, y: 846 } as const;

interface StatCellView {
  readonly label: Phaser.GameObjects.Text;
  readonly val: Phaser.GameObjects.Text;
  readonly hint: Phaser.GameObjects.Text;
}

export class ShopStatsDrawer {
  private readonly container: Phaser.GameObjects.Container;
  private readonly cells: StatCellView[] = [];
  private readonly derivedText: Phaser.GameObjects.Text;
  private readonly itemsText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.container = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay + 8)
      .setVisible(false)
      .setName('shop-stats-drawer')
      .setScrollFactor(0, 0, true);

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.86)
      .setInteractive();
    backdrop.on('pointerdown', () => this.hide());

    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, 502, 500, 776, 0x0f172a, 1)
      .setStrokeStyle(2, 0x3b82f6, 1)
      .setInteractive();

    const title = uiText(scene, GAME_WIDTH / 2, 146, '8 维淬脉属性详表', {
      fontSize: '21px', color: '#f8fafc', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.container.add([backdrop, panel, title]);

    for (let i = 0; i < ALL_STAT_KEYS.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = col === 0 ? 150 : 390;
      const cy = 224 + row * 94;

      const card = scene.add
        .rectangle(cx, cy, 224, 82, 0x162033, 1)
        .setStrokeStyle(1.5, 0x334155, 1);
      const label = uiText(scene, cx - 100, cy - 26, STAT_LABELS[ALL_STAT_KEYS[i]], {
        fontSize: '14px', color: '#94a3b8', fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const val = uiText(scene, cx + 100, cy - 26, '', {
        fontSize: '15.5px', color: '#7dd3fc', fontStyle: 'bold',
      }).setOrigin(1, 0.5);
      const hint = uiText(scene, cx - 100, cy + 10, STAT_HINTS[ALL_STAT_KEYS[i]], {
        fontSize: '11px', color: '#cbd5e1', wordWrap: { width: 200 },
      }).setOrigin(0, 0.5);

      this.container.add([card, label, val, hint]);
      this.cells.push({ label, val, hint });
    }

    const derivedBg = scene.add
      .rectangle(GAME_WIDTH / 2, 586, 464, 54, 0x162033, 1)
      .setStrokeStyle(1.5, 0x334155, 1);
    this.derivedText = uiText(scene, GAME_WIDTH / 2, 586, '', {
      fontSize: '13px', color: '#fde68a', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5);

    const itemsBg = scene.add
      .rectangle(GAME_WIDTH / 2, 704, 464, 152, 0x162033, 1)
      .setStrokeStyle(1.5, 0x334155, 1);
    this.itemsText = uiText(scene, 48, 642, '', {
      fontSize: '12.5px', color: '#e2e8f0', lineSpacing: 5, wordWrap: { width: 444 },
    }).setOrigin(0, 0);

    const closeBg = scene.add
      .rectangle(STATS_DRAWER_CLOSE_POS.x, STATS_DRAWER_CLOSE_POS.y, 464, 52, 0x1e3a8a, 1)
      .setStrokeStyle(2, 0x60a5fa, 1)
      .setInteractive({ useHandCursor: true });
    const closeText = uiText(scene, STATS_DRAWER_CLOSE_POS.x, STATS_DRAWER_CLOSE_POS.y, '收起属性抽屉', {
      fontSize: '17px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5);
    closeBg.on('pointerdown', () => this.hide());

    this.container.add([derivedBg, this.derivedText, itemsBg, this.itemsText, closeBg, closeText]);
  }

  show(
    stats: PlayerStats,
    hp: number,
    ownedItems: Readonly<Record<string, number>>,
    breakthroughs: readonly BreakthroughId[] = [],
  ): void {
    for (let i = 0; i < ALL_STAT_KEYS.length; i++) {
      const key = ALL_STAT_KEYS[i];
      const cell = this.cells[i];
      if (key === 'maxHp') {
        cell.val.setText(`${Math.ceil(hp)} / ${stats.maxHp}`);
      } else if (key === 'armor') {
        const dmgMul = calcArmorDamageMultiplier(stats.armor);
        const pct = Math.round(Math.abs(1 - dmgMul) * 100);
        const tag = stats.armor >= 0 ? `减伤${pct}%` : `易伤+${pct}%`;
        cell.val.setText(`${formatStatValue(key, stats)} (${tag})`).setColor(stats.armor >= 0 ? '#4ade80' : '#f87171');
      } else {
        cell.val.setText(formatStatValue(key, stats)).setColor('#7dd3fc');
      }
    }

    this.derivedText.setText(
      `灵珠掉落 ${Math.round(stats.orbDropMul * 100)}%   ｜   拾珠磁吸 ${stats.pickupRadius}px   ｜   敌怪移速 ${Math.round(stats.enemySpeedMul * 100)}%`,
    );

    const btPart = breakthroughs.length > 0
      ? `破境真意：${breakthroughs.map((id) => BREAKTHROUGH_BY_ID[id]?.name ?? id).join(' · ')}\n`
      : '';
    const total = countOwnedItems(ownedItems);
    if (total === 0) {
      this.itemsText.setText(`${btPart}已购丹药与心法：暂无（购买坊市道具后将在此汇总）`);
    } else {
      const parts: string[] = [];
      for (const [id, count] of Object.entries(ownedItems)) {
        if (count <= 0) continue;
        const def = ITEM_BY_ID[id];
        if (def) parts.push(count > 1 ? `${def.name}×${count}` : def.name);
      }
      this.itemsText.setText(`${btPart}已购丹药与心法（共 ${total} 件）：\n${parts.join(' · ')}`);
    }

    this.container.setVisible(true);
  }

  hide(): void {
    this.container.setVisible(false);
  }
}
