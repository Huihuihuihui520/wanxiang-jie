import type { Page } from '@playwright/test';
import type { School } from '../src/data/types';
import type { GameScene } from '../src/scenes/GameScene';
import { openGame } from './helpers';

export async function installChainPull(page: Page, main: School, ids: string[], spirits: string[], level = 1): Promise<void> {
  await openGame(page, main);
  await page.evaluate(({ main, ids, spirits, level }) => {
    const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
    s.scene.pause(); s.debugKillAll(); s.techniques.destroy(); s.projectiles.update(10, s.combat); s.elapsedMs = 10000;
    s.debugSetBuild({ ...s.build, realm: 'jindan', second: 'specialist', techniques: ids.map(id => ({ id, level })),
      treasures: { main: { id: { sword: 'liuyun_sword', body: 'chitong_seal', poison: 'wucai_banner' }[main], spirits } } });
    s.stats.critChance = 0;
  }, { main, ids, spirits, level });
}
