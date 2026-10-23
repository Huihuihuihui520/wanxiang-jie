/** 顿悟候选的抽取权重，已拥有项目的等级不影响同流派项目计数。 */
export const INSIGHT_WEIGHTS = {
  upgrade: 3, // 已拥有项目的升级
  newBase: 1, // 新项目的基础权重，通用流派不享受流派加成
  perSameSchool: 1, // 每拥有一个同流派法宝或功法，新项目权重增加此值
} as const;

/** 每局共享的重新顿悟次数，升级和宝箱顿悟均使用此额度。 */
export const REROLLS_PER_RUN = 2;

export interface InsightWeights {
  upgrade: number;
  newBase: number;
  perSameSchool: number;
}
