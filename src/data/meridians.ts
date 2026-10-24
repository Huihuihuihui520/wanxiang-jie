// 大道经脉图（简化版，局外道行，M5 接入），每条经脉可逐级点亮，单位为悟道点，初值待确认

/** 经脉可提供的属性：气血上限、移速比例、修为获取比例 */
export type MeridianStat = 'maxHp' | 'moveSpeedPct' | 'xpGainPct';

export interface MeridianDef {
  id: string;
  /** 显示名称 */
  name: string;
  /** 显示说明 */
  desc: string;
  /** 每级提供的属性 */
  perLevel: Readonly<Partial<Record<MeridianStat, number>>>;
  /** 每级额外增加的“重新抽取”次数 */
  rerollsPerLevel?: number;
  /** 第 1 级到最高级的消耗，数组长度即最高级 */
  costs: readonly number[];
}

export const MERIDIANS: readonly MeridianDef[] = [
  {
    id: 'qihai',
    name: '气海',
    desc: '每级初始气血 +10',
    perLevel: { maxHp: 10 },
    costs: [10, 20, 35, 55, 80],
  },
  {
    id: 'zushaoyang',
    name: '足少阳',
    desc: '每级移动速度 +3%',
    perLevel: { moveSpeedPct: 0.03 },
    costs: [10, 20, 35, 55, 80],
  },
  {
    id: 'renmai',
    name: '任脉',
    desc: '每级修为获取 +5%',
    perLevel: { xpGainPct: 0.05 },
    costs: [10, 20, 35, 55, 80],
  },
  {
    id: 'dumai',
    name: '督脉',
    desc: '每级重新抽取次数 +1',
    perLevel: {},
    rerollsPerLevel: 1,
    costs: [40, 90],
  },
];
