import type { BranchDef, School } from './types';

// 金丹进阶分支（docs/techniques-v4.md 第 4 节，已确认）。名称为工作名
// 每个主修 4 个通用分支 + 1 个专精分支；规则数值见 BRANCH_PARAMS，运行时在 S3 接入

export const BRANCHES: readonly BranchDef[] = [
  { id: 'sword_chain', name: '连锁', school: 'sword', specialistOnly: false,
    desc: '核心飞剑命中后弹射 2 次，击杀时迸出 2 把小剑', nascentDesc: '弹射 4 次；迸出的小剑可以再弹射 1 次' },
  { id: 'sword_execute', name: '斩首', school: 'sword', specialistOnly: false,
    desc: '核心冷却翻倍、伤害 ×2.5；普通敌人残血 15% 直接斩杀', nascentDesc: '斩杀线 25%；斩杀时向下一个残血目标补一剑' },
  { id: 'sword_shadow', name: '剑影', school: 'sword', specialistOnly: false,
    desc: '每移动 150 像素留下剑影，0.5 秒后沿移动方向突刺', nascentDesc: '剑影最多 10 个；突刺无限穿透' },
  { id: 'sword_volley', name: '齐射', school: 'sword', specialistOnly: false,
    desc: '核心不再逐发，蓄满 8 把或 3 秒后扇形齐射', nascentDesc: '蓄满 14 把；齐射后 1 秒补射一轮半数' },
  { id: 'sword_follow', name: '剑意相随', school: 'sword', specialistOnly: true,
    desc: '核心出手时，本系另一部飞行物功法跟随出手一次', nascentDesc: '两部同时跟随；间隔 0.6 秒' },
  { id: 'body_counter', name: '反震', school: 'body', specialistOnly: false,
    desc: '受击时以自身为中心震荡一圈', nascentDesc: '0.3 秒后再打出第二圈' },
  { id: 'body_aftershock', name: '余震', school: 'body', specialistOnly: false,
    desc: '拳罡命中区域 0.5 秒后再结算一次，并把敌人向中心拉', nascentDesc: '再结算两次' },
  { id: 'body_bloodsurge', name: '血涌', school: 'body', specialistOnly: false,
    desc: '拳罡吸血，满血时溢出转为护盾', nascentDesc: '护盾被打破时震荡周围' },
  { id: 'body_combo', name: '连击', school: 'body', specialistOnly: false,
    desc: '连续命中时拳罡一下比一下重，停手后清零', nascentDesc: '满层时拳罡变为 360°' },
  { id: 'body_fullforce', name: '满劲', school: 'body', specialistOnly: true,
    desc: '体系命中积累劲力，攒满后下一拳变成大范围震击', nascentDesc: '震击后留下 2 秒余波' },
  { id: 'poison_contagion', name: '传染', school: 'poison', specialistOnly: false,
    desc: '毒层在怪群中有限传染', nascentDesc: '每次传给 2 个；全场上限 40 次每秒' },
  { id: 'poison_detonate', name: '引爆', school: 'poison', specialistOnly: false,
    desc: '毒层达到 15 层时引爆并波及周围', nascentDesc: '被波及的敌人达到阈值也会引爆，深度最多 2' },
  { id: 'poison_trail', name: '毒径', school: 'poison', specialistOnly: false,
    desc: '移动时沿路留下毒迹', nascentDesc: '毒迹附带 20% 减速' },
  { id: 'poison_corpse', name: '尸爆', school: 'poison', specialistOnly: false,
    desc: '中毒敌人死亡时爆开叠毒', nascentDesc: '每秒最多 10 次；尸爆附带一次核心伤害' },
  { id: 'poison_confluence', name: '百毒交汇', school: 'poison', specialistOnly: true,
    desc: '同时中了本系 3 部功法之毒的敌人死亡时必定尸爆', nascentDesc: '2 部即可' },
];

export const BRANCHES_BY_ID: Readonly<Record<string, BranchDef>> = Object.fromEntries(BRANCHES.map((b) => [b.id, b]));

/** 某个主修可选的分支：专精时包含专精分支 */
export function branchesFor(main: School, specialist: boolean): BranchDef[] {
  return BRANCHES.filter((b) => b.school === main && (specialist || !b.specialistOnly));
}

/** 分支中会改写核心功法参数的部分（其余为运行时规则，见 S3） */
export const BRANCH_PARAMS = {
  /** 斩首：冷却倍率、伤害倍率 */
  sword_execute: { cooldownMul: 2, damageMul: 2.5, executePct: 0.15, nascentExecutePct: 0.25 },
  /** 连锁：弹射次数、每跳伤害比例 */
  sword_chain: { bounces: 2, nascentBounces: 4, bounceDamageMul: 0.7 },
} as const;
