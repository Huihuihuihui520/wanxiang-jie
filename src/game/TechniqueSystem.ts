import type Phaser from 'phaser';
import { POISON_SOURCE_INDEX } from '../data/techniques';
import type { AttackParams, TechniqueDef } from '../data/types';
import { effectiveAttack } from '../systems/attackParams';
import { spiritsFor, type Build, type BuildCatalog } from '../systems/build';
import { createBehavior, type AttackBehavior } from './behaviors';
import type { AttackSource, CombatContext } from './CombatContext';

interface Slot {
  /** 层数、分支与器灵组成的签名，变化时重新配置参数 */
  signature: string;
  kind: AttackParams['kind'];
  source: AttackSource;
  behavior: AttackBehavior;
}

/** 由功法定义与最终参数生成攻击来源 */
export function sourceOf(def: TechniqueDef, level: number, params: AttackParams): AttackSource {
  const data = def.levels[Math.min(level, def.levels.length) - 1];
  return {
    id: def.id, school: def.school, source: def.source, color: def.color,
    hpDamagePct: data?.hpDamagePct ?? 0, poisonStacks: data?.poison?.stacks ?? 0,
    poisonSource: POISON_SOURCE_INDEX[def.id] ?? 0,
    landRadius: params.kind === 'projectile' ? params.landRadius : undefined,
  };
}

// 让攻击功法与行为实例保持一致：学会、升层、换器灵时创建或重新配置，攻击方式变化时重建
export class TechniqueSystem {
  private readonly slots = new Map<string, Slot>();

  constructor(private readonly scene: Phaser.Scene) {}

  sync(build: Build, catalog: BuildCatalog, nascent = false): void {
    const wanted = new Set<string>();
    for (const owned of build.techniques) {
      const def = catalog.techniques[owned.id];
      if (!def) continue;
      const spirits = spiritsFor(build, def, catalog);
      const attack = effectiveAttack(def, owned.level, { branch: build.branch, nascent, spirits });
      if (!attack) continue;
      wanted.add(def.id);
      const signature = JSON.stringify([owned.level, build.branch ?? '', nascent, spirits.map((s) => s.id)]);
      const slot = this.slots.get(def.id);
      if (slot?.signature === signature) continue;
      const source = sourceOf(def, owned.level, attack.params);
      if (slot && slot.kind === attack.params.kind) {
        Object.assign(slot.source, source);
        slot.signature = signature;
        slot.behavior.configure(attack.params);
        continue;
      }
      slot?.behavior.destroy();
      this.slots.set(def.id, {
        signature, kind: attack.params.kind, source, behavior: createBehavior(this.scene, source, attack.params),
      });
    }
    for (const [id, slot] of this.slots) {
      if (wanted.has(id)) continue;
      slot.behavior.destroy();
      this.slots.delete(id);
    }
  }

  /** 当前在出手的功法 id（e2e 读取） */
  get ids(): string[] {
    return [...this.slots.keys()];
  }

  update(dtMs: number, ctx: CombatContext): void {
    for (const slot of this.slots.values()) slot.behavior.update(dtMs, ctx);
  }

  advance(ms: number): void {
    for (const slot of this.slots.values()) slot.behavior.advance?.(ms);
  }

  destroy(): void {
    for (const slot of this.slots.values()) slot.behavior.destroy();
    this.slots.clear();
  }
}
