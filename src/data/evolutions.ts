// 本命仙器进化表（见 docs/design.md 第 7 节）
// 条件：主位上的基础法宝满级 + 其辅孔里镶着指定器灵 + 钥匙功法 ≥1 层 + 开启精英宝箱或宗门奖励

export interface EvolutionDef {
  /** 基础法宝 id */
  base: string;
  /** 钥匙功法 id */
  key: string;
  /** 必须镶在基础法宝辅孔里的器灵（法宝 id，任意等级） */
  spirit: string;
  /** 进化后的本命仙器 id */
  result: string;
}

export const EVOLUTIONS: readonly EvolutionDef[] = [
  { base: 'qinggang_sword', spirit: 'liuguang_sword_box', key: 'qingxiao_sword_art', result: 'gengjin_sword_array' },
  { base: 'zhenyue_ruler', spirit: 'handi_hammer', key: 'jiuzhuan_body_art', result: 'bumie_ruler' },
];
