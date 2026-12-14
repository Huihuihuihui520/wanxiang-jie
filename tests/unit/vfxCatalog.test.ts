import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/config/limits';
import {
  HERO_SPRITE_SPEC,
  VFX_BY_ID,
  VFX_CATALOG,
  resolveFacingDir,
} from '../../src/data/vfxCatalog';

describe('主角精灵表与像素技能特效目录', () => {
  it('主角精灵表维度与四向行序配置正确', () => {
    expect(HERO_SPRITE_SPEC.frameWidth).toBe(64);
    expect(HERO_SPRITE_SPEC.frameHeight).toBe(64);
    expect(HERO_SPRITE_SPEC.framesPerRow).toBe(8);
    expect(HERO_SPRITE_SPEC.rowOrder).toEqual(['S', 'E', 'N', 'W']);
  });

  it('10套pixelfx技能特效配置键唯一且参数有效', () => {
    expect(VFX_CATALOG).toHaveLength(10);
    expect(LIMITS.maxPixelVfxSprites).toBeGreaterThan(0);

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
