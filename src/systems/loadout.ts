// 局内配装：已装备的法宝与功法、槽位（纯数据，所有函数返回新对象）

export interface OwnedItem {
  id: string;
  level: number;
}

/** 法宝：不填 host 表示在主位；填了表示镶在该主位法宝的辅孔里（作为器灵） */
export interface OwnedArtifact extends OwnedItem {
  /** 所在主位法宝的 id */
  host?: string;
  /** 主位法宝的辅孔数；不填时取 Loadout.socketsPerMain */
  sockets?: number;
}

export interface Loadout {
  /** 主位与辅孔里的全部法宝，主位的先后顺序即槽位顺序 */
  artifacts: readonly OwnedArtifact[];
  techniques: readonly OwnedItem[];
  /** 主位数 */
  artifactSlots: number;
  techniqueSlots: number;
  /** 每个主位默认的辅孔数，缺省为 0 */
  socketsPerMain?: number;
}

export type ItemKind = 'artifact' | 'technique';

export function createLoadout(
  artifactSlots: number, techniqueSlots: number, startingArtifactId: string, socketsPerMain = 0,
): Loadout {
  return { artifacts: [{ id: startingArtifactId, level: 1 }], techniques: [], artifactSlots, techniqueSlots, socketsPerMain };
}

/** 主位上的法宝，按槽位顺序 */
export function mainArtifacts(loadout: Loadout): OwnedArtifact[] {
  return loadout.artifacts.filter((a) => a.host === undefined);
}

/** 镶在某个主位法宝辅孔里的法宝 */
export function socketedIn(loadout: Loadout, hostId: string): OwnedArtifact[] {
  return loadout.artifacts.filter((a) => a.host === hostId);
}

/** 主位法宝的辅孔总数 */
export function socketCapacity(loadout: Loadout, main: OwnedArtifact): number {
  return main.sockets ?? loadout.socketsPerMain ?? 0;
}

/** 还有空辅孔的主位法宝 id，按槽位顺序 */
export function freeSocketHosts(loadout: Loadout): string[] {
  return mainArtifacts(loadout)
    .filter((m) => socketedIn(loadout, m.id).length < socketCapacity(loadout, m))
    .map((m) => m.id);
}

/** 把新法宝（1 级）镶入指定主位法宝的辅孔。已拥有、宿主不在主位或辅孔已满时抛错 */
export function socketArtifact(loadout: Loadout, id: string, hostId: string): Loadout {
  if (levelOf(loadout, 'artifact', id) > 0) throw new Error(`已拥有: ${id}`);
  if (!freeSocketHosts(loadout).includes(hostId)) throw new Error(`没有空辅孔: ${hostId}`);
  return { ...loadout, artifacts: [...loadout.artifacts, { id, level: 1, host: hostId }] };
}

/** 主位法宝增加一个辅孔，不超过 max（已达上限时辅孔数不变） */
export function addSocket(loadout: Loadout, hostId: string, max: number): Loadout {
  return {
    ...loadout,
    artifacts: loadout.artifacts.map((a) => {
      if (a.id !== hostId || a.host !== undefined) return a;
      return { ...a, sockets: Math.min(max, socketCapacity(loadout, a) + 1) };
    }),
  };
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

/** 法宝看主位是否有空，功法看功法槽是否有空 */
export function hasFreeSlot(loadout: Loadout, kind: ItemKind): boolean {
  if (kind === 'artifact') return mainArtifacts(loadout).length < loadout.artifactSlots;
  return loadout.techniques.length < loadout.techniqueSlots;
}

/** 装入新项目（1 级；法宝放入主位）。已拥有或无空槽时抛错，调用方应先检查 */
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
    listOf(loadout, kind).map((i) => (i.id === id ? { ...i, level: i.level + 1 } : i)),
  );
}

/** 把法宝替换为另一件（用于进化），保留槽位位置、辅孔数与辅孔里的器灵 */
export function replaceArtifact(loadout: Loadout, fromId: string, toId: string, level: number): Loadout {
  if (levelOf(loadout, 'artifact', fromId) === 0) throw new Error(`未拥有: ${fromId}`);
  return {
    ...loadout,
    artifacts: loadout.artifacts.map((i) => {
      if (i.id === fromId) return { ...i, id: toId, level };
      return i.host === fromId ? { ...i, host: toId } : i;
    }),
  };
}
