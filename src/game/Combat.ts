import type Phaser from 'phaser';
import type { EnemyDef } from '../data/enemies';
import { STATUS_PARAMS } from '../data/statuses';
import { SUB_POISON_SOURCE } from '../data/techniques';
import type { School } from '../data/types';
import { attackBase, resolveHitV4 } from '../systems/damage';
import { executeBonus, shouldExecute } from '../systems/branchRules';
import { applyDebuff, damageTakenMultiplier, poisonDamageMultiplier, rankOf } from '../systems/debuffs';
import { poisonBurstBase } from '../systems/poisonAux';
import { applyPoison, POISON_V4 } from '../systems/poison';
import { createBudget, createTargetGates, passTargetGate, type TargetGates } from '../systems/rateLimit';
import type { Rng } from '../systems/rng';
import type { PlayerStatsV4 } from '../systems/stats';
import { applyStatus, isArmorBroken } from '../systems/status';
import type { Vec2 } from '../systems/vec';
import type { AttackSource, CombatContext, CritOverride, DamageModifier, KnockbackModifier } from './CombatContext';
import type { Enemy, EnemyManager } from './EnemyManager';
import type { ProjectileManager } from './ProjectileManager';
import { RunEvents } from './RunEvents';

/** Combat 依赖的场景回调 */
export interface CombatHooks {
  getPlayer(): Readonly<Vec2>;
  getStats(): Readonly<PlayerStatsV4>;
  /** 主修流派：决定主修直接增幅与副修附加效果是否生效 */
  getMain(): School;
  /** 局内时间（毫秒），用于按目标的触发间隔 */
  now(): number;
  healPlayer(amount: number): void;
  /** 敌人死亡：修为、掉落等处理 */
  onKill(x: number, y: number, def: EnemyDef): void;
  onCrit?(): void;
}

// CombatContext 的实现：统一的伤害结算入口（design.md 7.1、7.2 节）
export class Combat implements CombatContext {
  readonly poisonBudgets = { spread: createBudget(), corpse: createBudget() };
  readonly movement = { x: 0, y: 0 };
  /** 按目标的触发间隔；敌人从对象池重新生成时清空（见 GameScene） */
  readonly gates: TargetGates = createTargetGates();
  readonly events = new RunEvents();
  private readonly modifiers: DamageModifier[] = [];
  private readonly critOverrides: CritOverride[] = [];
  private readonly knockbackModifiers: KnockbackModifier[] = [];

  constructor(
    readonly scene: Phaser.Scene,
    readonly enemies: EnemyManager,
    readonly projectiles: ProjectileManager,
    readonly rng: Rng,
    private readonly hooks: CombatHooks,
  ) {}

  get player(): Readonly<Vec2> {
    return this.hooks.getPlayer();
  }

  get stats(): Readonly<PlayerStatsV4> {
    return this.hooks.getStats();
  }

  get nowMs(): number {
    return this.hooks.now();
  }

  addDamageModifier(modifier: DamageModifier): () => void {
    return register(this.modifiers, modifier);
  }

  addCritOverride(override: CritOverride): () => void {
    return register(this.critOverrides, override);
  }

  addKnockbackModifier(modifier: KnockbackModifier): () => void {
    return register(this.knockbackModifiers, modifier);
  }

  knockback(enemy: Enemy, source: AttackSource, dirX: number, dirY: number, distance: number): number {
    let d = distance;
    for (const modify of this.knockbackModifiers) d = modify(enemy, source, d);
    const actual = this.enemies.push(enemy, dirX, dirY, d);
    if (actual > 0) this.events.emit('knockback', { enemy, source, distance: actual });
    return actual;
  }

  passGate(enemyId: number, key: string, intervalMs: number): boolean {
    return passTargetGate(this.gates, enemyId, key, this.hooks.now(), intervalMs);
  }

  healPlayer(amount: number): void {
    this.hooks.healPlayer(amount);
  }

  hitEnemy(enemy: Enemy, base: number, source: AttackSource): number {
    if (!this.enemies.isAlive(enemy)) return 0;
    const stats = this.stats;
    const main = this.hooks.getMain();
    if (source.poisonBurst && (enemy.poison.stacks <= 0 || enemy.poison.ms <= 0)) return 0;
    const poisonHit = source.source === 'poison' || source.poisonDamage;
    const raw = source.poisonBurst ? poisonBurstBase(enemy.poison, stats.poisonStackDps, source.poisonBurst)
      : source.fromTrigger ? base : attackBase(base, source.school, source.hpDamagePct, stats);
    const kind = poisonHit ? 'poison' : source.fromTrigger ? 'trigger' : source.source;
    const forceCrit = kind === 'direct' && this.critOverrides.some((override) => override(enemy, source));
    const hit = resolveHitV4(
      { base: raw, school: source.school, source: kind, main, armorBroken: !source.poisonBurst && isArmorBroken(enemy.status), forceCrit }, stats, this.rng,
    );
    const rank = rankOf(enemy.def);
    let damage = hit.damage * (poisonHit ? poisonDamageMultiplier(enemy.debuffs) : damageTakenMultiplier(enemy.debuffs));
    // 金丹·斩首：对精英、首领的额外伤害（普通敌人的处决在扣血之后判定）
    const execute = source.fromTrigger ? undefined : source.execute;
    if (execute) damage += executeBonus(rank, enemy.hp, enemy.maxHp, damage, execute);
    for (const modify of this.modifiers) damage = modify(enemy, source, damage);
    if (source.debuff) applyDebuff(enemy.debuffs, source.debuff, rank);
    // 先施加状态与毒再扣血：本次命中施加的破甲从下一次命中开始生效
    for (const apply of source.onHit ?? []) {
      if (this.rng() < apply.chance) applyStatus(enemy.status, apply, STATUS_PARAMS);
    }
    if (source.poisonStacks > 0) {
      applyPoison(enemy.poison, source.poisonStacks, source.poisonSource, POISON_V4, stats.poisonDurationBonusMs);
    }
    // 副修毒：主修的直接命中附毒，同一目标有间隔；触发伤害不再附毒
    const sub = stats.subPoison;
    if (sub && !source.fromTrigger && source.source === 'direct' && source.school === main
      && passTargetGate(this.gates, enemy.id, 'sub_poison', this.hooks.now(), sub.perTargetIntervalMs)) {
      applyPoison(enemy.poison, sub.stacks, SUB_POISON_SOURCE, POISON_V4, stats.poisonDurationBonusMs);
    }
    const before = Math.max(0, enemy.hp);
    const { x, y, def } = enemy;
    const cause = { triggered: !!source.fromTrigger, plagueDepth: source.plagueDepth };
    const killed = this.enemies.damage(enemy, damage, true, cause)
      || (!!execute && shouldExecute(rank, enemy.hp, enemy.maxHp, execute) && this.enemies.damage(enemy, enemy.hp, true, cause));
    const actual = killed ? before : Math.min(before, damage);
    if (actual > 0 && !source.fromTrigger && source.source === 'direct') {
      if (hit.crit) this.hooks.onCrit?.();
      if (source.school === 'sword') enemy.swordHitMs = this.hooks.now();
    }
    if (killed) this.hooks.onKill(x, y, def);
    this.events.emit('hit', { enemy, source, damage: actual, crit: hit.crit, killed });
    return actual;
  }
}

function register<T>(list: T[], item: T): () => void {
  list.push(item);
  return () => {
    const i = list.indexOf(item);
    if (i >= 0) list.splice(i, 1);
  };
}
