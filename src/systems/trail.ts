// 移动毒径：每移动 spacing 像素在身后生成一段（静止时不生成），见 docs/techniques-v4.md 3.1 节

export interface TrailState {
  /** 上次生成一段以来累计的移动距离 */
  travelled: number;
}

/** 推进移动距离，返回本次应生成的段数 */
export function advanceTrail(s: TrailState, moved: number, spacing: number): number {
  if (!(moved > 0) || !(spacing > 0)) return 0;
  s.travelled += moved;
  const count = Math.floor(s.travelled / spacing);
  s.travelled -= count * spacing;
  return count;
}
