import { MAX_SUB_TECHNIQUES, TECHNIQUE_SLOTS, type RealmV4 } from '../../data/v4/progression';
import { TIER_PARAMS } from '../../data/v4/treasures';
import type { BranchDef, School, SpiritDefV4, TechniqueDef, TechniqueTag, TreasureDef } from '../../data/v4/types';
import { TECHNIQUE_MAX_LEVEL_V4 } from '../../data/v4/types';

// v4 局内构筑（纯数据，所有函数返回新对象）：路线、功法、斗法法宝与器灵、金丹分支
// 规则见 docs/design.md 第 5、8 节，docs/skeleton-v4.md 第 3 节

export interface OwnedTechniqueV4 {
  id: string;
  level: number;
}

/** 一个法宝槽：法宝 id 与镶在上面的器灵 id */
export interface TreasureSlot {
  id: string;
  spirits: readonly string[];
}

export type SecondPath = School | 'specialist';

export interface Build {
  main: School;
  /** 筑基时的选择：副修流派或本系专精；炼气期间为 undefined */
  second?: SecondPath;
  realm: RealmV4;
  /** 第 0 项为核心功法，不可替换 */
  techniques: readonly OwnedTechniqueV4[];
  /** 主修法宝；副修法宝只在选了副修后存在 */
  treasures: { main: TreasureSlot; sub?: TreasureSlot };
  /** 局内储备的器灵（孔位不足或暂时不兼容） */
  reserve: readonly string[];
  /** 金丹所选分支 */
  branch?: string;
  /** 已选的通用属性卡次数 */
  attributePicks: Readonly<Record<string, number>>;
}

/** 构筑依赖的内容表（单元测试可传入小型数据） */
export interface BuildCatalog {
  techniques: Readonly<Record<string, TechniqueDef>>;
  spirits: Readonly<Record<string, SpiritDefV4>>;
  treasures: Readonly<Record<string, TreasureDef>>;
}

export type SlotKey = 'main' | 'sub';

const REALM_ORDER: readonly RealmV4[] = ['lianqi', 'zhuji', 'jindan', 'yuanying'];

export function realmAtLeast(realm: RealmV4, min: RealmV4): boolean {
  return REALM_ORDER.indexOf(realm) >= REALM_ORDER.indexOf(min);
}

export function createBuild(main: School, coreId: string, treasureId: string): Build {
  return {
    main, realm: 'lianqi', techniques: [{ id: coreId, level: 1 }],
    treasures: { main: { id: treasureId, spirits: [] } }, reserve: [], attributePicks: {},
  };
}

export function isSpecialist(build: Build): boolean {
  return build.second === 'specialist';
}

/** 副修流派；未选或选了专精时为 undefined */
export function subSchool(build: Build): School | undefined {
  return build.second === undefined || build.second === 'specialist' ? undefined : build.second;
}

export function setRealm(build: Build, realm: RealmV4): Build {
  return { ...build, realm };
}

export function techniqueSlots(build: Build): number {
  return TECHNIQUE_SLOTS[build.realm];
}

/** 筑基时选择副修（赠送该系凡品法宝）或本系专精。只能选一次 */
export function chooseSecond(build: Build, second: SecondPath, subTreasureId?: string): Build {
  if (!realmAtLeast(build.realm, 'zhuji')) throw new Error('筑基前不能选择副修或专精');
  if (build.second !== undefined) throw new Error('已选择过路线');
  if (second === build.main) throw new Error('副修必须是不同流派；同系请选专精');
  if (second === 'specialist') return { ...build, second };
  if (!subTreasureId) throw new Error('副修需要赠送法宝');
  return { ...build, second, treasures: { ...build.treasures, sub: { id: subTreasureId, spirits: [] } } };
}

export function techniqueLevel(build: Build, id: string): number {
  return build.techniques.find((t) => t.id === id)?.level ?? 0;
}

function subTechniqueCount(build: Build, catalog: BuildCatalog): number {
  const sub = subSchool(build);
  return build.techniques.filter((t) => {
    const def = catalog.techniques[t.id];
    return def !== undefined && (def.role === 'link' || def.school === sub);
  }).length;
}

/** 不能学习时返回原因；可以学习时返回 null */
export function learnBlocker(build: Build, def: TechniqueDef, catalog: BuildCatalog): string | null {
  if (techniqueLevel(build, def.id) > 0) return '已学会';
  if (def.role === 'core') return '核心功法只能开局获得';
  if (build.techniques.length >= techniqueSlots(build)) return '功法槽已满';
  const sub = subSchool(build);
  if (def.role === 'link') {
    if (!def.link || def.link.main !== build.main || def.link.sub !== sub) return '主副组合不符';
  } else if (def.school !== build.main && def.school !== sub) {
    return '不属于主修或副修流派';
  }
  if (def.role === 'link' || (sub !== undefined && def.school === sub)) {
    if (subTechniqueCount(build, catalog) >= MAX_SUB_TECHNIQUES) return '副修功法已达上限';
  }
  return null;
}

export function learnTechnique(build: Build, def: TechniqueDef, catalog: BuildCatalog): Build {
  const blocker = learnBlocker(build, def, catalog);
  if (blocker) throw new Error(`${def.id}: ${blocker}`);
  return autoResocket({ ...build, techniques: [...build.techniques, { id: def.id, level: 1 }] }, catalog);
}

export function upgradeTechnique(build: Build, id: string): Build {
  const level = techniqueLevel(build, id);
  if (level === 0) throw new Error(`未学会: ${id}`);
  if (level >= TECHNIQUE_MAX_LEVEL_V4) throw new Error(`已满层: ${id}`);
  return { ...build, techniques: build.techniques.map((t) => (t.id === id ? { ...t, level: t.level + 1 } : t)) };
}

/** 金丹选择核心功法分支：只能选一次，专精分支只有专精能选 */
export function chooseBranch(build: Build, branch: BranchDef): Build {
  if (!realmAtLeast(build.realm, 'jindan')) throw new Error('金丹前不能选择分支');
  if (build.branch !== undefined) throw new Error('已选择过分支');
  if (branch.school !== build.main) throw new Error('分支不属于主修');
  if (branch.specialistOnly && !isSpecialist(build)) throw new Error('专精分支只有专精能选');
  return { ...build, branch: branch.id };
}

// —— 法宝与器灵 ——

export function slotSchool(build: Build, key: SlotKey): School | undefined {
  return key === 'main' ? build.main : subSchool(build);
}

/** 某个流派的功法放在哪个法宝槽上 */
export function slotForSchool(build: Build, school: School): SlotKey | undefined {
  if (school === build.main) return 'main';
  if (school === subSchool(build) && build.treasures.sub) return 'sub';
  return undefined;
}

export function socketCount(slot: TreasureSlot, catalog: BuildCatalog): number {
  const def = catalog.treasures[slot.id];
  return def ? TIER_PARAMS[def.tier].sockets : 0;
}

/** 该槽对应流派的已学功法标签（联动功法按其副修流派算） */
function slotTags(build: Build, key: SlotKey, catalog: BuildCatalog): Set<TechniqueTag> {
  const school = slotSchool(build, key);
  const tags = new Set<TechniqueTag>();
  for (const t of build.techniques) {
    const def = catalog.techniques[t.id];
    const owner = def?.role === 'link' ? def.link?.sub : def?.school;
    if (def && owner === school) def.tags.forEach((tag) => tags.add(tag));
  }
  return tags;
}

/** 器灵不能镶在该槽时返回原因（显示在卡面上）；可以时返回 null */
export function socketBlocker(build: Build, key: SlotKey, spiritId: string, catalog: BuildCatalog): string | null {
  const slot = build.treasures[key];
  const spirit = catalog.spirits[spiritId];
  if (!slot || !spirit) return '没有对应法宝';
  if (spirit.specialistOf !== undefined && !(isSpecialist(build) && spirit.specialistOf === build.main)) return '只在专精时生效';
  if (slot.spirits.includes(spiritId)) return '同一法宝不能重复镶嵌';
  if (slot.spirits.length >= socketCount(slot, catalog)) return '器灵孔已满';
  if (spirit.form && slot.spirits.some((id) => catalog.spirits[id]?.form)) return '已有主要形态器灵';
  const tags = slotTags(build, key, catalog);
  if (!spirit.compat.some((tag) => tags.has(tag))) return '没有适配的功法';
  return null;
}

function slotKeys(build: Build): SlotKey[] {
  return build.treasures.sub ? ['main', 'sub'] : ['main'];
}

function withSlot(build: Build, key: SlotKey, slot: TreasureSlot): Build {
  return { ...build, treasures: { ...build.treasures, [key]: slot } };
}

/** 获得一个器灵：自动镶到第一个能镶的法宝上，否则放入储备 */
export function addSpirit(build: Build, spiritId: string, catalog: BuildCatalog): { build: Build; placed: SlotKey | null } {
  if (ownsSpirit(build, spiritId)) throw new Error(`已拥有器灵: ${spiritId}`);
  for (const key of slotKeys(build)) {
    if (socketBlocker(build, key, spiritId, catalog) === null) {
      const slot = build.treasures[key]!;
      return { build: withSlot(build, key, { ...slot, spirits: [...slot.spirits, spiritId] }), placed: key };
    }
  }
  return { build: { ...build, reserve: [...build.reserve, spiritId] }, placed: null };
}

export function ownsSpirit(build: Build, spiritId: string): boolean {
  return build.reserve.includes(spiritId) || slotKeys(build).some((k) => build.treasures[k]!.spirits.includes(spiritId));
}

/** 把储备里的器灵尽量镶回空孔（学会新功法、换法宝后调用） */
export function autoResocket(build: Build, catalog: BuildCatalog): Build {
  let result: Build = { ...build, reserve: [] };
  for (const id of build.reserve) result = addSpirit(result, id, catalog).build;
  return result;
}

/**
 * 换装：同流派槽位换上新法宝，旧法宝直接移除（不产出任何东西），
 * 旧法宝上的器灵按原顺序迁移，放不下的进入储备。
 */
export function equipTreasure(build: Build, treasureId: string, catalog: BuildCatalog): Build {
  const def = catalog.treasures[treasureId];
  if (!def) throw new Error(`未知法宝: ${treasureId}`);
  const key = slotForSchool(build, def.school);
  if (!key) throw new Error(`没有 ${def.school} 法宝槽`);
  const old = build.treasures[key]!;
  let result = withSlot(build, key, { id: treasureId, spirits: [] });
  const overflow: string[] = [];
  // 先迁回同一槽位，放不下的进入储备，再统一尝试补孔
  for (const id of old.spirits) {
    if (socketBlocker(result, key, id, catalog) === null) {
      const slot = result.treasures[key]!;
      result = withSlot(result, key, { ...slot, spirits: [...slot.spirits, id] });
    } else {
      overflow.push(id);
    }
  }
  return autoResocket({ ...result, reserve: [...overflow, ...build.reserve] }, catalog);
}

/** 影响某部功法的器灵：所在法宝对应流派的器灵（联动功法按其副修流派） */
export function spiritsFor(build: Build, def: TechniqueDef, catalog: BuildCatalog): SpiritDefV4[] {
  const school = def.role === 'link' ? def.link?.sub : def.school;
  const key = school === undefined ? undefined : slotForSchool(build, school);
  if (!key) return [];
  return build.treasures[key]!.spirits.flatMap((id) => (catalog.spirits[id] ? [catalog.spirits[id]] : []));
}

export function pickAttribute(build: Build, id: string): Build {
  return { ...build, attributePicks: { ...build.attributePicks, [id]: (build.attributePicks[id] ?? 0) + 1 } };
}
