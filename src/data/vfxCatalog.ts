// 主角精灵表与 pixelfx 像素技能特效目录（纯数据与纯函数，不依赖 Phaser）

/** 主角四向朝向 */
export type FacingDir = 'S' | 'E' | 'N' | 'W';

/** 主角 4 向 × 8 帧行走精灵表规格（studio_64） */
export const HERO_SPRITE_SPEC = {
  key: 'hero_walk',
  url: 'assets/sprites/hero_walk.png',
  frameWidth: 64,
  frameHeight: 64,
  framesPerRow: 8,
  fps: 10,
  rowOrder: ['S', 'E', 'N', 'W'] as readonly FacingDir[],
} as const;

/** 根据移动向量解析四向朝向，静止时保持当前朝向 */
export function resolveFacingDir(dx: number, dy: number, current: FacingDir): FacingDir {
  if (Math.hypot(dx, dy) < 0.08) return current;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'E' : 'W';
  return dy >= 0 ? 'S' : 'N';
}

/** 已接入的像素技能特效 ID */
export type VfxId =
  | 'lightning_strike'
  | 'star_fall'
  | 'thunderclap'
  | 'double_slash'
  | 'rune_circle'
  | 'divine_shield'
  | 'heal'
  | 'root_snare'
  | 'mana_burst'
  | 'collect_burst';

/** 单套像素技能特效精灵表规格 */
export interface VfxSpriteSpec {
  readonly id: VfxId;
  readonly key: string;
  readonly url: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frameCount: number;
  readonly fps: number;
  readonly originX: number;
  readonly originY: number;
  readonly baseScale: number;
  readonly additive: boolean;
  readonly groundLayer: boolean;
}

/** 10 套 pixelfx 导出的技能特效精灵表配置（数值与 JSON pivot 严格对齐） */
export const VFX_CATALOG: readonly VfxSpriteSpec[] = [
  {
    id: 'lightning_strike',
    key: 'vfx_lightning_strike',
    url: 'assets/vfx/lightning-strike.png',
    frameWidth: 240,
    frameHeight: 264,
    frameCount: 37,
    fps: 24,
    originX: 0.5,
    originY: 0.864,
    baseScale: 1.0,
    additive: true,
    groundLayer: false,
  },
  {
    id: 'star_fall',
    key: 'vfx_star_fall',
    url: 'assets/vfx/star-fall.png',
    frameWidth: 232,
    frameHeight: 172,
    frameCount: 31,
    fps: 22,
    originX: 0.534,
    originY: 0.872,
    baseScale: 0.85,
    additive: true,
    groundLayer: false,
  },
  {
    id: 'thunderclap',
    key: 'vfx_thunderclap',
    url: 'assets/vfx/thunderclap.png',
    frameWidth: 288,
    frameHeight: 156,
    frameCount: 24,
    fps: 22,
    originX: 0.5,
    originY: 0.795,
    baseScale: 1.05,
    additive: true,
    groundLayer: false,
  },
  {
    id: 'double_slash',
    key: 'vfx_double_slash',
    url: 'assets/vfx/double-slash.png',
    frameWidth: 164,
    frameHeight: 108,
    frameCount: 11,
    fps: 22,
    originX: 0.268,
    originY: 0.852,
    baseScale: 1.15,
    additive: true,
    groundLayer: false,
  },
  {
    id: 'rune_circle',
    key: 'vfx_rune_circle',
    url: 'assets/vfx/rune-circle.png',
    frameWidth: 136,
    frameHeight: 100,
    frameCount: 48,
    fps: 18,
    originX: 0.5,
    originY: 0.8,
    baseScale: 1.5,
    additive: true,
    groundLayer: true,
  },
  {
    id: 'divine_shield',
    key: 'vfx_divine_shield',
    url: 'assets/vfx/divine-shield.png',
    frameWidth: 88,
    frameHeight: 84,
    frameCount: 29,
    fps: 20,
    originX: 0.5,
    originY: 0.81,
    baseScale: 1.15,
    additive: true,
    groundLayer: false,
  },
  {
    id: 'heal',
    key: 'vfx_heal',
    url: 'assets/vfx/heal.png',
    frameWidth: 80,
    frameHeight: 104,
    frameCount: 24,
    fps: 20,
    originX: 0.5,
    originY: 0.885,
    baseScale: 1.1,
    additive: true,
    groundLayer: false,
  },
  {
    id: 'root_snare',
    key: 'vfx_root_snare',
    url: 'assets/vfx/root-snare.png',
    frameWidth: 128,
    frameHeight: 96,
    frameCount: 33,
    fps: 20,
    originX: 0.5,
    originY: 0.813,
    baseScale: 0.95,
    additive: false,
    groundLayer: false,
  },
  {
    id: 'mana_burst',
    key: 'vfx_mana_burst',
    url: 'assets/vfx/mana-burst.png',
    frameWidth: 208,
    frameHeight: 150,
    frameCount: 23,
    fps: 22,
    originX: 0.5,
    originY: 0.827,
    baseScale: 1.1,
    additive: true,
    groundLayer: false,
  },
  {
    id: 'collect_burst',
    key: 'vfx_collect_burst',
    url: 'assets/vfx/collect-burst.png',
    frameWidth: 112,
    frameHeight: 108,
    frameCount: 17,
    fps: 22,
    originX: 0.5,
    originY: 0.87,
    baseScale: 0.85,
    additive: true,
    groundLayer: false,
  },
] as const;

export const VFX_BY_ID: Record<VfxId, VfxSpriteSpec> = Object.fromEntries(
  VFX_CATALOG.map((spec) => [spec.id, spec]),
) as Record<VfxId, VfxSpriteSpec>;
