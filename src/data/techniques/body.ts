import type { TechniqueDef } from './types';

// 体修功法

export const JIUZHUAN_BODY_ART: TechniqueDef = {
  id: 'jiuzhuan_body_art',
  name: '《九转金身诀》',
  school: 'body',
  desc: '每层气血上限 +25、减伤 4%',
  perLevel: { maxHp: 25, damageReductionPct: 0.04 },
};

export const TONGPI_ART: TechniqueDef = {
  id: 'tongpi_art',
  name: '《铜皮铁骨》',
  school: 'body',
  desc: '每层减伤 6%、每秒回血 0.5',
  perLevel: { damageReductionPct: 0.06, regenPerSec: 0.5 },
};

export const MANXIANG_ART: TechniqueDef = {
  id: 'manxiang_art',
  name: '《蛮象冲撞》',
  school: 'body',
  desc: '每层碰撞伤敌 8/秒、移速 +3%',
  perLevel: { contactDps: 8, moveSpeedPct: 0.03 },
};

export const QIXUE_ART: TechniqueDef = {
  id: 'qixue_art',
  name: '《气血如龙》',
  school: 'body',
  desc: '每层气血上限 +30、每秒回血 1',
  perLevel: { maxHp: 30, regenPerSec: 1 },
};

export const BODY_TECHNIQUES: readonly TechniqueDef[] = [
  JIUZHUAN_BODY_ART,
  TONGPI_ART,
  MANXIANG_ART,
  QIXUE_ART,
];
