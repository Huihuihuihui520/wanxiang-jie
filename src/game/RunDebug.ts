// 调试与冒烟测试状态快照构造器（独立文件，保持 GameScene 精简）

import { ARENA } from '../config/arena';
import type { ElementRelation, GamePhase, PillKind, SlotArtifact } from '../data/types';
import { getSlotLinkRelations, isGrandCycle } from '../systems/cycle';
import type { ShopOffer } from '../systems/shop';

export interface DebugState {
  scene: 'GameScene';
  phase: GamePhase;
  wave: number;
  remainingEnemies: number;
  totalEnemies: number;
  starterChoices: string[];
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  orbs: number;
  pressure: number;
  cursor: number;
  slots: (SlotArtifact | null)[];
  links: (ElementRelation | null)[];
  grandCycle: boolean;
  kills: number;
  annihilations: number;
  grandCycles: number;
  enemies: number;
  pills: Record<PillKind, number>;
  ownedXinfa: Record<string, number>;
  shopOffers: ShopOffer[];
  muted: boolean;
  arena: typeof ARENA;
}

export interface DebugSnapshotInput {
  phase: GamePhase;
  wave: number;
  remainingEnemies: number;
  totalEnemies: number;
  starterChoices: string[];
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  orbs: number;
  pressure: number;
  cursor: number;
  slots: (SlotArtifact | null)[];
  kills: number;
  annihilations: number;
  grandCycles: number;
  enemies: number;
  pills: Record<PillKind, number>;
  ownedXinfa: Record<string, number>;
  shopOffers: ShopOffer[];
  muted: boolean;
}

export function buildDebugState(input: DebugSnapshotInput): DebugState {
  return {
    scene: 'GameScene',
    phase: input.phase,
    wave: input.wave,
    remainingEnemies: input.remainingEnemies,
    totalEnemies: input.totalEnemies,
    starterChoices: [...input.starterChoices],
    x: input.x,
    y: input.y,
    hp: input.hp,
    maxHp: input.maxHp,
    shield: input.shield,
    orbs: input.orbs,
    pressure: input.pressure,
    cursor: input.cursor,
    slots: input.slots.map((s) => (s ? { ...s } : null)),
    links: getSlotLinkRelations(input.slots),
    grandCycle: isGrandCycle(input.slots),
    kills: input.kills,
    annihilations: input.annihilations,
    grandCycles: input.grandCycles,
    enemies: input.enemies,
    pills: { ...input.pills },
    ownedXinfa: { ...input.ownedXinfa },
    shopOffers: input.shopOffers.map((o) => ({ ...o })),
    muted: input.muted,
    arena: ARENA,
  };
}
