// 横屏顶部极简战斗 HUD（y: 0..78）：波次、气血/护盾、5 槽功法状态条、灵珠、心法数、灵压与静音开关

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_WIDTH } from '../config/display';
import { ARTIFACT_BY_ID, TIER_NAMES } from '../data/artifacts';
import { CYCLE_PARAMS, ELEMENT_META } from '../data/elements';
import type { SlotArtifact } from '../data/types';

export interface HudSnapshot {
  readonly wave: number;
  readonly totalWaves: number;
  readonly realmName: string;
  readonly remainingEnemies: number;
  readonly totalEnemies: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly orbs: number;
  readonly xinfaCount: number;
  readonly pressure: number;
  readonly grandCycle: boolean;
  readonly cursor: number;
  readonly slots: readonly (SlotArtifact | null)[];
}

interface MiniSlotView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly label: Phaser.GameObjects.Text;
}

const SLOT_X = [400, 514, 628, 742, 856] as const;

export class Hud {
  private readonly waveText: Phaser.GameObjects.Text;
  private readonly timerText: Phaser.GameObjects.Text;
  private readonly orbsText: Phaser.GameObjects.Text;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly shieldFill: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly pressureText: Phaser.GameObjects.Text;
  private readonly muteBg: Phaser.GameObjects.Rectangle;
  private readonly muteText: Phaser.GameObjects.Text;
  private readonly slotViews: MiniSlotView[] = [];

  constructor(scene: Phaser.Scene, onToggleMute: () => void) {
    scene.add.rectangle(GAME_WIDTH / 2, 39, GAME_WIDTH, 78, 0x0b0d14, 0.96).setScrollFactor(0).setDepth(DEPTH.hud);

    this.waveText = scene.add
      .text(24, 22, '', { fontSize: '19px', color: '#f1f5f9', fontStyle: 'bold' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    scene.add
      .rectangle(24, 54, 220, 16, 0x1e293b, 1)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1.5, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.hpFill = scene.add
      .rectangle(25, 54, 218, 14, 0x22c55e, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.shieldFill = scene.add
      .rectangle(25, 54, 0, 5, 0x38bdf8, 0.95)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
    this.hpText = scene.add
      .text(134, 54, '', { fontSize: '13px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 2);

    for (let i = 0; i < 5; i++) {
      const x = SLOT_X[i];
      const bg = scene.add
        .rectangle(x, 39, 106, 46, 0x161f30, 1)
        .setStrokeStyle(2, 0x334155, 1)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
      const label = scene.add
        .text(x, 39, `${i + 1}.空`, { fontSize: '13px', color: '#94a3b8', align: 'center' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
      this.slotViews.push({ bg, label });
    }

    this.timerText = scene.add
      .text(965, 22, '', { fontSize: '21px', color: '#38bdf8', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.orbsText = scene.add
      .text(1164, 22, '', { fontSize: '18px', color: '#fbbf24', fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.pressureText = scene.add
      .text(1164, 54, '', { fontSize: '15px', color: '#e2e8f0', fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.muteBg = scene.add
      .rectangle(1224, 39, 72, 38, 0x1e293b, 1)
      .setStrokeStyle(1.5, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    this.muteText = scene.add
      .text(1224, 39, '声开', { fontSize: '14px', color: '#cbd5e1', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.muteBg.on('pointerover', () => this.muteBg.setFillStyle(0x334155, 1));
    this.muteBg.on('pointerout', () => this.muteBg.setFillStyle(0x1e293b, 1));
    this.muteBg.on('pointerdown', onToggleMute);
  }

  setMuted(muted: boolean): void {
    this.muteText.setText(muted ? '静音' : '声开').setColor(muted ? '#f87171' : '#cbd5e1');
  }

  update(snap: HudSnapshot): void {
    this.waveText.setText(`第 ${snap.wave}/${snap.totalWaves} 波 · ${snap.realmName}`);
    this.timerText.setText(`余敌 ${snap.remainingEnemies}/${snap.totalEnemies}`);
    this.orbsText.setText(`灵珠 ${snap.orbs} · 心法 ${snap.xinfaCount}`);

    const ratio = snap.maxHp > 0 ? Math.max(0, Math.min(1, snap.hp / snap.maxHp)) : 0;
    this.hpFill.width = Math.max(0, 218 * ratio);
    this.hpFill.fillColor = ratio > 0.35 ? 0x22c55e : 0xef4444;
    const shieldRatio = snap.maxHp > 0 ? Math.max(0, Math.min(1, snap.shield / snap.maxHp)) : 0;
    this.shieldFill.width = snap.shield > 0 ? Math.max(6, 218 * shieldRatio) : 0;
    const shieldLabel = snap.shield > 0 ? ` (+${Math.ceil(snap.shield)}盾)` : '';
    this.hpText.setText(`气血 ${Math.max(0, Math.ceil(snap.hp))}/${Math.ceil(snap.maxHp)}${shieldLabel}`);

    const badge = snap.grandCycle ? ' · 大周天!' : '';
    this.pressureText.setText(`灵压 ${snap.pressure}/${CYCLE_PARAMS.maxPressure}${badge}`);
    this.pressureText.setColor(snap.grandCycle ? '#f5d061' : snap.pressure > 0 ? '#38bdf8' : '#94a3b8');

    for (let i = 0; i < 5; i++) {
      const view = this.slotViews[i];
      const item = snap.slots[i];
      const active = snap.cursor === i;
      if (!item) {
        view.bg.setFillStyle(0x121826, 1).setStrokeStyle(active ? 2.5 : 1.5, active ? 0xf8fafc : 0x334155, 1);
        view.label.setText(`${i + 1}.空`).setColor('#64748b');
        continue;
      }
      const def = ARTIFACT_BY_ID[item.defId];
      const isTaiji = item.defId === 'taiji_turn';
      const meta = ELEMENT_META[item.element];
      view.bg.setFillStyle(0x1b2436, 1).setStrokeStyle(active ? 3 : 1.8, active ? 0xffffff : isTaiji ? 0xf5d061 : meta.hex, 1);
      const shortName = def.name.slice(0, 2);
      const prefix = isTaiji ? '太' : meta.label;
      view.label.setText(`${prefix}·${shortName}[${TIER_NAMES[item.tier]}]`).setColor(isTaiji ? '#f8fafc' : meta.css);
    }
  }
}
