import { BRANCH_PARAMS } from '../../data/v4/branches';
import type { AttackParams, SpiritDefV4, TechniqueDef, TechniqueTag, ZoneParams } from '../../data/v4/types';

// 攻击功法的最终参数 = 当前层数据 + 金丹分支（只作用于核心功法）+ 同流派法宝上兼容的器灵
// 主要形态器灵先结算（可能改变攻击方式与标签），其余器灵按兼容标签依次叠加

/** 参数之外、运行时才生效的效果（S3 接入行为与触发系统） */
export interface AttackExtras {
  /** 命中后弹射次数（同一目标不重复） */
  bounces: number;
  /** 每次弹射的伤害比例 */
  bounceDamageMul: number;
  /** 斩杀线（普通敌人气血比例），0 表示无 */
  executePct: number;
  /** 逆鳞：受击时重放本攻击的间隔；null 表示无 */
  counterIntervalMs: number | null;
  /** 回锋：同一目标每次出手最多命中次数；0 表示不折返 */
  returningMaxHits: number;
  /** 游龙：蛇形宽度倍率与速度倍率 */
  serpent: { widthMul: number; speedMul: number } | null;
  /** 双崩：反方向同时出手，单侧伤害倍率 */
  mirrorDamageMul: number | null;
  /** 镇压：定身时长与同一目标间隔 */
  pin: { durationMs: number; intervalMs: number } | null;
  /** 蚀云：区域飘移速度 */
  driftSpeed: number;
  /** 附骨：飞行物附着并留下毒迹 */
  cling: boolean;
}

export interface EffectiveAttack {
  params: AttackParams;
  tags: readonly TechniqueTag[];
  extras: AttackExtras;
}

export interface AttackOptions {
  /** 金丹分支 id（只对核心功法生效） */
  branch?: string;
  /** 已进入元婴：分支使用元婴强化 */
  nascent: boolean;
  /** 所在法宝上的器灵（调用方用 spiritsFor 取得） */
  spirits: readonly SpiritDefV4[];
}

function emptyExtras(): AttackExtras {
  return {
    bounces: 0, bounceDamageMul: 1, executePct: 0, counterIntervalMs: null, returningMaxHits: 0,
    serpent: null, mirrorDamageMul: null, pin: null, driftSpeed: 0, cling: false,
  };
}

/** 攻击的大致半径，用于转为持续区域 */
function footprint(p: AttackParams): number {
  switch (p.kind) {
    case 'projectile': return p.landRadius ?? 70;
    case 'orbit': return p.radius;
    case 'sweep': return p.range * 0.6;
    case 'pulse': return p.radius;
    case 'zone': return p.radius;
  }
}

function cooldownOf(p: AttackParams): number {
  return p.kind === 'orbit' ? p.hitIntervalMs : p.cooldownMs;
}

function applyForm(p: AttackParams, tags: TechniqueTag[], spirit: SpiritDefV4): { p: AttackParams; tags: TechniqueTag[] } {
  const rule = spirit.rule;
  if (rule.kind === 'toOrbit' && p.kind === 'projectile') {
    return {
      p: { kind: 'orbit', damage: p.damage, count: p.count, radius: rule.radius, angularSpeed: rule.angularSpeed, hitIntervalMs: rule.hitIntervalMs },
      tags: [...tags.filter((t) => t !== 'missile'), 'orbit'],
    };
  }
  if (rule.kind === 'toZone' && p.kind !== 'zone') {
    const zone: ZoneParams = {
      kind: 'zone', damage: p.damage * rule.damageMul, cooldownMs: cooldownOf(p), radius: footprint(p),
      lifetimeMs: rule.lifetimeMs, tickMs: rule.tickMs, placement: 'nearestEnemy',
    };
    return { p: zone, tags: ['zone'] };
  }
  return { p, tags };
}

function applyModifier(p: AttackParams, x: AttackExtras, spirit: SpiritDefV4): AttackParams {
  const rule = spirit.rule;
  switch (rule.kind) {
    case 'split':
      if (p.kind === 'projectile' || p.kind === 'orbit') return { ...p, count: p.count + rule.countAdd, damage: p.damage * rule.damageMul };
      return p;
    case 'enlarge':
      if (p.kind === 'sweep') return { ...p, range: p.range * rule.areaMul, cooldownMs: p.cooldownMs * rule.cooldownMul };
      if (p.kind === 'pulse' || p.kind === 'zone') return { ...p, radius: p.radius * rule.areaMul, cooldownMs: p.cooldownMs * rule.cooldownMul };
      if (p.kind === 'projectile' && p.landRadius !== undefined) {
        return { ...p, landRadius: p.landRadius * rule.areaMul, cooldownMs: p.cooldownMs * rule.cooldownMul };
      }
      return p;
    case 'bounce': x.bounces += rule.bounces; return p;
    case 'counter': x.counterIntervalMs = Math.min(x.counterIntervalMs ?? Infinity, rule.intervalMs); return p;
    case 'returning': x.returningMaxHits = rule.maxHitsPerTarget; return p;
    case 'serpent': x.serpent = { widthMul: rule.widthMul, speedMul: rule.speedMul }; return p;
    case 'mirror': if (p.kind === 'sweep') x.mirrorDamageMul = rule.sideDamageMul; return p;
    case 'pin': x.pin = { durationMs: rule.durationMs, intervalMs: rule.intervalMs }; return p;
    case 'drift': if (p.kind === 'zone') x.driftSpeed = rule.speed; return p;
    case 'cling': x.cling = true; return p;
    case 'toOrbit':
    case 'toZone':
      return p;
  }
}

function applyBranch(p: AttackParams, x: AttackExtras, branch: string, nascent: boolean): AttackParams {
  if (branch === 'sword_execute' && p.kind !== 'orbit') {
    const b = BRANCH_PARAMS.sword_execute;
    x.executePct = nascent ? b.nascentExecutePct : b.executePct;
    return { ...p, damage: p.damage * b.damageMul, cooldownMs: p.cooldownMs * b.cooldownMul };
  }
  if (branch === 'sword_chain') {
    const b = BRANCH_PARAMS.sword_chain;
    x.bounces += nascent ? b.nascentBounces : b.bounces;
    x.bounceDamageMul = b.bounceDamageMul;
  }
  return p;
}

/** 计算攻击功法在指定层数下的最终参数；辅助功法（没有攻击参数）返回 null */
export function effectiveAttack(def: TechniqueDef, level: number, opts: AttackOptions): EffectiveAttack | null {
  const base = def.levels[Math.min(level, def.levels.length) - 1]?.attack;
  if (!base) return null;
  const extras = emptyExtras();
  let params: AttackParams = { ...base };
  let tags: TechniqueTag[] = [...def.tags];
  if (def.role === 'core' && opts.branch) params = applyBranch(params, extras, opts.branch, opts.nascent);
  const compatible = (s: SpiritDefV4) => s.compat.some((t) => tags.includes(t));
  // 主要形态先结算：它决定了后续器灵看到的攻击方式与标签
  const form = opts.spirits.find((s) => s.form && compatible(s));
  if (form) ({ p: params, tags } = applyForm(params, tags, form));
  for (const spirit of opts.spirits) {
    if (spirit === form || !compatible(spirit)) continue;
    params = applyModifier(params, extras, spirit);
  }
  if (form) params = applyModifier(params, extras, form);
  return { params, tags, extras };
}
