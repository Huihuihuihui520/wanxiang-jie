import type { Page } from '@playwright/test';
import { installPoison } from './poisonHelpers';

export async function installPoisonSpirits(page: Page, spirits: string[], ids = ['wanzhang_poison_art']): Promise<void> {
  await installPoison(page);
  await page.evaluate(({ spirits, ids }) => {
    const original = window.__poisonSetup__!;
    window.__poisonSetup__ = (_unused, level = 1) => {
      const fixture = original(ids, level), s = fixture.scene;
      s.techniques.destroy();
      s.debugSetBuild({ ...s.build, second: 'specialist', realm: 'jindan', techniques: ids.map(id => ({ id, level })),
        treasures: { main: { id: 'wucai_banner', spirits } } });
      s.stats.critChance = 0; return fixture;
    };
  }, { spirits, ids });
}
