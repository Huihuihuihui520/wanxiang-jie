import { POISON_SOURCE_INDEX } from '../../../data/techniques';
import { inCircle } from '../../../systems/geometry';
import { calculateWenshenBurstDamage } from '../../../systems/linkTechniques';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import { zonePoolOf } from '../../ZonePool';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { burstsOf } from '../innate/shared';

/** 瘟神不坏体（主毒副体）：站在任意毒修持续区域减伤提高；受击引燃周围毒雾造成基础加气血上限8%毒爆并叠4层 */
export function wenshenBuhuaiBody(host: EffectHost): RunEffect {
  let currentCtx: EffectContext | undefined;
  let active = false;
  let level = 1;
  let lastBurstMs = -Infinity;
  const nearby: Enemy[] = [];

  const offHurt = host.runEvents.on('hurt', () => {
    if (!active || !currentCtx) return;
    const wenshen = currentCtx.catalog.techniques.wenshen_buhuai_body?.levels[level - 1]?.wenshen;
    if (!wenshen) return;

    const now = host.elapsedMs;
    if (now - lastBurstMs < wenshen.burstIntervalMs) return;
    lastBurstMs = now;

    const player = host.combat.player;
    const damage = calculateWenshenBurstDamage(wenshen.burstDamage, host.stats.maxHp, wenshen.hpRatio);
    const radius = wenshen.burstRadius;
    const burstSource: AttackSource = {
      id: 'wenshen_buhuai_body',
      school: 'poison',
      source: 'poison',
      fromTrigger: true,
      color: 0x8e24aa,
      hpDamagePct: 0,
      poisonStacks: wenshen.burstPoisonStacks,
      poisonSource: POISON_SOURCE_INDEX.wenshen_buhuai_body ?? 0,
    };

    host.combat.enemies.grid.queryRadius(player.x, player.y, radius + host.combat.enemies.maxRadius, nearby);
    for (const enemy of nearby) {
      if (host.combat.enemies.isAlive(enemy) && inCircle(player.x, player.y, radius, enemy.x, enemy.y, enemy.radius)) {
        host.combat.hitEnemy(enemy, damage, burstSource);
      }
    }
    burstsOf(host).show('wenshen_buhuai_body', player, radius, 0x8e24aa, host.elapsedMs);
  });

  return {
    id: 'link:wenshen_buhuai_body',
    sync(ctx) {
      currentCtx = ctx;
      const owned = ctx.build.techniques.find((t) => t.id === 'wenshen_buhuai_body');
      const shouldActive =
        !!owned &&
        ctx.build.main === 'poison' &&
        ctx.build.techniques.some((t) => ctx.catalog.techniques[t.id]?.school === 'body');
      if (!shouldActive) {
        if (active) host.removeTimedBuff('wenshen_buhuai_body');
        active = false;
        return;
      }
      active = true;
      level = owned.level;
    },
    update() {
      if (!active || !currentCtx) return;
      const wenshen = currentCtx.catalog.techniques.wenshen_buhuai_body?.levels[level - 1]?.wenshen;
      if (!wenshen) return;

      const player = host.combat.player;
      const inPoisonZone = zonePoolOf(host.combat.scene).isPointInZone(player.x, player.y, 'poison');
      if (inPoisonZone) {
        host.addTimedBuff({
          id: 'wenshen_buhuai_body',
          durationMs: 250,
          damageReductionPct: wenshen.damageReductionPct,
        });
      }
    },
    destroy() {
      offHurt();
      host.removeTimedBuff('wenshen_buhuai_body');
      burstsOf(host).clear('wenshen_buhuai_body', host.elapsedMs);
      active = false;
    },
  };
}
