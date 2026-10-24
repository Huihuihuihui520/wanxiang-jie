import { describe, expect, it } from 'vitest';
import { ALL_ENEMIES, SPAWN_TABLE } from '../../src/data/enemies';

// 敌人与刷怪表的数据完整性（功法等 v4 数据见 data.test.ts）

describe('数据完整性', () => {
  it('敌人 id 唯一，刷怪表引用的敌人都在 ALL_ENEMIES 中（否则没有纹理）', () => {
    expect(new Set(ALL_ENEMIES.map((e) => e.id)).size).toBe(ALL_ENEMIES.length);
    for (const entry of SPAWN_TABLE) {
      expect(ALL_ENEMIES.includes(entry.def), entry.def.id).toBe(true);
      expect(entry.weight, entry.def.id).toBeGreaterThan(0);
      expect(entry.fromMs, entry.def.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('普通刷怪表不包含会掉宝箱的精英（精英按时间表单独刷新）', () => {
    for (const entry of SPAWN_TABLE) expect(entry.def.dropsChest, entry.def.id).toBeFalsy();
  });
});
