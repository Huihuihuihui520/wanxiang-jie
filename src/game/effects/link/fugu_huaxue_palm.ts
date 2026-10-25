import { LIMITS } from '../../../config/limits';
import { POISON_SOURCE_INDEX } from '../../../data/techniques';
import { inCircle } from '../../../systems/geometry';
import { calculateFuguHeal, isFuguPoisonTrigger } from '../../../systems/linkTechniques';
import { applyPoison, POISON_V4 } from '../../../systems/poison';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import { zonePoolOf, type Zone } from '../../ZonePool';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';

/** 腐骨化血掌（主体副毒）：体修范围与反震命中叠毒；拳罡击退敌人留下毒液带；站在毒液带或周围有染毒敌人每秒回复气血 */
export function fuguHuaxuePalm(host: EffectHost): RunEffect {
  let currentCtx: EffectContext | undefined;
  let active = false;
  let level = 1;

  const pool = zonePoolOf(host.combat.scene);
  const trails: Zone[] = [];
  const nearby: Enemy[] = [];
  let healTimerMs = 0;
  let waveTrails = 0;

  function clearTrails(): void {
    for (const z of trails) pool.release(z);
    trails.length = 0;
    waveTrails = 0;
  }

  const offHit = host.runEvents.on('hit', ({ enemy, source }) => {
    if (!active || !currentCtx) return;
    if (!host.combat.enemies.isAlive(enemy)) return;
    if (!isFuguPoisonTrigger(source)) return;

    const fugu = currentCtx.catalog.techniques.fugu_huaxue_palm?.levels[level - 1]?.fuguPalm;
    if (!fugu) return;
    const poisonSource = POISON_SOURCE_INDEX.fugu_huaxue_palm ?? 0;
    applyPoison(enemy.poison, fugu.poisonStacks, poisonSource, POISON_V4, host.stats.poisonDurationBonusMs);
  });

  const offCast = host.runEvents.on('cast', ({ source }) => {
    if (source.school === 'body') waveTrails = 0;
  });

  const offKnockback = host.runEvents.on('knockback', ({ enemy, source, distance }) => {
    if (!active || !currentCtx) return;
    if (source.school !== 'body' || source.fromTrigger || distance <= 0) return;

    const fugu = currentCtx.catalog.techniques.fugu_huaxue_palm?.levels[level - 1]?.fuguPalm;
    if (!fugu) return;
    if (waveTrails >= fugu.maxTrailsPerWave) return;
    if (trails.length >= LIMITS.maxPoisonTrails) {
      pool.release(trails.shift()!);
    }

    const zone = pool.acquire();
    if (!zone) return;
    waveTrails++;
    Object.assign(zone, {
      x: enemy.x,
      y: enemy.y,
      radius: fugu.trailRadius,
      expiresAt: host.elapsedMs + fugu.trailDurationMs,
      nextTickAt: host.elapsedMs + fugu.trailTickMs,
      school: 'poison',
    });
    zone.graphics
      .setName('link:fugu_huaxue_palm')
      .clear()
      .setPosition(enemy.x, enemy.y)
      .setVisible(true)
      .fillStyle(0x7cb342, 0.35)
      .fillCircle(0, 0, fugu.trailRadius);
    trails.push(zone);
  });

  return {
    id: 'link:fugu_huaxue_palm',
    sync(ctx) {
      currentCtx = ctx;
      const owned = ctx.build.techniques.find((t) => t.id === 'fugu_huaxue_palm');
      const shouldActive =
        !!owned &&
        ctx.build.main === 'body' &&
        ctx.build.techniques.some((t) => ctx.catalog.techniques[t.id]?.school === 'poison');
      if (!shouldActive) {
        if (active) clearTrails();
        active = false;
        return;
      }
      active = true;
      level = owned.level;
    },
    update(dtMs) {
      if (!active || !currentCtx) return;
      const fugu = currentCtx.catalog.techniques.fugu_huaxue_palm?.levels[level - 1]?.fuguPalm;
      if (!fugu) return;

      const now = host.elapsedMs;
      const trailSource: AttackSource = {
        id: 'fugu_huaxue_palm:trail',
        school: 'poison',
        source: 'poison',
        fromTrigger: true,
        color: 0x7cb342,
        hpDamagePct: 0,
        poisonStacks: 0,
        poisonSource: 0,
      };

      for (let i = trails.length - 1; i >= 0; i--) {
        const zone = trails[i];
        if (now >= zone.expiresAt) {
          pool.release(zone);
          trails.splice(i, 1);
          continue;
        }
        if (now >= zone.nextTickAt) {
          zone.nextTickAt += fugu.trailTickMs;
          host.combat.enemies.grid.queryRadius(zone.x, zone.y, zone.radius + host.combat.enemies.maxRadius, nearby);
          for (const enemy of nearby) {
            if (!host.combat.enemies.isAlive(enemy) || !inCircle(zone.x, zone.y, zone.radius, enemy.x, enemy.y, enemy.radius)) continue;
            if (!host.combat.passGate(enemy.id, 'fugu_trail', fugu.trailTickMs)) continue;
            host.combat.hitEnemy(enemy, fugu.trailDamage, trailSource);
          }
        }
      }

      healTimerMs += dtMs;
      if (healTimerMs >= 1000) {
        healTimerMs -= 1000;
        const player = host.combat.player;
        const standingOnTrail = trails.some((z) => Math.hypot(player.x - z.x, player.y - z.y) <= z.radius);
        host.combat.enemies.grid.queryRadius(player.x, player.y, fugu.healRadius + host.combat.enemies.maxRadius, nearby);
        const hasNearbyPoisoned = nearby.some(
          (e) => host.combat.enemies.isAlive(e) && inCircle(player.x, player.y, fugu.healRadius, e.x, e.y, e.radius) && e.poison.stacks > 0,
        );
        const heal = calculateFuguHeal(fugu.healPerSec, standingOnTrail, hasNearbyPoisoned);
        if (heal > 0) host.healPlayer(heal);
      }
    },
    destroy() {
      offHit();
      offCast();
      offKnockback();
      clearTrails();
      active = false;
    },
  };
}
