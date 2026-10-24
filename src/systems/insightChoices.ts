// 顿悟三选一：从“新法宝 / 新功法 / 已有项升级”中抽取（见 docs/design.md 3.2 节）

import type { ArtifactDef } from '../data/artifacts/types';
import type { EvolutionDef } from '../data/evolutions';
import { INSIGHT_WEIGHTS, type InsightWeights } from '../data/insight';
import type { TechniqueDef } from '../data/techniques/types';
import type { School } from '../data/types';
import { addItem, freeSocketHosts, hasFreeSlot, levelOf, socketArtifact, upgradeItem, type ItemKind, type Loadout } from './loadout';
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
  // 主位或辅孔有空位时都可以获得新法宝；放到哪里由玩家在顿悟时选择（applyChoice 的 host）
  if (hasFreeSlot(loadout, 'artifact') || freeSocketHosts(loadout).length > 0) {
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

/** 升级固定加权；新项目根据已装备的同流派项目数量加权，通用流派除外。 */
export function choiceWeight(
  choice: InsightChoice, loadout: Loadout, catalog: ChoiceCatalog, weights: InsightWeights,
): number {
  if (choice.type === 'upgrade') return weights.upgrade;
  if (choice.type === 'heal') return weights.newBase;
  const def = choice.kind === 'artifact' ? catalog.artifacts[choice.id] : catalog.techniques[choice.id];
  if (!def || def.school === 'general') return weights.newBase;
  const sameSchool = loadout.artifacts.filter((item) => catalog.artifacts[item.id]?.school === def.school).length
    + loadout.techniques.filter((item) => catalog.techniques[item.id]?.school === def.school).length;
  return weights.newBase + weights.perSameSchool * sameSchool;
}

/** 按权重不放回抽取最多 count 个选项；没有可选项时返回回血兜底。 */
export function rollChoices(
  loadout: Loadout, catalog: ChoiceCatalog, rng: Rng, count: number, weights: InsightWeights = INSIGHT_WEIGHTS,
  focus?: { school: School; bonus: number },
): InsightChoice[] {
  const pool = listChoices(loadout, catalog).map((choice) => {
    const def = choice.type === 'heal' ? undefined
      : choice.kind === 'artifact' ? catalog.artifacts[choice.id] : catalog.techniques[choice.id];
    const bonus = focus && def?.school === focus.school ? focus.bonus : 0;
    return { choice, weight: Math.max(0, choiceWeight(choice, loadout, catalog, weights) + bonus) };
  });
  const picked: InsightChoice[] = [];
  while (pool.length > 0 && picked.length < count) {
    const total = pool.reduce((sum, item) => sum + item.weight, 0);
    if (total <= 0) break;
    let ticket = rng() * total;
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      ticket -= pool[i].weight;
      if (ticket < 0) { index = i; break; }
    }
    picked.push(pool.splice(index, 1)[0].choice);
  }
  return picked.length > 0 ? picked : [{ type: 'heal' }];
}

/** 新法宝可选择的主位与辅孔宿主，不修改配装。 */
export function placementOptions(loadout: Loadout): { main: boolean; hosts: string[] } {
  return { main: hasFreeSlot(loadout, 'artifact'), hosts: freeSocketHosts(loadout) };
}

/** 新法宝的默认去处：主位有空放主位，否则镶入第一个有空辅孔的主法宝 */
export function defaultPlacement(loadout: Loadout): { host?: string } {
  return hasFreeSlot(loadout, 'artifact') ? {} : { host: freeSocketHosts(loadout)[0] };
}

/**
 * 应用选择，返回新配装（回血由调用方处理，配装不变）。
 * 新法宝传入 host 表示镶入该主法宝的辅孔，不传则按 defaultPlacement 放置。
 */
export function applyChoice(
  loadout: Loadout, choice: InsightChoice, catalog: ChoiceCatalog, placement: { host?: string } = defaultPlacement(loadout),
): Loadout {
  if (choice.type === 'heal') return loadout;
  if (choice.type === 'new' && choice.kind === 'artifact' && placement.host !== undefined) {
    return socketArtifact(loadout, choice.id, placement.host);
  }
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
  const name = def?.name ?? choice.id;
  if (choice.kind === 'technique') {
    const desc = def?.desc ?? '';
    if (choice.type === 'new') return { title: name, desc, badge: '新功法' };
    const lv = levelOf(loadout, 'technique', choice.id);
    return { title: name, desc, badge: `功法 ${lv}→${lv + 1}` };
  }
  const artifact = catalog.artifacts[choice.id];
  const spirit = `器灵【${artifact?.spirit?.name ?? '无'}】：${artifact?.spirit?.desc ?? '无器灵效果'}`;
  const owned = loadout.artifacts.find((a) => a.id === choice.id);
  const socketed = choice.type === 'new' ? defaultPlacement(loadout).host !== undefined : owned?.host !== undefined;
  const desc = `主位：${artifact?.desc ?? ''}\n${spirit}`;
  if (choice.type === 'new') {
    const host = defaultPlacement(loadout).host;
    return { title: name, desc, badge: host ? `新法宝 · 镶入${catalog.artifacts[host]?.name ?? host}` : '新法宝 · 主位' };
  }
  const lv = owned?.level ?? 0;
  return { title: name, desc, badge: `${socketed ? '器灵' : '法宝'} ${lv}→${lv + 1}` };
}
