import { rankOf } from '../../../systems/debuffs';
import { spreadAngles } from '../../../systems/targeting';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';

/** 千机蚀骨针（主毒副剑）：敌人毒层达到或刷新到 15 层以上时射出紫金毒骨针（直接伤害可暴击、加毒伤易伤） */
export function qianjiBoneNeedle(host: EffectHost): RunEffect {
  let currentCtx: EffectContext | undefined;
  let active = false;
  let level = 1;
  let readyAtMs = 0;
  const lastMs = new Map<Enemy, number>();
  const lastStacks = new Map<Enemy, number>();

  function fireNeedles(target: Enemy, qianji: { damage: number; count: number; poisonVulnPct: number; poisonVulnMs: number }) {
    const angle = Math.atan2(target.y - host.combat.player.y, target.x - host.combat.player.x);
    const startX = host.combat.player.x - Math.cos(angle) * 16;
    const startY = host.combat.player.y - Math.sin(angle) * 16;
    const source: AttackSource = {
      id: 'qianji_bone_needle',
      school: 'poison',
      source: 'direct',
      fromTrigger: false,
      color: 0xba68c8,
      hpDamagePct: 0,
      poisonStacks: 0,
      poisonSource: 0,
      debuff: {
        poisonVulnPct: qianji.poisonVulnPct,
        poisonVulnMs: qianji.poisonVulnMs,
      },
    };
    for (const a of spreadAngles(angle, qianji.count, 0.08)) {
      host.combat.projectiles.fire(source, startX, startY, {
        angle: a,
        speed: 1000,
        range: 500,
        damage: qianji.damage,
        pierce: 0,
        maxActive: 16,
      });
    }
  }

  function tryTrigger(triggerEnemy?: Enemy): void {
    if (!active || !currentCtx || host.elapsedMs < readyAtMs) return;
    const qianji = currentCtx.catalog.techniques.qianji_bone_needle?.levels[level - 1]?.qianji;
    if (!qianji) return;

    const candidates = host.combat.enemies.active
      .filter((e) => host.combat.enemies.isAlive(e) && e.poison.stacks >= qianji.thresholdStacks)
      .map((e) => ({
        id: e.id,
        enemy: e,
        rank: rankOf(e.def),
        distSq: (e.x - host.combat.player.x) ** 2 + (e.y - host.combat.player.y) ** 2,
      }));
    if (candidates.length === 0) return;

    candidates.sort((a, b) => {
      const rw = (b.rank === 'boss' ? 2 : b.rank === 'elite' ? 1 : 0) - (a.rank === 'boss' ? 2 : a.rank === 'elite' ? 1 : 0);
      if (rw !== 0) return rw;
      if (triggerEnemy !== undefined) {
        if (a.id === triggerEnemy.id && b.id !== triggerEnemy.id) return -1;
        if (b.id === triggerEnemy.id && a.id !== triggerEnemy.id) return 1;
      }
      return a.distSq - b.distSq;
    });

    for (const cand of candidates) {
      if (host.combat.passGate(cand.id, 'qianji_target', qianji.targetIntervalMs)) {
        readyAtMs = host.elapsedMs + qianji.intervalMs;
        fireNeedles(cand.enemy, qianji);
        break;
      }
    }
  }

  const offHit = host.runEvents.on('hit', ({ enemy }) => {
    if (!active || !host.combat.enemies.isAlive(enemy)) return;
    const threshold = currentCtx?.catalog.techniques.qianji_bone_needle?.levels[level - 1]?.qianji?.thresholdStacks ?? 15;
    if (enemy.poison.stacks >= threshold) {
      tryTrigger(enemy);
      lastStacks.set(enemy, enemy.poison.stacks);
      lastMs.set(enemy, enemy.poison.ms);
    }
  });

  const offKill = host.runEvents.on('kill', ({ enemy }) => {
    if (enemy) {
      lastMs.delete(enemy);
      lastStacks.delete(enemy);
    }
  });

  return {
    id: 'link:qianji_bone_needle',
    sync(ctx: EffectContext) {
      currentCtx = ctx;
      const owned = ctx.build.techniques.find((t) => t.id === 'qianji_bone_needle');
      active = owned !== undefined;
      level = owned?.level ?? 1;
      if (!active) {
        lastMs.clear();
        lastStacks.clear();
      }
    },
    update() {
      if (!active) return;
      const threshold = currentCtx?.catalog.techniques.qianji_bone_needle?.levels[level - 1]?.qianji?.thresholdStacks ?? 15;
      for (const e of host.combat.enemies.active) {
        if (!host.combat.enemies.isAlive(e)) {
          lastMs.delete(e);
          lastStacks.delete(e);
          continue;
        }
        const prevStacks = lastStacks.get(e) ?? 0;
        const prevMs = lastMs.get(e) ?? 0;
        const reached = prevStacks < threshold && e.poison.stacks >= threshold;
        const refreshed = prevStacks >= threshold && e.poison.ms > prevMs;
        if (reached || refreshed) {
          tryTrigger(e);
        }
        lastStacks.set(e, e.poison.stacks);
        lastMs.set(e, e.poison.ms);
      }
    },
    destroy() {
      offHit();
      offKill();
      lastMs.clear();
      lastStacks.clear();
    },
  };
}
