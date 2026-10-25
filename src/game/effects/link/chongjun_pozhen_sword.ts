import { inCircle } from '../../../systems/geometry';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';

/** 重钧破阵剑（主剑副体）：身边有敌人时受击或反震向四周环射6道短距重剑（带小幅击退） */
export function chongjunPozhenSword(host: EffectHost): RunEffect {
  let currentCtx: EffectContext | undefined;
  let active = false;
  let level = 1;
  let readyAtMs = 0;
  const nearbyCandidates: Enemy[] = [];

  function tryRingShot(): void {
    if (!active || !currentCtx || host.elapsedMs < readyAtMs) return;
    const chongjun = currentCtx.catalog.techniques.chongjun_pozhen_sword?.levels[level - 1]?.chongjun;
    if (!chongjun) return;

    const { x: px, y: py } = host.combat.player;
    nearbyCandidates.length = 0;
    host.combat.enemies.grid.queryRadius(px, py, chongjun.nearRadius + host.combat.enemies.maxRadius, nearbyCandidates);
    const hasEnemyNear = nearbyCandidates.some(
      (e) => host.combat.enemies.isAlive(e) && inCircle(px, py, chongjun.nearRadius, e.x, e.y, e.radius),
    );
    if (!hasEnemyNear) return;

    readyAtMs = host.elapsedMs + chongjun.intervalMs;
    fireRingSwords(px, py, chongjun);
  }

  function fireRingSwords(px: number, py: number, chongjun: { ringSwords: number; ringRange: number; swordDamage: number }): void {
    const source: AttackSource = {
      id: 'chongjun_heavy_sword',
      school: 'sword',
      source: 'direct',
      fromTrigger: true,
      color: 0xc67c26,
      hpDamagePct: 0,
      poisonStacks: 0,
      poisonSource: 0,
    };
    const count = chongjun.ringSwords;
    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const angle = i * step;
      host.combat.projectiles.fire(source, px, py, {
        angle,
        speed: 700,
        range: chongjun.ringRange,
        damage: chongjun.swordDamage,
        pierce: 0,
        scaleY: 1.5,
      });
    }
  }

  const offHit = host.runEvents.on('hit', ({ enemy, source }) => {
    if (!active || !currentCtx) return;
    if (source.id === 'chongjun_heavy_sword' && host.combat.enemies.isAlive(enemy)) {
      const chongjun = currentCtx.catalog.techniques.chongjun_pozhen_sword?.levels[level - 1]?.chongjun;
      const knockback = chongjun?.ringKnockback ?? 25;
      const dx = enemy.x - host.combat.player.x || 1;
      const dy = enemy.y - host.combat.player.y;
      host.combat.knockback(enemy, source, dx, dy, knockback);
    }
    if (source.source === 'counter') {
      tryRingShot();
    }
  });

  const offHurt = host.runEvents.on('hurt', () => {
    tryRingShot();
  });

  return {
    id: 'link:chongjun_pozhen_sword',
    sync(ctx: EffectContext) {
      currentCtx = ctx;
      const owned = ctx.build.techniques.find((t) => t.id === 'chongjun_pozhen_sword');
      active = owned !== undefined;
      level = owned?.level ?? 1;
    },
    destroy() {
      offHit();
      offHurt();
    },
  };
}
