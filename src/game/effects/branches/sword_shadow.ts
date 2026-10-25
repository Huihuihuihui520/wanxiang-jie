import type Phaser from 'phaser';
import { LIMITS } from '../../../config/limits';
import { BRANCH_PARAMS } from '../../../data/branches';
import { appendSwordEntity } from '../../../systems/swordBranches';
import { findNearest } from '../../../systems/targeting';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { blast, burstsOf, innateSource } from '../innate/shared';
import { coreSword } from './swordShared';

interface Shadow { x: number; y: number; until: number; base: number }

export function swordShadow(host: EffectHost): RunEffect & { readonly count: number } {
  const b = BRANCH_PARAMS.sword_shadow;
  let context: EffectContext | undefined, casts = 0;
  let shadows: Shadow[] = [];
  let graphic: Phaser.GameObjects.Graphics | undefined;
  const secondary = { ...innateSource('sword_shadow', 'sword'), id: 'sword_shadow:shot' };
  const expiry = { ...secondary, id: 'sword_shadow:expire' };
  const retire = (shadow: Shadow) => {
    if (!context?.nascent) return;
    blast(host, shadow, b.expireRadius, shadow.base, expiry);
    burstsOf(host).show('sword_shadow', shadow, b.expireRadius, secondary.color, host.elapsedMs);
  };
  const off = host.runEvents.on('cast', e => {
    if (!context || e.source.id !== 'taibai_sword_art' || e.source.fromTrigger) return;
    const core = coreSword(host, context);
    if (!core) return;
    casts = (casts + 1) % b.casts;
    if (!casts) {
      const next = appendSwordEntity(shadows, { x: e.x, y: e.y,
        until: host.elapsedMs + (context.nascent ? b.nascentLifetimeMs : b.lifetimeMs), base: core.base }, LIMITS.maxSwordShadows);
      shadows = next.entries;
      if (next.removed) retire(next.removed);
    }
    const p = core.params.kind === 'projectile' ? core.params : core.native;
    if (p?.kind !== 'projectile') return;
    const alive = host.combat.enemies.active.filter(enemy => host.combat.enemies.isAlive(enemy));
    for (const shadow of shadows) {
      const target = findNearest(shadow.x, shadow.y, alive, p.range);
      if (target) host.combat.projectiles.fire(secondary, shadow.x, shadow.y, {
        angle: Math.atan2(target.y - shadow.y, target.x - shadow.x), speed: p.speed, range: p.range,
        damage: core.base * (context.nascent ? b.nascentDamageMul : b.damageMul), pierce: p.pierce,
      });
    }
  });
  const clear = () => { shadows = []; casts = 0; graphic?.clear().setVisible(false); };
  return {
    id: 'branch:sword_shadow',
    get count() { return shadows.length; },
    sync(ctx) {
      if (ctx.build.main !== 'sword' || ctx.build.branch !== 'sword_shadow') {
        if (context) burstsOf(host).clear('sword_shadow', host.elapsedMs);
        context = undefined; clear();
      } else context = ctx;
    },
    update() {
      if (!context) return;
      const expired = shadows.filter(s => s.until <= host.elapsedMs);
      shadows = shadows.filter(s => s.until > host.elapsedMs);
      for (const shadow of expired) retire(shadow);
      graphic ??= host.combat.scene.add.graphics().setDepth(18);
      graphic.clear().setVisible(shadows.length > 0);
      for (const s of shadows) graphic.fillStyle(0xb2ebf2, 0.5).fillTriangle(s.x, s.y - 14, s.x - 12, s.y + 8, s.x + 12, s.y + 8);
      burstsOf(host).update(host.elapsedMs);
    },
    destroy() { off(); if (context) burstsOf(host).clear('sword_shadow', host.elapsedMs); clear(); context = undefined; graphic?.destroy(); },
  };
}
