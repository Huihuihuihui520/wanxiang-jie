// 局外境界规则（纯函数，不依赖 Phaser）

import { REALMS, type RealmDef, type RealmId } from '../data/realms';

export interface SlotCount {
  /** 主位法宝数 */
  artifacts: number;
  /** 每个主位的辅孔数 */
  sockets: number;
  techniques: number;
}

export function getRealm(id: RealmId): RealmDef {
  const realm = REALMS.find((r) => r.id === id);
  if (!realm) {
    throw new Error(`未知境界: ${id}`);
  }
  return realm;
}

/** 当前局外境界下的法宝、功法槽位数 */
export function getSlotCount(id: RealmId): SlotCount {
  const realm = getRealm(id);
  return { artifacts: realm.artifactSlots, sockets: realm.socketsPerMain, techniques: realm.techniqueSlots };
}

/** 截至当前境界（含）已解锁的地图 */
export function getUnlockedMaps(id: RealmId): string[] {
  const index = REALMS.findIndex((r) => r.id === id);
  if (index < 0) {
    throw new Error(`未知境界: ${id}`);
  }
  return REALMS.slice(0, index + 1)
    .map((r) => r.unlocksMap)
    .filter((m): m is string => m !== null);
}
