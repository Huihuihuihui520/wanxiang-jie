import { PILLS } from '../data/run';
import { createPills, maybeTakePill, type PillState } from '../systems/pills';
import { addShield, createRecoveryBudget, grantRecovery, type RecoveryBudget } from '../systems/recovery';
import type { PlayerStatsV4 } from '../systems/stats';
import type { RunEvents } from './RunEvents';

/** 气血、护盾、受伤需要的场景成员（GameScene 直接满足） */
interface Host {
  hp: number;
  shield: number;
  readonly stats: Readonly<PlayerStatsV4>;
  readonly elapsedMs: number;
  readonly runEvents: RunEvents;
  readonly swordAux: {
    readonly reserved: number;
    absorb(amount: number, contact: boolean): { shield: number; damage: number };
  };
  readonly bodyAux: { onShieldDamage(before: number, after: number): void };
  onPlayerHurt(): void;
}

// 主角气血与护盾（design.md 7.4、第 9 节）：回复上限、护盾上限、受伤顺序、自动回血丹
export class PlayerVitals {
  /** 回血丹以外的回复每秒合计上限 */
  private recovery: RecoveryBudget = createRecoveryBudget();
  pills: PillState = createPills(PILLS.count);

  constructor(private readonly host: Host) {}

  /** 回复气血（基础回血、功法、分支、法宝）：受每秒回复上限约束 */
  heal(amount: number): void {
    const { host } = this;
    if (!Number.isFinite(amount) || amount <= 0 || host.hp >= host.stats.maxHp) return;
    this.restore(grantRecovery(this.recovery, Math.min(amount, host.stats.maxHp - host.hp), host.elapsedMs, host.stats.maxHp));
  }

  /** 直接加气血，不占回复上限（回血丹、气血上限提高） */
  restore(amount: number): void {
    const { host } = this;
    if (Number.isFinite(amount) && amount > 0) host.hp = Math.min(host.stats.maxHp, host.hp + amount);
  }

  /** 增加护盾，不超过气血上限的 25% */
  gainShield(amount: number): void {
    this.host.shield = addShield(this.host.shield, amount, this.host.stats.maxHp);
  }

  /** 主角扣血的唯一入口；0 伤害不会触发受伤效果 */
  damage(amount: number, contact: boolean): void {
    if (!(amount > 0)) return;
    const { host } = this;
    // 护盾先承伤；被护盾完全挡下也算受到伤害（会触发反震等受伤效果）
    const ordinaryShield = Math.max(0, host.shield - host.swordAux.reserved);
    const absorbed = host.swordAux.absorb(amount, contact);
    host.shield = absorbed.shield;
    host.hp = Math.max(0, host.hp - absorbed.damage);
    host.bodyAux.onShieldDamage(ordinaryShield, Math.max(0, host.shield - host.swordAux.reserved));
    host.runEvents.emit('hurt', { amount, hpLost: absorbed.damage, contact });
    // 伤害结算后仍存活才服药：回血丹不能抢在致命伤之前救命，也不占每秒回复上限
    const pill = maybeTakePill(this.pills, host.hp, host.stats.maxHp, host.elapsedMs, PILLS);
    this.pills = pill.state;
    this.restore(pill.heal);
    host.onPlayerHurt();
  }
}
