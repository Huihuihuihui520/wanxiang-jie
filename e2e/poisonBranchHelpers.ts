import type { Page } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { installPoison } from './poisonHelpers';

export async function installPoisonBranch(page: Page, branch: string, realm: 'jindan' | 'yuanying', extra: string[] = []): Promise<void> {
  await installPoison(page);
  await page.evaluate(({ branch, realm, extra }) => {
    const setup = window.__poisonSetup__!;
    window.__poisonSetup__ = () => {
      const fixture = setup(['wanzhang_poison_art', ...extra]);
      const s: GameScene = fixture.scene;
      s.techniques.destroy();
      s.debugSetBuild({ ...s.build, realm, second: 'specialist', branch,
        techniques: [{ id: 'wanzhang_poison_art', level: 1 }, ...extra.map(id => ({ id, level: 5 }))],
        treasures: { ...s.build.treasures, main: { id: 'qingmu_gourd', spirits: [] } } });
      s.stats.critChance = 0; s.hp = s.stats.maxHp;
      return fixture;
    };
  }, { branch, realm, extra });
}
