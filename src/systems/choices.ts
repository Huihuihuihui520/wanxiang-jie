import type { AttributeCardDef, SpiritDefV4 } from '../data/types';
import { TECHNIQUE_MAX_LEVEL_V4 } from '../data/types';
import type { Rng } from './rng';
import {
  addSpirit, isSpecialist, learnBlocker, learnTechnique, ownsSpirit, pickAttribute, realmAtLeast, socketBlocker, subSchool,
  upgradeTechnique, type Build, type BuildCatalog, type SlotKey,
} from './build';

// 升级三选一（design.md 3.1、8.2 节；骨架方案 5 节 2A、4A）
// 卡池：学新功法、功法升层、器灵（筑基后）、通用属性卡；全部用完时只剩回血

export type ChoiceV4 =
  | { kind: 'learn'; id: string }
  | { kind: 'upgrade'; id: string }
  | { kind: 'spirit'; id: string }
  | { kind: 'attribute'; id: string }
  | { kind: 'heal' };

export interface ChoiceCatalogV4 extends BuildCatalog {
  attributes: readonly AttributeCardDef[];
}

/** 权重初值：升层最常见，新功法其次，器灵与属性卡较少 */
export const CHOICE_WEIGHTS = {
  upgrade: 3,
  learnMain: 2,
  learnSub: 1.5,
  learnLink: 1,
  spirit: 1,
  attribute: 0.5,
} as const;

/** 器灵是否会出现在卡池里：筑基后、未拥有、专精器灵只给对应专精，并且现在就有法宝能镶上（孔满或不兼容时不出现） */
export function spiritOffered(build: Build, spirit: SpiritDefV4, catalog: BuildCatalog): boolean {
  if (!realmAtLeast(build.realm, 'zhuji') || ownsSpirit(build, spirit.id)) return false;
  if (spirit.specialistOf !== undefined && !(isSpecialist(build) && spirit.specialistOf === build.main)) return false;
  const slots: SlotKey[] = build.treasures.sub ? ['main', 'sub'] : ['main'];
  return slots.some((key) => socketBlocker(build, key, spirit.id, catalog) === null);
}

/** 当前所有可选项及其权重 */
export function listChoicesV4(build: Build, catalog: ChoiceCatalogV4): { choice: ChoiceV4; weight: number }[] {
  const out: { choice: ChoiceV4; weight: number }[] = [];
  for (const t of build.techniques) {
    if (t.level < TECHNIQUE_MAX_LEVEL_V4) out.push({ choice: { kind: 'upgrade', id: t.id }, weight: CHOICE_WEIGHTS.upgrade });
  }
  const sub = subSchool(build);
  for (const def of Object.values(catalog.techniques)) {
    if (learnBlocker(build, def, catalog) !== null) continue;
    const weight = def.role === 'link' ? CHOICE_WEIGHTS.learnLink : def.school === sub ? CHOICE_WEIGHTS.learnSub : CHOICE_WEIGHTS.learnMain;
    out.push({ choice: { kind: 'learn', id: def.id }, weight });
  }
  for (const spirit of Object.values(catalog.spirits)) {
    if (spiritOffered(build, spirit, catalog)) out.push({ choice: { kind: 'spirit', id: spirit.id }, weight: CHOICE_WEIGHTS.spirit });
  }
  for (const card of catalog.attributes) {
    if ((build.attributePicks[card.id] ?? 0) < card.maxPicks) {
      out.push({ choice: { kind: 'attribute', id: card.id }, weight: CHOICE_WEIGHTS.attribute });
    }
  }
  return out;
}

/** 按权重不放回地抽 count 个；没有任何可选项时只给回血 */
export function rollChoicesV4(build: Build, catalog: ChoiceCatalogV4, rng: Rng, count = 3): ChoiceV4[] {
  const pool = listChoicesV4(build, catalog);
  if (pool.length === 0) return [{ kind: 'heal' }];
  const picked: ChoiceV4[] = [];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce((sum, c) => sum + c.weight, 0);
    let roll = rng() * total;
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll < 0) { index = i; break; }
    }
    picked.push(pool[index].choice);
    pool.splice(index, 1);
  }
  return picked;
}

export interface AppliedChoice {
  build: Build;
  /** 器灵镶到了哪个法宝；null 表示进入储备 */
  spiritPlaced?: SlotKey | null;
  /** 回血量（只有 heal 选项） */
  heal?: number;
}

export function applyChoiceV4(build: Build, choice: ChoiceV4, catalog: ChoiceCatalogV4, healAmount: number): AppliedChoice {
  switch (choice.kind) {
    case 'learn': {
      const def = catalog.techniques[choice.id];
      if (!def) throw new Error(`未知功法: ${choice.id}`);
      return { build: learnTechnique(build, def, catalog) };
    }
    case 'upgrade':
      return { build: upgradeTechnique(build, choice.id) };
    case 'spirit': {
      const result = addSpirit(build, choice.id, catalog);
      return { build: result.build, spiritPlaced: result.placed };
    }
    case 'attribute':
      return { build: pickAttribute(build, choice.id) };
    case 'heal':
      return { build, heal: healAmount };
  }
}

/** 三选一卡面文字（纯函数，场景只负责绘制） */
export interface ChoiceText {
  title: string;
  badge: string;
  desc: string;
}

export function describeChoiceV4(build: Build, choice: ChoiceV4, catalog: ChoiceCatalogV4, healAmount: number): ChoiceText {
  switch (choice.kind) {
    case 'learn': {
      const def = catalog.techniques[choice.id];
      const badge = def?.role === 'link' ? '联动功法' : def?.school === subSchool(build) ? '副修功法' : '新功法';
      return { title: def?.name ?? choice.id, badge, desc: def?.desc ?? '' };
    }
    case 'upgrade': {
      const def = catalog.techniques[choice.id];
      const level = build.techniques.find((t) => t.id === choice.id)?.level ?? 0;
      return { title: def?.name ?? choice.id, badge: `第 ${level}→${level + 1} 层`, desc: def?.desc ?? '' };
    }
    case 'spirit': {
      const spirit = catalog.spirits[choice.id];
      const placed = addSpirit(build, choice.id, catalog).placed;
      const where = placed === 'main' ? '镶在主修法宝上' : placed === 'sub' ? '镶在副修法宝上' : '暂无可用孔位，放入储备';
      return { title: `器灵 · ${spirit?.name ?? choice.id}`, badge: spirit?.form ? '器灵 · 形态' : '器灵', desc: `${spirit?.desc ?? ''}\n${where}` };
    }
    case 'attribute': {
      const card = catalog.attributes.find((c) => c.id === choice.id);
      const picks = build.attributePicks[choice.id] ?? 0;
      return { title: card?.name ?? choice.id, badge: `属性 ${picks}/${card?.maxPicks ?? 0}`, desc: card?.desc ?? '' };
    }
    case 'heal':
      return { title: '吐纳', badge: '调息', desc: `回复 ${healAmount} 点气血` };
  }
}
