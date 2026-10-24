import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';
import { socketCount, techniqueSlots, type Build, type BuildCatalog, type TreasureSlot } from '../systems/build';

const SLOT_SIZE = 56;
const SOCKET_SIZE = 40;
const SLOT_GAP = 8;
const GROUP_GAP = 20;
const ROW1_Y = 130;
const ROW2_Y = ROW1_Y + SLOT_SIZE + SLOT_GAP;
const BG_COLOR = 0x1d2436;
const EMPTY_STROKE = 0x4a5568;
const TREASURE_STROKE = 0x7ee0a0;
const SPIRIT_STROKE = 0xf4d06f;
const TECHNIQUE_STROKE = 0x5ad1ff;
const DEPTH = 900;
const FONT = 'sans-serif';

interface Cell {
  /** 格内文字（取名称前几个字）；undefined 为空格 */
  name?: string;
  sub?: string;
  size: number;
  stroke: number;
  /** 与前一格的间距 */
  gap: number;
}

// 顶部构筑栏：第一行为法宝（右侧小格为器灵孔），第二行为功法槽（第一格是核心功法）
export class BuildBar {
  private objs: Array<Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  update(build: Build, catalog: BuildCatalog): void {
    this.destroy();
    const row1: Cell[] = [];
    const addTreasure = (slot: TreasureSlot | undefined, first: boolean) => {
      if (!slot) return;
      const def = catalog.treasures[slot.id];
      row1.push({ name: def?.name ?? slot.id, size: SLOT_SIZE, stroke: TREASURE_STROKE, gap: first ? 0 : GROUP_GAP });
      for (let i = 0; i < socketCount(slot, catalog); i++) {
        const spirit = slot.spirits[i];
        row1.push({ name: spirit ? catalog.spirits[spirit]?.name ?? spirit : undefined, size: SOCKET_SIZE, stroke: SPIRIT_STROKE, gap: 4 });
      }
    };
    addTreasure(build.treasures.main, true);
    addTreasure(build.treasures.sub, false);
    this.render(ROW1_Y, row1);
    const row2 = Array.from({ length: techniqueSlots(build) }, (_, i): Cell => {
      const owned = build.techniques[i];
      return {
        name: owned ? catalog.techniques[owned.id]?.name ?? owned.id : undefined, sub: owned ? `${owned.level}层` : undefined,
        size: SLOT_SIZE, stroke: TECHNIQUE_STROKE, gap: i === 0 ? 0 : SLOT_GAP,
      };
    });
    this.render(ROW2_Y, row2);
  }

  destroy(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  /** 一行格子水平居中，按格子顶边对齐 */
  private render(rowY: number, cells: readonly Cell[]): void {
    if (cells.length === 0) return;
    const totalWidth = cells.reduce((sum, c) => sum + c.size + c.gap, 0);
    let x = (GAME_WIDTH - totalWidth) / 2;
    for (const cell of cells) {
      x += cell.gap;
      const cx = x + cell.size / 2;
      const cy = rowY + cell.size / 2;
      const rect = this.scene.add.rectangle(cx, cy, cell.size, cell.size, BG_COLOR)
        .setStrokeStyle(2, cell.name ? cell.stroke : EMPTY_STROKE).setScrollFactor(0).setDepth(DEPTH);
      this.objs.push(rect);
      if (cell.name) {
        const small = cell.size < SLOT_SIZE;
        const short = cell.name.replace(/[《》]/g, '').slice(0, small ? 1 : 2);
        const fontSize = small ? '14px' : '16px';
        const offset = cell.sub ? (small ? 9 : 12) : 0;
        this.objs.push(this.scene.add.text(cx, cy - offset, short, { fontSize, color: '#ffffff', fontFamily: FONT })
          .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH));
        if (cell.sub) {
          this.objs.push(this.scene.add.text(cx, cy + offset, cell.sub, { fontSize, color: '#ffffff', fontFamily: FONT })
            .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH));
        }
      }
      x += cell.size;
    }
  }
}
