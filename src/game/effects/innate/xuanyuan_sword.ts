import { LIMITS } from '../../../config/limits';
import { scopedVulnerability } from '../../../systems/treasureInnates';
import { zonePoolOf, type Zone } from '../../ZonePool';
import type { EffectHost } from '../RunEffect';
import { innate, SlowLease } from './shared';

export function xuanyuanSword(host: EffectHost) {
  return innate(host, 'xuanyuan_sword', () => {
    const pool = zonePoolOf(host.combat.scene);
    const slow = new SlowLease(0.35);
    let next = host.elapsedMs + 8000; let until = 0; let zone: Zone | null = null;
    let center = { ...host.combat.player };
    const inside = (enemy: { x: number; y: number }) => until > host.elapsedMs && Math.hypot(enemy.x - center.x, enemy.y - center.y) <= 200;
    const off = host.combat.addDamageModifier((enemy, source, damage) =>
      source.school === 'sword' && source.source === 'direct' && !source.fromTrigger && inside(enemy)
        ? scopedVulnerability(damage, enemy.debuffs.vulnMs > 0 ? enemy.debuffs.vulnPct : 0, 0.25) : damage);
    const offKill = host.runEvents.on('kill', () => slow.retain(host.combat.enemies.active, host.elapsedMs));
    return {
      update() {
        const now = host.elapsedMs;
        if (now >= next && LIMITS.maxInnateDomains > 0) {
          next = now + 8000; until = now + 3000; center = { ...host.combat.player };
          zone ??= pool.acquire(); if (zone) zone.school = 'sword';
        }
        if (until <= now && zone) { pool.release(zone); zone = null; }
        const targets = host.combat.enemies.active.filter(inside);
        slow.retain(targets, now);
        for (const enemy of targets) slow.apply(enemy, now);
        if (zone) zone.graphics.setName('innate:xuanyuan_sword').clear().setPosition(center.x, center.y).setVisible(true)
          .lineStyle(3, 0xffe082, 0.7).strokeCircle(0, 0, 200).fillStyle(0xffe082, 0.1).fillCircle(0, 0, 200);
      },
      destroy() { off(); offKill(); slow.retain([], host.elapsedMs); if (zone) pool.release(zone); },
    };
  });
}
