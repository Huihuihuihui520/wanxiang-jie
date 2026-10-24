import { describe, expect, it } from 'vitest';
import { ALL_ARTIFACTS, ARTIFACT_MAX_LEVEL, ARTIFACTS, STARTING_ARTIFACT_ID } from '../../src/data/artifacts';
import { ALL_ENEMIES, SPAWN_TABLE } from '../../src/data/enemies';
import { EVOLUTIONS } from '../../src/data/evolutions';
import { ALL_TECHNIQUES, TECHNIQUES } from '../../src/data/techniques';

// 正式数据表的完整性检查：新增法宝、功法、进化时自动覆盖

describe('数据完整性', () => {
  it('法宝 id 唯一', () => {
    expect(new Set(ALL_ARTIFACTS.map((a) => a.id)).size).toBe(ALL_ARTIFACTS.length);
  });

  it('功法 id 唯一，且每个功法至少提供一项属性或一个触发器', () => {
    expect(new Set(ALL_TECHNIQUES.map((t) => t.id)).size).toBe(ALL_TECHNIQUES.length);
    for (const t of ALL_TECHNIQUES) {
      expect(Object.keys(t.perLevel).length + (t.triggers?.length ?? 0), t.id).toBeGreaterThan(0);
    }
  });

  it('触发器参数合法：概率在 (0,1]、冷却非负、施加状态只用于命中事件', () => {
    for (const t of ALL_TECHNIQUES) {
      for (const tr of t.triggers ?? []) {
        if (tr.chance !== undefined) {
          expect(tr.chance, t.id).toBeGreaterThan(0);
          expect(tr.chance, t.id).toBeLessThanOrEqual(1);
        }
        expect(tr.cooldownMs ?? 0, t.id).toBeGreaterThanOrEqual(0);
        // 击杀时目标已死亡，无法再施加状态
        if (tr.effect.kind === 'applyStatus') expect(tr.on, t.id).toBe('hit');
      }
    }
  });

  it('普通法宝 5 级且都有 5 级器灵、本命仙器 1 级且没有器灵，各等级行为类型一致', () => {
    for (const a of ALL_ARTIFACTS) {
      if (a.evolved) expect(a.spirit, a.id).toBeUndefined();
      else expect(a.spirit?.levels.length, a.id).toBe(ARTIFACT_MAX_LEVEL);
    }
    for (const a of ALL_ARTIFACTS) {
      expect(a.levels.length, a.id).toBe(a.evolved ? 1 : ARTIFACT_MAX_LEVEL);
      expect(new Set(a.levels.map((l) => l.kind)).size, a.id).toBe(1);
    }
  });

  it('状态触发概率在 0~1 之间', () => {
    for (const a of ALL_ARTIFACTS) {
      for (const s of a.onHit ?? []) {
        expect(s.chance, a.id).toBeGreaterThan(0);
        expect(s.chance, a.id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('开局法宝存在且不是本命仙器', () => {
    expect(ARTIFACTS[STARTING_ARTIFACT_ID]).toBeDefined();
    expect(ARTIFACTS[STARTING_ARTIFACT_ID].evolved).toBeFalsy();
  });

  it('进化表引用的法宝与功法都存在，结果是本命仙器，基础法宝不是', () => {
    for (const e of EVOLUTIONS) {
      expect(ARTIFACTS[e.base], e.base).toBeDefined();
      expect(ARTIFACTS[e.base].evolved, e.base).toBeFalsy();
      expect(TECHNIQUES[e.key], e.key).toBeDefined();
      expect(ARTIFACTS[e.result]?.evolved, e.result).toBe(true);
    }
  });

  it('每件本命仙器都有对应的进化路线', () => {
    const results = new Set(EVOLUTIONS.map((e) => e.result));
    for (const a of ALL_ARTIFACTS.filter((x) => x.evolved)) expect(results.has(a.id), a.id).toBe(true);
  });

  it('敌人 id 唯一，刷怪表引用的敌人都在 ALL_ENEMIES 中（否则没有纹理）', () => {
    expect(new Set(ALL_ENEMIES.map((e) => e.id)).size).toBe(ALL_ENEMIES.length);
    for (const entry of SPAWN_TABLE) {
      expect(ALL_ENEMIES.includes(entry.def), entry.def.id).toBe(true);
      expect(entry.weight, entry.def.id).toBeGreaterThan(0);
      expect(entry.fromMs, entry.def.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('普通刷怪表不包含会掉宝箱的精英（精英按时间表单独刷新）', () => {
    for (const entry of SPAWN_TABLE) expect(entry.def.dropsChest, entry.def.id).toBeFalsy();
  });
});


it('阶段 A 只有十二部规则型功法，没有被移除的纯数值功法', () => {
  const exceptions = new Set(['budong_mingwang_art', 'manxiang_art', 'jiuzhuan_body_art']);
  expect(ALL_TECHNIQUES).toHaveLength(12);
  for (const t of ALL_TECHNIQUES) {
    if (exceptions.has(t.id)) continue;
    expect((t.triggers?.length ?? 0) > 0 || (t.perLevel.movingCooldownPct ?? 0) > 0
      || (t.perLevel.splitDamagePct ?? 0) > 0, t.id).toBe(true);
  }
  for (const id of ['jianxin_art', 'wanjian_art', 'qixue_art', 'sharp_edge', 'wind_step', 'spirit_gather', 'tempering']) {
    expect(TECHNIQUES[id]).toBeUndefined();
  }
});
