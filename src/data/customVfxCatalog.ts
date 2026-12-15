// 自研仙侠俯视角像素技能与五行反应特效目录（基于 patch-gg/pixelfx 双缓冲渲染导出，含精确 1:1 尺寸与中心点）

export type CustomVfxId =
  | 'proj_flying_sword'
  | 'proj_needle'
  | 'proj_orb'
  | 'proj_boomerang'
  | 'proj_shield_plate'
  | 'proj_qi_blade'
  | 'proj_meteor'
  | 'deploy_mirror'
  | 'deploy_vortex'
  | 'deploy_turret'
  | 'pickup_dew'
  | 'fx_whisk_sweep'
  | 'fx_bagua_pulse'
  | 'fx_star_impact'
  | 'fx_sword_scar'
  | 'fx_zone_steam'
  | 'fx_zone_mire'
  | 'fx_zone_crater'
  | 'fx_react_water_fire'
  | 'fx_react_fire_metal'
  | 'fx_react_metal_wood'
  | 'fx_react_wood_earth'
  | 'fx_react_earth_water'
  | 'fx_lightning_rod';

export interface CustomVfxEntry {
  readonly id: CustomVfxId;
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
  readonly loop: boolean;
  readonly contentDiameterPx: number;
}

const make = (
  id: CustomVfxId,
  file: string,
  w: number,
  h: number,
  frames: number,
  fps: number,
  diameter: number,
  opts?: Partial<Pick<CustomVfxEntry, 'originX' | 'originY' | 'additive' | 'groundLayer' | 'loop'>>,
): CustomVfxEntry => ({
  id,
  key: `vfx_${id}`,
  url: `assets/vfx/${file}`,
  frameWidth: w,
  frameHeight: h,
  frameCount: frames,
  fps,
  originX: opts?.originX ?? 0.5,
  originY: opts?.originY ?? 0.5,
  baseScale: 1,
  additive: opts?.additive ?? true,
  groundLayer: opts?.groundLayer ?? false,
  loop: opts?.loop ?? false,
  contentDiameterPx: diameter,
});

export const CUSTOM_VFX_CATALOG: readonly CustomVfxEntry[] = [
  make('proj_flying_sword', 'proj-flying-sword.png', 64, 32, 14, 24, 32, { originX: 0.6563, loop: true }),
  make('proj_needle', 'proj-needle.png', 112, 32, 18, 30, 26, { originX: 0.8214, loop: true }),
  make('proj_orb', 'proj-orb.png', 40, 40, 19, 24, 24, { loop: true }),
  make('proj_boomerang', 'proj-boomerang.png', 120, 52, 15, 30, 28, { originX: 0.7667, loop: true }),
  make('proj_shield_plate', 'proj-shield-plate.png', 36, 36, 16, 20, 26, { loop: true }),
  make('proj_qi_blade', 'proj-qi-blade.png', 48, 48, 12, 24, 30, { originX: 0.5833, loop: true }),
  make('proj_meteor', 'proj-meteor.png', 136, 56, 36, 30, 28, { originX: 0.8235, loop: true }),
  make('deploy_mirror', 'deploy-mirror.png', 40, 104, 16, 20, 92, { loop: true }),
  make('deploy_vortex', 'deploy-vortex.png', 136, 136, 24, 20, 112, { loop: true, groundLayer: true }),
  make('deploy_turret', 'deploy-turret.png', 56, 56, 24, 20, 40, { loop: true }),
  make('pickup_dew', 'pickup-dew.png', 36, 36, 16, 18, 16, { loop: true }),
  make('fx_whisk_sweep', 'fx-whisk-sweep.png', 144, 184, 12, 24, 196, { originX: 0.1667 }),
  make('fx_bagua_pulse', 'fx-bagua-pulse.png', 128, 128, 18, 24, 115, { groundLayer: true }),
  make('fx_star_impact', 'fx-star-impact.png', 148, 148, 17, 24, 116, { groundLayer: true }),
  make('fx_sword_scar', 'fx-sword-scar.png', 64, 64, 16, 18, 54, { loop: true, groundLayer: true }),
  make('fx_zone_steam', 'fx-zone-steam.png', 136, 136, 22, 18, 116, { loop: true, groundLayer: true }),
  make('fx_zone_mire', 'fx-zone-mire.png', 136, 136, 22, 18, 116, { loop: true, groundLayer: true, additive: false }),
  make('fx_zone_crater', 'fx-zone-crater.png', 136, 136, 22, 18, 116, { loop: true, groundLayer: true }),
  make('fx_react_water_fire', 'fx-react-water-fire.png', 148, 148, 17, 24, 116),
  make('fx_react_fire_metal', 'fx-react-fire-metal.png', 148, 148, 17, 24, 116),
  make('fx_react_metal_wood', 'fx-react-metal-wood.png', 148, 148, 17, 24, 116),
  make('fx_react_wood_earth', 'fx-react-wood-earth.png', 148, 148, 17, 24, 116),
  make('fx_react_earth_water', 'fx-react-earth-water.png', 148, 148, 17, 24, 116),
  make('fx_lightning_rod', 'fx-lightning-rod.png', 48, 64, 19, 24, 34, { loop: true }),
] as const;
