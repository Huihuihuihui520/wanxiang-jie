import { describe, expect, it } from 'vitest';
import { STATUS_PARAMS as P } from '../../src/data/statuses';
import { resolveHit, type HitInput } from '../../src/systems/damage';
import { applyStatus, createStatusState } from '../../src/systems/status';

const never = () => 0.999;
const always = () => 0;
const hit = (tags: HitInput['tags'], extra: Partial<HitInput> = {}): HitInput => ({
  base: 10,
  tags,
  damageMul: 1,
  critChance: 0,
  critMultiplier: 2,
  ...extra,
});

describe('伤害结算', () => {
  it('基础伤害乘以伤害倍率', () => {
    expect(resolveHit(hit(['blunt'], { damageMul: 1.5 }), createStatusState(), P, never).damage).toBeCloseTo(15);
  });

  it('暴击乘以暴击倍率', () => {
    const r = resolveHit(hit(['blunt'], { critChance: 0.5 }), createStatusState(), P, always);
    expect(r.crit).toBe(true);
    expect(r.damage).toBeCloseTo(20);
  });

  it('联动 1：雷系命中中毒目标时引爆毒层并清零', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'poison', chance: 1, value: 4 }, P);
    const r = resolveHit(hit(['thunder']), s, P, never);
    expect(r.detonated).toBe(true);
    expect(r.damage).toBeCloseTo(10 + 4 * P.poison.dpsPerStack * P.links.detonateSeconds);
    expect(s.poisonStacks).toBe(0);
  });

  it('非雷系不引爆毒层', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'poison', chance: 1, value: 4 }, P);
    expect(resolveHit(hit(['sword']), s, P, never).detonated).toBe(false);
    expect(s.poisonStacks).toBe(4);
  });

  it('联动 2：破甲目标受到更多伤害，且暴击率提高', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'armorBreak', chance: 1, value: 1000 }, P);
    // 基础暴击率 0，破甲后为 armorBreakCritBonus；随机数刚好低于该值时暴击
    const rng = () => P.links.armorBreakCritBonus - 0.001;
    const r = resolveHit(hit(['blunt']), s, P, rng);
    expect(r.crit).toBe(true);
    expect(r.damage).toBeCloseTo(10 * 2 * (1 + P.armorBreak.damageTakenPct));
  });

  it('联动 3：剑气对麻痹目标增伤，非剑气不增伤', () => {
    const s = createStatusState();
    applyStatus(s, { status: 'paralyze', chance: 1, value: 1000 }, P);
    expect(resolveHit(hit(['sword']), s, P, never).damage).toBeCloseTo(10 * (1 + P.links.paralyzeSwordBonusPct));
    expect(resolveHit(hit(['blunt']), s, P, never).damage).toBeCloseTo(10);
  });
});
