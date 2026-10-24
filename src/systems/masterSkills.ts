import { MASTER_SKILLS, type MasterSkillTable } from '../data/sectMaster';
import { orbitPositions } from './geometry';
import type { Rng } from './rng';
import type { Vec2 } from './vec';

export interface MasterState { cooldownMs: number; nextSkill: number }
export interface MasterCast extends Vec2 {
  radius: number;
  telegraphMs: number;
  damage: number;
  skillId: string;
}

export function createMasterState(table: MasterSkillTable = MASTER_SKILLS): MasterState {
  return { cooldownMs: table.castIntervalMs, nextSkill: 0 };
}

/** 每帧最多施放一次，跳帧丢弃超出的时间，避免后台返回时预警堆积。 */
export function stepMaster(
  state: MasterState, dtMs: number, master: Vec2, player: Vec2, rng: Rng,
  table: MasterSkillTable = MASTER_SKILLS,
): { state: MasterState; casts: MasterCast[] } {
  const cooldownMs = state.cooldownMs - Math.max(0, dtMs);
  if (cooldownMs > 0 || table.skills.length === 0) return { state: { ...state, cooldownMs }, casts: [] };
  const skill = table.skills[state.nextSkill % table.skills.length];
  let points: Vec2[];
  if (skill.placement === 'orbit') {
    points = orbitPositions(master.x, master.y, skill.count, skill.placementRadius, 0);
  } else if (skill.placement === 'random') {
    points = Array.from({ length: skill.count }, () => {
      const angle = rng() * Math.PI * 2;
      // 平方根变换保证圆域面积上均匀分布。
      const radius = Math.sqrt(rng()) * skill.placementRadius;
      return { x: player.x + Math.cos(angle) * radius, y: player.y + Math.sin(angle) * radius };
    });
  } else {
    points = Array.from({ length: skill.count }, () => ({ ...player }));
  }
  return {
    state: { cooldownMs: table.castIntervalMs, nextSkill: (state.nextSkill + 1) % table.skills.length },
    casts: points.map(point => ({ ...point, radius: skill.radius, telegraphMs: skill.telegraphMs, damage: skill.damage, skillId: skill.id })),
  };
}
