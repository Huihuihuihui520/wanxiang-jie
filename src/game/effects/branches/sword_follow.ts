import type Phaser from 'phaser';
import { LIMITS } from '../../../config/limits';
import { BRANCH_PARAMS } from '../../../data/branches';
import { onSegment } from '../../../systems/geometry';
import { appendSwordEntity, chargeSwordSouls, swordSoulCount } from '../../../systems/swordBranches';
import { passCooldown } from '../../../systems/rateLimit';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { innateSource } from '../innate/shared';
import { coreSword } from './swordShared';

interface Line { ax: number; ay: number; bx: number; by: number; base: number; until: number; tickAt: number }

export function swordFollow(host: EffectHost): RunEffect & { readonly riftCount: number; readonly hits: number } {
  const b = BRANCH_PARAMS.sword_follow;
  let context: EffectContext | undefined, hits = 0, pending = 0, shotAt = 0, angle = 0, power = 0;
  let rifts: Line[] = [], beam: Line | undefined;
  let graphic: Phaser.GameObjects.Graphics | undefined;
  const cd = { readyAtMs: 0 };
  const source = { ...innateSource('sword_follow', 'sword'), id: 'sword_follow:beam' };
  const riftSource = { ...source, id: 'sword_follow:rift' };
  const damage = (line: Line, base: number, src = source) => {
    for (const enemy of [...host.combat.enemies.active]) {
      if (host.combat.enemies.isAlive(enemy)
        && onSegment(line.ax, line.ay, line.bx, line.by, b.width / 2, enemy.x, enemy.y, enemy.radius))
        host.combat.hitEnemy(enemy, base, src);
    }
  };
  const start = () => {
    if (!context || host.hp <= 0 || pending || hits < (context.nascent ? b.nascentHits : b.hits)) return;
    const core = coreSword(host, context);
    if (!core || !passCooldown(cd, host.elapsedMs, b.intervalMs)) return;
    power = core.base; hits = 0; pending = swordSoulCount(context.nascent); shotAt = host.elapsedMs;
  };
  const off = host.runEvents.on('hit', e => {
    if (!context || e.source.fromTrigger || e.source.school !== 'sword' || e.source.source !== 'direct' || e.damage <= 0) return;
    hits = chargeSwordSouls(hits, context.nascent);
    angle = Math.atan2(e.enemy.y - host.combat.player.y, e.enemy.x - host.combat.player.x);
    start();
  });
  const clear = () => { hits = 0; pending = 0; rifts = []; beam = undefined; cd.readyAtMs = 0; graphic?.clear().setVisible(false); };
  return {
    id: 'branch:sword_follow',
    get riftCount() { return rifts.length; },
    get hits() { return hits; },
    sync(ctx) {
      const active = ctx.build.main === 'sword' && ctx.build.second === 'specialist' && ctx.build.branch === 'sword_follow';
      if (!active || (context && context.nascent !== ctx.nascent)) clear();
      context = active ? ctx : undefined;
    },
    update() {
      if (!context) return;
      start();
      while (pending > 0 && host.elapsedMs >= shotAt) {
        const { x, y } = host.combat.player;
        const line = { ax: x, ay: y, bx: x + Math.cos(angle) * b.length, by: y + Math.sin(angle) * b.length,
          base: power * b.riftDamageMul, until: host.elapsedMs + b.riftMs, tickAt: host.elapsedMs + b.riftTickMs };
        damage(line, power * b.damageMul);
        beam = { ...line, until: host.elapsedMs + b.soulDelayMs };
        if (context.nascent) rifts = appendSwordEntity(rifts, line, LIMITS.maxSwordRifts).entries;
        pending--; shotAt += b.soulDelayMs;
      }
      for (const line of rifts) {
        while (line.tickAt <= Math.min(host.elapsedMs, line.until)) {
          line.tickAt += b.riftTickMs; damage(line, line.base, riftSource);
        }
      }
      rifts = rifts.filter(line => line.until > host.elapsedMs);
      graphic ??= host.combat.scene.add.graphics().setDepth(20);
      graphic.clear().setVisible(true);
      for (const line of rifts) graphic.lineStyle(3, 0x90caf9, 0.3).lineBetween(line.ax, line.ay, line.bx, line.by);
      if (beam && beam.until > host.elapsedMs) graphic.lineStyle(b.width, 0xe0f7fa, 0.6).lineBetween(beam.ax, beam.ay, beam.bx, beam.by);
      const count = pending || swordSoulCount(context.nascent);
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / swordSoulCount(context.nascent);
        const x = host.combat.player.x + Math.cos(a) * 48, y = host.combat.player.y + Math.sin(a) * 48;
        graphic.fillStyle(0xe0f7fa, 0.8).fillTriangle(x, y - 10, x - 4, y + 8, x + 4, y + 8);
      }
    },
    destroy() { off(); clear(); context = undefined; graphic?.destroy(); },
  };
}
