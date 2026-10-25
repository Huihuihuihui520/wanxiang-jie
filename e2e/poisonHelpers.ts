import type { Page } from '@playwright/test';
import { STATUS_PARAMS } from '../src/data/statuses';
import type { AttackSource } from '../src/game/CombatContext';
import type { Enemy } from '../src/game/EnemyManager';
import type { GameScene } from '../src/scenes/GameScene';
import { openGame } from './helpers';

declare global {
  interface Window {
    __poisonSetup__?: (ids: string[], level?: number) => {
      scene: GameScene; spawn: (dx: number, dy?: number, stacks?: number) => Enemy;
      grid: () => void; cast: () => void; tick: (ms?: number, attacks?: boolean, dot?: boolean) => void;
      kill: (enemy: Enemy, source?: Partial<AttackSource>) => void;
    };
  }
}

export async function installPoison(page: Page): Promise<void> {
  await openGame(page, 'poison');
  await page.evaluate((statusParams) => {
    window.__poisonSetup__ = (ids, level = 1) => {
      const scene = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      scene.scene.pause(); scene.debugKillAll();
      scene.elapsedMs = 10000;
      scene.progress = { level: 1, xp: 0, held: 0, ready: false };
      scene.pills.left = 0;
      scene.debugSetBuild({ ...scene.build, techniques: ids.map((id) => ({ id, level })) });
      scene.stats.critChance = 0;
      scene.hp = scene.stats.maxHp;
      scene.projectiles.update(100, scene.combat);
      const grid = () => { scene.enemies.grid.clear(); for (const e of scene.enemies.active) scene.enemies.grid.insert(e); };
      const spawn = (dx: number, dy = 0, stacks = 0) => {
        scene.enemies.spawn(scene.enemies.defaultDef, scene.player.x + dx, scene.player.y + dy, 1000);
        const enemy = scene.enemies.active.at(-1)!;
        enemy.hp = 10000; enemy.maxHp = 10000; enemy.speedMul = 0;
        Object.assign(enemy.poison, { stacks, ms: stacks > 0 ? 4000 : 0, sources: stacks > 0 ? 1 : 0 });
        grid(); return enemy;
      };
      const cast = () => { grid(); scene.techniques.advance(Infinity); scene.techniques.update(1, scene.combat); };
      const tick = (ms = 50, attacks = false, dot = false) => {
        scene.elapsedMs += ms; grid(); scene.poisonAux.update();
        if (dot) scene.enemies.update(ms, scene.player, statusParams, {
          mul: (1 + scene.stats.schoolAmp.poison) * (1 + scene.stats.poisonDpsPct) * scene.stats.levelDamageMul,
          dpsPerStack: scene.stats.poisonStackDps,
        }, (x, y, def) => scene.onEnemyKilled(x, y, def));
        if (attacks) scene.techniques.update(ms, scene.combat);
        scene.projectiles.update(ms / 1000, scene.combat);
      };
      const kill = (enemy: Enemy, source: Partial<AttackSource> = {}) => {
        scene.combat.hitEnemy(enemy, 1000000, { id: 'test_poison', school: 'poison', source: 'poison', color: 0x00e676,
          hpDamagePct: 0, poisonStacks: 0, poisonSource: 0, ...source });
      };
      return { scene, spawn, grid, cast, tick, kill };
    };
  }, STATUS_PARAMS);
}
