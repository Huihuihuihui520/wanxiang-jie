import type { SpiritDefV4, TechniqueDef, TechniqueLevel, TreasureDef } from '../../src/data/types';
import type { ChoiceCatalogV4 } from '../../src/systems/choices';

// v4 单元测试专用的小型数据，避免测试随正式数值变化而失效

const missile = { kind: 'projectile', damage: 10, cooldownMs: 1000, count: 1, pierce: 0, speed: 1, range: 1, spreadRad: 0 } as const;
const sweep = { kind: 'sweep', damage: 20, cooldownMs: 1000, range: 100, arcRad: 1, knockback: 0 } as const;

function levels(level: TechniqueLevel): TechniqueLevel[] {
  return Array(5).fill(level);
}

function tech(id: string, school: TechniqueDef['school'], role: TechniqueDef['role'], extra: Partial<TechniqueDef> = {}): TechniqueDef {
  return { id, name: id, school, role, tags: ['missile'], source: 'direct', desc: '', color: 0, levels: levels({ attack: missile }), ...extra };
}

export const SWORD_CORE = tech('sword_core', 'sword', 'core');
export const SWORD_AUX1 = tech('sword_aux1', 'sword', 'aux');
export const SWORD_AUX2 = tech('sword_aux2', 'sword', 'aux');
export const SWORD_AUX3 = tech('sword_aux3', 'sword', 'aux');
export const SWORD_PASSIVE = tech('sword_passive', 'sword', 'aux', {
  tags: ['passive'], levels: levels({ stats: { maxHp: 10, damageReductionPct: 0.5 } }),
});
export const BODY_CORE = tech('body_core', 'body', 'core', { tags: ['area'], levels: levels({ attack: sweep, hpDamagePct: 0.1 }) });
export const BODY_AUX1 = tech('body_aux1', 'body', 'aux', { tags: ['area'], levels: levels({ attack: sweep }) });
export const BODY_AUX2 = tech('body_aux2', 'body', 'aux', { tags: ['area'], levels: levels({ attack: sweep }) });
export const BODY_AUX3 = tech('body_aux3', 'body', 'aux', { tags: ['area'], levels: levels({ attack: sweep }) });
export const POISON_AUX = tech('poison_aux', 'poison', 'aux');
export const LINK_SWORD_BODY = tech('link_sb', 'body', 'link', { link: { main: 'sword', sub: 'body' } });

function spirit(id: string, extra: Partial<SpiritDefV4>): SpiritDefV4 {
  return { id, name: id, desc: '', compat: ['missile'], form: false, rule: { kind: 'bounce', bounces: 1, damageMul: 0.85 }, ...extra };
}

export const SP_SPLIT = spirit('split', { compat: ['missile', 'orbit'], rule: { kind: 'split', countAdd: 2, damageMul: 0.5 } });
export const SP_BOUNCE = spirit('bounce', {});
export const SP_ORBIT = spirit('orbit', { form: true, rule: { kind: 'toOrbit', radius: 80, angularSpeed: 2, hitIntervalMs: 400 } });
export const SP_ZONE = spirit('zone', { compat: ['missile', 'area'], form: true, rule: { kind: 'toZone', lifetimeMs: 2000, tickMs: 500, damageMul: 0.5 } });
export const SP_ENLARGE = spirit('enlarge', { compat: ['area'], rule: { kind: 'enlarge', areaMul: 2, cooldownMul: 1.5 } });
export const SP_SWORD_SPEC = spirit('sword_spec', { specialistOf: 'sword' });
export const SP_COUNTER = spirit('counter', { compat: ['missile', 'area'], rule: { kind: 'counter', intervalMs: 1000, cooldownMul: 1.2 } });
export const SP_RETURN = spirit('return', { rule: { kind: 'returning', damageMul: 0.6 } });

function treasure(id: string, school: TreasureDef['school'], tier: TreasureDef['tier']): TreasureDef {
  return { id, name: id, school, tier, desc: '', innate: { name: 'test', desc: '' } };
}

export const TR_SWORD_FAN = treasure('sword_fan', 'sword', 'fan');
export const TR_SWORD_XIAN = treasure('sword_xian', 'sword', 'xian');
export const TR_SWORD_SHEN = treasure('sword_shen', 'sword', 'shen');
export const TR_BODY_FAN = treasure('body_fan', 'body', 'fan');

const byId = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((i) => [i.id, i]));

export const CATALOG_V4: ChoiceCatalogV4 = {
  techniques: byId([SWORD_CORE, SWORD_AUX1, SWORD_AUX2, SWORD_AUX3, SWORD_PASSIVE, BODY_CORE, BODY_AUX1, BODY_AUX2, BODY_AUX3, POISON_AUX, LINK_SWORD_BODY]),
  spirits: byId([SP_SPLIT, SP_BOUNCE, SP_ORBIT, SP_ZONE, SP_ENLARGE, SP_SWORD_SPEC]),
  treasures: byId([TR_SWORD_FAN, TR_SWORD_XIAN, TR_SWORD_SHEN, TR_BODY_FAN]),
  attributes: [{ id: 'attr', name: 'attr', desc: '', stats: { maxHp: 5 }, maxPicks: 2 }],
};
