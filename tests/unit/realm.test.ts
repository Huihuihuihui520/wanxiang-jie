import { describe, expect, it } from 'vitest';
import { REALMS } from '../../src/data/realms';
import { getSlotCount, getUnlockedMaps } from '../../src/systems/realm';

describe('局外境界槽位', () => {
  it('炼气、筑基为 4+4', () => {
    expect(getSlotCount('lianqi')).toEqual({ artifacts: 4, techniques: 4 });
    expect(getSlotCount('zhuji')).toEqual({ artifacts: 4, techniques: 4 });
  });

  it('金丹为 5+5', () => {
    expect(getSlotCount('jindan')).toEqual({ artifacts: 5, techniques: 5 });
  });

  it('元婴及以上为 6+6', () => {
    for (const id of ['yuanying', 'huashen', 'dujie', 'xianjie', 'shenjie'] as const) {
      expect(getSlotCount(id)).toEqual({ artifacts: 6, techniques: 6 });
    }
  });

  it('槽位随境界单调不减', () => {
    for (let i = 1; i < REALMS.length; i++) {
      expect(REALMS[i].artifactSlots).toBeGreaterThanOrEqual(REALMS[i - 1].artifactSlots);
      expect(REALMS[i].techniqueSlots).toBeGreaterThanOrEqual(REALMS[i - 1].techniqueSlots);
    }
  });
});

describe('地图解锁', () => {
  it('炼气只解锁凡人修真界', () => {
    expect(getUnlockedMaps('lianqi')).toEqual(['凡人修真界']);
  });

  it('飞升神界解锁三张地图', () => {
    expect(getUnlockedMaps('shenjie')).toEqual(['凡人修真界', '浩瀚仙界', '太古神界']);
  });
});
