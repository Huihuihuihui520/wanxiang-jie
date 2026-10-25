import { POISON_SOURCE_INDEX } from '../../../data/techniques';
import { effectiveAttack } from '../../../systems/attackParams';
import { spiritsFor } from '../../../systems/build';
import { inCircle } from '../../../systems/geometry';
import { applyPoison, clearPoison, POISON_V4 } from '../../../systems/poison';
import { calculateBiluoDetonate, canBiluoDetonate } from '../../../systems/linkTechniques';
import type { Vec2 } from '../../../systems/vec';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { burstsOf } from '../innate/shared';

/** 碧落凝毒剑（主剑副毒）：剑修飞行物命中叠毒；命中 10 层以上消耗 5 层炸开十字翠绿剑花 */
export function biluoPoisonSword(host: EffectHost): RunEffect {
  let currentCtx: EffectContext | undefined;
  let active = false;
  let level = 1;

  function detonateAt(at: Vec2, damage: number, radius: number, aoeStacks: number, sourceEnemy?: Enemy) {
    const burstSource: AttackSource = {
      id: 'biluo_poison_sword',
      school: 'sword',
      source: 'trigger',
      fromTrigger: true,
      color: 0x00e676,
      hpDamagePct: 0,
      poisonStacks: aoeStacks,
      poisonSource: POISON_SOURCE_INDEX.biluo_poison_sword ?? 0,
    };
    for (const enemy of [...host.combat.enemies.active]) {
      if (host.combat.enemies.isAlive(enemy) && inCircle(at.x, at.y, radius, enemy.x, enemy.y, enemy.radius)) {
        // 周围敌人叠毒；被引爆的目标自身已被消耗层数，不给自身回叠爆炸毒
        const stacks = enemy === sourceEnemy ? 0 : aoeStacks;
        host.combat.hitEnemy(enemy, damage, stacks === aoeStacks ? burstSource : { ...burstSource, poisonStacks: 0 });
      }
    }
    burstsOf(host).show('biluo_poison_sword', at, radius, 0x00e676, host.elapsedMs);
  }

  const off = host.runEvents.on('hit', ({ enemy, source, killed }) => {
    if (!active || !currentCtx) return;
    if (source.school !== 'sword' || source.fromTrigger) return;

    const owned = host.build.techniques.find((t) => t.id === source.id);
    const def = currentCtx.catalog.techniques[source.id];
    if (!owned || !def) return;
    const attack = effectiveAttack(def, owned.level, {
      branch: currentCtx.build.branch,
      nascent: currentCtx.nascent,
      spirits: spiritsFor(currentCtx.build, def, currentCtx.catalog),
    });
    if (attack?.params.kind !== 'projectile') return;

    const linkDef = currentCtx.catalog.techniques.biluo_poison_sword;
    const levelDef = linkDef?.levels[level - 1];
    const biluo = levelDef?.biluo;
    if (!biluo) return;

    const poisonStacks = levelDef.poison?.stacks ?? 2;
    const poisonSource = POISON_SOURCE_INDEX.biluo_poison_sword ?? 0;

    if (host.combat.enemies.isAlive(enemy)) {
      applyPoison(enemy.poison, poisonStacks, poisonSource, POISON_V4, host.stats.poisonDurationBonusMs);
      if (canBiluoDetonate(enemy.poison.stacks, biluo.thresholdStacks) && host.combat.passGate(enemy.id, 'biluo_detonate', biluo.intervalMs)) {
        const { consumed, damage } = calculateBiluoDetonate(enemy.poison.stacks, biluo.damagePerStack, biluo.consumeStacks);
        enemy.poison.stacks -= consumed;
        if (enemy.poison.stacks === 0) clearPoison(enemy.poison);
        detonateAt({ x: enemy.x, y: enemy.y }, damage, biluo.radius, biluo.aoeStacks, enemy);
      }
    } else if (killed) {
      const deathStacks = enemy.deathPoison?.stacks ?? enemy.poison.stacks;
      if (canBiluoDetonate(deathStacks, biluo.thresholdStacks) && host.combat.passGate(enemy.id, 'biluo_detonate', biluo.intervalMs)) {
        const { damage } = calculateBiluoDetonate(deathStacks, biluo.damagePerStack, biluo.consumeStacks);
        detonateAt({ x: enemy.x, y: enemy.y }, damage, biluo.radius, biluo.aoeStacks, enemy);
      }
    }
  });

  return {
    id: 'link:biluo_poison_sword',
    sync(ctx: EffectContext) {
      currentCtx = ctx;
      const owned = ctx.build.techniques.find((t) => t.id === 'biluo_poison_sword');
      active = owned !== undefined;
      level = owned?.level ?? 1;
    },
    destroy() {
      off();
      burstsOf(host).clear('biluo_poison_sword', host.elapsedMs);
    },
  };
}
