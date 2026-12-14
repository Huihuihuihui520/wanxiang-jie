// 自研仙侠俯视角像素技能与五行反应特效目录（含 1:1 碰撞半径校准直径）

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
  make('proj_flying_sword', 'proj-flying-sword.png', 48, 24, 4, 14, 24, { loop: true }),
  make('proj_needle', 'proj-needle.png', 32, 16, 4, 16, 16, { loop: true }),
  make('proj_orb', 'proj-orb.png', 32, 32, 6, 14, 24, { loop: true }),
  make('proj_boomerang', 'proj-boomerang.png', 36, 36, 6, 18, 28, { loop: true }),
  make('proj_shield_plate', 'proj-shield-plate.png', 32, 32, 4, 12, 26, { loop: true }),
  make('proj_qi_blade', 'proj-qi-blade.png', 40, 40, 4, 14, 26, { loop: true }),
  make('proj_meteor', 'proj-meteor.png', 48, 48, 6, 14, 38, { loop: true }),
  make('deploy_mirror', 'deploy-mirror.png', 32, 96, 6, 12, 90, { loop: true }),
  make('deploy_vortex', 'deploy-vortex.png', 128, 128, 8, 14, 112, { loop: true, groundLayer: true }),
  make('deploy_turret', 'deploy-turret.png', 48, 48, 8, 12, 40, { loop: true }),
  make('pickup_dew', 'pickup-dew.png', 24, 24, 4, 10, 14, { loop: true }),
  make('fx_whisk_sweep', 'fx-whisk-sweep.png', 128, 128, 8, 24, 196, { originX: 0.18 }),
  make('fx_bagua_pulse', 'fx-bagua-pulse.png', 128, 128, 10, 20, 116, { groundLayer: true }),
  make('fx_star_impact', 'fx-star-impact.png', 128, 128, 10, 24, 118, { groundLayer: true }),
  make('fx_sword_scar', 'fx-sword-scar.png', 64, 64, 6, 12, 54, { loop: true, groundLayer: true }),
  make('fx_zone_steam', 'fx-zone-steam.png', 128, 128, 8, 10, 116, { loop: true, groundLayer: true }),
  make('fx_zone_mire', 'fx-zone-mire.png', 128, 128, 8, 10, 116, { loop: true, groundLayer: true, additive: false }),
  make('fx_zone_crater', 'fx-zone-crater.png', 128, 128, 8, 10, 116, { loop: true, groundLayer: true }),
  make('fx_react_water_fire', 'fx-react-water-fire.png', 128, 128, 10, 22, 118),
  make('fx_react_fire_metal', 'fx-react-fire-metal.png', 128, 128, 10, 22, 118),
  make('fx_react_metal_wood', 'fx-react-metal-wood.png', 128, 128, 10, 22, 118),
  make('fx_react_wood_earth', 'fx-react-wood-earth.png', 128, 128, 10, 22, 118),
  make('fx_react_earth_water', 'fx-react-earth-water.png', 128, 128, 10, 22, 118),
  make('fx_lightning_rod', 'fx-lightning-rod.png', 48, 64, 6, 14, 32, { loop: true }),
] as const;
