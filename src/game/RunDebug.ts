// 调试与冒烟测试状态快照构造器（独立文件，保持 GameScene 精简）

import { ARENA } from '../config/arena';
import type { BossHudInfo, BreakthroughId, Element, GamePhase, PillKind, SlotArtifact } from '../data/types';
import type { FiveElementEngineState, PentagonEdgeInfo } from '../systems/fiveElementEngine';
import type { ShopOffer } from '../systems/shop';
import type { PlayerStats } from '../systems/stats';
import type { StatUpgradeChoice } from '../systems/upgrade';
import { xpForLevel, type XpState } from '../systems/xp';

export interface DebugState {
  scene: 'GameScene';
  seed: number;
  randomStarterElement: Element;
  phase: GamePhase;
  wave: number;
  remainingWaveMs: number;
  waveDurationMs: number;
  isBossWave: boolean;
  surgeTriggered: boolean;
  starterChoices: string[];
  upgradeChoices: StatUpgradeChoice[];
  breakthroughs: BreakthroughId[];
  breakthroughChoices: BreakthroughId[];
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  level: number;
  xp: number;
  xpRequired: number;
  waveLevelUps: number;
  pendingWaveUpgrades: number;
  shopQuenchCount: number;
  orbs: number;
  slots: (SlotArtifact | null)[];
  slotElements: Element[];
  slotPressures: number[];
  slotLoaded: boolean[];
  edges: PentagonEdgeInfo[];
  kills: number;
  annihilations: number;
  enemies: number;
  activeProjectiles: number;
  activeEnemyBullets: number;
  boss: BossHudInfo | null;
  pills: Record<PillKind, number>;
  stats: PlayerStats;
  ownedXinfa: Record<string, number>;
  shopOffers: ShopOffer[];
  shopRefreshCount: number;
  shopFreeRefreshLeft: number;
  shopClearBonusUsedThisWave: boolean;
  muted: boolean;
  arena: typeof ARENA;
}

export interface DebugSnapshotInput {
  seed: number;
  randomStarterElement: Element;
  phase: GamePhase;
  wave: number;
  remainingWaveMs: number;
  waveDurationMs: number;
  isBossWave: boolean;
  surgeTriggered: boolean;
  starterChoices: string[];
  upgradeChoices: readonly StatUpgradeChoice[];
  breakthroughs: readonly BreakthroughId[];
  breakthroughChoices: readonly BreakthroughId[];
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  xpState: XpState;
  pendingWaveUpgrades: number;
  shopQuenchCount: number;
  orbs: number;
  slots: (SlotArtifact | null)[];
  slotElements: readonly Element[];
  engine: FiveElementEngineState;
  edges: readonly PentagonEdgeInfo[];
  kills: number;
  annihilations: number;
  enemies: number;
  activeProjectiles: number;
  activeEnemyBullets: number;
  boss: BossHudInfo | null;
  pills: Record<PillKind, number>;
  stats: PlayerStats;
  ownedXinfa: Record<string, number>;
  shopOffers: ShopOffer[];
  shopRefreshCount: number;
  shopFreeRefreshLeft: number;
  shopClearBonusUsedThisWave: boolean;
  muted: boolean;
}

export function buildDebugState(input: DebugSnapshotInput): DebugState {
  return {
    scene: 'GameScene',
    seed: input.seed,
    randomStarterElement: input.randomStarterElement,
    phase: input.phase,
    wave: input.wave,
    remainingWaveMs: input.remainingWaveMs,
    waveDurationMs: input.waveDurationMs,
    isBossWave: input.isBossWave,
    surgeTriggered: input.surgeTriggered,
    starterChoices: [...input.starterChoices],
    upgradeChoices: input.upgradeChoices.map((c) => ({ ...c })),
    breakthroughs: [...input.breakthroughs],
    breakthroughChoices: [...input.breakthroughChoices],
    x: input.x,
    y: input.y,
    hp: input.hp,
    maxHp: input.maxHp,
    shield: input.shield,
    level: input.xpState.level,
    xp: input.xpState.xp,
    xpRequired: xpForLevel(input.xpState.level),
    waveLevelUps: input.xpState.waveLevelUps,
    pendingWaveUpgrades: input.pendingWaveUpgrades,
    shopQuenchCount: input.shopQuenchCount,
    orbs: input.orbs,
    slots: input.slots.map((s) => (s ? { ...s } : null)),
    slotElements: [...input.slotElements],
    slotPressures: input.engine.slots.map((rt) => rt.pressure),
    slotLoaded: input.engine.slots.map((rt) => rt.annihilationLoaded),
    edges: input.edges.map((e) => ({ ...e })),
    kills: input.kills,
    annihilations: input.annihilations,
    enemies: input.enemies,
    activeProjectiles: input.activeProjectiles,
    activeEnemyBullets: input.activeEnemyBullets,
    boss: input.boss ? { ...input.boss } : null,
    pills: { ...input.pills },
    stats: { ...input.stats },
    ownedXinfa: { ...input.ownedXinfa },
    shopOffers: input.shopOffers.map((o) => ({ ...o })),
    shopRefreshCount: input.shopRefreshCount,
    shopFreeRefreshLeft: input.shopFreeRefreshLeft,
    shopClearBonusUsedThisWave: input.shopClearBonusUsedThisWave,
    muted: input.muted,
    arena: ARENA,
  };
}
