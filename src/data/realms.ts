// 局外境界表（永久），见 docs/design.md 3.1 节（v3：主位 × 辅孔 + 功法）

export type RealmId =
  | 'lianqi'
  | 'zhuji'
  | 'jindan'
  | 'yuanying'
  | 'huashen'
  | 'dujie'
  | 'xianjie'
  | 'shenjie';

export interface RealmDef {
  id: RealmId;
  /** 显示名称 */
  name: string;
  /** 主位法宝数 */
  artifactSlots: number;
  /** 每个主位法宝的辅孔数 */
  socketsPerMain: number;
  /** 功法槽位数 */
  techniqueSlots: number;
  /** 达到该境界后解锁的地图，无则为 null */
  unlocksMap: string | null;
}

/** 按境界从低到高排列 */
export const REALMS: readonly RealmDef[] = [
  { id: 'lianqi', name: '炼气', artifactSlots: 2, socketsPerMain: 1, techniqueSlots: 2, unlocksMap: '凡人修真界' },
  { id: 'zhuji', name: '筑基', artifactSlots: 3, socketsPerMain: 1, techniqueSlots: 3, unlocksMap: null },
  { id: 'jindan', name: '金丹', artifactSlots: 3, socketsPerMain: 2, techniqueSlots: 4, unlocksMap: null },
  { id: 'yuanying', name: '元婴', artifactSlots: 4, socketsPerMain: 2, techniqueSlots: 5, unlocksMap: null },
  { id: 'huashen', name: '化神', artifactSlots: 4, socketsPerMain: 3, techniqueSlots: 5, unlocksMap: null },
  // 渡劫圆满后可飞升
  { id: 'dujie', name: '渡劫', artifactSlots: 4, socketsPerMain: 3, techniqueSlots: 5, unlocksMap: null },
  { id: 'xianjie', name: '飞升仙界', artifactSlots: 4, socketsPerMain: 3, techniqueSlots: 5, unlocksMap: '浩瀚仙界' },
  { id: 'shenjie', name: '飞升神界', artifactSlots: 4, socketsPerMain: 3, techniqueSlots: 5, unlocksMap: '太古神界' },
];
