// 局内配装：已装备的法宝与功法、槽位（纯数据，所有函数返回新对象）

export interface OwnedItem {
  id: string;
  level: number;
}

export interface Loadout {
  artifacts: readonly OwnedItem[];
  techniques: readonly OwnedItem[];
  artifactSlots: number;
  techniqueSlots: number;
}

export type ItemKind = 'artifact' | 'technique';

export function createLoadout(artifactSlots: number, techniqueSlots: number, startingArtifactId: string): Loadout {
  return { artifacts: [{ id: startingArtifactId, level: 1 }], techniques: [], artifactSlots, techniqueSlots };
}

function listOf(loadout: Loadout, kind: ItemKind): readonly OwnedItem[] {
  return kind === 'artifact' ? loadout.artifacts : loadout.techniques;
}

function withList(loadout: Loadout, kind: ItemKind, list: readonly OwnedItem[]): Loadout {
  return kind === 'artifact' ? { ...loadout, artifacts: list } : { ...loadout, techniques: list };
}

/** 当前等级，未拥有返回 0 */
export function levelOf(loadout: Loadout, kind: ItemKind, id: string): number {
  return listOf(loadout, kind).find((i) => i.id === id)?.level ?? 0;
}

export function hasFreeSlot(loadout: Loadout, kind: ItemKind): boolean {
  const slots = kind === 'artifact' ? loadout.artifactSlots : loadout.techniqueSlots;
  return listOf(loadout, kind).length < slots;
}

/** 装入新项目（1 级）。已拥有或无空槽时抛错，调用方应先检查 */
export function addItem(loadout: Loadout, kind: ItemKind, id: string): Loadout {
  if (levelOf(loadout, kind, id) > 0) throw new Error(`已拥有: ${id}`);
  if (!hasFreeSlot(loadout, kind)) throw new Error(`槽位已满: ${kind}`);
  return withList(loadout, kind, [...listOf(loadout, kind), { id, level: 1 }]);
}

/** 升级已拥有的项目。未拥有或已达 maxLevel 时抛错 */
export function upgradeItem(loadout: Loadout, kind: ItemKind, id: string, maxLevel: number): Loadout {
  const current = levelOf(loadout, kind, id);
  if (current === 0) throw new Error(`未拥有: ${id}`);
  if (current >= maxLevel) throw new Error(`已满级: ${id}`);
  return withList(
    loadout,
    kind,
    listOf(loadout, kind).map((i) => (i.id === id ? { id, level: i.level + 1 } : i)),
  );
}

/** 把法宝替换为另一件（用于进化），保留槽位位置 */
export function replaceArtifact(loadout: Loadout, fromId: string, toId: string, level: number): Loadout {
  if (levelOf(loadout, 'artifact', fromId) === 0) throw new Error(`未拥有: ${fromId}`);
  return { ...loadout, artifacts: loadout.artifacts.map((i) => (i.id === fromId ? { id: toId, level } : i)) };
}
