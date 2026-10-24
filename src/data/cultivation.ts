// 局内周天（每局清零）：升到下一周天所需灵气 = base + linear × (n-1) + quadratic × (n-1)²

export const CULTIVATION_CURVE = {
  base: 5,
  linear: 6,
  quadratic: 0.6,
} as const;

/** 灵气珠价值随时间增长：第 N 分钟掉落的灵气 = 敌人基础灵气 × (1 + perMin × N)，抵消后期怪物变厚 */
export const ORB_VALUE_GROWTH = {
  perMin: 0.15,
} as const;
