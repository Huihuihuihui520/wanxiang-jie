import { expect, it } from 'vitest';
import { SPIRITS_BY_ID } from '../../src/data/spirits';
import { BENGSHAN_FIST } from '../../src/data/techniques';
import { CATALOG } from '../../src/game/catalog';
import { effectiveAttack } from '../../src/systems/attackParams';
import { consumeAweBurst, inStamp, stampCorners } from '../../src/systems/bodySpirits';
import { createBuild, socketBlocker } from '../../src/systems/build';
import { createBudget, passCooldown } from '../../src/systems/rateLimit';

it('山岳140方印精确圆矩形相交、旋转和角落；不是扇形或圆', () => {
  expect(inStamp(0, 0, 0, 140, 139, 69, 0)).toBe(true);
  expect(inStamp(0, 0, 0, 140, 142, 72, 2)).toBe(false);
  expect(inStamp(0, 0, 0, 140, 142, 70, 2)).toBe(true);
  expect(inStamp(0, 0, 0, 140, -3, 0, 2)).toBe(false);
  expect(inStamp(0, 0, Math.PI / 2, 140, -69, 139, 0)).toBe(true);
  expect(stampCorners(0, 140)).toEqual([{ x: 0, y: -70 }, { x: 140, y: -70 }, { x: 140, y: 70 }, { x: 0, y: 70 }]);
});
it('山岳保留原攻击参数和完整伤害倍率，巨阙仍扩大方印而不重复乘伤害', () => {
  const r = effectiveAttack(BENGSHAN_FIST, 1, { nascent: false, spirits: [SPIRITS_BY_ID.shanyue, SPIRITS_BY_ID.juque] })!;
  expect(r.extras.stamp).toMatchObject({ size: 203, damageMul: 1.35, rootMs: 500, intervalMs: 2000 });
  expect(r.params.damage).toBe(BENGSHAN_FIST.levels[0].attack!.damage);
});
it('怒目每秒最多5次，跨窗口恢复，不积累旧秒预算', () => {
  const budget = createBudget();
  for (let i = 0; i < 5; i++) expect(consumeAweBurst(budget, 1000)).toBe(true);
  for (let i = 0; i < 20; i++) expect(consumeAweBurst(budget, 1999)).toBe(false);
  expect(consumeAweBurst(budget, 2000)).toBe(true); expect(budget.used).toBe(1);
});
it('山岳/怒目同目标2秒保护，怒目300ms与180/60范围来自规则', () => {
  const stamp = SPIRITS_BY_ID.shanyue.rule, awe = SPIRITS_BY_ID.numu.rule;
  expect(stamp).toMatchObject({ intervalMs: 2000, rootMs: 500 });
  expect(awe).toMatchObject({ intervalMs: 2000, stunMs: 300, radius: 180, burstRadius: 60, burstDamage: 30 });
  if (awe.kind !== 'awe') throw new Error('规则');
  const cd = { readyAtMs: 0 }; expect(passCooldown(cd, 0, awe.intervalMs)).toBe(true);
  expect(passCooldown(cd, 1999, awe.intervalMs)).toBe(false); expect(passCooldown(cd, 2000, awe.intervalMs)).toBe(true);
});
it('只装体修专精兼容法宝，山岳与其他主要形态互斥', () => {
  const b = { ...createBuild('body', 'bengshan_fist', 'chitong_seal'), realm: 'jindan' as const, second: 'specialist' as const };
  expect(socketBlocker(b, 'main', 'shanyue', CATALOG)).toBeNull(); expect(socketBlocker(b, 'main', 'numu', CATALOG)).toBeNull();
  expect(socketBlocker({ ...b, second: undefined }, 'main', 'shanyue', CATALOG)).not.toBeNull();
  expect(socketBlocker({ ...b, treasures: { main: { id: 'chitong_seal', spirits: ['zhentu'] } } }, 'main', 'shanyue', CATALOG)).not.toBeNull();
});
