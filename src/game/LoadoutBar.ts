import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';
import { mainArtifacts, socketCapacity, socketedIn, type Loadout, type OwnedItem } from '../systems/loadout';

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

// 顶部配装栏：第一行为主位法宝（右侧小格为其辅孔器灵），第二行为功法

const SOCKET_SIZE = 40;
const GROUP_GAP = 20;
const SPIRIT_STROKE = 0xf4d06f;

interface Cell {
  item?: OwnedItem;
  size: number;
  stroke: number;
  /** 与前一格的间距 */
  gap: number;
}

export class LoadoutBar {
  private objs: Array<Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  update(
    loadout: Loadout,
    artifactNames: Record<string, string>,
    techniqueNames: Record<string, string>,
  ): void {
    this.destroy();
    const mains = mainArtifacts(loadout);
    const row1: Cell[] = [];
    for (let i = 0; i < loadout.artifactSlots; i++) {
      const main = mains[i];
      row1.push({ item: main, size: SLOT_SIZE, stroke: ARTIFACT_STROKE, gap: i === 0 ? 0 : GROUP_GAP });
      const sockets = main ? socketedIn(loadout, main.id) : [];
      const capacity = main ? socketCapacity(loadout, main) : loadout.socketsPerMain ?? 0;
      for (let k = 0; k < capacity; k++) row1.push({ item: sockets[k], size: SOCKET_SIZE, stroke: SPIRIT_STROKE, gap: 4 });
    }
    this.renderCells(ROW1_Y, row1, artifactNames);
    const row2 = Array.from({ length: loadout.techniqueSlots }, (_, i): Cell => (
      { item: loadout.techniques[i], size: SLOT_SIZE, stroke: TECHNIQUE_STROKE, gap: i === 0 ? 0 : SLOT_GAP }));
    this.renderCells(ROW2_Y, row2, techniqueNames);
  }

  destroy(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  /** 一行格子水平居中，按格子顶边对齐 */
  private renderCells(rowY: number, cells: readonly Cell[], names: Record<string, string>): void {
    if (cells.length === 0) return;
    const totalWidth = cells.reduce((sum, c) => sum + c.size + c.gap, 0);
    let x = (GAME_WIDTH - totalWidth) / 2;
    for (const cell of cells) {
      x += cell.gap;
      const cx = x + cell.size / 2;
      const cy = rowY + cell.size / 2;
      const rect = this.scene.add.rectangle(cx, cy, cell.size, cell.size, BG_COLOR)
        .setStrokeStyle(STROKE_WIDTH, cell.item ? cell.stroke : EMPTY_STROKE).setScrollFactor(0).setDepth(DEPTH);
      this.objs.push(rect);
      if (cell.item) {
        const small = cell.size < SLOT_SIZE;
        const rawName = names[cell.item.id] ?? cell.item.id;
        const shortName = rawName.replace(/[《》]/g, '').slice(0, small ? 1 : 2);
        const fontSize = small ? '14px' : '16px';
        const offset = small ? 9 : 12;
        const nameText = this.scene.add.text(cx, cy - offset, shortName, { fontSize, color: '#ffffff', fontFamily: FONT })
          .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH);
        const levelText = this.scene.add.text(cx, cy + offset, `Lv${cell.item.level}`, { fontSize, color: '#ffffff', fontFamily: FONT })
          .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH);
        this.objs.push(nameText, levelText);
      }
      x += cell.size;
    }
  }
}
