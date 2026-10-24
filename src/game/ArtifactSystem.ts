import type Phaser from 'phaser';
import type { ArtifactDef } from '../data/artifacts/types';
import { mainArtifacts, socketedIn, type Loadout } from '../systems/loadout';
import { applySpirits, type SpiritExtras } from '../systems/spirits';
import { createBehavior, type ArtifactBehavior } from './behaviors';
import type { CombatContext } from './CombatContext';

interface Slot {
  def: ArtifactDef;
  /** 主法宝等级与辅孔组成的签名，变化时重新配置参数 */
  signature: string;
  behavior: ArtifactBehavior;
  extras: SpiritExtras;
  counterUntil: number;
}

// 让主位法宝与行为实例保持一致；辅孔里的法宝不单独攻击，只作为器灵改装所在的主法宝
export class ArtifactSystem {
  private readonly slots = new Map<string, Slot>();
  private readonly defs: Map<string, ArtifactDef>;

  constructor(
    private readonly scene: Phaser.Scene,
    defs: Readonly<Record<string, ArtifactDef>>,
  ) {
    this.defs = new Map(Object.entries(defs));
  }

  /** 只注册到本次运行，不改动正式法宝表或覆盖已有定义。 */
  registerDebug(def: ArtifactDef): void {
    if (this.defs.has(def.id)) throw new Error(`法宝已注册: ${def.id}`);
    this.defs.set(def.id, def);
  }

  /** 配装变化后调用：新增、升级、移除（含进化替换、移入辅孔）对应的行为，并按辅孔器灵重新配置参数 */
  sync(loadout: Loadout): void {
    const mains = mainArtifacts(loadout);
    const owned = new Set(mains.map((a) => a.id));
    for (const [id, slot] of this.slots) {
      if (!owned.has(id)) {
        slot.behavior.destroy();
        this.slots.delete(id);
      }
    }
    for (const item of mains) {
      const def = this.defOf(item.id);
      const sockets = socketedIn(loadout, item.id);
      const signature = [item.level, ...sockets.map((s) => `${s.id}:${s.level}`)].join('|');
      const slot = this.slots.get(item.id);
      if (slot?.signature === signature) continue;
      const spirits = sockets.flatMap((s) => {
        const spirit = this.defOf(s.id).spirit;
        return spirit ? [{ spirit, level: s.level }] : [];
      });
      const { params, extras } = applySpirits(def.levels[Math.min(item.level, def.levels.length) - 1], spirits);
      if (!slot) {
        this.slots.set(item.id, { def, signature, behavior: createBehavior(this.scene, def, params), extras, counterUntil: 0 });
      } else {
        slot.signature = signature;
        slot.extras = extras;
        slot.behavior.configure(params);
      }
    }
  }

  /** 主位法宝的器灵附加效果（命中附伤、反击、触发器）；不在主位时返回 undefined */
  extrasOf(id: string): SpiritExtras | undefined {
    return this.slots.get(id)?.extras;
  }

  private defOf(id: string): ArtifactDef {
    const def = this.defs.get(id);
    if (!def) throw new Error(`未知法宝: ${id}`);
    return def;
  }

  update(dtMs: number, ctx: CombatContext): void {
    for (const slot of this.slots.values()) slot.behavior.update(dtMs, ctx);
  }

  advance(ms: number): void {
    for (const slot of this.slots.values()) slot.behavior.advance?.(ms);
  }

  onPlayerHurt(nowMs: number): void {
    for (const slot of this.slots.values()) {
      const cooldown = slot.extras.counterCooldownMs;
      if (cooldown === null || nowMs < slot.counterUntil) continue;
      slot.behavior.advance?.(Infinity);
      slot.counterUntil = nowMs + cooldown;
    }
  }

  destroy(): void {
    for (const slot of this.slots.values()) slot.behavior.destroy();
    this.slots.clear();
  }
}
