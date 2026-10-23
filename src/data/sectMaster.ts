export interface MasterSkill {
  id: 'fall' | 'ring' | 'rain';
  name: string;
  placement: 'player' | 'orbit' | 'random';
  count: number;
  radius: number;
  telegraphMs: number;
  damage: number;
  /** 圆周半径或随机圆域半径（像素）。 */
  placementRadius: number;
}
export interface MasterSkillTable {
  castIntervalMs: number;
  skills: readonly MasterSkill[];
}

/** 掌门依序循环施法；首次也需等待完整冷却，伤害在画面层乘受伤倍率。 */
export const MASTER_SKILLS: MasterSkillTable = {
  castIntervalMs: 3000,
  skills: [
    { id: 'fall', name: '剑落', placement: 'player', count: 1, radius: 130, telegraphMs: 1000, damage: 25, placementRadius: 0 },
    { id: 'ring', name: '剑环', placement: 'orbit', count: 8, radius: 80, telegraphMs: 1200, damage: 20, placementRadius: 220 },
    { id: 'rain', name: '剑雨', placement: 'random', count: 5, radius: 90, telegraphMs: 900, damage: 18, placementRadius: 300 },
  ],
};
