import { countedProc } from '../../../systems/treasureInnates';
import type { EffectHost } from '../RunEffect';
import { blast, burstsOf, innate, innateSource } from './shared';

export function taixuSword(host: EffectHost) {
  return innate(host, 'taixu_sword', () => {
    let count = 0; let ready = 0;
    const source = innateSource('taixu_sword', 'sword');
    const off = host.runEvents.on('hit', event => {
      if (!event.killed || event.source.school !== 'sword' || event.source.fromTrigger) return;
      const step = countedProc(count, 12, host.elapsedMs, ready); count = step.count;
      if (!step.proc) return;
      const enemies = host.combat.enemies.active;
      if (enemies.length === 0) return;
      const picked = enemies[Math.min(enemies.length - 1, Math.floor(host.combat.rng() * enemies.length))];
      const point = { x: picked.x, y: picked.y };
      ready = host.elapsedMs + 1500;
      blast(host, point, 80, 80, source);
      burstsOf(host).show('taixu_sword', point, 80, source.color, host.elapsedMs);
    });
    return { destroy() { off(); burstsOf(host).clear('taixu_sword', host.elapsedMs); } };
  });
}
