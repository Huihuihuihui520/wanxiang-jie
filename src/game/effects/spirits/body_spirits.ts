import { SPIRITS_BY_ID } from '../../../data/spirits';
import { applyDebuff, rankOf } from '../../../systems/debuffs';
import { spiritsFor } from '../../../systems/build';
import { effectiveAttack } from '../../../systems/attackParams';
import { inCircle } from '../../../systems/geometry';
import { consumeAweBurst } from '../../../systems/bodySpirits';
import { createBudget } from '../../../systems/rateLimit';
import type { Enemy } from '../../EnemyManager';
import type { EffectHost, RunEffect } from '../RunEffect';
import { blast, burstsOf, innateSource } from '../innate/shared';
import { aweHooks } from './aweHooks';

export function bodySpirits(host: EffectHost): RunEffect {
  const awe = SPIRITS_BY_ID.numu.rule, stamp = SPIRITS_BY_ID.shanyue.rule;
  if (awe.kind !== 'awe' || stamp.kind !== 'stamp') throw new Error('体系器灵规则不匹配');
  const area = new Set<string>(), stamped = new Set<string>();
  let active = false, visual = false;
  const gates = new Map<Enemy, { generation: number; readyAt: number }>();
  const marked = new Map<Enemy, { generation: number; expiresAt: number }>();
  const budget = createBudget(), burst = { ...innateSource('numu', 'body'), id: 'spirit:numu' };
  const stun = () => {
    if (!active) return;
    for (const enemy of host.combat.enemies.active) {
      if (rankOf(enemy.def) !== 'normal' || !inCircle(host.combat.player.x, host.combat.player.y, awe.radius, enemy.x, enemy.y, enemy.radius)) continue;
      const gate = gates.get(enemy);
      if (gate?.generation === enemy.generation && gate.readyAt > host.elapsedMs) continue;
      gates.set(enemy, { generation: enemy.generation, readyAt: host.elapsedMs + awe.intervalMs });
      marked.set(enemy, { generation: enemy.generation, expiresAt: host.elapsedMs + awe.stunMs });
      applyDebuff(enemy.debuffs, { rootMs: awe.stunMs }, 'normal');
    }
  };
  const offDamage = host.combat.addDamageModifier((_enemy, source, damage) => {
    if (active && source.school === 'body' && source.source === 'counter') stun();
    // 在完整伤害之后乘倍率，气血系数、被动气血系数、真实暴击和本命神通均只计算一次。
    return !source.fromTrigger && stamped.has(source.id) ? damage * stamp.damageMul : damage;
  });
  const offKill = host.runEvents.on('kill', ({ enemy, x, y }) => {
    if (!enemy) return;
    const mark = marked.get(enemy); marked.delete(enemy); gates.delete(enemy);
    if (!active || !mark || mark.generation !== enemy.generation || host.elapsedMs >= mark.expiresAt || enemy.deathTriggered) return;
    if (!consumeAweBurst(budget, host.elapsedMs)) return;
    blast(host, { x, y }, awe.burstRadius, awe.burstDamage, burst);
    burstsOf(host).show('numu', { x, y }, awe.burstRadius, burst.color, host.elapsedMs);
    visual = true;
  });
  return {
    id: 'spirits:body',
    sync(ctx) {
      area.clear(); stamped.clear(); active = false;
      if (ctx.build.main === 'body' && ctx.build.second === 'specialist') for (const owned of ctx.build.techniques) {
        const def = ctx.catalog.techniques[owned.id]; if (!def || def.school !== 'body') continue;
        const spirits = spiritsFor(ctx.build, def, ctx.catalog);
        const attack = effectiveAttack(def, owned.level, { branch: ctx.build.branch, nascent: ctx.nascent, spirits });
        if (attack?.extras.stamp) stamped.add(def.id);
        if (spirits.some(s => s.id === 'numu') && (attack?.tags.includes('area') || def.tags.includes('passive'))) {
          active = true; if (attack?.tags.includes('area')) area.add(def.id);
        }
      }
      aweHooks.set(host.combat, (source, counter) => { if (counter || (area.has(source.id) && !source.fromTrigger)) stun(); });
      if (!active) { gates.clear(); marked.clear(); budget.used = 0;
        if (visual) burstsOf(host).clear('numu', host.elapsedMs); visual = false; }
    },
    update() {
      for (const [enemy, mark] of marked) if (!host.combat.enemies.isAlive(enemy) || enemy.generation !== mark.generation || host.elapsedMs >= mark.expiresAt) marked.delete(enemy);
      for (const [enemy, gate] of gates) if (!host.combat.enemies.isAlive(enemy) || enemy.generation !== gate.generation || host.elapsedMs >= gate.readyAt) gates.delete(enemy);
      if (visual) burstsOf(host).update(host.elapsedMs);
    },
    destroy() { offDamage(); offKill(); aweHooks.delete(host.combat); gates.clear(); marked.clear(); stamped.clear(); area.clear();
      if (visual) burstsOf(host).clear('numu', host.elapsedMs); visual = false; },
  };
}
