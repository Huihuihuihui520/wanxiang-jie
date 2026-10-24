import { describe, expect, it } from 'vitest';
import { getUnlockedMaps } from '../../src/systems/realm';

describe('地图解锁', () => {
  it('炼气只解锁凡人修真界', () => {
    expect(getUnlockedMaps('lianqi')).toEqual(['凡人修真界']);
  });

  it('飞升神界解锁三张地图', () => {
    expect(getUnlockedMaps('shenjie')).toEqual(['凡人修真界', '浩瀚仙界', '太古神界']);
  });
});
