// 顶部极简战斗 HUD（y: 0..140）：波次倒计时、气血、灵珠、灵压与 5 槽周天状态条

import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';
import { DEPTH } from '../config/depth';
import { ARTIFACT_BY_ID, TIER_NAMES } from '../data/artifacts';
import { CYCLE_PARAMS, ELEMENT_META } from '../data/elements';
import type { SlotArtifact } from '../data/types';

export interface HudSnapshot {
  readonly wave: number;
  readonly totalWaves: number;
  readonly realmName: string;
  readonly remainingSec: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly orbs: number;
  readonly pressure: number;
  readonly grandCycle: boolean;
  readonly cursor: number;
  readonly slots: readonly (SlotArtifact | null)[];
}

interface MiniSlotView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly label: Phaser.GameObjects.Text;
}

export class Hud {
  private readonly waveText: Phaser.GameObjects.Text;
  private readonly timerText: Phaser.GameObjects.Text;
  private readonly orbsText: Phaser.GameObjects.Text;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly pressureText: Phaser.GameObjects.Text;
  private readonly slotViews: MiniSlotView[] = [];

  constructor(scene: Phaser.Scene) {
    scene.add.rectangle(GAME_WIDTH / 2, 70, GAME_WIDTH, 140, 0x0b0d14, 0.96).setScrollFactor(0).setDepth(DEPTH.hud);

    this.waveText = scene.add
      .text(30, 22, '', { fontSize: '21px', color: '#f1f5f9', fontStyle: 'bold' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.timerText = scene.add
      .text(GAME_WIDTH / 2, 22, '', { fontSize: '23px', color: '#38bdf8', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.orbsText = scene.add
      .text(GAME_WIDTH - 30, 22, '', { fontSize: '21px', color: '#fbbf24', fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    scene.add
      .rectangle(30, 58, 280, 18, 0x1e293b, 1)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1.5, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.hpFill = scene.add
      .rectangle(31, 58, 278, 16, 0x22c55e, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.hpText = scene.add
      .text(170, 58, '', { fontSize: '14px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.pressureText = scene.add
      .text(GAME_WIDTH - 30, 58, '', { fontSize: '18px', color: '#e2e8f0', fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const startX = 96;
    const stepX = 132;
    for (let i = 0; i < 5; i++) {
      const x = startX + i * stepX;
      const bg = scene.add
        .rectangle(x, 105, 122, 38, 0x161f30, 1)
        .setStrokeStyle(2, 0x334155, 1)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
      const label = scene.add
        .text(x, 105, `${i + 1}.空`, { fontSize: '14px', color: '#94a3b8' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
      this.slotViews.push({ bg, label });
    }
  }

  update(snap: HudSnapshot): void {
    this.waveText.setText(`第 ${snap.wave}/${snap.totalWaves} 波 · ${snap.realmName}`);
    this.timerText.setText(`${snap.remainingSec}s`);
    this.orbsText.setText(`灵珠 ${snap.orbs}`);

    const ratio = snap.maxHp > 0 ? Math.max(0, Math.min(1, snap.hp / snap.maxHp)) : 0;
    this.hpFill.width = Math.max(0, 278 * ratio);
    this.hpFill.fillColor = ratio > 0.35 ? 0x22c55e : 0xef4444;
    this.hpText.setText(`气血 ${Math.max(0, Math.ceil(snap.hp))}/${Math.ceil(snap.maxHp)}`);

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
      const meta = ELEMENT_META[def.element];
      view.bg
        .setFillStyle(0x1b2436, 1)
        .setStrokeStyle(active ? 3 : 1.8, active ? 0xffffff : meta.hex, 1);
      const shortName = def.name.slice(0, 2);
      view.label.setText(`${meta.label}·${shortName}[${TIER_NAMES[item.tier]}]`).setColor(meta.css);
    }
  }
}
