import { BRANCH_PARAMS } from '../data/branches';
import type { AttackParams, SpiritDefV4, TechniqueDef, TechniqueTag, ZoneParams } from '../data/types';

// 攻击功法的最终参数 = 当前层数据 + 金丹分支（只作用于核心功法）+ 同流派法宝上兼容的器灵
// 主要形态器灵先结算（可能改变攻击方式与标签），其余器灵按兼容标签依次叠加；连珠的“可命中数改为 1”最后结算

/** 参数之外、运行时才生效的效果（由攻击行为与投射物读取） */
export interface AttackExtras {
  poisonTrail?: { nascent: boolean };
  stamp?: Extract<SpiritDefV4['rule'], { kind: 'stamp' }>;
  chain?: Extract<SpiritDefV4['rule'], { kind: 'chain' }>;
  pull?: Extract<SpiritDefV4['rule'], { kind: 'pull' }>;
  zhoutian?: { lifetimeMs: number; cooldownMs: number; zoneRadius?: number; searchRange: number; requiresTarget: boolean };
  flash?: { holdMs: number };
  swordChainNascent?: boolean;
  swordVolley?: { nascent: boolean };
  swarm?: Extract<SpiritDefV4['rule'], { kind: 'swarm' }>;
  dew?: Extract<SpiritDefV4['rule'], { kind: 'dew' }>;
  /** 按已有毒伤结算的攻击在主要形态转换后仍应用伤害倍率。 */
  poisonBurstMul: number;
  /** 命中数用完后的弹射次数（同一目标不重复） */
  bounces: number;
  /** 每次弹射的伤害倍率 */
  bounceDamageMul: number;
  /** 弹射的搜索半径 */
  bounceRange: number;
  /** 斩首的处决线（普通敌人气血比例），0 表示无；额外伤害参数见 BRANCH_PARAMS.sword_execute */
  executePct: number;
  /** 逆鳞：受击时重放本攻击的间隔；null 表示无 */
  counterIntervalMs: number | null;
  /** 归宗：飞到尽头后折返，回程伤害倍率；0 表示不折返 */
  returnDamageMul: number;
  /** 分光作用于挥击：左右各挥一次（夹角 45°） */
  doubleSwing: boolean;
  /** 金丹·余震：挥击后原地再爆一次并留下减速带 */
  aftershock: boolean;
  /** 余震的元婴双段强化；保留 aftershock 布尔接口兼容现有行为 */
  aftershockNascent?: boolean;
  /** 连击段数由 nascent 决定；每段倍率、暴击及易伤由分支效果处理。 */
  bodyCombo?: { nascent: boolean };
  /** 满劲需要在出拳前决定范围；只有本拳副本可以改写。 */
  bodyFullforce?: { baseRange: number };
  /** 血涌在当前拳判定前读取气血并支付代价。 */
  bodyBloodsurge?: boolean;
  /** 金丹·传染：区域内的染毒敌人传毒；null 表示无，nascent 为元婴强化 */
  contagion: { nascent: boolean } | null;
  /** 联动功法额外附加的气血上限比例伤害（如重钧破阵剑） */
  extraHpDamagePct: number;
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
  /** 联动功法影响参数（如重钧破阵剑改变剑修投射物） */
  link?: {
    chongjun?: {
      rangeMul: number;
      widthMul: number;
      hpRatio: number;
    };
  };
}

function emptyExtras(): AttackExtras {
  return {
    poisonBurstMul: 1,
    bounces: 0, bounceDamageMul: 1, bounceRange: 150, executePct: 0, counterIntervalMs: null,
    returnDamageMul: 0, doubleSwing: false, aftershock: false, contagion: null, extraHpDamagePct: 0,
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
    case 'aura': return p.radius;
  }
}

function applyForm(p: AttackParams, tags: TechniqueTag[], spirit: SpiritDefV4, x: AttackExtras): { p: AttackParams; tags: TechniqueTag[] } {
  const rule = spirit.rule;
  if (rule.kind === 'stamp' && (p.kind === 'sweep' || p.kind === 'pulse')) { x.stamp = { ...rule }; return { p, tags }; }
  if (rule.kind === 'toOrbit' && (p.kind === 'projectile' || p.kind === 'zone')) {
    x.zhoutian = { lifetimeMs: rule.lifetimeMs ?? 4000, cooldownMs: p.cooldownMs,
      zoneRadius: p.kind === 'zone' ? p.radius : undefined,
      searchRange: p.kind === 'projectile' ? p.range : p.searchRadius ?? 400,
      requiresTarget: p.kind === 'projectile' || p.placement !== 'self' };
    return {
      p: { kind: 'orbit', damage: p.damage, count: p.kind === 'projectile' ? p.count : 1, radius: rule.radius,
        angularSpeed: rule.angularSpeed, hitIntervalMs: p.kind === 'zone' ? p.tickMs : rule.hitIntervalMs },
      tags: [...tags.filter((t) => t !== 'missile' && t !== 'zone'), 'orbit'],
    };
  }
  if (rule.kind === 'flash' && p.kind === 'projectile') {
    x.flash = { holdMs: rule.holdMs };
    return { p: { ...p, pierce: p.pierce + rule.pierceAdd, cooldownMs: p.cooldownMs * rule.cooldownMul,
      speed: p.speed * rule.speedMul }, tags };
  }
  if (rule.kind === 'toZone' && (p.kind === 'projectile' || p.kind === 'sweep' || p.kind === 'pulse')) {
    const zone: ZoneParams = {
      kind: 'zone', damage: p.damage * rule.damageMul, cooldownMs: p.cooldownMs, radius: footprint(p),
      lifetimeMs: rule.lifetimeMs, tickMs: rule.tickMs, placement: 'nearestEnemy', searchRadius: p.kind === 'projectile' ? p.range : footprint(p) * 2,
    };
    return { p: zone, tags: ['zone'] };
  }
  return { p, tags };
}

function applyModifier(p: AttackParams, x: AttackExtras, spirit: SpiritDefV4): AttackParams {
  const rule = spirit.rule;
  switch (rule.kind) {
    case 'swarm': if (p.kind === 'zone') x.swarm = rule; return p;
    case 'dew': if (p.kind === 'zone' || p.kind === 'sweep' || p.kind === 'pulse') x.dew = rule; return p;
    case 'stamp':
      return p;
    case 'chain': if (p.kind === 'orbit' || p.kind === 'zone') x.chain = rule; return p;
    case 'pull': if (p.kind === 'sweep' || p.kind === 'pulse' || p.kind === 'zone') x.pull = rule; return p;
    case 'split':
      if (p.kind === 'projectile' || p.kind === 'orbit') return {
        ...p, count: p.count + rule.countAdd, damage: p.damage * rule.damageMul,
        ...('wave' in p && p.wave ? { wave: { ...p.wave, burstDamage: p.wave.burstDamage * rule.damageMul } } : {}),
        ...('gu' in p && p.gu ? { gu: { ...p.gu, burstDamage: p.gu.burstDamage * rule.damageMul } } : {}),
      };
      if (p.kind === 'sweep') { x.doubleSwing = true; return { ...p, damage: p.damage * rule.damageMul }; }
      return p;
    case 'enlarge':
      if (x.stamp) x.stamp = { ...x.stamp, size: x.stamp.size * rule.areaMul };
      switch (p.kind) {
        case 'sweep': return { ...p, range: p.range * rule.areaMul, cooldownMs: p.cooldownMs * rule.cooldownMul };
        case 'pulse':
        case 'zone': return { ...p, radius: p.radius * rule.areaMul, cooldownMs: p.cooldownMs * rule.cooldownMul };
        case 'orbit': return { ...p, radius: p.radius * rule.areaMul, angularSpeed: p.angularSpeed / rule.cooldownMul };
        case 'aura': return { ...p, radius: p.radius * rule.areaMul, tickMs: p.tickMs * rule.cooldownMul };
        case 'projectile':
          return p.landRadius === undefined ? p : { ...p, landRadius: p.landRadius * rule.areaMul, cooldownMs: p.cooldownMs * rule.cooldownMul };
      }
      return p;
    case 'bounce':
      x.bounces += rule.bounces;
      x.bounceDamageMul = Math.min(x.bounceDamageMul, rule.damageMul);
      return p;
    case 'counter':
      x.counterIntervalMs = Math.min(x.counterIntervalMs ?? Infinity, rule.intervalMs);
      if (x.zhoutian) x.zhoutian.cooldownMs *= rule.cooldownMul;
      return 'cooldownMs' in p ? { ...p, cooldownMs: p.cooldownMs * rule.cooldownMul } : p;
    case 'returning':
      x.returnDamageMul = rule.damageMul;
      return p;
    default:
      // 其余规则（惊鸿、山岳、怒目、噬魂、凝露、锁龙、归元）随内容任务接入；形态转换已在 applyForm 处理
      return p;
  }
}

function applyBranch(p: AttackParams, x: AttackExtras, branch: string, nascent: boolean): AttackParams {
  if (branch === 'sword_execute' && 'cooldownMs' in p) {
    const b = BRANCH_PARAMS.sword_execute;
    x.executePct = b.executePct;
    return { ...p, cooldownMs: p.cooldownMs * b.cooldownMul };
  }
  if (branch === 'body_aftershock' && p.kind === 'sweep') {
    x.aftershock = true;
    x.aftershockNascent = nascent;
  }
  if (branch === 'body_combo' && 'cooldownMs' in p) {
    x.bodyCombo = { nascent };
    return { ...p, cooldownMs: p.cooldownMs * BRANCH_PARAMS.body_combo.cooldownMul };
  }
  if (branch === 'body_fullforce' && p.kind === 'sweep') x.bodyFullforce = { baseRange: p.range };
  if (branch === 'body_bloodsurge') x.bodyBloodsurge = true;
  if (branch === 'poison_contagion' && p.kind === 'zone') x.contagion = { nascent };
  if (branch === 'poison_trail' && p.kind === 'zone' && p.trail) {
    const b = BRANCH_PARAMS.poison_trail;
    x.poisonTrail = { nascent };
    return { ...p, trail: { ...p.trail, radius: b.radius, lifetimeMs: b.lifetimeMs, maxActive: b.maxSegments } };
  }
  if (branch === 'sword_chain') {
    const b = BRANCH_PARAMS.sword_chain;
    x.bounces += nascent ? b.nascentBounces : b.bounces;
    x.bounceDamageMul = b.bounceDamageMul;
    x.bounceRange = Math.max(x.bounceRange, b.range);
    x.swordChainNascent = nascent;
  }
  if (branch === 'sword_volley' && p.kind === 'projectile') {
    x.swordVolley = { nascent };
    const b = BRANCH_PARAMS.sword_volley;
    return { ...p, count: p.count + b.countAdd, cooldownMs: p.cooldownMs * b.cooldownMul, spreadRad: 0 };
  }
  return p;
}

function applyLink(p: AttackParams, x: AttackExtras, def: TechniqueDef, link?: AttackOptions['link']): AttackParams {
  if (link?.chongjun && def.school === 'sword' && p.kind === 'projectile') {
    const c = link.chongjun;
    x.extraHpDamagePct += c.hpRatio;
    return {
      ...p,
      range: Math.round(p.range * c.rangeMul),
      hitRadius: (p.hitRadius ?? 10) * c.widthMul,
      scaleY: (p.scaleY ?? 1) * c.widthMul,
      ...('wave' in p && p.wave ? { wave: { ...p.wave, width: p.wave.width * c.widthMul } } : {}),
    };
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
  if (form) {
    if (def.levels[level - 1]?.poisonBurst && form.rule.kind === 'toZone' && params.kind === 'pulse') {
      extras.poisonBurstMul *= form.rule.damageMul;
    }
    ({ p: params, tags } = applyForm(params, tags, form, extras));
  }
  let singleHit = false;
  for (const spirit of opts.spirits) {
    if (spirit === form || !compatible(spirit)) continue;
    if (spirit.rule.kind === 'bounce') singleHit = true;
    params = applyModifier(params, extras, spirit);
  }
  if (form) params = applyModifier(params, extras, form);
  // 连珠：可命中数改为 1，在所有加成之后结算（docs/techniques-v4.md 0.5 节）
  if (singleHit && params.kind === 'projectile') params = { ...params, pierce: 0 };
  // 联动功法只改最终仍是飞行物的攻击：周天、阵图等主要形态转换后不再生效
  if (opts.link) params = applyLink(params, extras, def, opts.link);
  return { params, tags, extras };
}
