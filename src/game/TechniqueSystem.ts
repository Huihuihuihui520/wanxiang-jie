import type Phaser from 'phaser';
import { BRANCH_PARAMS } from '../data/branches';
import { POISON_SOURCE_INDEX } from '../data/techniques';
import type { AttackParams, TechniqueDef } from '../data/types';
import { effectiveAttack, type AttackExtras } from '../systems/attackParams';
import { spiritsFor, type Build, type BuildCatalog } from '../systems/build';
import { passCooldown, type Cooldown } from '../systems/rateLimit';
import { createBehavior, type AttackBehavior } from './behaviors';
import type { AttackSource, CombatContext } from './CombatContext';

interface Slot {
  /** 层数、分支与器灵组成的签名，变化时重新配置参数 */
  signature: string;
  kind: AttackParams['kind'];
  source: AttackSource;
  behavior: AttackBehavior;
  extras: AttackExtras;
  /** 逆鳞重放的间隔 */
  counter: Cooldown;
}

/** 由功法定义与最终参数生成攻击来源 */
export function sourceOf(def: TechniqueDef, level: number, params: AttackParams, extras?: AttackExtras): AttackSource {
  const data = def.levels[Math.min(level, def.levels.length) - 1];
  return {
    fromTrigger: data?.poisonBurst ? true : undefined, poisonDamage: !!data?.poisonBurst,
    poisonBurst: data?.poisonBurst ? { ...data.poisonBurst, multiplier: data.poisonBurst.multiplier * (extras?.poisonBurstMul ?? 1) } : undefined,
    id: def.id, school: def.school, source: def.source, color: def.color,
    hpDamagePct: data?.hpDamagePct ?? 0, poisonStacks: data?.poison?.stacks ?? 0,
    poisonSource: POISON_SOURCE_INDEX[def.id] ?? 0,
    landRadius: params.kind === 'projectile' ? params.landRadius : undefined,
    debuff: data?.debuff,
  };
}

// 让攻击功法与行为实例保持一致：学会、升层、换器灵时创建或重新配置，攻击方式变化时重建
export class TechniqueSystem {
  private readonly slots = new Map<string, Slot>();

  constructor(private readonly scene: Phaser.Scene) {}

  /** nascent：已进入元婴，金丹分支使用元婴强化 */
  sync(build: Build, catalog: BuildCatalog, nascent = false): void {
    const chongjunOwned = build.techniques.find((t) => t.id === 'chongjun_pozhen_sword');
    const chongjunDef = chongjunOwned ? catalog.techniques.chongjun_pozhen_sword : undefined;
    const chongjun = chongjunOwned && chongjunDef ? chongjunDef.levels[chongjunOwned.level - 1]?.chongjun : undefined;

    const wanted = new Set<string>();
    for (const owned of build.techniques) {
      const def = catalog.techniques[owned.id];
      if (!def) continue;
      const spirits = spiritsFor(build, def, catalog);
      const attack = effectiveAttack(def, owned.level, { branch: build.branch, nascent, spirits });
      if (!attack) continue;
      if (chongjun && def.school === 'sword' && attack.params.kind === 'projectile') {
        attack.params.range = Math.round(attack.params.range * chongjun.rangeMul);
        attack.params.hitRadius = (attack.params.hitRadius ?? 10) * chongjun.widthMul;
        attack.params.scaleY = (attack.params.scaleY ?? 1) * chongjun.widthMul;
        if (attack.params.wave) attack.params.wave.width *= chongjun.widthMul;
      }
      wanted.add(def.id);
      const signature = JSON.stringify([
        owned.level, build.branch ?? '', nascent, spirits.map((s) => s.id),
        def.school === 'sword' && attack.params.kind === 'projectile' ? (chongjunOwned?.level ?? 0) : 0,
      ]);
      const slot = this.slots.get(def.id);
      if (slot?.signature === signature) continue;
      const source = sourceOf(def, owned.level, attack.params, attack.extras);
      source.execute = attack.extras.executePct > 0 ? BRANCH_PARAMS.sword_execute : undefined;
      if (chongjun && def.school === 'sword' && attack.params.kind === 'projectile') {
        source.hpDamagePct += chongjun.hpRatio;
      }
      if (slot && slot.kind === attack.params.kind) {
        Object.assign(slot.source, source);
        slot.signature = signature;
        slot.extras = attack.extras;
        slot.behavior.configure(attack.params, attack.extras);
        continue;
      }
      slot?.behavior.destroy();
      this.slots.set(def.id, {
        signature, kind: attack.params.kind, source, extras: attack.extras, counter: { readyAtMs: 0 },
        behavior: createBehavior(this.scene, source, attack.params, attack.extras),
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

  /** 明镜剑心只推进剑修功法；不推进距离、护盾或其他流派。 */
  advanceSword(ms: number): void {
    for (const slot of this.slots.values()) {
      if (slot.source.school === 'sword') slot.behavior.advance?.(ms);
    }
  }

  /** 主角受伤：装了逆鳞的攻击立即就绪（各自独立间隔） */
  onHurt(nowMs: number): void {
    for (const slot of this.slots.values()) {
      const interval = slot.extras.counterIntervalMs;
      if (interval !== null && passCooldown(slot.counter, nowMs, interval)) slot.behavior.advance?.(Infinity);
    }
  }

  destroy(): void {
    for (const slot of this.slots.values()) slot.behavior.destroy();
    this.slots.clear();
  }
}
