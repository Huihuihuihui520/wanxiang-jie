import { describe, expect, it } from 'vitest';
import { ARTIFACTS } from '../../src/data/artifacts';
import { SPIRIT_FALLBACK_DAMAGE_PCT, type BehaviorParams, type SpiritDef } from '../../src/data/artifacts/types';
import { applySpirits } from '../../src/systems/spirits';

const projectile: BehaviorParams = { kind: 'projectile', damage: 10, cooldownMs: 1000, count: 1, pierce: 0, speed: 1, range: 100, spreadRad: 0 };
const sweep: BehaviorParams = { kind: 'sweep', damage: 10, cooldownMs: 1000, range: 100, arcRad: 1, knockback: 0 };
const orbit: BehaviorParams = { kind: 'orbit', damage: 10, count: 2, radius: 100, angularSpeed: 1, hitIntervalMs: 500 };
const spirit = (id: string): SpiritDef => ARTIFACTS[id].spirit!;

describe('器灵改装', () => {
  it('没有器灵时参数不变', () => {
    const r = applySpirits(projectile, []);
    expect(r.params).toEqual(projectile);
    expect(r.extras).toEqual({ maxHpDamagePct: 0, counterCooldownMs: null, triggers: [] });
  });

  it('分裂、穿刃按等级增加飞剑数量与穿透，且不修改输入', () => {
    const input = structuredClone(projectile);
    const r = applySpirits(input, [{ spirit: spirit('qinggang_sword'), level: 5 }, { spirit: spirit('liuguang_sword_box'), level: 3 }]);
    expect(r.params).toMatchObject({ count: 4, pierce: 2, damage: 10 });
    expect(input).toEqual(projectile);
  });

  it('不适用的参数折算为伤害：穿刃镶在挥击上，每级 +12% 伤害', () => {
    const r = applySpirits(sweep, [{ spirit: spirit('liuguang_sword_box'), level: 4 }]);
    expect(r.params).toMatchObject({ damage: 10 * (1 + SPIRIT_FALLBACK_DAMAGE_PCT * 4), range: 100 });
  });

  it('重炮：冷却 +40%，伤害与范围按等级提高；飞剑没有范围，范围部分折算为伤害', () => {
    const s = applySpirits(sweep, [{ spirit: spirit('handi_hammer'), level: 5 }]).params;
    expect(s).toMatchObject({ cooldownMs: 1400, damage: 22, range: 180 });
    const p = applySpirits(projectile, [{ spirit: spirit('handi_hammer'), level: 1 }]).params;
    expect(p.kind === 'projectile' && p.damage).toBeCloseTo(10 * (1 + 0.6 + SPIRIT_FALLBACK_DAMAGE_PCT));
  });

  it('多个器灵的比例先相加再乘：广域 + 重炮', () => {
    const r = applySpirits(orbit, [{ spirit: spirit('xiangmo_pestle'), level: 5 }, { spirit: spirit('handi_hammer'), level: 5 }]);
    expect(r.params).toMatchObject({ radius: 100 * (1 + 0.4 + 0.8), hitIntervalMs: 700, damage: 22 });
  });

  it('重压、反击、惊鸿、碎星作为附加效果返回；反击镶在环绕上折算为伤害', () => {
    const r = applySpirits(sweep, [
      { spirit: spirit('zhenyue_ruler'), level: 2 }, { spirit: spirit('hutong_ring'), level: 5 },
      { spirit: spirit('jinghong_sword_pill'), level: 1 }, { spirit: spirit('suixing_sword_aura'), level: 3 },
    ]);
    expect(r.extras.maxHpDamagePct).toBeCloseTo(0.03);
    expect(r.extras.counterCooldownMs).toBe(700);
    expect(r.extras.triggers.map((t) => [t.def.effect.kind, t.level])).toEqual([['applyStatus', 1], ['burst', 3]]);
    const o = applySpirits(orbit, [{ spirit: spirit('hutong_ring'), level: 2 }]);
    expect(o.extras.counterCooldownMs).toBeNull();
    expect(o.params).toMatchObject({ damage: 10 * (1 + SPIRIT_FALLBACK_DAMAGE_PCT * 2) });
  });

  it('本命仙器可被改装：庚金剑阵的剑光与斩击同时提高', () => {
    const array = ARTIFACTS.gengjin_sword_array.levels[0];
    const r = applySpirits(array, [{ spirit: spirit('xiangmo_pestle'), level: 5 }]).params;
    expect(r).toMatchObject({ radius: 130 * 1.4, strikeRange: 600 * 1.4 });
  });

  it('冷却缩短有下限，等级超出范围按最近的等级处理', () => {
    const fast: SpiritDef = { name: '', desc: '', levels: [{ cooldownPct: -2 }] };
    expect(applySpirits(projectile, [{ spirit: fast, level: 9 }]).params).toMatchObject({ cooldownMs: 200 });
  });

  it('不灭崩山尺的气血上限附加部分同样受伤害加成', () => {
    const quake = ARTIFACTS.bumie_ruler.levels[0];
    const r = applySpirits(quake, [{ spirit: spirit('handi_hammer'), level: 1 }]).params;
    expect(r.kind === 'quake' && [r.damage, r.maxHpRatio]).toEqual([40 * 1.6, 0.3 * 1.6]);
  });
});

