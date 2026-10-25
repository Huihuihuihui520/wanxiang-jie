import type Phaser from 'phaser';
import { BRANCH_PARAMS } from '../../../data/branches';
import { PLAYER_BASE } from '../../../data/player';
import { gainFistPower, releaseFistPower, reserveScorchedEarth } from '../../../systems/bodyFullforce';
import { inSector } from '../../../systems/geometry';
import { rankOf } from '../../../systems/debuffs';
import type { AttackSource } from '../../CombatContext';
import { zonePoolOf, type Zone } from '../../ZonePool';
import type { EffectHost, RunEffect } from '../RunEffect';
import { innateSource } from '../innate/shared';
import { onBodyStrike } from './bodyStrike';

interface Ground { zone: Zone; angle: number }

export function bodyFullforce(host: EffectHost): RunEffect & { readonly power: number; readonly groundCount: number } {
  const b = BRANCH_PARAMS.body_fullforce;
  let active = false, nascent = false, power = 0, readyAtMs = 0, guardUntilMs = 0, baseRange = 1;
  let label: Phaser.GameObjects.Text | undefined;
  const empowered = new WeakMap<AttackSource, number>();
  const grounds: Ground[] = [];
  const groundSource = { ...innateSource('body_fullforce', 'body'), id: 'body_fullforce:scorched' };
  const counterSource = { ...innateSource('body_fullforce', 'body', 'counter'), id: 'body_fullforce:guard' };
  const clear = () => {
    power = 0; readyAtMs = 0; guardUntilMs = 0;
    label?.destroy(); label = undefined;
    for (const g of grounds) zonePoolOf(host.combat.scene).release(g.zone);
    grounds.length = 0;
    host.removeTimedBuff('body_fullforce');
  };
  const offPrepare = onBodyStrike(host.combat, strike => {
    if (!active || strike.stage || strike.source.id !== 'bengshan_fist') return strike;
    const next = releaseFistPower(power, readyAtMs, host.elapsedMs, nascent);
    power = next.power; readyAtMs = next.readyAtMs;
    if (!next.released) return strike;
    const range = b.range * strike.params.range / baseRange;
    empowered.set(strike.source, range);
    return { ...strike, power: b.damageMul, params: { ...strike.params, range, arcRad: b.arcRad } };
  });
  const offDamage = host.combat.addDamageModifier((_enemy, source, damage) =>
    active && empowered.has(source) ? damage * b.damageMul : damage);
  const offHurt = host.runEvents.on('hurt', ({ amount }) => { if (active && amount > 0) power = gainFistPower(power, 0, true); });
  const offCast = host.runEvents.on('cast', ({ source, x, y, angle }) => {
    if (!active || !empowered.has(source)) return;
    const range = empowered.get(source)!;
    const pool = zonePoolOf(host.combat.scene);
    const retired = reserveScorchedEarth(grounds);
    if (retired) pool.release(retired.zone);
    const zone = pool.acquire();
    if (zone) {
      Object.assign(zone, { x, y, radius: range, expiresAt: host.elapsedMs + b.groundMs,
        nextTickAt: host.elapsedMs + b.groundTickMs, school: 'body' });
      const g = zone.graphics.clear().setPosition(x, y).setVisible(true).setScale(1);
      g.fillStyle(0xd84315, 0.25).beginPath().moveTo(0, 0);
      g.arc(0, 0, range, angle - b.arcRad / 2, angle + b.arcRad / 2).closePath().fillPath();
      grounds.push({ zone, angle });
    }
    if (nascent) {
      guardUntilMs = host.elapsedMs + b.guardMs;
      // 当前玩家不承受定身或击退；金刚不坏无需另改控制入口。
      host.addTimedBuff({ id: 'body_fullforce', durationMs: b.guardMs, damageReductionPct: 1 });
    }
  });
  return {
    id: 'branch:body_fullforce',
    get power() { return power; },
    get groundCount() { return grounds.length; },
    sync(ctx) {
      active = ctx.build.main === 'body' && ctx.build.branch === 'body_fullforce' && ctx.build.second === 'specialist';
      nascent = ctx.nascent;
      const owned = ctx.build.techniques[0];
      const attack = owned && ctx.catalog.techniques[owned.id]?.levels[owned.level - 1]?.attack;
      if (attack?.kind === 'sweep') baseRange = attack.range;
      if (!active) clear();
    },
    update(dtMs) {
      if (!active) return;
      power = gainFistPower(power, dtMs);
      label ??= host.combat.scene.add.text(0, 0, '', { fontSize: '16px', color: '#ffb300' }).setOrigin(0.5).setDepth(21);
      label.setText(`拳劲 ${Math.floor(power)}/100`).setPosition(host.combat.player.x, host.combat.player.y - 40);
      const now = host.elapsedMs;
      for (let i = grounds.length - 1; i >= 0; i--) {
        const { zone, angle } = grounds[i];
        while (zone.nextTickAt <= Math.min(now, zone.expiresAt)) {
          zone.nextTickAt += b.groundTickMs;
          for (const e of [...host.combat.enemies.active]) {
            if (host.combat.enemies.isAlive(e) && inSector(zone.x, zone.y, angle, b.arcRad, zone.radius, e.x, e.y, e.radius))
              host.combat.hitEnemy(e, b.groundDamage, groundSource);
          }
        }
        if (now >= zone.expiresAt) { zonePoolOf(host.combat.scene).release(zone); grounds.splice(i, 1); }
      }
      if (now < guardUntilMs) {
        const { x, y } = host.combat.player;
        for (const e of [...host.combat.enemies.active]) {
          if (!host.combat.enemies.isAlive(e) || rankOf(e.def) !== 'normal') continue;
          const dx = e.x - x, dy = e.y - y;
          if (dx * dx + dy * dy <= (PLAYER_BASE.radius + e.radius) ** 2
            && host.combat.knockback(e, counterSource, dx || 1, dy, b.contactKnockback) > 0)
            host.combat.hitEnemy(e, b.contactDamage, counterSource);
        }
      }
    },
    destroy() { offPrepare(); offDamage(); offHurt(); offCast(); active = false; clear(); },
  };
}
