import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/config/limits';
import { CUSTOM_VFX_CATALOG } from '../../src/data/customVfxCatalog';
import {
  HERO_SPRITE_SPEC,
  VFX_BY_ID,
  VFX_CATALOG,
  computeAreaVfxScale,
  resolveFacingDir,
} from '../../src/data/vfxCatalog';

describe('主角精灵表与像素技能特效目录（含 M2 自研 24 套仙侠俯视特效）', () => {
  it('主角精灵表维度与四向行序配置正确', () => {
    expect(HERO_SPRITE_SPEC.frameWidth).toBe(64);
    expect(HERO_SPRITE_SPEC.frameHeight).toBe(64);
    expect(HERO_SPRITE_SPEC.framesPerRow).toBe(8);
    expect(HERO_SPRITE_SPEC.rowOrder).toEqual(['S', 'E', 'N', 'W']);
  });

  it('34套像素技能特效（10套pixelfx + 24套自研仙侠特效）配置键唯一且参数有效', () => {
    expect(CUSTOM_VFX_CATALOG).toHaveLength(24);
    expect(VFX_CATALOG).toHaveLength(34);
    expect(LIMITS.maxPixelVfxSprites).toBeGreaterThanOrEqual(64);

    const keys = new Set<string>();
    for (const spec of VFX_CATALOG) {
      expect(keys.has(spec.key)).toBe(false);
      keys.add(spec.key);
      expect(spec.url.startsWith('assets/vfx/')).toBe(true);
      expect(spec.frameWidth).toBeGreaterThan(0);
      expect(spec.frameHeight).toBeGreaterThan(0);
      expect(spec.frameCount).toBeGreaterThan(0);
      expect(spec.fps).toBeGreaterThan(0);
      expect(spec.originX).toBeGreaterThan(0);
      expect(spec.originX).toBeLessThanOrEqual(1);
      expect(spec.originY).toBeGreaterThan(0);
      expect(spec.originY).toBeLessThanOrEqual(1);
      expect(VFX_BY_ID[spec.id]).toBe(spec);
    }
  });

  it('区域与反应特效按真实碰撞半径 1:1 计算渲染缩放', () => {
    const bagua = VFX_BY_ID.fx_bagua_pulse;
    expect(bagua.contentDiameterPx).toBe(115);
    expect(computeAreaVfxScale(57.5, bagua)).toBeCloseTo(1.0);
    expect(computeAreaVfxScale(115, bagua)).toBeCloseTo(2.0);

    const whisk = VFX_BY_ID.fx_whisk_sweep;
    expect(whisk.originX).toBeCloseTo(0.1667);
    expect(whisk.contentDiameterPx).toBe(196);
    expect(computeAreaVfxScale(135, whisk)).toBeCloseTo((135 * 2) / 196);
  });

  it('四向朝向解析正确处理主方向、斜向与静止保持', () => {
    expect(resolveFacingDir(1, 0, 'S')).toBe('E');
    expect(resolveFacingDir(-1, 0, 'S')).toBe('W');
    expect(resolveFacingDir(0, 1, 'E')).toBe('S');
    expect(resolveFacingDir(0, -1, 'E')).toBe('N');
    expect(resolveFacingDir(0.8, 0.4, 'S')).toBe('E');
    expect(resolveFacingDir(0.3, -0.9, 'E')).toBe('N');
    expect(resolveFacingDir(0.01, -0.02, 'W')).toBe('W');
  });
});
