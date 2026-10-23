// 空间网格：碰撞检测只查询附近格子，避免逐对检测（见 docs/design.md 12.1 节）

export interface Positioned {
  x: number;
  y: number;
}

const OFFSET = 32768;

function cellKey(cx: number, cy: number): number {
  return (cx + OFFSET) * 65536 + (cy + OFFSET);
}

export class SpatialGrid<T extends Positioned> {
  private readonly cells = new Map<number, T[]>();
  private readonly usedKeys: number[] = [];

  constructor(private readonly cellSize: number) {}

  /** 清空网格，保留数组以减少垃圾回收 */
  clear(): void {
    for (const key of this.usedKeys) {
      const cell = this.cells.get(key);
      if (cell) cell.length = 0;
    }
    this.usedKeys.length = 0;
  }

  insert(item: T): void {
    const key = cellKey(Math.floor(item.x / this.cellSize), Math.floor(item.y / this.cellSize));
    let cell = this.cells.get(key);
    if (!cell) {
      cell = [];
      this.cells.set(key, cell);
    }
    if (cell.length === 0) this.usedKeys.push(key);
    cell.push(item);
  }

  /** 返回与圆 (x, y, radius) 的包围盒重叠的格子里的所有对象（未做精确距离判断） */
  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minY = Math.floor((y - radius) / this.cellSize);
    const maxY = Math.floor((y + radius) / this.cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const cell = this.cells.get(cellKey(cx, cy));
        if (!cell) continue;
        for (const item of cell) out.push(item);
      }
    }
    return out;
  }
}
