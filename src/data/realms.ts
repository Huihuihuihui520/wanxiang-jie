// 局外境界表（永久），见 docs/design.md 3.1 节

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
  /** 法宝槽位数 */
  artifactSlots: number;
  /** 功法槽位数 */
  techniqueSlots: number;
  /** 达到该境界后解锁的地图，无则为 null */
  unlocksMap: string | null;
}

/** 按境界从低到高排列 */
export const REALMS: readonly RealmDef[] = [
  { id: 'lianqi', name: '炼气', artifactSlots: 4, techniqueSlots: 4, unlocksMap: '凡人修真界' },
  { id: 'zhuji', name: '筑基', artifactSlots: 4, techniqueSlots: 4, unlocksMap: null },
  { id: 'jindan', name: '金丹', artifactSlots: 5, techniqueSlots: 5, unlocksMap: null },
  { id: 'yuanying', name: '元婴', artifactSlots: 6, techniqueSlots: 6, unlocksMap: null },
  { id: 'huashen', name: '化神', artifactSlots: 6, techniqueSlots: 6, unlocksMap: null },
  // 渡劫圆满后可飞升
  { id: 'dujie', name: '渡劫', artifactSlots: 6, techniqueSlots: 6, unlocksMap: null },
  { id: 'xianjie', name: '飞升仙界', artifactSlots: 6, techniqueSlots: 6, unlocksMap: '浩瀚仙界' },
  { id: 'shenjie', name: '飞升神界', artifactSlots: 6, techniqueSlots: 6, unlocksMap: '太古神界' },
];
