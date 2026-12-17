// v3.0 撞墙晕眩与竖屏坊市回调辅助（保持 GameScene 精简）

import type Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { LIMITS } from '../config/limits';
import { ELEMENTS_ORDER } from '../data/elements';
import { PLAYER_BASE } from '../data/shop';
import { createDefaultSlotElements } from '../data/skillsData';
import type { BreakthroughId, Element, PillKind, RunStatsSummary, SkillDef, SlotArtifact } from '../data/types';
import { V3_WAVES } from '../data/wavesData';
import type { UiScene } from '../scenes/UiScene';
import {
  calcTotalAnnihilationDamageMul,
  getSlotSameElemCritBonus,
  type BreakthroughModifiers,
} from '../systems/breakthrough';
import { applyWallStun } from '../systems/enemyStatus';
import { createRng, resolveRunSeed, type Rng } from '../systems/rng';
import {
  analyzePentagonEdges,
  createFiveElementState,
  releaseAnnihilationBatch,
  toFormationConfigs,
  tryConsumeAnnihilation,
  type FiveElementEngineState,
  type PentagonEdgeInfo,
} from '../systems/fiveElementEngine';
import { computePlayerStats, countOwnedItems, createPillCounts, createStatUpgrades, tryTriggerLifesteal, type PlayerStats, type RuleModifiers, type StatUpgrades } from '../systems/stats';
import { createUpgradeFlowState, type UpgradeFlowState } from '../systems/upgrade';
import {
  computeSurgeRingPositions,
  createWaveState,
  isWaveFinished,
  stepWaveSpawnsDetailed,
  SURGE_RING_RADIUS,
  type WaveState,
} from '../systems/wave';
import { createXpState, type XpState } from '../systems/xp';
import {
  buyOffer, buyOfferIntoSlot, changeElementCost, createShopState, formatElementChangeToast,
  formatSlotBuyToast, formatSlotInteractToast, interactSlots, refreshShop, rollStarterChoices,
  sellSlot, setSlotElement, toggleLockOffer, type RunShopContext, type ShopState,
} from '../systems/shop';
import type { AttackManager } from './AttackManager';
import type { AttackCallbacks } from './AttackTypes';
import type { AudioFx } from './AudioFx';
import {
  applyBlastHealTick,
  applyCombatIncomingDamage,
  applyNascentAuraTick,
  stepFormationCombat,
  tryCombatDeathSave,
  type WaveCombatCounters,
} from './CombatRuntime';
import type { EnemyInstance, EnemyKillCallback, EnemyManager } from './EnemyManager';
import type { JuiceSystem } from './JuiceSystem';
import type { OrbManager } from './OrbManager';
import type { PlayerView } from './PlayerView';
import type { ShopCallbacks } from './ShopOverlay';

/** 撞壁晕眩（500ms 晕眩，1500ms 单怪冷却） */
export function handleWallCrash(enemy: EnemyInstance): void {
  applyWallStun(enemy.status, 500, 1500);
}

export interface ShopCallbackDeps {
  readonly getCtx: () => RunShopContext;
  readonly getWave: () => number;
  readonly getRng: () => Rng;
  readonly audio: AudioFx;
  readonly onApply: (ctx: RunShopContext, toast?: string, pulseSlotIdx?: number) => void;
  readonly onRefreshOnly: (ctx: RunShopContext, toast?: string, pulseSlotIdx?: number) => void;
  readonly onBuyQuench: () => void;
  readonly onNextWave: () => void;
  readonly onOpenCodex?: (tab: 'gongfa' | 'xinfa' | 'wuxing') => void;
}

export function createShopCallbacks(deps: ShopCallbackDeps): ShopCallbacks {
  const playTone = (t: 'buy' | 'fail' | 'refresh'): void => {
    if (t === 'buy') deps.audio.play('buy');
    else if (t === 'refresh') deps.audio.play('merge');
  };
  return {
    onBuyOffer: (idx) => {
      const ctx = deps.getCtx();
      const res = buyOffer(ctx, idx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, formatSlotBuyToast(res), res.slotIndex >= 0 ? res.slotIndex : undefined);
      else deps.onRefreshOnly(ctx, '灵珠不足或 5 槽已满，可拖至阵眼 2合1 升阶或替换');
    },
    onBuyOfferToSlot: (offerIdx, slotIdx) => {
      const ctx = deps.getCtx();
      const res = buyOfferIntoSlot(ctx, offerIdx, slotIdx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, formatSlotBuyToast(res), res.slotIndex);
      else deps.onRefreshOnly(ctx, '灵珠不足，无法装入/替换该阵眼');
    },
    onInteractSlots: (fromIdx, toIdx) => {
      const ctx = deps.getCtx();
      const res = interactSlots(ctx.slots, ctx.slotElements, fromIdx, toIdx);
      if (!res.ok) return;
      playTone(res.action === 'merge' ? 'buy' : 'refresh');
      deps.onApply(ctx, formatSlotInteractToast(res), res.toSlot);
    },
    onSetSlotElement: (slotIdx, element) => {
      const ctx = deps.getCtx();
      if (ctx.slotElements[slotIdx] === element) return;
      const res = setSlotElement(ctx, slotIdx, element);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok && res.element) deps.onApply(ctx, formatElementChangeToast(slotIdx, res.element), slotIdx);
      else deps.onRefreshOnly(ctx, `灵珠不足（修改五行需 ${changeElementCost()} 灵珠）`);
    },
    onSellSlot: (slotIdx) => {
      const ctx = deps.getCtx();
      const res = sellSlot(ctx, slotIdx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, `已散功 ${slotIdx + 1} 号阵眼，返还 ${res.refunded} 灵珠`);
    },
    onToggleLock: (idx) => {
      const ctx = deps.getCtx();
      if (toggleLockOffer(ctx.shop, idx)) { playTone('refresh'); deps.onRefreshOnly(ctx); }
    },
    onRefresh: () => {
      const ctx = deps.getCtx();
      const ok = refreshShop(ctx, deps.getRng(), deps.getWave());
      playTone(ok ? 'refresh' : 'fail');
      deps.onApply(ctx, ok ? '已刷新坊市货架' : '灵珠不足，无法刷新');
    },
    onBuyQuench: deps.onBuyQuench,
    onNextWave: deps.onNextWave,
    onOpenCodex: deps.onOpenCodex,
  };
}

export interface SceneAttackCallbackDeps {
  readonly getPlayerPos: () => { x: number; y: number };
  readonly stats: PlayerStats;
  readonly rules: RuleModifiers;
  readonly btMods: BreakthroughModifiers;
  readonly edges: readonly PentagonEdgeInfo[];
  readonly rng: Rng;
  readonly engine: FiveElementEngineState;
  readonly attacks: AttackManager;
  readonly enemies: EnemyManager;
  readonly juice: JuiceSystem;
  readonly audio: AudioFx;
  readonly onLifesteal: (rate: number) => void;
  readonly onAnnihilate: () => void;
  readonly onKill: EnemyKillCallback;
}

export function createSceneAttackCallbacks(d: SceneAttackCallbackDeps): AttackCallbacks {
  const blastDamageMul = calcTotalAnnihilationDamageMul(d.rules.annihilationDamageMul, d.btMods.annihilationDamageBonus);
  return {
    getPlayerPos: d.getPlayerPos,
    closeRangeMul: d.rules.closeRangeDamageMul,
    closeRangePx: d.rules.closeRangePx,
    onHit: (hit) => {
      d.onLifesteal(d.stats.lifestealRate);
      d.audio.playHit(hit.pressure);
      d.juice.onHit(hit.x, hit.y, hit.dirX, hit.dirY, hit.colorHex, hit.colorCss, hit.damage, hit.pressure, hit.isCrit);
    },
    onKill: d.onKill,
    onTryAnnihilate: (batchId, hx, hy) => {
      const res = tryConsumeAnnihilation(d.engine, batchId, false);
      if (!res) return;
      d.onAnnihilate();
      const critRate = Math.min(1, d.stats.critRate + getSlotSameElemCritBonus(res.slotIndex, d.edges, d.btMods.sameEdgeCritBonus));
      d.attacks.triggerAnnihilationBlast(
        hx, hy, res.element, res.partnerElement, d.stats.spirit, critRate, d.rng(),
        d.enemies, d.juice, d.audio, d.onKill, d.rules.annihilationRadiusMul, blastDamageMul,
        () => d.onLifesteal(d.stats.lifestealRate),
      );
    },
    onReleaseBatch: (batchId) => releaseAnnihilationBatch(d.engine, batchId),
  };
}

export function buildRunStatsSummary(params: {
  victory: boolean;
  waveIndex: number;
  kills: number;
  annihilations: number;
  totalOrbsEarned: number;
  ownedXinfa: Readonly<Record<string, number>>;
  breakthroughs: readonly BreakthroughId[];
  slots: readonly (SlotArtifact | null)[];
  slotElements: readonly Element[];
  stats: PlayerStats;
}): RunStatsSummary {
  const waveDef = V3_WAVES[Math.min(V3_WAVES.length - 1, Math.max(0, params.waveIndex))];
  return {
    wavesCleared: params.victory ? V3_WAVES.length : params.waveIndex,
    kills: params.kills,
    annihilations: params.annihilations,
    grandCycles: 0,
    totalOrbsEarned: params.totalOrbsEarned,
    realmName: params.victory ? '飞升大乘' : waveDef.realmName,
    itemCount: countOwnedItems(params.ownedXinfa),
    breakthroughs: [...params.breakthroughs],
    slots: params.slots.map((s) => (s ? { ...s } : null)),
    slotElements: [...params.slotElements],
    statsLine: `血${params.stats.maxHp} · 护${params.stats.armor} · 力${params.stats.strength} · 灵${params.stats.spirit} · 速+${Math.round(params.stats.atkSpeedPct * 100)}% · 暴${Math.round(params.stats.critRate * 100)}%`,
  };
}

export function hideAllUiOverlays(ui: UiScene | null): void {
  if (!ui) return;
  ui.startOverlay.hide();
  ui.upgradeOverlay.hide();
  ui.breakthroughOverlay.hide();
  ui.shopOverlay.hide();
  ui.codexModal.hide();
  ui.resultOverlay.hide();
}

export function clearRunEntities(deps: {
  enemies: EnemyManager;
  attacks: AttackManager;
  orbManager: OrbManager;
  juice: JuiceSystem;
  ui: UiScene | null;
  telegraphScratch: { x: number; y: number }[];
}): void {
  deps.telegraphScratch.length = 0;
  deps.juice.clear();
  deps.enemies.clearAll();
  deps.attacks.clearAll();
  deps.orbManager.clear();
  deps.ui?.offscreenWarnings.clear();
  deps.ui?.hud.hideBanner();
  deps.ui?.setHurtAlpha(0);
}

export interface CombatFrameInput {
  dtMs: number;
  dt: number;
  playerX: number;
  playerY: number;
  cursorAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  invulnMs: number;
  waveIndex: number;
  waveState: WaveState;
  slots: readonly (SlotArtifact | null)[];
  slotElements: readonly Element[];
  engine: FiveElementEngineState;
  counters: WaveCombatCounters;
  stats: PlayerStats;
  rules: RuleModifiers;
  btMods: BreakthroughModifiers;
  rng: Rng;
  enemies: EnemyManager;
  attacks: AttackManager;
  orbManager: OrbManager;
  playerView: PlayerView;
  juice: JuiceSystem;
  audio: AudioFx;
  ui: UiScene;
  cameraView: Phaser.Geom.Rectangle;
  telegraphScratch: { x: number; y: number }[];
  onKill: EnemyKillCallback;
}

export interface CombatFrameResult {
  hp: number;
  shield: number;
  invulnMs: number;
  gainedOrbs: number;
  annihilationsAdded: number;
  dead: boolean;
  waveFinished: boolean;
  waveVictory: boolean;
  isBossWave: boolean;
}

export function stepCombatFrame(p: CombatFrameInput): CombatFrameResult {
  p.counters.combatElapsedMs += p.dtMs;
  let hp = p.hp;
  const invulnMs = p.invulnMs > 0 ? Math.max(0, p.invulnMs - p.dtMs) : 0;
  applyNascentAuraTick(p.counters, p.dtMs, p.btMods, p.enemies, p.juice, p.playerX, p.playerY);
  const waveDef = V3_WAVES[p.waveIndex];
  const waveTick = stepWaveSpawnsDetailed(p.waveState, waveDef, p.dtMs, p.enemies.count, LIMITS.maxEnemies, p.rng);
  for (const kind of waveTick.spawns) p.enemies.spawn(kind, waveDef.hpMultiplier, p.rng, 1);
  if (waveTick.surgeTriggered) {
    const ring = computeSurgeRingPositions(p.playerX, p.playerY, waveTick.surgeSpawns.length, SURGE_RING_RADIUS, ARENA, 28, p.rng() * Math.PI * 2);
    for (let i = 0; i < waveTick.surgeSpawns.length; i++) p.enemies.spawnAt(waveTick.surgeSpawns[i], waveDef.hpMultiplier, ring[i].x, ring[i].y, 1);
    p.ui.hud.showBanner('⚠ 妖潮涌动 · 突袭合围', 1800);
    p.audio.playKill(true);
  }
  let annihilationsAdded = 0;
  const edges = analyzePentagonEdges(toFormationConfigs(p.slots, p.slotElements));
  const attackCb = createSceneAttackCallbacks({
    getPlayerPos: () => ({ x: p.playerX, y: p.playerY }),
    stats: p.stats, rules: p.rules, btMods: p.btMods, edges, rng: p.rng, engine: p.engine,
    attacks: p.attacks, enemies: p.enemies, juice: p.juice, audio: p.audio,
    onLifesteal: (rate) => {
      const ls = tryTriggerLifesteal(p.counters.lifesteal, p.counters.combatElapsedMs, rate, p.rng(), hp, p.maxHp, false);
      if (ls.healed > 0) {
        hp = ls.nextHp;
        p.juice.onPlayerHeal(p.playerX, p.playerY, ls.healed);
      }
    },
    onAnnihilate: () => {
      annihilationsAdded += 1;
      const nextHp = applyBlastHealTick(p.counters, p.btMods, hp, p.maxHp);
      if (nextHp > hp) p.juice.onPlayerHeal(p.playerX, p.playerY, nextHp - hp);
      hp = nextHp;
    },
    onKill: p.onKill,
  });
  stepFormationCombat({
    engine: p.engine, slots: p.slots, slotElements: p.slotElements, dtMs: p.dtMs,
    stats: p.stats, rules: p.rules, btMods: p.btMods, playerX: p.playerX, playerY: p.playerY, cursorAngle: p.cursorAngle,
    enemies: p.enemies, attacks: p.attacks, playerView: p.playerView, audio: p.audio, attackCb,
  });
  const tick = p.enemies.update(p.dtMs, p.dt, p.playerX, p.playerY, PLAYER_BASE.radius, p.stats.spirit, p.stats.enemySpeedMul, waveDef.speedMultiplier, waveDef.damageMultiplier, {
    onKill: p.onKill,
    onWallHit: (e) => handleWallCrash(e),
    onBossPhase2: (bx, by) => { p.juice.onBossPhase2(bx, by); p.audio.play('annihilate'); },
    onBomberExplode: (bx, by, r) => p.juice.onBomberExplode(bx, by, r),
  });
  const gainedOrbs = p.orbManager.update(p.dt, p.playerX, p.playerY, p.stats.pickupRadius);
  if (gainedOrbs > 0) p.audio.playOrb();

  const dmgRes = applyCombatIncomingDamage({
    hp, shield: p.shield, invulnMs,
    bulletDamage: tick.bulletDamage, contactDamage: tick.contactDamage,
    armor: p.stats.armor, playerView: p.playerView, juice: p.juice, audio: p.audio,
    px: p.playerX, py: p.playerY,
  });
  hp = dmgRes.hp;
  let nextInvuln = dmgRes.invulnMs;
  if (dmgRes.dead) {
    const save = tryCombatDeathSave(hp, p.maxHp, p.btMods, p.counters, p.enemies, p.juice, p.audio, p.playerX, p.playerY);
    if (!save.saved) {
      return {
        hp, shield: dmgRes.shield, invulnMs: nextInvuln, gainedOrbs, annihilationsAdded,
        dead: true, waveFinished: false, waveVictory: false, isBossWave: Boolean(waveDef.isBossWave),
      };
    }
    hp = save.nextHp;
    nextInvuln = Math.max(nextInvuln, save.invulnMs);
  }
  p.ui.offscreenWarnings.update(p.enemies.getActiveTelegraphOrigins(p.telegraphScratch), p.cameraView, p.dtMs);
  const waveEnd = isWaveFinished(p.waveState, waveDef);
  return {
    hp, shield: dmgRes.shield, invulnMs: nextInvuln, gainedOrbs, annihilationsAdded,
    dead: false, waveFinished: waveEnd.finished, waveVictory: waveEnd.victory, isBossWave: Boolean(waveDef.isBossWave),
  };
}

export interface InitialRunBundle {
  seed: number;
  rng: Rng;
  starterChoices: SkillDef[];
  randomStarterElement: Element;
  slotElements: Element[];
  slots: (SlotArtifact | null)[];
  pills: Record<PillKind, number>;
  statUpgrades: StatUpgrades;
  maxHp: number;
  engine: FiveElementEngineState;
  waveState: WaveState;
  xpState: XpState;
  upgradeFlow: UpgradeFlowState;
  shop: ShopState;
}

export function createRunInitState(explicitSeed?: number, previousSeed?: number): InitialRunBundle {
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const seed = resolveRunSeed({ explicitSeed, search, previousSeed });
  const rng = createRng(seed);
  const slotElements = createDefaultSlotElements();
  const slots: (SlotArtifact | null)[] = [null, null, null, null, null];
  const pills = createPillCounts();
  const statUpgrades = createStatUpgrades();
  return {
    seed, rng, slotElements, slots, pills, statUpgrades,
    maxHp: computePlayerStats({}, statUpgrades, pills).maxHp,
    starterChoices: rollStarterChoices(rng),
    randomStarterElement: ELEMENTS_ORDER[Math.floor(rng() * ELEMENTS_ORDER.length)],
    engine: createFiveElementState(toFormationConfigs(slots, slotElements)),
    waveState: createWaveState(V3_WAVES[0]),
    xpState: createXpState(),
    upgradeFlow: createUpgradeFlowState(),
    shop: createShopState(rng, 1, slots),
  };
}
