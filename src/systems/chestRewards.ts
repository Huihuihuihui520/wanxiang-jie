import { CHEST_V4 } from '../data/run';
import { TIERS, type Tier } from '../data/types';
import { spiritOffered } from './choices';
import { equipTreasure, realmAtLeast, slotForSchool, type Build, type BuildCatalog, type SlotKey } from './build';
import type { Rng } from './rng';

// 精英宝箱（design.md 8.1、8.3 节）：只出法宝或器灵。法宝按境界开放高阶；器灵沿用三选一的出现条件
// 换装前先预览：哪些器灵随法宝迁移、哪些进入储备；确认后才替换，旧法宝直接移除

export type ChestOffer = { kind: 'treasure'; id: string } | { kind: 'spirit'; id: string };

/** 法宝能否出现在宝箱里：有对应流派的法宝槽、境界达到品阶门槛、不是当前装备、品阶不低于当前法宝 */
export function treasureOffered(build: Build, treasureId: string, catalog: BuildCatalog): boolean {
  const def = catalog.treasures[treasureId];
  if (!def) return false;
  const key = slotForSchool(build, def.school);
  if (!key || !realmAtLeast(build.realm, CHEST_V4.tierRealm[def.tier])) return false;
  const current = catalog.treasures[build.treasures[key]!.id];
  if (current?.id === def.id) return false;
  return !current || TIERS.indexOf(def.tier) >= TIERS.indexOf(current.tier as Tier);
}

export function listChestOffers(build: Build, catalog: BuildCatalog): { offer: ChestOffer; weight: number }[] {
  const out: { offer: ChestOffer; weight: number }[] = [];
  for (const id of Object.keys(catalog.treasures)) {
    if (treasureOffered(build, id, catalog)) out.push({ offer: { kind: 'treasure', id }, weight: CHEST_V4.weights.treasure });
  }
  for (const spirit of Object.values(catalog.spirits)) {
    if (spiritOffered(build, spirit, catalog)) out.push({ offer: { kind: 'spirit', id: spirit.id }, weight: CHEST_V4.weights.spirit });
  }
  return out;
}

/** 按权重不放回地抽取；没有任何法宝或器灵可给时返回空数组（调用方改发普通三选一） */
export function rollChestOffers(build: Build, catalog: BuildCatalog, rng: Rng, count: number = CHEST_V4.offers, spiritsOnly = false): ChestOffer[] {
  const all = listChestOffers(build, catalog);
  const spirits = all.filter(c => c.offer.kind === 'spirit');
  const pool = spiritsOnly && spirits.length ? spirits : all;
  const picked: ChestOffer[] = [];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce((sum, c) => sum + c.weight, 0);
    let roll = rng() * total;
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll < 0) { index = i; break; }
    }
    picked.push(pool[index].offer);
    pool.splice(index, 1);
  }
  return picked;
}

export interface EquipPreview {
  /** 换装后的构筑（确认时直接使用） */
  build: Build;
  slot: SlotKey;
  /** 被替换的法宝 id */
  replaced: string;
  /** 换装后镶在该法宝上的器灵 */
  kept: readonly string[];
  /** 换装后进入储备的器灵（原来在该法宝上的） */
  reserved: readonly string[];
}

/** 换装预览：不修改原构筑；取消时丢弃即可，不会复制或丢失器灵 */
export function previewEquip(build: Build, treasureId: string, catalog: BuildCatalog): EquipPreview {
  const def = catalog.treasures[treasureId];
  if (!def) throw new Error(`未知法宝: ${treasureId}`);
  const slot = slotForSchool(build, def.school);
  if (!slot) throw new Error(`没有 ${def.school} 法宝槽`);
  const before = build.treasures[slot]!;
  const next = equipTreasure(build, treasureId, catalog);
  const kept = next.treasures[slot]!.spirits;
  return {
    build: next, slot, replaced: before.id, kept,
    reserved: before.spirits.filter((id) => next.reserve.includes(id)),
  };
}
