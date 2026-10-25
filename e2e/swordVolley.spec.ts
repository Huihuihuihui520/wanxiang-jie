import { expect, test } from '@playwright/test';
import type { GameScene } from '../src/scenes/GameScene';
import { collectErrors, reportFailures } from './helpers';
import { installSwordBranch } from './swordBranchHelpers';

reportFailures();

for (const realm of ['jindan', 'yuanying'] as const) {
  test(`齐射 ${realm}：平行剑墙、冷却+35%、单波每目标两道；第三波九道剑幕加宽及分级控制`, async ({ page }) => {
    const errors = collectErrors(page);
    await installSwordBranch(page, 'sword_volley', realm, 5);
    const r = await page.evaluate(() => {
      const s = window.__GAME__!.scene.getScene('GameScene') as GameScene;
      for (const rank of [undefined, 'elite', 'boss'] as const)
        s.enemies.spawn({ ...s.enemies.defaultDef, rank, xpValue: 0 }, s.player.x + 90, s.player.y, 10000);
      s.enemies.grid.clear(); for (const e of s.enemies.active) s.enemies.grid.insert(e);
      const targets = [...s.enemies.active];
      type Item = { alive: boolean; source: { id: string } | null; vx: number; vy: number; x: number; y: number; hitRadius: number };
      const items = s.projectiles as unknown as { items: Item[] };
      const counts: number[] = [], widths: number[] = [], hits: number[][] = [];
      let wave = -1;
      const off = s.runEvents.on('hit', e => { if (e.source.id === 'taibai_sword_art') {
        const i = targets.indexOf(e.enemy); if (i >= 0) hits[wave][i]++;
      } });
      let parallel = true;
      for (wave = 0; wave < 3; wave++) {
        hits.push([0, 0, 0]);
        s.techniques.advance(Infinity); s.techniques.update(0, s.combat);
        const live = items.items.filter(p => p.alive && p.source?.id === 'taibai_sword_art');
        counts.push(live.length); widths.push(live[0].hitRadius);
        parallel &&= live.every(p => p.vx === live[0].vx && p.vy === live[0].vy && p.x === live[0].x)
          && new Set(live.map(p => p.y)).size === live.length;
        s.projectiles.update(0.1, s.combat); s.projectiles.update(10, s.combat);
      }
      off();
      const params = (s.techniques['slots'].get('taibai_sword_art')!.behavior as unknown as { params: { cooldownMs: number } }).params;
      return { counts, widths, hits, parallel, cooldown: params.cooldownMs,
        root: targets[0].debuffs.rootMs, eliteSlow: targets[1].debuffs.slowPct, bossSlow: targets[2].debuffs.slowPct };
    });
    expect(r.counts).toEqual(realm === 'yuanying' ? [6, 6, 9] : [6, 6, 6]);
    expect(r.widths).toEqual(realm === 'yuanying' ? [10, 10, 20] : [10, 10, 10]);
    expect(r.parallel).toBe(true); expect(r.cooldown).toBe(1080);
    for (const wave of r.hits) expect(wave).toEqual([2, 2, 2]);
    expect(r.root).toBe(realm === 'yuanying' ? 400 : 0);
    expect(r.eliteSlow).toBe(realm === 'yuanying' ? 0.3 : 0); expect(r.bossSlow).toBe(realm === 'yuanying' ? 0.3 : 0);
    expect(errors).toEqual([]);
  });
}
