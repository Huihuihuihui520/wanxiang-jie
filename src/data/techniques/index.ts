import type { TechniqueDef } from '../types';
import { BODY_TECHNIQUES, BENGSHAN_FIST } from './body';
import { POISON_TECHNIQUES, WANZHANG_POISON_ART } from './poison';
import { SWORD_TECHNIQUES, TAIBAI_SWORD_ART } from './sword';

// 功法总表（docs/techniques-v4.md 第 2 版）。各流派的功法分别写在 sword.ts、body.ts、poison.ts

export * from './body';
export * from './poison';
export * from './sword';

export const TECHNIQUES_V4: Readonly<Record<string, TechniqueDef>> = Object.fromEntries(
  [...SWORD_TECHNIQUES, ...BODY_TECHNIQUES, ...POISON_TECHNIQUES].map((t) => [t.id, t]),
);

/** 各系核心功法 id */
export const CORE_TECHNIQUE: Readonly<Record<TechniqueDef['school'], string>> = {
  sword: TAIBAI_SWORD_ART.id,
  body: BENGSHAN_FIST.id,
  poison: WANZHANG_POISON_ART.id,
};

/** 副修毒的毒来源编号；功法的毒来源从 1 开始按表中顺序编号（最多 16 种，见 poison.ts） */
export const SUB_POISON_SOURCE = 0;

export const POISON_SOURCE_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  Object.values(TECHNIQUES_V4).filter((t) => t.levels.some((l) => l.poison)).map((t, i) => [t.id, i + 1]),
);
