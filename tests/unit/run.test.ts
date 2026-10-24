import { describe, expect, it } from 'vitest';
import { PLAYER_BASE } from '../../src/data/player';
import { TRIBULATION_V4 } from '../../src/data/run';
import { chooseSecond, createBuild, setRealm, upgradeTechnique, type Build } from '../../src/systems/build';
import { applyChoiceV4, listChoicesV4, rollChoicesV4 } from '../../src/systems/choices';
import { claimVault, dueObjectives, killXpMultiplier, tickVein } from '../../src/systems/mapObjectives';
import { createPills, maybeTakePill } from '../../src/systems/pills';
import { createRng } from '../../src/systems/rng';
import {
  bossDue, canIgnite, createTribulationV4, deferRewards, ignite, markReady, planStrikes, resolveOutcome,
  telegraphEscapable, updateTribulation,
} from '../../src/systems/tribulation';
import * as F from './fixtures';

const C = F.CATALOG_V4;

describe('v4 三选一', () => {
  it('炼气：只有升层、主修新功法、属性卡；没有器灵', () => {
    const kinds = new Set(listChoicesV4(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), C).map((c) => c.choice.kind));
    expect(kinds).toEqual(new Set(['upgrade', 'learn', 'attribute']));
  });

  it('筑基后出现器灵；专精器灵只给对应专精', () => {
    const sub = chooseSecond(setRealm(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), 'zhuji'), 'body', F.TR_BODY_FAN.id);
    const ids = listChoicesV4(sub, C).filter((c) => c.choice.kind === 'spirit').map((c) => 'id' in c.choice && c.choice.id);
    expect(ids).toContain(F.SP_BOUNCE.id);
    expect(ids).not.toContain(F.SP_SWORD_SPEC.id);
    const spec = chooseSecond(setRealm(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), 'zhuji'), 'specialist');
    expect(listChoicesV4(spec, C).some((c) => c.choice.kind === 'spirit' && c.choice.id === F.SP_SWORD_SPEC.id)).toBe(true);
  });

  it('所有法宝的器灵孔都满了（或没有适配的功法）时，不再出现器灵', () => {
    const zhuji = setRealm(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), 'zhuji');
    const spec = chooseSecond(zhuji, 'specialist');
    const full = { ...spec, treasures: { main: { id: F.TR_SWORD_FAN.id, spirits: [F.SP_BOUNCE.id] } } };
    expect(listChoicesV4(full, C).some((c) => c.choice.kind === 'spirit')).toBe(false);
    const roomy = { ...full, treasures: { main: { id: F.TR_SWORD_XIAN.id, spirits: [F.SP_BOUNCE.id] } } };
    const offered = listChoicesV4(roomy, C).filter((c) => c.choice.kind === 'spirit').map((c) => 'id' in c.choice && c.choice.id);
    expect(offered).toContain(F.SP_SPLIT.id);
    // 范围器灵没有适配的功法（剑修只有飞行物），不出现
    expect(offered).not.toContain(F.SP_ENLARGE.id);
  });

  it('抽 3 个互不相同；全部用完时只剩回血', () => {
    const b = createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id);
    const picks = rollChoicesV4(b, C, createRng(1));
    expect(new Set(picks.map((p) => JSON.stringify(p))).size).toBe(3);
    let full: Build = { ...b, techniques: [{ id: F.SWORD_CORE.id, level: 1 }] };
    for (let i = 0; i < 4; i++) full = upgradeTechnique(full, F.SWORD_CORE.id);
    full = { ...full, techniques: [...full.techniques, { id: F.SWORD_AUX1.id, level: 5 }, { id: F.SWORD_AUX2.id, level: 5 }], attributePicks: { attr: 2 } };
    expect(rollChoicesV4(full, C, createRng(1))).toEqual([{ kind: 'heal' }]);
    expect(applyChoiceV4(full, { kind: 'heal' }, C, 30).heal).toBe(30);
  });
});

describe('v4 丹药', () => {
  const P = { thresholdPct: 0.35, healPct: 0.3, cooldownMs: 8000 };

  it('结算后存活且低于阈值才服用，一次一颗，共享冷却', () => {
    const r = maybeTakePill(createPills(2), 30, 100, 0, P);
    expect(r).toEqual({ state: { left: 1, readyAtMs: 8000 }, heal: 30 });
    expect(maybeTakePill(r.state, 20, 100, 5000, P).heal).toBe(0);
    expect(maybeTakePill(r.state, 20, 100, 8000, P).heal).toBe(30);
  });

  it('致命伤（结算后气血为 0）不能救；高于阈值不吃；没药不吃', () => {
    expect(maybeTakePill(createPills(1), 0, 100, 0, P).heal).toBe(0);
    expect(maybeTakePill(createPills(1), 50, 100, 0, P).heal).toBe(0);
    expect(maybeTakePill(createPills(0), 10, 100, 0, P).heal).toBe(0);
  });
});

describe('v4 元婴雷劫与终局时序', () => {
  it('金丹圆满才能引劫；Boss 出现后关闭入口；撑过时长即成功', () => {
    const none = createTribulationV4();
    expect(canIgnite(none, false)).toBe(false);
    const ready = markReady(none);
    expect(canIgnite(ready, true)).toBe(false);
    const active = ignite(ready, 1000, false);
    expect(deferRewards(active)).toBe(true);
    expect(updateTribulation(active, 30_999, 30_000).phase).toBe('active');
    expect(updateTribulation(active, 31_000, 30_000).phase).toBe('passed');
  });

  it('雷劫已开始时 Boss 等雷劫结束再出现', () => {
    const active = ignite(markReady(createTribulationV4()), 14 * 60_000 + 50_000, false);
    expect(bossDue(15 * 60_000, 15 * 60_000, active, false)).toBe(false);
    const passed = updateTribulation(active, 15 * 60_000 + 20_000, 30_000);
    expect(bossDue(15 * 60_000 + 20_000, 15 * 60_000, passed, false)).toBe(true);
    expect(bossDue(15 * 60_000 + 20_000, 15 * 60_000, passed, true)).toBe(false);
  });

  it('同一帧击败 Boss 与超时，判通关', () => {
    expect(resolveOutcome(true, false, 20 * 60_000, 20 * 60_000)).toBe('cleared');
    expect(resolveOutcome(false, false, 20 * 60_000, 20 * 60_000)).toBe('timeout');
    expect(resolveOutcome(false, true, 0, 20 * 60_000)).toBe('dead');
    expect(resolveOutcome(false, false, 0, 20 * 60_000)).toBeNull();
  });

  it('落雷落点在偏移范围内；预警时长足够基础移速走出落雷半径', () => {
    const points = planStrikes(createRng(3), { x: 100, y: 100 }, 5, 160);
    expect(points).toHaveLength(5);
    for (const p of points) expect(Math.hypot(p.x - 100, p.y - 100)).toBeLessThanOrEqual(160);
    expect(telegraphEscapable(TRIBULATION_V4.telegraphMs, TRIBULATION_V4.strikeRadius, PLAYER_BASE.moveSpeed)).toBe(true);
  });
});

describe('v4 地图目标', () => {
  it('灵脉只在区域内给修为，储量耗尽后失效', () => {
    let r = tickVein({ left: 15 }, true, 1000, 12);
    expect(r.xp).toBe(12);
    r = tickVein(r.state, true, 1000, 12);
    expect(r.xp).toBe(3);
    expect(tickVein(r.state, true, 1000, 12).xp).toBe(0);
    expect(tickVein({ left: 100 }, false, 1000, 12).xp).toBe(0);
  });

  it('聚灵阵按击杀时玩家是否在阵内判定，多个阵不叠乘', () => {
    const arrays = [{ activeUntilMs: 5000 }, { activeUntilMs: 5000 }];
    expect(killXpMultiplier(arrays, [true, true], 1000, 1.5)).toBe(1.5);
    expect(killXpMultiplier(arrays, [false, false], 1000, 1.5)).toBe(1);
    expect(killXpMultiplier(arrays, [true, false], 6000, 1.5)).toBe(1);
  });

  it('护宝阵清完守卫后只结算一次', () => {
    expect(claimVault({ claimed: false }, 3).reward).toBe(false);
    const r = claimVault({ claimed: false }, 0);
    expect(r.reward).toBe(true);
    expect(claimVault(r.state, 0).reward).toBe(false);
  });

  it('时间表到期', () => {
    expect(dueObjectives([{ atMs: 10 }, { atMs: 20 }, { atMs: 30 }], 1, 25)).toEqual([1]);
  });
});
