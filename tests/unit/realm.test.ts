import { describe, expect, it } from 'vitest';
import { REALMS } from '../../src/data/realms';
import { getSlotCount, getUnlockedMaps } from '../../src/systems/realm';

describe('局外境界槽位', () => {
  it('炼气为 2 主位 × 1 辅孔 + 2 功法', () => {
    expect(getSlotCount('lianqi')).toEqual({ artifacts: 2, sockets: 1, techniques: 2 });
  });

  it('筑基 3 × 1 + 3，金丹 3 × 2 + 4', () => {
    expect(getSlotCount('zhuji')).toEqual({ artifacts: 3, sockets: 1, techniques: 3 });
    expect(getSlotCount('jindan')).toEqual({ artifacts: 3, sockets: 2, techniques: 4 });
  });

  it('元婴 4 × 2 + 5，化神及以上 4 × 3 + 5', () => {
    expect(getSlotCount('yuanying')).toEqual({ artifacts: 4, sockets: 2, techniques: 5 });
    for (const id of ['huashen', 'dujie', 'xianjie', 'shenjie'] as const) {
      expect(getSlotCount(id)).toEqual({ artifacts: 4, sockets: 3, techniques: 5 });
    }
  });

  it('槽位随境界单调不减', () => {
    for (let i = 1; i < REALMS.length; i++) {
      expect(REALMS[i].artifactSlots).toBeGreaterThanOrEqual(REALMS[i - 1].artifactSlots);
      expect(REALMS[i].techniqueSlots).toBeGreaterThanOrEqual(REALMS[i - 1].techniqueSlots);
      expect(REALMS[i].socketsPerMain).toBeGreaterThanOrEqual(REALMS[i - 1].socketsPerMain);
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
