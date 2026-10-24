import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_ARTIFACTS, ARTIFACT_MAX_LEVEL as MAX, ARTIFACTS, STARTING_ARTIFACT_ID } from '../../src/data/artifacts';
import { BALANCE_ASSUMPTIONS as A, BALANCE_LEVELS, BALANCE_MINUTES, EVOLVED_CHECK_MINUTE, EVOLVED_MIN_RATIO } from '../../src/data/balance';
import { EVOLUTIONS } from '../../src/data/evolutions';
import { ENEMY_DEMON_DISCIPLE, SPAWN_CURVE } from '../../src/data/enemies';
import { enemyHpAt, estimatePerf, type Perf } from '../../src/systems/balance';
import { buildBalanceReport } from '../../src/systems/balanceReport';

// 平衡护栏：改数值后如果违反下列底线，CI 会失败。护栏本身的阈值属于设计决策，修改需架构师确认。

const BASE_HP = ENEMY_DEMON_DISCIPLE.hp;
const GROWTH = SPAWN_CURVE.hpGrowthPerMin;
const QUAD = SPAWN_CURVE.hpGrowthQuadPerMin2;
const NORMAL = ALL_ARTIFACTS.filter((a) => !a.evolved);

function perfAt(id: string, level: number, minute: number): Perf {
  const a = ARTIFACTS[id];
  const perf = estimatePerf(a.levels[level - 1], enemyHpAt(BASE_HP, GROWTH, minute, QUAD), 1, A);
  if (!perf) throw new Error(`无估算模型: ${id}`);
  return perf;
}

describe('数值估算模型', () => {
  it('伤害足够时一击必杀，不足时按向上取整计算命中次数', () => {
    const p = { kind: 'pulse', damage: 10, cooldownMs: 1000, radius: 100 } as const;
    expect(estimatePerf(p, 10, 1, A)!.hitsToKill).toBe(1);
    expect(estimatePerf(p, 10.5, 1, A)!.hitsToKill).toBe(2);
    expect(estimatePerf(p, 25, 1, A)!.hitsToKill).toBe(3);
  });

  it('伤害倍率参与计算', () => {
    const p = { kind: 'pulse', damage: 10, cooldownMs: 1000, radius: 100 } as const;
    expect(estimatePerf(p, 15, 1.5, A)!.hitsToKill).toBe(1);
  });

  it('投射物每发命中数不超过穿透数 + 1', () => {
    const p = { kind: 'projectile', damage: 10, cooldownMs: 1000, count: 2, pierce: 1, speed: 1, range: 10000, spreadRad: 0 } as const;
    expect(estimatePerf(p, 5, 1, A)!.targetHitsPerSec).toBeCloseTo(4);
  });

  it('剑阵：贴身圆盘内的目标都被切割，斩击按可击杀比例计入清怪', () => {
    const p = { kind: 'swordArray', orbitCount: 1, radius: 100, angularSpeed: 1, orbitDamage: 10, hitIntervalMs: 1000,
      strikeCooldownMs: 1000, strikeDamage: 5, strikeRange: 500 } as const;
    const perf = estimatePerf(p, 10, 1, A)!;
    const inside = Math.PI * (100 + 12 + A.enemyRadius) ** 2 * A.crowdDensity;
    expect(perf.hitsToKill).toBe(1);
    expect(perf.killsPerSec).toBeCloseTo(inside + 0.5);
  });

  it('崩山尺：气血上限计入伤害，震荡波只造成一半伤害', () => {
    const p = { kind: 'quake', damage: 10, maxHpRatio: 0.1, cooldownMs: 1000, range: 100, arcRad: Math.PI,
      knockback: 0, waveRadius: 200, lifestealPct: 0, lifestealCapPct: 0 } as const;
    const perf = estimatePerf(p, 20, 1, A)!;
    expect(perf.hitDamage).toBe(10 + A.playerMaxHp * 0.1);
    expect(perf.hitsToKill).toBe(1);
    const sector = (Math.PI / 2) * 100 * 100 * A.crowdDensity;
    const wave = (Math.PI * 200 * 200 - (Math.PI / 2) * 100 * 100) * A.crowdDensity;
    expect(perf.killsPerSec).toBeCloseTo(sector + wave / 2);
  });

  it('范围越大，命中目标越多', () => {
    const small = estimatePerf({ kind: 'pulse', damage: 10, cooldownMs: 1000, radius: 100 }, 5, 1, A)!;
    const big = estimatePerf({ kind: 'pulse', damage: 10, cooldownMs: 1000, radius: 200 }, 5, 1, A)!;
    expect(big.targetHitsPerSec).toBeGreaterThan(small.targetHitsPerSec);
  });
});

describe('平衡护栏', () => {
  it('护栏 1：开局法宝 1 级在开局能一击杀死杂兵', () => {
    expect(perfAt(STARTING_ARTIFACT_ID, 1, 0).hitsToKill).toBe(1);
  });

  it('护栏 2：每件法宝 1 级在开局最多 2 击杀死杂兵', () => {
    for (const a of NORMAL) expect(perfAt(a.id, 1, 0).hitsToKill, a.name).toBeLessThanOrEqual(2);
  });

  it('护栏 3：每件法宝 5 级的单体秒伤不低于 1 级的 2.5 倍', () => {
    for (const a of NORMAL) {
      expect(perfAt(a.id, MAX, 0).singleDps / perfAt(a.id, 1, 0).singleDps, a.name).toBeGreaterThanOrEqual(2.5);
    }
  });

  it('护栏 4：同一流派内各法宝 5 级第 5 分钟的清怪/秒，最高与最低之比不超过 4', () => {
    const schools = new Set(NORMAL.map((a) => a.school));
    for (const school of schools) {
      const kills = NORMAL.filter((a) => a.school === school).map((a) => perfAt(a.id, MAX, 5).killsPerSec);
      if (kills.length < 2) continue;
      expect(Math.max(...kills) / Math.min(...kills), school).toBeLessThanOrEqual(4);
    }
  });

  it('护栏 5：本命仙器第 10 分钟的清怪/秒不低于对应基础法宝 5 级的 1.5 倍', () => {
    const hp = enemyHpAt(BASE_HP, GROWTH, EVOLVED_CHECK_MINUTE, QUAD);
    for (const evo of EVOLUTIONS) {
      const evolved = estimatePerf(ARTIFACTS[evo.result].levels[0], hp, 1, A);
      if (!evolved) throw new Error(`无估算模型: ${evo.result}`);
      const base = perfAt(evo.base, MAX, EVOLVED_CHECK_MINUTE);
      expect(evolved.killsPerSec / base.killsPerSec, evo.result).toBeGreaterThanOrEqual(EVOLVED_MIN_RATIO);
    }
  });
});

describe('数值检查表', () => {
  it('生成报告：CI 中写入 Job Summary，本地设置 BALANCE_REPORT=1 时打印', () => {
    const report = buildBalanceReport({
      artifacts: ALL_ARTIFACTS,
      enemyBaseHp: BASE_HP,
      hpGrowthPerMin: GROWTH,
      hpGrowthQuadPerMin2: QUAD,
      levels: BALANCE_LEVELS,
      minutes: BALANCE_MINUTES,
      assumptions: A,
    });
    for (const a of NORMAL) expect(report).toContain(a.name);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
    if (process.env.BALANCE_REPORT) console.log(report);
  });
});
