import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';
import type { Loadout, OwnedItem } from '../systems/loadout';

const SLOT_SIZE = 56;
const SLOT_GAP = 8;
const ROW1_Y = 130;
const ROW2_Y = ROW1_Y + SLOT_SIZE + SLOT_GAP; // 194
const BG_COLOR = 0x1d2436;
const EMPTY_STROKE = 0x4a5568;
const ARTIFACT_STROKE = 0x7ee0a0;
const TECHNIQUE_STROKE = 0x5ad1ff;
const STROKE_WIDTH = 2;
const DEPTH = 900;
const FONT = 'sans-serif';

// 顶部配装栏：显示已装备的法宝与功法
export class LoadoutBar {
  private objs: Array<Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  update(
    loadout: Loadout,
    artifactNames: Record<string, string>,
    techniqueNames: Record<string, string>,
  ): void {
    this.destroy();
    this.renderRow(ROW1_Y, loadout.artifactSlots, loadout.artifacts, artifactNames, ARTIFACT_STROKE);
    this.renderRow(ROW2_Y, loadout.techniqueSlots, loadout.techniques, techniqueNames, TECHNIQUE_STROKE);
  }

  destroy(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  private renderRow(
    rowY: number,
    slotCount: number,
    items: readonly OwnedItem[],
    names: Record<string, string>,
    equippedStroke: number,
  ): void {
    if (slotCount <= 0) return;
    const totalWidth = slotCount * SLOT_SIZE + (slotCount - 1) * SLOT_GAP;
    const startX = (GAME_WIDTH - totalWidth) / 2;

    for (let i = 0; i < slotCount; i++) {
      const x = startX + i * (SLOT_SIZE + SLOT_GAP);
      const cx = x + SLOT_SIZE / 2;
      const cy = rowY + SLOT_SIZE / 2;
      const item = items[i];

      const rect = this.scene.add.rectangle(cx, cy, SLOT_SIZE, SLOT_SIZE, BG_COLOR);
      rect.setStrokeStyle(STROKE_WIDTH, item ? equippedStroke : EMPTY_STROKE);
      rect.setScrollFactor(0).setDepth(DEPTH);
      this.objs.push(rect);

      if (item) {
        const rawName = names[item.id] ?? item.id;
        const shortName = rawName.replace(/[《》]/g, '').slice(0, 2);
        const nameText = this.scene.add
          .text(cx, cy - 12, shortName, { fontSize: '16px', color: '#ffffff', fontFamily: FONT })
          .setOrigin(0.5)
          .setScrollFactor(0)
          .setDepth(DEPTH);
        const levelText = this.scene.add
          .text(cx, cy + 12, `Lv${item.level}`, { fontSize: '16px', color: '#ffffff', fontFamily: FONT })
          .setOrigin(0.5)
          .setScrollFactor(0)
          .setDepth(DEPTH);
        this.objs.push(nameText, levelText);
      }
    }
  }
}
