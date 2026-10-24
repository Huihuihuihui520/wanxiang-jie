import type { ArtifactDef } from '../../src/data/artifacts/types';
import type { EvolutionDef } from '../../src/data/evolutions';
import type { TechniqueDef } from '../../src/data/techniques/types';
import type { ChoiceCatalog } from '../../src/systems/insightChoices';

// 单元测试专用的小型数据，避免测试随正式数值变化而失效

const projectile = { kind: 'projectile', damage: 1, cooldownMs: 100, count: 1, pierce: 0, speed: 1, range: 1, spreadRad: 0 } as const;

function artifact(id: string, extra: Partial<ArtifactDef> = {}): ArtifactDef {
  return { id, name: id, school: 'sword', desc: '', tags: ['sword'], color: 0, levels: Array(8).fill(projectile), ...extra };
}

export const A1 = artifact('a1');
export const A2 = artifact('a2');
export const A3 = artifact('a3');
export const EVO = artifact('evo', { evolved: true, levels: [projectile] });

export const T1: TechniqueDef = { id: 't1', name: 't1', school: 'general', desc: '', perLevel: { damagePct: 0.1 } };
export const T2: TechniqueDef = { id: 't2', name: 't2', school: 'general', desc: '', perLevel: { maxHp: 10 } };
export const KEY: TechniqueDef = { id: 'key', name: 'key', school: 'sword', desc: '', perLevel: { critChance: 0.05 } };

export const EVOLUTION: EvolutionDef = { base: 'a1', spirit: 'a2', key: 'key', result: 'evo' };

export const CATALOG: ChoiceCatalog = {
  artifacts: { a1: A1, a2: A2, a3: A3, evo: EVO },
  techniques: { t1: T1, t2: T2, key: KEY },
  evolutions: [EVOLUTION],
  artifactMaxLevel: 8,
  techniqueMaxLevel: 5,
};
