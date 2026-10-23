import type Phaser from 'phaser';
import type { ArtifactDef } from '../data/artifacts/types';
import type { Loadout } from '../systems/loadout';
import { createBehavior, type ArtifactBehavior } from './behaviors';
import type { CombatContext } from './CombatContext';

interface Slot {
  def: ArtifactDef;
  level: number;
  behavior: ArtifactBehavior;
}

// 让已装备的法宝与行为实例保持一致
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

  /** 配装变化后调用：新增、升级、移除（含进化替换）对应的行为 */
  sync(loadout: Loadout): void {
    const owned = new Set(loadout.artifacts.map((a) => a.id));
    for (const [id, slot] of this.slots) {
      if (!owned.has(id)) {
        slot.behavior.destroy();
        this.slots.delete(id);
      }
    }
    for (const item of loadout.artifacts) {
      const def = this.defs.get(item.id);
      if (!def) throw new Error(`未知法宝: ${item.id}`);
      const params = def.levels[Math.min(item.level, def.levels.length) - 1];
      const slot = this.slots.get(item.id);
      if (!slot) {
        this.slots.set(item.id, { def, level: item.level, behavior: createBehavior(this.scene, def, params) });
      } else if (slot.level !== item.level) {
        slot.level = item.level;
        slot.behavior.configure(params);
      }
    }
  }

  update(dtMs: number, ctx: CombatContext): void {
    for (const slot of this.slots.values()) slot.behavior.update(dtMs, ctx);
  }

  destroy(): void {
    for (const slot of this.slots.values()) slot.behavior.destroy();
    this.slots.clear();
  }
}
