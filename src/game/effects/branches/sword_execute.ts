import type Phaser from 'phaser';
import { BRANCH_PARAMS } from '../../../data/branches';
import { rankOf } from '../../../systems/debuffs';
import { passCooldown } from '../../../systems/rateLimit';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { blast, innateSource } from '../innate/shared';
import { coreSword } from './swordShared';

/** 在所有本命神通 sync 后登记观察者，以最终直接伤害判断真正的处决。 */
export function swordExecute(host: EffectHost): RunEffect {
  const b = BRANCH_PARAMS.sword_execute_nascent;
  let context: EffectContext | undefined;
  let remove = () => {};
  let graphic: Phaser.GameObjects.Graphics | undefined, until = 0;
  const cd = { readyAtMs: 0 };
  const before = new Map<Enemy, { generation: number; source: AttackSource; burst: boolean }>();
  const source = { ...innateSource('sword_execute', 'sword'), id: 'sword_execute:cross' };
  const off = host.runEvents.on('hit', e => {
    const state = before.get(e.enemy);
    if (!state || state.source !== e.source || state.generation !== e.enemy.generation) return;
    before.delete(e.enemy);
    if (!context || !state.burst || e.damage <= 0 || !passCooldown(cd, host.elapsedMs, b.intervalMs)) return;
    const core = coreSword(host, context);
    if (!core) return;
    blast(host, e.enemy, b.radius, core.base * b.damageMul, source);
    graphic ??= host.combat.scene.add.graphics().setDepth(21);
    graphic.clear().setPosition(e.enemy.x, e.enemy.y).setVisible(true).setAlpha(1);
    graphic.lineStyle(4, 0xe0f7fa).lineBetween(-b.radius, 0, b.radius, 0).lineBetween(0, -b.radius, 0, b.radius);
    until = host.elapsedMs + 200;
  });
  return {
    id: 'branch:sword_execute',
    sync(ctx) {
      remove();
      context = ctx.build.main === 'sword' && ctx.build.branch === 'sword_execute' && ctx.nascent ? ctx : undefined;
      if (!context) { before.clear(); cd.readyAtMs = 0; graphic?.setVisible(false); return; }
      remove = host.combat.addDamageModifier((enemy, src, damage) => {
        if (src.id === 'taibai_sword_art' && !src.fromTrigger && src.execute) {
          const normal = rankOf(enemy.def) === 'normal';
          const after = enemy.hp - damage;
          before.set(enemy, { generation: enemy.generation, source: src,
            burst: normal ? after > 0 && after < enemy.maxHp * src.execute.executePct : enemy.hp < enemy.maxHp / 2 });
        }
        return damage;
      });
    },
    update() { graphic?.setVisible(!!context && host.elapsedMs < until).setAlpha(Math.max(0, (until - host.elapsedMs) / 200)); },
    destroy() { off(); remove(); before.clear(); context = undefined; graphic?.destroy(); },
  };
}
