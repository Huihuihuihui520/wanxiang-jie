import { effectiveAttack } from '../../../systems/attackParams';
import { spiritsFor } from '../../../systems/build';
import type { Vec2 } from '../../../systems/vec';
import { ChainLinks } from '../../behaviors/ChainLinks';
import type { AttackSource, CombatContext } from '../../CombatContext';
import type { EffectHost, RunEffect } from '../RunEffect';

/** #103周天限时行为发布节点；本PR独立于该分支，集成后自动接入同一气链实现。 */
export function temporaryChains(host: EffectHost): RunEffect & { readonly trackerCount: number } {
  const rules = new Map<string, NonNullable<ReturnType<typeof effectiveAttack>>['extras']['chain']>();
  const trackers = new Map<string, ChainLinks>();
  const ended = (id: string) => { trackers.get(id)?.destroy(); trackers.delete(id); };
  const nodes = (ctx: CombatContext, source: AttackSource, positions: Vec2[], damage: number) => {
    const rule = rules.get(source.id); if (!rule) return;
    let links = trackers.get(source.id);
    if (!links) { links = new ChainLinks(host.combat.scene, source); trackers.set(source.id, links); }
    links.configure(rule); links.update(ctx, positions, damage);
  };
  host.combat.scene.events.on('temporary-orbit-nodes', nodes).on('temporary-orbit-ended', ended);
  return {
    id: 'spirit:temporary-chains', get trackerCount() { return trackers.size; },
    sync(ctx) {
      rules.clear();
      for (const owned of ctx.build.techniques) {
        const def = ctx.catalog.techniques[owned.id]; if (!def) continue;
        const spirits = spiritsFor(ctx.build, def, ctx.catalog);
        const attack = effectiveAttack(def, owned.level, { branch: ctx.build.branch, nascent: ctx.nascent, spirits });
        if (attack?.params.kind === 'orbit' && attack.extras.chain && spirits.some(s => s.rule.kind === 'toOrbit')) rules.set(def.id, attack.extras.chain);
      }
      for (const id of trackers.keys()) if (!rules.has(id)) ended(id);
    },
    destroy() {
      host.combat.scene.events.off('temporary-orbit-nodes', nodes).off('temporary-orbit-ended', ended);
      for (const id of trackers.keys()) ended(id); rules.clear();
    },
  };
}
