// 器灵改装（纯函数，见 docs/design.md 6.3 节）：把主法宝辅孔里所有器灵的效果叠加到主法宝的攻击参数上

import { SPIRIT_FALLBACK_DAMAGE_PCT, type BehaviorParams, type SpiritDef, type SpiritLevel } from '../data/artifacts/types';
import type { TriggerDef } from '../data/techniques/types';

export interface SocketedSpirit {
  spirit: SpiritDef;
  /** 器灵等级（即辅孔里那件法宝的等级），1 起 */
  level: number;
}

/** 器灵在参数之外提供的效果，由画面层执行 */
export interface SpiritExtras {
  /** 每次命中附加“气血上限 × 比例”的伤害 */
  maxHpDamagePct: number;
  /** 主角受伤时立即触发主法宝的内置冷却（毫秒）；null 表示没有该效果 */
  counterCooldownMs: number | null;
  /** 只对主法宝自身伤害生效的触发器，level 为器灵等级（用于 PerLevel 数值） */
  triggers: { def: TriggerDef; level: number }[];
}

export interface SpiritResult {
  params: BehaviorParams;
  extras: SpiritExtras;
}

/** 各攻击方式支持的器灵字段；不在表中的字段折算为伤害加成 */
const SUPPORTED: Record<BehaviorParams['kind'], ReadonlySet<keyof SpiritLevel>> = {
  projectile: new Set(['countAdd', 'pierceAdd', 'cooldownPct', 'counterCooldownMs']),
  orbit: new Set(['countAdd', 'cooldownPct', 'areaPct']),
  sweep: new Set(['cooldownPct', 'areaPct', 'counterCooldownMs']),
  pulse: new Set(['cooldownPct', 'areaPct', 'counterCooldownMs']),
  swordArray: new Set(['cooldownPct', 'areaPct', 'counterCooldownMs']),
  quake: new Set(['cooldownPct', 'areaPct', 'counterCooldownMs']),
};

/** 只看是否为参数改装字段（其余字段任何攻击方式都适用） */
const PARAM_FIELDS: readonly (keyof SpiritLevel)[] = ['countAdd', 'pierceAdd', 'cooldownPct', 'areaPct', 'counterCooldownMs'];

function spiritLevel(s: SocketedSpirit): SpiritLevel {
  const levels = s.spirit.levels;
  return levels[Math.max(1, Math.min(s.level, levels.length)) - 1];
}

/** 叠加所有器灵：数量、穿透直接相加；比例相加后统一乘；同时有多个反击器灵时取最短的内置冷却。 */
export function applySpirits(params: BehaviorParams, spirits: readonly SocketedSpirit[]): SpiritResult {
  const supported = SUPPORTED[params.kind];
  let countAdd = 0;
  let pierceAdd = 0;
  let damagePct = 0;
  let cooldownPct = 0;
  let areaPct = 0;
  const extras: SpiritExtras = { maxHpDamagePct: 0, counterCooldownMs: null, triggers: [] };
  for (const s of spirits) {
    const lv = spiritLevel(s);
    for (const field of PARAM_FIELDS) {
      if (lv[field] !== undefined && !supported.has(field)) damagePct += SPIRIT_FALLBACK_DAMAGE_PCT * s.level;
    }
    if (supported.has('countAdd')) countAdd += lv.countAdd ?? 0;
    if (supported.has('pierceAdd')) pierceAdd += lv.pierceAdd ?? 0;
    if (supported.has('cooldownPct')) cooldownPct += lv.cooldownPct ?? 0;
    if (supported.has('areaPct')) areaPct += lv.areaPct ?? 0;
    damagePct += lv.damagePct ?? 0;
    extras.maxHpDamagePct += lv.maxHpDamagePct ?? 0;
    if (lv.counterCooldownMs !== undefined && supported.has('counterCooldownMs')) {
      extras.counterCooldownMs = Math.min(extras.counterCooldownMs ?? Infinity, lv.counterCooldownMs);
    }
    for (const def of lv.triggers ?? []) extras.triggers.push({ def, level: s.level });
  }
  return { params: modify(params, { countAdd, pierceAdd, damagePct, cooldownPct, areaPct }), extras };
}

interface Mods {
  countAdd: number;
  pierceAdd: number;
  damagePct: number;
  cooldownPct: number;
  areaPct: number;
}

/** 冷却最多缩短到原来的 20%，防止负数比例叠加出零冷却 */
const MIN_COOLDOWN_MUL = 0.2;

function modify(p: BehaviorParams, m: Mods): BehaviorParams {
  const dmg = 1 + m.damagePct;
  const cd = Math.max(MIN_COOLDOWN_MUL, 1 + m.cooldownPct);
  const area = 1 + m.areaPct;
  switch (p.kind) {
    case 'projectile':
      return { ...p, damage: p.damage * dmg, cooldownMs: p.cooldownMs * cd, count: p.count + m.countAdd, pierce: p.pierce + m.pierceAdd };
    case 'orbit':
      return { ...p, damage: p.damage * dmg, hitIntervalMs: p.hitIntervalMs * cd, count: p.count + m.countAdd, radius: p.radius * area };
    case 'sweep':
      return { ...p, damage: p.damage * dmg, cooldownMs: p.cooldownMs * cd, range: p.range * area };
    case 'pulse':
      return { ...p, damage: p.damage * dmg, cooldownMs: p.cooldownMs * cd, radius: p.radius * area };
    case 'swordArray':
      return {
        ...p, orbitDamage: p.orbitDamage * dmg, strikeDamage: p.strikeDamage * dmg,
        strikeCooldownMs: p.strikeCooldownMs * cd, radius: p.radius * area, strikeRange: p.strikeRange * area,
      };
    case 'quake':
      // 气血上限附加部分同样受伤害加成
      return {
        ...p, damage: p.damage * dmg, maxHpRatio: p.maxHpRatio * dmg, cooldownMs: p.cooldownMs * cd,
        range: p.range * area, waveRadius: p.waveRadius * area,
      };
  }
}
