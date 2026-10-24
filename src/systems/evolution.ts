// 本命仙器进化规则（见 docs/design.md 第 7 节）

import type { EvolutionDef } from '../data/evolutions';
import { levelOf, mainArtifacts, replaceArtifact, socketedIn, type Loadout } from './loadout';

/**
 * 返回第一个满足条件的进化：基础法宝在主位且已满级、指定器灵镶在它的辅孔里、钥匙功法 ≥1 层。
 * 是否开启了精英宝箱或宗门奖励由调用方判断。
 */
export function findEvolution(
  loadout: Loadout,
  evolutions: readonly EvolutionDef[],
  artifactMaxLevel: number,
): EvolutionDef | null {
  for (const evo of evolutions) {
    const base = mainArtifacts(loadout).find((a) => a.id === evo.base);
    if (!base || base.level < artifactMaxLevel || levelOf(loadout, 'technique', evo.key) < 1) continue;
    if (socketedIn(loadout, evo.base).some((a) => a.id === evo.spirit)) return evo;
  }
  return null;
}

/** 执行进化：基础法宝替换为本命仙器（1 级即满级），辅孔与器灵保留。之后散掉钥匙功法也不会退化 */
export function applyEvolution(loadout: Loadout, evo: EvolutionDef): Loadout {
  return replaceArtifact(loadout, evo.base, evo.result, 1);
}
