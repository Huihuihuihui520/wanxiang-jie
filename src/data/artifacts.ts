// 法宝数据（M1 只有初始法宝青罡竹剑，M2 扩充）

export interface FlyingSwordLevel {
  /** 单次命中伤害 */
  damage: number;
  /** 发射间隔（毫秒） */
  cooldownMs: number;
  /** 每次发射的飞剑数量 */
  count: number;
  /** 可穿透的敌人数（0 表示命中即消失） */
  pierce: number;
  /** 飞行速度（像素/秒） */
  speed: number;
  /** 索敌与飞行距离（像素） */
  range: number;
}

export interface FlyingSwordDef {
  id: string;
  name: string;
  /** 索引 0 对应 1 级，最多 8 级 */
  levels: readonly FlyingSwordLevel[];
}

export const QINGGANG_SWORD: FlyingSwordDef = {
  id: 'qinggang_sword',
  name: '青罡竹剑',
  levels: [
    { damage: 10, cooldownMs: 900, count: 1, pierce: 0, speed: 700, range: 520 },
    { damage: 12, cooldownMs: 850, count: 1, pierce: 1, speed: 720, range: 540 },
    { damage: 12, cooldownMs: 800, count: 2, pierce: 1, speed: 740, range: 560 },
    { damage: 15, cooldownMs: 780, count: 2, pierce: 1, speed: 760, range: 580 },
    { damage: 15, cooldownMs: 740, count: 3, pierce: 2, speed: 780, range: 600 },
    { damage: 18, cooldownMs: 700, count: 3, pierce: 2, speed: 800, range: 620 },
    { damage: 20, cooldownMs: 660, count: 4, pierce: 2, speed: 820, range: 640 },
    { damage: 24, cooldownMs: 600, count: 5, pierce: 3, speed: 850, range: 680 },
  ],
};

/** 多把飞剑之间的散射角（弧度） */
export const SWORD_SPREAD_RAD = 0.18;
