// 局内周天（每局清零）：升到下一周天所需灵气 = base + linear × (n-1) + quadratic × (n-1)²

export const CULTIVATION_CURVE = {
  base: 5,
  linear: 6,
  quadratic: 0.6,
} as const;
