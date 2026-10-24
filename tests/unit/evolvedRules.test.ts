import { describe, expect, it } from 'vitest';
import { actualHitDamage, findHighestHp, inSwordArray, lifestealAmount, quakeBaseDamage } from '../../src/systems/evolvedRules';
import { GENGJIN_SWORD_ARRAY, BUMIE_RULER } from '../../src/data/artifacts/evolved';
import { EVOLUTIONS } from '../../src/data/evolutions';

describe('本命仙器索敌', () => {
  it('优先当前气血最高者，而非最近者；忽略范围外与死亡目标', () => {
    const near = { x: 20, y: 0, hp: 10 };
    const strongest = { x: 300, y: 0, hp: 500 };
    const candidates = [near, strongest, { x: 601, y: 0, hp: 1000 }, { x: 10, y: 0, hp: 0 }];
    expect(findHighestHp(0, 0, candidates, 600)).toBe(strongest);
  });

  it('气血相同时选择较近者，支持平移的中心和范围边界', () => {
    const far = { x: 110, y: 20, hp: 50 };
    const near = { x: 40, y: 20, hp: 50 };
    expect(findHighestHp(10, 20, [far, near], 100)).toBe(near);
    expect(findHighestHp(10, 20, [far], 100)).toBe(far);
  });

  it('没有存活且在范围内的敌人时返回 null', () => {
    expect(findHighestHp(0, 0, [], 10)).toBeNull();
    expect(findHighestHp(0, 0, [{ x: 11, y: 0, hp: 20 }, { x: 0, y: 0, hp: -1 }], 10)).toBeNull();
  });
});

describe('剑阵圆盘碰撞', () => {
  it('覆盖圆心到外边界（含剑光宽度与敌人半径），排除外部目标', () => {
    expect(inSwordArray(0, 0, 110, 0, 0, 10)).toBe(true);
    expect(inSwordArray(0, 0, 110, 60, 0, 10)).toBe(true);
    expect(inSwordArray(0, 0, 110, 132, 0, 10)).toBe(true);
    expect(inSwordArray(0, 0, 110, 133, 0, 10)).toBe(false);
  });

  it('使用主角中心、范围倍率后的半径与敌人自身半径', () => {
    expect(inSwordArray(10, 20, 220, 10, 282, 30)).toBe(true);
    expect(inSwordArray(10, 20, 220, 10, 283, 30)).toBe(false);
  });
});

describe('实际伤害和吸血', () => {
  it('实际伤害包含倍率后的数值，但去掉过量伤害和非正伤害', () => {
    expect(actualHitDamage(100, 30)).toBe(30);
    expect(actualHitDamage(3, 120)).toBe(3);
    expect(actualHitDamage(0, 120)).toBe(0);
    expect(actualHitDamage(-5, 120)).toBe(0);
    expect(actualHitDamage(100, -10)).toBe(0);
  });

  it('按气血上限加成崩山尺的基础伤害', () => {
    expect(quakeBaseDamage(40, 100, 0.3)).toBe(70);
    expect(quakeBaseDamage(40, 125, 0.3)).toBe(77.5);
  });

  it('整次挥击合计吸血，上限为最大气血的 5%', () => {
    expect(lifestealAmount(70 + 35, 0.05, 100, 0.05)).toBe(5);
    expect(lifestealAmount(40, 0.05, 100, 0.05)).toBe(2);
    expect(lifestealAmount(10000, 0.05, 125, 0.05)).toBe(6.25);
  });

  it('使用实际伤害而非过量伤害，不能从空场或负数吸血', () => {
    expect(lifestealAmount(actualHitDamage(3, 120), 0.05, 100, 0.05)).toBeCloseTo(0.15);
    expect(lifestealAmount(0, 0.05, 100, 0.05)).toBe(0);
    expect(lifestealAmount(-10, 0.05, 100, 0.05)).toBe(0);
    expect(lifestealAmount(100, -0.1, 100, 0.05)).toBe(0);
    expect(lifestealAmount(100, 0.05, 0, 0.05)).toBe(0);
  });

  it('capPct 为 0.1 时上限翻倍', () => {
    expect(lifestealAmount(10000, 0.05, 100, 0.1)).toBe(10);
  });
});

describe('正式本命仙器数据', () => {
  it('两件仙器均单级满级，并通过正确的基础法宝、器灵和钥匙进化', () => {
    expect(GENGJIN_SWORD_ARRAY.evolved).toBe(true);
    expect(BUMIE_RULER.evolved).toBe(true);
    expect(GENGJIN_SWORD_ARRAY.levels).toHaveLength(1);
    expect(BUMIE_RULER.levels).toHaveLength(1);
    expect(GENGJIN_SWORD_ARRAY.levels[0]).toMatchObject({ kind: 'swordArray', orbitCount: 72, strikeDamage: 300 });
    expect(BUMIE_RULER.levels[0]).toMatchObject({ kind: 'quake', maxHpRatio: 0.3, lifestealPct: 0.05 });
    expect(EVOLUTIONS).toContainEqual(
      { base: 'qinggang_sword', spirit: 'liuguang_sword_box', key: 'qingxiao_sword_art', result: 'gengjin_sword_array' });
    expect(EVOLUTIONS).toContainEqual(
      { base: 'zhenyue_ruler', spirit: 'handi_hammer', key: 'jiuzhuan_body_art', result: 'bumie_ruler' });
  });
});
