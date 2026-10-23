// 本命仙器进化表（见 docs/design.md 第 7 节）
// 条件：基础法宝满 8 级 + 钥匙功法 ≥1 层 + 开启精英宝箱或宗门宝箱

export interface EvolutionDef {
  /** 基础法宝 id */
  base: string;
  /** 钥匙功法 id */
  key: string;
  /** 进化后的本命仙器 id */
  result: string;
}

// 待 M2 进化任务填充，例如 { base: 'qinggang_sword', key: 'qingxiao_sword_art', result: 'gengjin_sword_array' }
export const EVOLUTIONS: readonly EvolutionDef[] = [];
