import type { Page } from '@playwright/test';
import { STATUS_PARAMS } from '../src/data/statuses';
import type { School } from '../src/data/types';
import type { AttackSource } from '../src/game/CombatContext';
import type { Enemy } from '../src/game/EnemyManager';
import type { GameScene } from '../src/scenes/GameScene';
import { openGame } from './helpers';

declare global {
  interface Window {
    __INNATE__: {
      s: GameScene;
      spawn(dx?: number, dy?: number, rank?: 'elite' | 'boss'): Enemy;
      source(school?: School, source?: AttackSource['source'], id?: string): AttackSource;
      equip(id: string): void;
      step(now: number, dt?: number): void;
      dot(dt: number): void;
      random(value: number): void;
    };
  }
}

/** 暂停真实场景后使用战斗入口确定性地推进，避免挂机与随机暴击干扰阈值断言。 */
export async function setupInnate(page: Page, main: School, treasure: string): Promise<void> {
  await openGame(page, main);
  await page.evaluate(({ treasure, status }) => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause();
    for (const enemy of [...s.enemies.active]) s.enemies.damage(enemy, enemy.hp);
    s.progress = { level: 1, xp: 0, held: 0, ready: false };
    s.elapsedMs = 0;
    const equip = (id: string) => {
      s.debugSetBuild({ ...s.build, treasures: { main: { id, spirits: [] } } });
      s.stats.critChance = 0;
    };
    equip(treasure);
    window.__INNATE__ = {
      s, equip,
      spawn(dx = 80, dy = 0, rank) {
        s.enemies.spawn({ ...s.enemies.defaultDef, rank, speed: 0, contactDamage: 10, xpValue: 0, dropsChest: false },
          s.player.x + dx, s.player.y + dy, 100000);
        const e = s.enemies.active.at(-1)!;
        s.enemies.grid.insert(e);
        return e;
      },
      source(school = s.build.main, source = 'direct', id = 'innate-test') {
        return { id, school, source, color: 0xffffff, hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 };
      },
      step(now, dt = 0) { s.elapsedMs = now; s.effects.update(dt); },
      dot(dt) {
        s.enemies.update(dt, s.player, status, {
          mul: (1 + s.stats.schoolAmp.poison) * (1 + s.stats.poisonDpsPct) * s.stats.levelDamageMul,
          dpsPerStack: s.stats.poisonStackDps,
        }, (x, y, def) => s.onEnemyKilled(x, y, def));
      },
      random(value) { Object.defineProperty(s.combat, 'rng', { value: () => value, configurable: true }); },
    };
    window.__INNATE__.random(0.99);
  }, { treasure, status: STATUS_PARAMS });
}
