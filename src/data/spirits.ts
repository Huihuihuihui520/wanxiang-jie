import type { SpiritDefV4 } from './types';

// 器灵（docs/techniques-v4.md 第 5 节通用器灵、1.4/2.4/3.4 节专精器灵）。器灵没有等级

export const SPIRITS_V4: readonly SpiritDefV4[] = [
  { id: 'fenguang', name: '分光', desc: '飞行物数量 +2，单次伤害 −25%', compat: ['missile', 'area'], form: false,
    rule: { kind: 'split', countAdd: 2, damageMul: 0.75 } },
  { id: 'juque', name: '巨阙', desc: '判定范围 +45%，冷却 +25%', compat: ['area', 'zone', 'orbit', 'aura'], form: false,
    rule: { kind: 'enlarge', areaMul: 1.45, cooldownMul: 1.25 } },
  { id: 'zhentu', name: '阵图', desc: '一次性攻击改为在目标处留下 2.5 秒阵图，每 0.5 秒造成 30% 伤害', compat: ['missile', 'area'], form: true,
    rule: { kind: 'toZone', lifetimeMs: 2500, tickMs: 500, damageMul: 0.3 } },
  { id: 'zhoutian', name: '周天', desc: '飞行物改为绕身环绕', compat: ['missile', 'zone'], form: true,
    rule: { kind: 'toOrbit', radius: 110, angularSpeed: 3.2, hitIntervalMs: 500, lifetimeMs: 4000 } },
  { id: 'lianzhu', name: '连珠', desc: '可命中数改为 1，命中后弹射 2 次，每次伤害 −15%', compat: ['missile'], form: false,
    rule: { kind: 'bounce', bounces: 2, damageMul: 0.85 } },
  { id: 'nilin', name: '逆鳞', desc: '冷却 +20%；受到伤害时立即重放一次（间隔 1 秒）', compat: ['area', 'missile', 'zone'], form: false,
    rule: { kind: 'counter', intervalMs: 1000, cooldownMul: 1.2 } },
  { id: 'suolong', name: '锁龙', desc: '同一功法的多个环绕物或区域之间拉出气链，每 0.4 秒造成 35% 伤害', compat: ['orbit', 'zone'], form: false,
    rule: { kind: 'chain', damageMul: 0.35, intervalMs: 400, width: 12 } },
  { id: 'guiyuan', name: '归元', desc: '范围攻击改为把普通敌人拉近 40 像素；区域把边缘敌人吸向中心', compat: ['area', 'zone'], form: false,
    rule: { kind: 'pull', distance: 40, zoneSpeed: 25, edgeWidth: 25 } },
  // —— 专精器灵 ——
  { id: 'jinghong', name: '惊鸿', desc: '飞行物悬停 0.35 秒后瞬间划过整条直线，可命中数 +2，冷却 +20%', compat: ['missile'], form: true,
    specialistOf: 'sword', rule: { kind: 'flash', pierceAdd: 2, cooldownMul: 1.2, holdMs: 350, speedMul: 3 } },
  { id: 'guizong', name: '归宗', desc: '飞行物飞到尽头后沿原路飞回，回程造成 60% 伤害', compat: ['missile'], form: false,
    specialistOf: 'sword', rule: { kind: 'returning', damageMul: 0.6 } },
  { id: 'shanyue', name: '山岳', desc: '范围攻击改为砸下巨型方印：135% 伤害，方印内普通敌人定身 0.5 秒', compat: ['area'], form: true,
    specialistOf: 'body', rule: { kind: 'stamp', damageMul: 1.35, rootMs: 500, size: 140, intervalMs: 2000 } },
  { id: 'numu', name: '怒目', desc: '释放范围功法或反震时，周围普通敌人停顿 0.3 秒；它们死亡时迸发冲击波', compat: ['area', 'passive'], form: false,
    specialistOf: 'body', rule: { kind: 'awe', stunMs: 300, burstDamage: 30, radius: 180, burstRadius: 60, intervalMs: 2000 } },
  { id: 'shihun', name: '噬魂', desc: '区域缓慢蠕动向毒层最高的敌人，两团接触时融合为母云', compat: ['zone'], form: true,
    specialistOf: 'poison', rule: { kind: 'swarm', speed: 75, radiusMul: 1.4, frequencyMul: 1.3 } },
  { id: 'ninglu', name: '凝露', desc: '区域或范围功法结束时凝出毒珠，敌人踩中叠 10 层毒', compat: ['zone', 'area'], form: false,
    specialistOf: 'poison', rule: { kind: 'dew', lifetimeMs: 5000, stacks: 10, refreshRadius: 150, radius: 10 } },
];

export const SPIRITS_BY_ID: Readonly<Record<string, SpiritDefV4>> = Object.fromEntries(SPIRITS_V4.map((s) => [s.id, s]));

/**
 * 已接入运行时的器灵：分光、巨阙、阵图、周天只改攻击参数；连珠、归宗用投射物的弹射与折返；逆鳞用受伤重放。
 * 其余器灵的运行时效果随内容任务接入，接入前不进卡池。
 */
export const ACTIVE_SPIRIT_IDS: readonly string[] = [
  'fenguang', 'juque', 'zhentu', 'zhoutian', 'lianzhu', 'nilin', 'guizong', 'jinghong',
  'shanyue', 'numu', 'shihun', 'ninglu', 'suolong', 'guiyuan',
];
