import type { TechniqueDef } from './techniques/types';

/** 心魔劫时间表与攻击参数，时间单位均为毫秒。 */
export const TRIBULATION = {
  startsAtMs: [240_000, 480_000, 720_000], // 第 4、8、12 分钟降临
  durationMs: 30_000, // 每次持续三十秒
  lightning: {
    intervalMs: 1200, // 每轮落雷的间隔
    baseStrikes: 3, // 第一次心魔劫每轮三道雷
    extraStrikesPerWave: 2, // 后续每次心魔劫每轮再增加两道雷
    spawnRadius: 420, // 落点在主角周围此半径内随机
    radius: 90, // 单个预警圈和落雷的半径
    telegraphMs: 800, // 预警八百毫秒后才结算伤害
    damage: 20, // 每道落雷的基础伤害，另乘主角受伤倍率
  },
  heartDemons: { base: 4, perWave: 2 }, // 第 k 次生成 4 + 2k 只心魔
} as const;

/** 不占功法槽位的本局永久词条；instant 为选择时执行的一次性效果。 */
export interface InnateBlessing extends TechniqueDef {
  instant?: 'collectAllOrbs';
}

/** 先天词条池；同一局不会重复获得同一个词条。 */
export const INNATE_BLESSINGS: readonly InnateBlessing[] = [
  { id: 'innate_sword', name: '先天剑胎', school: 'sword', desc: '额外飞剑与环绕物数量 +1', perLevel: { extraProjectiles: 1 } },
  { id: 'innate_might', name: '先天神力', school: 'general', desc: '伤害 +15%', perLevel: { damagePct: 0.15 } },
  { id: 'innate_body', name: '先天道体', school: 'body', desc: '气血上限 +40', perLevel: { maxHp: 40 } },
  { id: 'innate_swift', name: '先天灵足', school: 'general', desc: '移动速度 +12%', perLevel: { moveSpeedPct: 0.12 } },
  { id: 'innate_magnet', name: '先天聚灵', school: 'general', desc: '拾取范围 +50%，立即吸取全部灵气珠',
    perLevel: { pickupPct: 0.5 }, instant: 'collectAllOrbs' },
  { id: 'innate_crit', name: '先天剑心', school: 'sword', desc: '暴击率 +10%', perLevel: { critChance: 0.1 } },
  { id: 'innate_guard', name: '先天金身', school: 'body', desc: '受到伤害 -12%', perLevel: { damageReductionPct: 0.12 } },
  { id: 'innate_spring', name: '先天灵泉', school: 'general', desc: '每秒回复气血 +1.5', perLevel: { regenPerSec: 1.5 } },
];
