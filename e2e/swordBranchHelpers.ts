import type { Page } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { openGame } from './helpers';

export async function installSwordBranch(page: Page, branch: string, realm: 'jindan' | 'yuanying', level = 1, spirits: string[] = []): Promise<void> {
  await openGame(page, 'sword');
  await page.evaluate(({ branch, realm, level, spirits }) => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.projectiles.update(10, s.combat); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, realm, second: 'specialist', branch,
      techniques: [{ id: 'taibai_sword_art', level }],
      treasures: { ...s.build.treasures, main: { id: 'liuyun_sword', spirits } } });
    s.hp = s.stats.maxHp; s.stats.critChance = 0;
  }, { branch, realm, level, spirits });
}
