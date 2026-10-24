import type { TechniqueDef } from './types';

// 体修功法

export const JIUZHUAN_BODY_ART: TechniqueDef = {
  id: 'jiuzhuan_body_art',
  name: '《九转金身诀》',
  school: 'body',
  desc: '每层减伤 5%，受击时推进所有法宝冷却',
  perLevel: { damageReductionPct: 0.05 },
  triggers: [{ on: 'hurt', cooldownMs: 500, effect: { kind: 'advanceCooldowns', msPerLevel: 200 } }],
};

export const TONGPI_ART: TechniqueDef = {
  id: 'tongpi_art',
  name: '《铜皮铁骨》',
  school: 'body',
  desc: '受击时反震周围一百二十像素内的敌人',
  perLevel: {},
  triggers: [{ on: 'hurt', cooldownMs: 600, effect: { kind: 'shockwave', radius: 120, damagePerLevel: 15, tags: ['blunt'] } }],
};

export const MANXIANG_ART: TechniqueDef = {
  id: 'manxiang_art',
  name: '《蛮象冲撞》',
  school: 'body',
  desc: '每层碰撞伤敌 8/秒、移速 +3%',
  perLevel: { contactDps: 8, moveSpeedPct: 0.03 },
};

export const BUDONG_MINGWANG_ART: TechniqueDef = {
  id: 'budong_mingwang_art',
  name: '《不动明王身》',
  school: 'body',
  desc: '气血越厚，出手越重',
  perLevel: { hpToDamagePct: 0.04, maxHp: 10 },
};

export const ZHENYUE_JIN_ART: TechniqueDef = {
  id: 'zhenyue_jin_art',
  name: '《震岳劲》',
  school: 'body',
  desc: '重击破甲之敌引发震荡',
  perLevel: {},
  triggers: [
    {
      on: 'hit',
      when: { sourceTag: 'blunt', targetStatus: 'armorBreak' },
      cooldownMs: 500,
      effect: {
        kind: 'shockwave',
        radius: 80,
        damagePerLevel: 10,
        tags: ['blunt'],
      },
    },
  ],
};

export const XUEZHAN_ART: TechniqueDef = {
  id: 'xuezhan_art',
  name: '《血战》',
  school: 'body',
  desc: '每次击杀回复气血',
  perLevel: {},
  triggers: [
    {
      on: 'kill',
      cooldownMs: 200,
      effect: { kind: 'heal', amountPerLevel: 1 },
    },
  ],
};

export const BODY_TECHNIQUES: readonly TechniqueDef[] = [
  JIUZHUAN_BODY_ART,
  TONGPI_ART,
  MANXIANG_ART,
  BUDONG_MINGWANG_ART,
  ZHENYUE_JIN_ART,
  XUEZHAN_ART,
];
