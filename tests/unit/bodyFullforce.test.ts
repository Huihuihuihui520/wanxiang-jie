import { describe, expect, it } from 'vitest';
import { gainFistPower, releaseFistPower, reserveScorchedEarth } from '../../src/systems/bodyFullforce';
import { createBuild } from '../../src/systems/build';
import { offeredBranches } from '../../src/systems/branchRules';

describe('满劲护栏', () => {
  it('满劲只进入体修专精卡池', () => {
    const build = { ...createBuild('body', 'bengshan_fist', 'iron_gauntlet'), realm: 'jindan' as const };
    expect(offeredBranches(build).map(b => b.id)).toEqual(['body_counter', 'body_aftershock', 'body_bloodsurge', 'body_combo']);
    expect(offeredBranches({ ...build, second: 'specialist' }).map(b => b.id))
      .toEqual(['body_counter', 'body_aftershock', 'body_bloodsurge', 'body_combo', 'body_fullforce']);
  });
  it('每秒25、每次受伤15，拳劲最多100，长帧也不积攒多份', () => {
    expect(gainFistPower(0, 1000)).toBe(25);
    expect(gainFistPower(25, 0, true)).toBe(40);
    expect(gainFistPower(99, 0, true)).toBe(100);
    expect(gainFistPower(0, 100000)).toBe(100);
    expect(gainFistPower(50, -1000)).toBe(50);
  });

  it('满100才可释放，最短两秒；元婴返还35，金丹归零', () => {
    expect(releaseFistPower(99, 0, 1000, true).released).toBe(false);
    expect(releaseFistPower(100, 0, 1000, false)).toEqual({ released: true, power: 0, readyAtMs: 3000 });
    expect(releaseFistPower(100, 3000, 2999, true)).toEqual({ released: false, power: 100, readyAtMs: 3000 });
    expect(releaseFistPower(100, 3000, 3000, true)).toEqual({ released: true, power: 35, readyAtMs: 5000 });
  });

  it('熔岩焦土最多两处，超额回收最旧区域', () => {
    const zones: number[] = [], retired: number[] = [];
    for (let i = 0; i < 10; i++) {
      const old = reserveScorchedEarth(zones);
      if (old !== undefined) retired.push(old);
      zones.push(i);
      expect(zones.length).toBeLessThanOrEqual(2);
    }
    expect(zones).toEqual([8, 9]); expect(retired).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
