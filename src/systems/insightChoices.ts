// 顿悟三选一：从“新法宝 / 新功法 / 已有项升级”中抽取（见 docs/design.md 3.2 节）

import type { ArtifactDef } from '../data/artifacts/types';
import type { EvolutionDef } from '../data/evolutions';
import type { TechniqueDef } from '../data/techniques/types';
import { addItem, hasFreeSlot, levelOf, upgradeItem, type ItemKind, type Loadout } from './loadout';
import type { Rng } from './rng';

export type InsightChoice =
  | { type: 'new'; kind: ItemKind; id: string }
  | { type: 'upgrade'; kind: ItemKind; id: string }
  | { type: 'heal' };

export interface ChoiceCatalog {
  artifacts: Readonly<Record<string, ArtifactDef>>;
  techniques: Readonly<Record<string, TechniqueDef>>;
  evolutions: readonly EvolutionDef[];
  artifactMaxLevel: number;
  techniqueMaxLevel: number;
}

/** 列出当前所有可选项 */
export function listChoices(loadout: Loadout, catalog: ChoiceCatalog): InsightChoice[] {
  const pool: InsightChoice[] = [];
  // 已进化的基础法宝不能再次获得
  const evolvedBases = new Set(
    catalog.evolutions.filter((e) => levelOf(loadout, 'artifact', e.result) > 0).map((e) => e.base),
  );

  for (const item of loadout.artifacts) {
    const def = catalog.artifacts[item.id];
    if (def && !def.evolved && item.level < catalog.artifactMaxLevel) {
      pool.push({ type: 'upgrade', kind: 'artifact', id: item.id });
    }
  }
  for (const item of loadout.techniques) {
    if (item.level < catalog.techniqueMaxLevel) pool.push({ type: 'upgrade', kind: 'technique', id: item.id });
  }
  if (hasFreeSlot(loadout, 'artifact')) {
    for (const def of Object.values(catalog.artifacts)) {
      if (def.evolved || evolvedBases.has(def.id) || levelOf(loadout, 'artifact', def.id) > 0) continue;
      pool.push({ type: 'new', kind: 'artifact', id: def.id });
    }
  }
  if (hasFreeSlot(loadout, 'technique')) {
    for (const def of Object.values(catalog.techniques)) {
      if (levelOf(loadout, 'technique', def.id) > 0) continue;
      pool.push({ type: 'new', kind: 'technique', id: def.id });
    }
  }
  return pool;
}

/** 随机抽取最多 count 个互不相同的选项；没有可选项时返回回血兜底 */
export function rollChoices(loadout: Loadout, catalog: ChoiceCatalog, rng: Rng, count: number): InsightChoice[] {
  const pool = listChoices(loadout, catalog);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, count);
  return picked.length > 0 ? picked : [{ type: 'heal' }];
}

/** 应用选择，返回新配装（回血由调用方处理，配装不变） */
export function applyChoice(loadout: Loadout, choice: InsightChoice, catalog: ChoiceCatalog): Loadout {
  if (choice.type === 'heal') return loadout;
  if (choice.type === 'new') return addItem(loadout, choice.kind, choice.id);
  const max = choice.kind === 'artifact' ? catalog.artifactMaxLevel : catalog.techniqueMaxLevel;
  return upgradeItem(loadout, choice.kind, choice.id, max);
}

/** 卡片显示文字 */
export function describeChoice(
  choice: InsightChoice,
  loadout: Loadout,
  catalog: ChoiceCatalog,
  healAmount: number,
): { title: string; desc: string; badge: string } {
  if (choice.type === 'heal') return { title: '吐纳', desc: `回复 ${healAmount} 气血`, badge: '' };
  const def = choice.kind === 'artifact' ? catalog.artifacts[choice.id] : catalog.techniques[choice.id];
  const kindLabel = choice.kind === 'artifact' ? '法宝' : '功法';
  const name = def?.name ?? choice.id;
  const desc = def?.desc ?? '';
  if (choice.type === 'new') return { title: name, desc, badge: `新${kindLabel}` };
  const lv = levelOf(loadout, choice.kind, choice.id);
  return { title: name, desc, badge: `${kindLabel} ${lv}→${lv + 1}` };
}
