// v4 局内修为与境界（design.md 第 3 节）。所有数值为首轮测试初值
// 节奏目标（已确认 3A）：约 3 分钟筑基、7 分钟金丹、12 分钟金丹圆满

export type RealmV4 = 'lianqi' | 'zhuji' | 'jindan' | 'yuanying';

export const REALMS_V4: readonly RealmV4[] = ['lianqi', 'zhuji', 'jindan', 'yuanying'];

export const REALM_NAMES_V4: Readonly<Record<RealmV4, string>> = {
  lianqi: '炼气', zhuji: '筑基', jindan: '金丹', yuanying: '元婴',
};

/** 每个境界的层数 */
export const LAYERS_PER_REALM = 10;

/** 总等级上限 */
export const MAX_LEVEL_V4 = 40;

/** 金丹十层：修为条填满后进入“金丹圆满·可引劫”，不自动升级 */
export const TRIBULATION_LEVEL = 30;

/** 各境界的功法槽数（含核心功法） */
export const TECHNIQUE_SLOTS: Readonly<Record<RealmV4, number>> = {
  lianqi: 3, zhuji: 4, jindan: 5, yuanying: 5,
};

/** 副修功法最多占几个槽 */
export const MAX_SUB_TECHNIQUES = 2;

/**
 * 每级修为条长度，索引 0 为 1→2 级，共 39 项。
 * 炼气按等比增长（开局几秒就能升一级），筑基起按线性增长。
 * 推算依据见 tests/unit/v4/progression.test.ts 的节奏估算（假设的击杀速度，需试玩修正）。
 */
function buildXpTable(): number[] {
  const table: number[] = [];
  // 炼气 10 条：首条 6，公比 1.626，合计约 1225
  for (let k = 0; k < 10; k++) table.push(Math.round(6 * 1.626 ** k));
  // 筑基、金丹各 10 条，元婴 9 条：base × (1 + growth × k)；各境界首条不低于上一境界末条
  for (const [base, growth, bars] of [[480, 0.105, 10], [1320, 0.15, 10], [3150, 0.12, 9]] as const) {
    for (let k = 0; k < bars; k++) table.push(Math.round(base * (1 + growth * k)));
  }
  return table;
}

export const XP_TO_NEXT: readonly number[] = buildXpTable();

/** 击杀修为随时间增长：第 N 分钟的击杀修为 = 敌人修为值 × (1 + 0.15N) */
export const KILL_XP_GROWTH_PER_MIN = 0.15;
