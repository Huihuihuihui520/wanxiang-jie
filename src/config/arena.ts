// 1100×1350 封闭矩形竞技场几何定义（像素实体疆界墙 + 内场可活动区域）

export const WORLD_WIDTH = 1100;
export const WORLD_HEIGHT = 1350;
export const ARENA_WALL_THICKNESS = 28;

export const ARENA = {
  left: ARENA_WALL_THICKNESS,
  top: ARENA_WALL_THICKNESS,
  right: WORLD_WIDTH - ARENA_WALL_THICKNESS,
  bottom: WORLD_HEIGHT - ARENA_WALL_THICKNESS,
  width: WORLD_WIDTH - ARENA_WALL_THICKNESS * 2,
  height: WORLD_HEIGHT - ARENA_WALL_THICKNESS * 2,
  centerX: WORLD_WIDTH / 2,
  centerY: WORLD_HEIGHT / 2,
} as const;
