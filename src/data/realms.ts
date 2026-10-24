// 局外道行表（永久，M5 接入），见 docs/design.md 第 11 节。v4 起道行不再决定槽位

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
  /** 达到该境界后解锁的地图，无则为 null */
  unlocksMap: string | null;
}

/** 按境界从低到高排列 */
export const REALMS: readonly RealmDef[] = [
  { id: 'lianqi', name: '炼气', unlocksMap: '凡人修真界' },
  { id: 'zhuji', name: '筑基', unlocksMap: null },
  { id: 'jindan', name: '金丹', unlocksMap: null },
  { id: 'yuanying', name: '元婴', unlocksMap: null },
  { id: 'huashen', name: '化神', unlocksMap: null },
  // 渡劫圆满后可飞升
  { id: 'dujie', name: '渡劫', unlocksMap: null },
  { id: 'xianjie', name: '飞升仙界', unlocksMap: '浩瀚仙界' },
  { id: 'shenjie', name: '飞升神界', unlocksMap: '太古神界' },
];
