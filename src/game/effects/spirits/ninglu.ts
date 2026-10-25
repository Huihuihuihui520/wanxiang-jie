import { SPIRITS_BY_ID } from '../../../data/spirits';
import { effectiveAttack } from '../../../systems/attackParams';
import { spiritsFor } from '../../../systems/build';
import { inCircle } from '../../../systems/geometry';
import { applyPoison, clearPoison, POISON_V4 } from '../../../systems/poison';
import { dewQueue, refreshedPoisonMs, reservePoisonPearl } from '../../../systems/poisonSpirits';
import type { Vec2 } from '../../../systems/vec';
import { zonePoolOf, type Zone } from '../../ZonePool';
import type { EffectHost, RunEffect } from '../RunEffect';
import { dewHooks } from './dewHooks';

interface Pending extends Vec2 { id: string; at: number }
export function ninglu(host: EffectHost): RunEffect & { readonly pearlCount: number } {
  const rule = SPIRITS_BY_ID.ninglu.rule;
  if (rule.kind !== 'dew') throw new Error('凝露规则不匹配');
  const allowed = new Set<string>(), pearls: Zone[] = [];
  let pending: Pending[] = [];
  const clear = () => { for (const p of pearls) zonePoolOf(host.combat.scene).release(p); pearls.length = 0; pending = []; };
  const place = (at: Vec2) => {
    const pool = zonePoolOf(host.combat.scene), retired = reservePoisonPearl(pearls);
    if (retired) pool.release(retired);
    const zone = pool.acquire(); if (!zone) return;
    Object.assign(zone, { ...at, radius: rule.radius, expiresAt: host.elapsedMs + rule.lifetimeMs, nextTickAt: Infinity, school: undefined });
    zone.graphics.clear().setPosition(at.x, at.y).setScale(1).setVisible(true).fillStyle(0xaa00ff, 0.85)
      .fillPoints([{ x: 0, y: -12 }, { x: 8, y: 0 }, { x: 0, y: 12 }, { x: -8, y: 0 }], true);
    pearls.push(zone);
  };
  return {
    id: 'spirit:ninglu', get pearlCount() { return pearls.length; },
    sync(ctx) {
      allowed.clear();
      if (ctx.build.main === 'poison' && ctx.build.second === 'specialist') for (const owned of ctx.build.techniques) {
        const def = ctx.catalog.techniques[owned.id]; if (!def || def.school !== 'poison') continue;
        const attack = effectiveAttack(def, owned.level, { branch: ctx.build.branch, nascent: ctx.nascent, spirits: spiritsFor(ctx.build, def, ctx.catalog) });
        if (attack?.extras.dew) allowed.add(def.id);
      }
      if (allowed.size) dewHooks.set(host.combat, (source, at, endAt) => {
        if (allowed.has(source.id)) pending = dewQueue(pending, { ...at, id: source.id, at: endAt }).sort((a, b) => a.at - b.at);
      });
      else { dewHooks.delete(host.combat); clear(); }
      pending = pending.filter(p => allowed.has(p.id));
    },
    update() {
      if (!allowed.size) return;
      const pool = zonePoolOf(host.combat.scene);
      for (let i = pearls.length - 1; i >= 0; i--) if (host.elapsedMs >= pearls[i].expiresAt) { pool.release(pearls[i]); pearls.splice(i, 1); }
      while (pending.length && pending[0].at <= host.elapsedMs) place(pending.shift()!);
      for (let i = pearls.length - 1; i >= 0; i--) {
        const p = pearls[i], enemy = host.combat.enemies.active.find(e => host.combat.enemies.isAlive(e) && inCircle(p.x, p.y, p.radius, e.x, e.y, e.radius));
        if (!enemy) continue;
        if (enemy.poison.ms <= 0) clearPoison(enemy.poison);
        // 器灵使用非功法来源位0，不凭空增加百毒交汇的功法种类。
        applyPoison(enemy.poison, rule.stacks, 0, POISON_V4, host.stats.poisonDurationBonusMs);
        for (const target of host.combat.enemies.active) if (inCircle(enemy.x, enemy.y, rule.refreshRadius, target.x, target.y, target.radius))
          target.poison.ms = refreshedPoisonMs(target.poison, POISON_V4.durationMs + host.stats.poisonDurationBonusMs);
        pool.release(p); pearls.splice(i, 1);
      }
    },
    destroy() { dewHooks.delete(host.combat); clear(); allowed.clear(); },
  };
}
