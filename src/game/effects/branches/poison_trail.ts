import { BRANCH_PARAMS } from '../../../data/branches';
import { POISON_SOURCE_INDEX } from '../../../data/techniques';
import { inCircle } from '../../../systems/geometry';
import { appendTrailPoint, inPoisonMud, poisonTrailLoop, poisonTrailRadius, reservePoisonMud, type TrailPoint } from '../../../systems/poisonTrail';
import { passCooldown } from '../../../systems/rateLimit';
import type { Vec2 } from '../../../systems/vec';
import type { CombatContext } from '../../CombatContext';
import { zonePoolOf, type Zone } from '../../ZonePool';
import type { EffectHost, RunEffect } from '../RunEffect';
import { innateSource } from '../innate/shared';

interface Footprint { placed(zone: Zone): void; standing(clouds: readonly Zone[], trail: readonly Zone[]): void }
interface Point extends TrailPoint { zone: Zone; stamp: number; expiresAt: number }
const actors = new WeakMap<CombatContext, Footprint>();
export function placedPoisonTrail(ctx: CombatContext, zone: Zone): void { actors.get(ctx)?.placed(zone); }
export function updatePoisonTrail(ctx: CombatContext, clouds: readonly Zone[], trail: readonly Zone[]): void { actors.get(ctx)?.standing(clouds, trail); }

export function poisonTrail(host: EffectHost): RunEffect & { readonly mudCount: number } {
  const b = BRANCH_PARAMS.poison_trail;
  let active = false, nascent = false, points: Point[] = [], serial = 0, lastAt = host.elapsedMs, wasStanding = false;
  let nextBuffAt = 0, previousBuff = '';
  const birth = new WeakMap<Zone, { at: number; stamp: number; expiresAt: number }>();
  const muds: Zone[] = [], cd = { readyAtMs: 0 };
  const source = { ...innateSource('poison_trail', 'poison'), id: 'poison_trail:mud', poisonStacks: b.mudStacks,
    poisonSource: POISON_SOURCE_INDEX.wanzhang_poison_art };
  const validPoints = () => points.filter(p => p.zone.active && p.expiresAt > host.elapsedMs && birth.get(p.zone)?.stamp === p.stamp);
  const placeMud = (polygon: Vec2[]) => {
    if (host.elapsedMs < cd.readyAtMs) return;
    const pool = zonePoolOf(host.combat.scene), retired = reservePoisonMud(muds);
    if (retired) pool.release(retired);
    const zone = pool.acquire();
    if (!zone) return;
    passCooldown(cd, host.elapsedMs, b.mudIntervalMs);
    const x = polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length;
    const y = polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length;
    Object.assign(zone, { x, y, radius: Math.max(...polygon.map(p => Math.hypot(p.x - x, p.y - y))),
      expiresAt: host.elapsedMs + b.mudMs, nextTickAt: Infinity, school: 'poison' });
    zone.graphics.clear().setPosition(0, 0).setScale(1).setVisible(true)
      .fillStyle(0x6a1b9a, 0.35).fillPoints(polygon, true).lineStyle(2, 0xaa00ff).strokePoints(polygon, true);
    muds.push(zone);
    for (const enemy of [...host.combat.enemies.active]) {
      if (host.combat.enemies.isAlive(enemy) && inPoisonMud(polygon, enemy.x, enemy.y, enemy.radius))
        host.combat.hitEnemy(enemy, b.mudDamage * (nascent ? 2 : 1), source);
    }
  };
  const footprint: Footprint = {
    placed(zone) {
      if (!active) return;
      const stamp = ++serial;
      birth.set(zone, { at: host.elapsedMs, stamp, expiresAt: zone.expiresAt });
      points = validPoints();
      const point = { x: zone.x, y: zone.y, atMs: host.elapsedMs, zone, stamp, expiresAt: zone.expiresAt };
      const last = points.at(-1);
      if (last?.x === point.x && last.y === point.y) return;
      const loop = poisonTrailLoop(points, point);
      points = appendTrailPoint(points, point);
      if (loop) placeMud(loop);
    },
    standing(clouds, trail) {
      if (!active) return;
      const now = host.elapsedMs;
      for (const zone of trail) {
        let born = birth.get(zone);
        if (!born || born.expiresAt !== zone.expiresAt) {
          born = { at: now, expiresAt: zone.expiresAt, stamp: ++serial }; birth.set(zone, born);
        }
        const radius = poisonTrailRadius(now - born.at, nascent);
        if (zone.radius !== radius) {
          zone.radius = radius;
          zone.graphics.clear().setPosition(zone.x, zone.y).setScale(1).setVisible(true).fillStyle(0x00e676, 0.28).fillCircle(0, 0, radius);
        }
      }
      const on = (zones: readonly Zone[]) => zones.some(z => z.active && z.expiresAt > now
        && inCircle(z.x, z.y, z.radius, host.combat.player.x, host.combat.player.y, 0));
      const onTrail = on(trail), guarded = nascent && (onTrail || on(clouds));
      const desired = `${onTrail}:${guarded}`;
      if (!onTrail && !guarded) { host.removeTimedBuff('poison_trail'); nextBuffAt = 0; }
      else if (desired !== previousBuff || now >= nextBuffAt) {
        host.addTimedBuff({ id: 'poison_trail', durationMs: 200,
          moveSpeedPct: onTrail ? b.moveSpeedPct : 0, damageReductionPct: guarded ? b.damageReductionPct : 0 });
        nextBuffAt = now + 100;
      }
      if (guarded && wasStanding) host.healPlayer(b.healPerSec * Math.min(1000, Math.max(0, now - lastAt)) / 1000);
      wasStanding = guarded; lastAt = now; previousBuff = desired;
    },
  };
  const clear = () => {
    points = []; cd.readyAtMs = 0; wasStanding = false; previousBuff = ''; nextBuffAt = 0; lastAt = host.elapsedMs;
    for (const zone of muds) zonePoolOf(host.combat.scene).release(zone);
    muds.length = 0; host.removeTimedBuff('poison_trail');
  };
  return {
    id: 'branch:poison_trail',
    get mudCount() { return muds.length; },
    sync(ctx) {
      active = ctx.build.main === 'poison' && ctx.build.branch === 'poison_trail'; nascent = ctx.nascent;
      if (active) actors.set(host.combat, footprint);
      else { actors.delete(host.combat); clear(); }
    },
    update() {
      if (!active) return;
      points = validPoints();
      for (let i = muds.length - 1; i >= 0; i--) if (host.elapsedMs >= muds[i].expiresAt) {
        zonePoolOf(host.combat.scene).release(muds[i]); muds.splice(i, 1);
      }
    },
    destroy() { actors.delete(host.combat); active = false; clear(); },
  };
}
