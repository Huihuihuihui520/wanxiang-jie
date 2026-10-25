import Phaser from 'phaser';
import type { EnemyDef } from '../data/enemies';
import { STATUS_COLORS, type StatusParams } from '../data/statuses';
import { createDebuffs, rankOf, resetDebuffs, speedMultiplier, tickDebuffs, type DebuffState } from '../systems/debuffs';
import { poisonDamageOverTime } from '../systems/poisonAux';
import { createPoison, resetPoisonState, tickPoison, POISON_V4, type PoisonState } from '../systems/poison';
import { SpatialGrid } from '../systems/spatialGrid';
import { createStatusState, isParalyzed, resetStatus, tickStatus, type StatusState } from '../systems/status';
import { statusTint } from '../systems/statusVisual';
import type { Vec2 } from '../systems/vec';
import { enemyTextureKey } from './textures';

export interface Enemy {
  /** 对象池同一id的生命序号，附着效果不能跟到复用后的新敌人。 */
  generation: number;
  deathPoison: PoisonState;
  deathTriggered: boolean;
  plagueDepth: number | null;
  id: number;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  /** 生成时的气血（斩首等按比例判定） */
  maxHp: number;
  radius: number;
  status: StatusState;
  /** 毒层（design.md 7.3 节） */
  poison: PoisonState;
  /** 减速、定身、易伤、降低接触伤害（design.md 7.4 节） */
  debuffs: DebuffState;
  /** 心魔强化（元婴雷劫期间）：移速与接触伤害倍率，1 表示未强化 */
  speedMul: number;
  contactMul: number;
  /** 最近一次被剑修功法直接命中的局内时间（剑罡护体按“剑修打过、1 秒内死亡”计击杀） */
  swordHitMs: number;
  sprite: Phaser.GameObjects.Image;
  /** 在 active 数组中的下标，用于 O(1) 移除 */
  index: number;
}

/** 心魔强化的敌人显示为紫色 */
const DEMON_TINT = 0xc77dff;

interface DeathCause { triggered?: boolean; plagueDepth?: number; poison?: Readonly<PoisonState> }

/** 冥火引需要覆盖持续毒伤与自然消退；伤害修正不影响其他持续状态。 */
export interface PoisonEffect {
  modifyDamage?: (enemy: Enemy, damage: number) => number;
  preserve?: (enemy: Enemy) => boolean;
}

// 敌人对象池 + 空间网格
export class EnemyManager {
  private readonly poisonEffects = new Set<PoisonEffect>();

  addPoisonEffect(effect: PoisonEffect): () => void {
    this.poisonEffects.add(effect);
    return () => { this.poisonEffects.delete(effect); };
  }
  readonly active: Enemy[] = [];
  readonly grid: SpatialGrid<Enemy>;
  private readonly free: Enemy[] = [];
  private readonly neighbors: Enemy[] = [];
  /** 最近一只死亡回收的敌人：死亡回调里读取（回调在回收后同步调用，下一次生成前字段不变） */
  lastReleased: Enemy | null = null;
  /** 敌人从对象池生成时调用（清空按目标的触发间隔等） */
  onSpawn: ((enemy: Enemy) => void) | null = null;

  constructor(
    scene: Phaser.Scene,
    readonly defaultDef: EnemyDef,
    capacity: number,
    cellSize: number,
  ) {
    this.grid = new SpatialGrid<Enemy>(cellSize);
    for (let i = 0; i < capacity; i++) {
      const sprite = scene.add.image(0, 0, enemyTextureKey(defaultDef)).setVisible(false).setActive(false).setDepth(10);
      this.free.push({ id: i, generation: 0, deathPoison: createPoison(), deathTriggered: false, plagueDepth: null,
        def: defaultDef, x: 0, y: 0, hp: 0, maxHp: 0, radius: defaultDef.radius, status: createStatusState(), poison: createPoison(), debuffs: createDebuffs(), speedMul: 1, contactMul: 1, swordHitMs: -Infinity, sprite, index: -1 });
    }
  }

  get count(): number {
    return this.active.length;
  }

  get maxRadius(): number {
    return this.active.reduce((max, enemy) => Math.max(max, enemy.radius), 0);
  }

  /** 池已满时返回 false */
  spawn(def: EnemyDef, x: number, y: number, hpMul: number): boolean {
    const enemy = this.free.pop();
    if (!enemy) return false;
    enemy.generation++;
    enemy.deathPoison = createPoison();
    enemy.deathTriggered = false;
    enemy.plagueDepth = null;
    enemy.x = x;
    enemy.y = y;
    enemy.def = def;
    enemy.radius = def.radius;
    enemy.hp = def.hp * hpMul;
    enemy.maxHp = enemy.hp;
    enemy.speedMul = 1;
    enemy.contactMul = 1;
    enemy.swordHitMs = -Infinity;
    resetStatus(enemy.status);
    resetPoisonState(enemy.poison);
    resetDebuffs(enemy.debuffs);
    enemy.index = this.active.length;
    enemy.sprite.setTexture(enemyTextureKey(def));
    enemy.sprite.setPosition(x, y).setVisible(true).setActive(true).clearTint();
    this.active.push(enemy);
    this.onSpawn?.(enemy);
    return true;
  }

  /** 扣血，死亡时回收并返回 true。flash 为 false 时不闪白（持续伤害） */
  damage(enemy: Enemy, amount: number, flash = true, cause?: DeathCause): boolean {
    if (enemy.index < 0) return false;
    enemy.hp -= amount;
    if (enemy.hp > 0) {
      if (flash) enemy.sprite.setTintFill(0xffffff);
      return false;
    }
    enemy.deathPoison = { ...(cause?.poison ?? enemy.poison) };
    enemy.deathTriggered = cause?.triggered ?? false;
    enemy.plagueDepth = cause?.plagueDepth ?? null;
    this.release(enemy);
    return true;
  }

  isAlive(enemy: Enemy): boolean {
    return enemy.index >= 0;
  }

  /** 功法击退：普通敌人全额，精英减半，首领不动；返回实际推开的距离 */
  push(enemy: Enemy, dirX: number, dirY: number, distance: number): number {
    const rank = rankOf(enemy.def);
    const actual = rank === 'boss' ? 0 : rank === 'elite' ? distance / 2 : distance;
    if (actual > 0) this.knockback(enemy, dirX, dirY, actual);
    return actual;
  }

  /** 击退：沿 (dirX, dirY) 方向移动 distance 像素 */
  knockback(enemy: Enemy, dirX: number, dirY: number, distance: number): void {
    const len = Math.hypot(dirX, dirY);
    if (len === 0 || enemy.index < 0) return;
    enemy.x += (dirX / len) * distance;
    enemy.y += (dirY / len) * distance;
  }

  /**
   * 结算持续伤害、追踪目标、互相推开、重建网格。
   * poison.mul 为毒伤加成倍率，poison.dpsPerStack 为每层每秒毒伤；onKill 在持续伤害致死时调用
   */
  update(
    dtMs: number, target: Vec2, statusParams: StatusParams, poison: { mul: number; dpsPerStack: number },
    onKill: (x: number, y: number, def: EnemyDef) => void,
  ): void {
    const dtSec = dtMs / 1000;
    const poisonParams = { ...POISON_V4, dpsPerStack: poison.dpsPerStack };
    // 倒序遍历：release 会把末尾元素换到当前位置
    for (let i = this.active.length - 1; i >= 0; i--) {
      const e = this.active[i];
      const poisonBefore = { ...e.poison };
      // 冥火引：首领毒层不自然消退，本帧按整段时间结算；毒伤易伤按减益到期边界分段（poisonDamageOverTime）
      let preserve = false;
      for (const effect of this.poisonEffects) if (effect.preserve?.(e)) preserve = true;
      const view = preserve ? { ...e.poison, ms: Math.max(e.poison.ms, dtMs) } : e.poison;
      let poisonDot = poisonDamageOverTime(view, dtMs, poisonParams.dpsPerStack, e.debuffs) * poison.mul;
      for (const effect of this.poisonEffects) poisonDot = effect.modifyDamage?.(e, poisonDot) ?? poisonDot;
      tickDebuffs(e.debuffs, dtMs);
      tickPoison(e.poison, dtMs, poisonParams, preserve);
      const dot = tickStatus(e.status, dtMs, statusParams) + poisonDot;
      if (dot > 0 && this.damage(e, dot, false, { poison: poisonBefore, triggered: poisonBefore.plagueDepth !== undefined,
        plagueDepth: poisonBefore.plagueDepth })) onKill(e.x, e.y, e.def);
    }
    for (const e of this.active) {
      const step = e.def.speed * dtSec;
      const speedMul = e.speedMul * (isParalyzed(e.status) ? statusParams.paralyze.speedMul : 1) * speedMultiplier(e.debuffs, rankOf(e.def));
      if (speedMul === 0) continue;
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        e.x += (dx / len) * step * speedMul;
        e.y += (dy / len) * step * speedMul;
      }
    }
    this.rebuildGrid();
    this.separate();
    for (const e of this.active) {
      // 立绘默认朝右，主角在左侧时翻转
      e.sprite.setPosition(e.x, e.y).setFlipX(target.x < e.x);
      // 麻痹优先于中毒，其余按 statusTint 的顺序
      const tint = e.status.paralyzeMs <= 0 && e.poison.stacks > 0 ? STATUS_COLORS.poison
        : statusTint(e.status, STATUS_COLORS) ?? (e.contactMul > 1 ? DEMON_TINT : null);
      if (tint !== null) {
        e.sprite.setTint(tint);
      } else if (e.sprite.isTinted) {
        e.sprite.clearTint();
      }
    }
    this.rebuildGrid();
  }

  private rebuildGrid(): void {
    this.grid.clear();
    for (const e of this.active) this.grid.insert(e);
  }

  // 简单的单轮分离，避免怪物叠成一个点
  private separate(): void {
    const maxRadius = this.maxRadius;
    for (const e of this.active) {
      this.grid.queryRadius(e.x, e.y, e.radius + maxRadius, this.neighbors);
      for (const o of this.neighbors) {
        if (o === e) continue;
        const minDist = e.radius + o.radius;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d = Math.hypot(dx, dy);
        if (d >= minDist || d === 0) continue;
        const push = (minDist - d) / 2;
        e.x += (dx / d) * push;
        e.y += (dy / d) * push;
      }
    }
  }

  private release(enemy: Enemy): void {
    const last = this.active.pop();
    if (last && last !== enemy) {
      this.active[enemy.index] = last;
      last.index = enemy.index;
    }
    enemy.index = -1;
    this.lastReleased = enemy;
    enemy.sprite.setVisible(false).setActive(false);
    this.free.push(enemy);
  }
}
