import type { SpiritDefV4 } from './types';

// 器灵（design.md 8.2 节、docs/techniques-v4.md 0.5 与第 6 节）。器灵没有等级
// 锁龙、归元为可选器灵，首版不进卡池

export const SPIRITS_V4: readonly SpiritDefV4[] = [
  { id: 'fenguang', name: '分光', desc: '飞行物、环绕数量 +2，单体伤害降为 70%', compat: ['missile', 'orbit'], form: false,
    rule: { kind: 'split', countAdd: 2, damageMul: 0.7 } },
  { id: 'juque', name: '巨阙', desc: '范围 +40%，冷却 +30%', compat: ['area', 'zone'], form: false,
    rule: { kind: 'enlarge', areaMul: 1.4, cooldownMul: 1.3 } },
  { id: 'zhentu', name: '阵图', desc: '攻击落点变成 2 秒的持续区域，每 0.5 秒结算 40% 伤害', compat: ['missile', 'area'], form: true,
    rule: { kind: 'toZone', lifetimeMs: 2000, tickMs: 500, damageMul: 0.4 } },
  { id: 'zhoutian', name: '周天', desc: '飞行物改为绕身环绕', compat: ['missile'], form: true,
    rule: { kind: 'toOrbit', radius: 110, angularSpeed: 3.2, hitIntervalMs: 500 } },
  { id: 'lianzhu', name: '连珠', desc: '命中后弹射 2 次，同一目标不重复', compat: ['missile', 'orbit'], form: false,
    rule: { kind: 'bounce', bounces: 2 } },
  { id: 'nilin', name: '逆鳞', desc: '受击时立刻重放一次本系攻击，间隔 1.2 秒', compat: ['missile', 'orbit', 'area', 'zone'], form: false,
    rule: { kind: 'counter', intervalMs: 1200 } },
  // —— 专精器灵 ——
  { id: 'huifeng', name: '回锋', desc: '飞剑到达最远处后折返，回程可再次命中', compat: ['missile'], form: true, specialistOf: 'sword',
    rule: { kind: 'returning', maxHitsPerTarget: 2 } },
  { id: 'youlong', name: '游龙', desc: '飞剑蛇形前进，扫过更宽，速度降低 20%', compat: ['missile'], form: true, specialistOf: 'sword',
    rule: { kind: 'serpent', widthMul: 2, speedMul: 0.8 } },
  { id: 'shuangbeng', name: '双崩', desc: '扇形攻击同时向正反两个方向打出，单侧伤害 70%', compat: ['area'], form: true, specialistOf: 'body',
    rule: { kind: 'mirror', sideDamageMul: 0.7 } },
  { id: 'zhenya', name: '镇压', desc: '命中的普通敌人定身 0.3 秒，同一目标间隔 2 秒', compat: ['area'], form: false, specialistOf: 'body',
    rule: { kind: 'pin', durationMs: 300, intervalMs: 2000 } },
  { id: 'shiyun', name: '蚀云', desc: '毒雾缓慢飘向最近的敌群', compat: ['zone'], form: true, specialistOf: 'poison',
    rule: { kind: 'drift', speed: 40 } },
  { id: 'fugu', name: '附骨', desc: '毒系飞行物附着在敌人身上，沿路留下短毒迹', compat: ['missile'], form: false, specialistOf: 'poison',
    rule: { kind: 'cling' } },
];

export const SPIRITS_BY_ID: Readonly<Record<string, SpiritDefV4>> = Object.fromEntries(SPIRITS_V4.map((s) => [s.id, s]));

/** 已接入运行时的器灵：只改攻击参数的三种。其余器灵的运行时效果在 S3 接入，接入前不进卡池 */
export const ACTIVE_SPIRIT_IDS: readonly string[] = ['fenguang', 'juque', 'zhoutian'];
