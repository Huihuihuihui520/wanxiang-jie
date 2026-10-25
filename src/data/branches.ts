import type { BranchDef, School } from './types';
import { LIMITS } from '../config/limits';

// 金丹进阶分支（docs/techniques-v4.md 1.3、2.3、3.3 节，已确认）
// 每个主修 4 个通用分支 + 1 个专精分支；参数见 BRANCH_PARAMS，已接入运行时的见 ACTIVE_BRANCH_IDS

export const BRANCHES: readonly BranchDef[] = [
  { id: 'sword_chain', name: '连锁', school: 'sword', specialistOnly: false,
    desc: '太白剑气命中数用完后，折向附近未命中的敌人再弹射 2 次', nascentDesc: '弹射 4 次；只剩一个精英或首领时可往返切割' },
  { id: 'sword_execute', name: '斩首', school: 'sword', specialistOnly: false,
    desc: '太白剑诀冷却 +50%；普通敌人残血 25% 直接处决，对精英、首领造成额外伤害', nascentDesc: '处决或命中半血以下的精英时迸发十字剑芒' },
  { id: 'sword_shadow', name: '剑影', school: 'sword', specialistOnly: false,
    desc: '每 3 次出手留下剑影，剑影跟随太白剑诀同步射出次级剑气', nascentDesc: '剑影持续更久，消散时打出环形剑波' },
  { id: 'sword_volley', name: '齐射', school: 'sword', specialistOnly: false,
    desc: '冷却 +35%，每次多 3 道剑气，并排齐射成剑墙', nascentDesc: '每第 3 次齐射化为天河剑幕' },
  { id: 'sword_follow', name: '剑意相随', school: 'sword', specialistOnly: true,
    desc: '剑修功法累计命中 8 次后，剑魄化为流光贯穿直线', nascentDesc: '剑魄 5 柄，所需命中 6 次，贯穿留下裂隙线' },
  { id: 'body_counter', name: '反震', school: 'body', specialistOnly: false,
    desc: '受到伤害或一拳击退 5 名以上敌人时，打出一圈环形崩山拳', nascentDesc: '环形反击 100% 伤害，并回复气血、短暂减伤' },
  { id: 'body_aftershock', name: '余震', school: 'body', specialistOnly: false,
    desc: '崩山拳 0.4 秒后原地再爆一次，并留下裂地减速带', nascentDesc: '余震分两段，第二段覆盖被击退的敌人' },
  { id: 'body_bloodsurge', name: '血涌', school: 'body', specialistOnly: false,
    desc: '高血量时耗血强化拳罡，低血量时拳罡吸血', nascentDesc: '高血量额外打出飞拳，低血量冷却缩短' },
  { id: 'body_combo', name: '连击', school: 'body', specialistOnly: false,
    desc: '崩山拳改为两段连击，连续命中同一敌人时越打越重', nascentDesc: '三段连击，第三拳必暴击' },
  { id: 'body_fullforce', name: '满劲', school: 'body', specialistOnly: true,
    desc: '积攒拳劲，满 100 时下一拳化为真武碎星拳', nascentDesc: '释放后返还拳劲，并获得 2 秒金刚不坏' },
  { id: 'poison_contagion', name: '传染', school: 'poison', specialistOnly: false,
    desc: '毒径与瘴气云内的敌人把毒层传给周围敌人', nascentDesc: '传染更远、更多层；满层敌人毒环更频繁' },
  { id: 'poison_detonate', name: '引爆', school: 'poison', specialistOnly: false,
    desc: '每 2.5 秒引爆周围高毒层的敌人，消耗一半毒层造成爆发', nascentDesc: '阈值更低、伤害更高；对首领只消耗少量毒层' },
  { id: 'poison_trail', name: '毒径', school: 'poison', specialistOnly: false,
    desc: '毒径加宽加长，首尾相接时圈内转为剧毒泥潭', nascentDesc: '毒径向两侧扩张；站在自己的毒区上减伤并回血' },
  { id: 'poison_corpse', name: '尸爆', school: 'poison', specialistOnly: false,
    desc: '染毒敌人死亡时必定尸爆，把剩余毒层炸给周围', nascentDesc: '满层的精英、首领未死也会炸出一次满额尸爆' },
  { id: 'poison_confluence', name: '百毒交汇', school: 'poison', specialistOnly: true,
    desc: '满 20 层后溢出的毒层转为毒雾喷发', nascentDesc: '中了多种毒的满层敌人进入百毒噬魂，定时受到重创' },
];

export const BRANCHES_BY_ID: Readonly<Record<string, BranchDef>> = Object.fromEntries(BRANCHES.map((b) => [b.id, b]));

/** 某个主修可选的分支：专精时包含专精分支 */
export function branchesFor(main: School, specialist: boolean): BranchDef[] {
  return BRANCHES.filter((b) => b.school === main && (specialist || !b.specialistOnly));
}

/** 分支中会改写核心功法参数的部分（其余为运行时规则，见 S3） */
export const BRANCH_PARAMS = {
  /** 斩首：冷却倍率、普通敌人处决线；对精英、首领的额外伤害（占核心伤害）与单次上限 */
  sword_execute: { cooldownMul: 1.5, executePct: 0.25, eliteBonus: 0.35, eliteBonusLowHp: 0.6, bonusCap: 200 },
  /** 连锁：弹射次数、每跳伤害比例、弹射搜索半径 */
  sword_chain: { bounces: 2, nascentBounces: 4, bounceDamageMul: 0.75, range: 180 },
  sword_execute_nascent: { intervalMs: 300, radius: 70, damageMul: 1 },
  sword_chain_return: { intervalMs: 250, hitLimit: 2 },
  sword_shadow: { casts: 3, lifetimeMs: 4000, nascentLifetimeMs: 6000,
    damageMul: 0.5, nascentDamageMul: 0.75, expireRadius: 90 },
  sword_volley: { cooldownMul: 1.35, countAdd: 3, curtainCountAdd: 3, curtainEvery: 3,
    spacing: 18, rootMs: 400, widthMul: 2 },
  sword_follow: { hits: 8, nascentHits: 6, souls: 3, nascentSouls: 5, intervalMs: 800,
    soulDelayMs: 100, length: 700, width: 24, damageMul: 1.2, riftMs: 1500, riftTickMs: 500, riftDamageMul: 0.4 },
  /** 余震：延迟、伤害比例、裂地减速带（时长、减速、同屏上限） */
  body_aftershock: { delayMs: 400, damageMul: 0.65, nascentDelayMs: 350, outerDelayMs: 700,
    outerDamageMul: 0.85, outerRangeMul: 1.3, slowZoneMs: 1500, slowPct: 0.3, maxActive: 4 },
  /** 反震：受伤与单拳击退共用间隔；元婴回复、减伤走全局入口 */
  body_counter: { intervalMs: 500, knockbackCount: 5, damageMul: 0.7, nascentDamageMul: 1,
    heal: 3, buffMs: 2000, damageReductionPct: 0.1 },
  /** 连击：段间 120ms 为表现初值；每段独立命中，整套共享一次核心出手。 */
  body_combo: { cooldownMul: 0.75, damageMul: 0.65, stageDelayMs: 120,
    vulnerabilityPerStack: 0.08, maxStacks: LIMITS.maxBodyComboStacks, durationMs: 4000, quakeDamage: 120, quakeIntervalMs: 2000 },
  /** 满劲：攒劲、碎星拳、焦土与元婴金刚不坏。 */
  body_fullforce: { powerPerSec: 25, powerOnHurt: 15, intervalMs: 2000, refund: 35,
    damageMul: 2.6, range: 240, arcRad: Math.PI, groundMs: 3000, groundTickMs: 500,
    groundDamage: 25, guardMs: 2000, contactDamage: 40, contactKnockback: 45 },
  /** 血涌：用出拳前气血锁定本拳模式，支付气血不走受伤入口。 */
  body_bloodsurge: { threshold: 0.5, hpCostPct: 0.03, rangeMul: 1.35, damageMul: 1.45,
    healPerHit: 2, lowHpCooldownMul: 0.75, flyingRange: 300, flyingDamageMul: 0.8, flyingSpeed: 600 },
  /**
   * 传染：区域内的染毒敌人每 intervalMs 把 stacks 层毒传给 range 内毒层更少的最多 maxTargets 名敌人；
   * 满层敌人每 ringIntervalMs 散发一次毒环（ringDamage 毒伤）。全场每秒次数上限见 limits.ts 与 ringPerSec
   */
  poison_contagion: {
    intervalMs: 600, stacks: 3, nascentStacks: 5, range: 100, nascentRange: 135, maxTargets: 3,
    ringDamage: 20, ringRadius: 70, ringIntervalMs: 1000, nascentRingIntervalMs: 600, ringPerSec: 8,
  },
  poison_detonate: { intervalMs: 2500, range: 220, threshold: 8, nascentThreshold: 6,
    consumeRatio: 0.5, nascentEliteRatio: 0.25, damagePerStack: 12, nascentDamagePerStack: 18,
    radius: 60, slowPct: 0.3, slowMs: 1000 },
  poison_corpse: { radius: 90, damagePerStack: 10, spreadStacks: 4, fullMs: 2000, bossIntervalMs: 2500 },
  poison_confluence: { overflowThreshold: 5, overflowDamagePerStack: 4, overflowRadius: 60, spreadStacks: 3,
    organsIntervalMs: 1500, organsDamagePerStack: 8, bossSlowPct: 0.25 },
  poison_trail: { radius: 40, lifetimeMs: 6000, maxSegments: LIMITS.maxPoisonTrails,
    moveSpeedPct: 0.15, damageReductionPct: 0.25, healPerSec: 2, growthPerSec: 5,
    loopAgeMs: 2000, closeDistance: 50, mudMs: 3000, mudIntervalMs: 2000, mudDamage: 35, mudStacks: 6 },
} as const;

/** 已接入运行时的分支：金丹面板只给出这些（其余随内容任务接入） */
export const ACTIVE_BRANCH_IDS: readonly string[] = [
  'sword_chain', 'sword_execute', 'sword_shadow', 'sword_volley', 'sword_follow',
  'body_counter', 'body_aftershock', 'body_bloodsurge', 'body_combo', 'body_fullforce',
  'poison_contagion', 'poison_detonate', 'poison_trail', 'poison_corpse', 'poison_confluence',
];
