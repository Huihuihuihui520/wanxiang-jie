import { describe, expect, it } from 'vitest';
import { ITEM_BY_ID } from '../../src/data/itemsData';
import { PILL_EFFECTS } from '../../src/data/shop';
import { createStartingSlots, STARTER_SKILL_IDS } from '../../src/data/skillsData';
import { createRng } from '../../src/systems/rng';
import {
  buyOffer,
  buyPill,
  createShopState,
  formatSlotBuyToast,
  isItemEligible,
  openWaveShop,
  replaceSlotWithOffer,
  rerollElementCost,
  rerollSlotElement,
  rollBreakthroughChoices,
  rollStarterChoices,
  type RunShopContext,
} from '../../src/systems/shop';
import { createPillCounts } from '../../src/systems/stats';

function makeCtx(): RunShopContext {
  const rng = createRng(777);
  const slots = createStartingSlots('W01', 'metal');
  return {
    slots,
    ownedXinfa: {},
    orbs: 200,
    hp: 100,
    maxHp: 100,
    pills: createPillCounts(),
    shop: createShopState(rng, 2, slots),
  };
}

describe('v3.0 坊市、覆盖槽位、24 道具叠加与唯一规则校验', () => {
  it('开局择法池仅包含 W01–W08，每轮坊市固定 3 招式 + 1 道具/心法', () => {
    const rng = createRng(101);
    const starters = rollStarterChoices(rng);
    expect(starters).toHaveLength(3);
    for (const s of starters) expect(STARTER_SKILL_IDS).toContain(s.id);

    const ctx = makeCtx();
    openWaveShop(ctx.shop, rng, 5, ctx.slots, ctx.ownedXinfa, 1);
    expect(ctx.shop.freeRefreshLeft).toBe(1);
    expect(ctx.shop.offers).toHaveLength(4);
    expect(ctx.shop.offers.slice(0, 3).every((o) => o.kind === 'gongfa')).toBe(true);
    expect(ctx.shop.offers[3].kind).toBe('xinfa');
  });

  it('同类低阶二合一自动升阶，且 formatSlotBuyToast 返回明确槽位去向', () => {
    const ctx = makeCtx();
    ctx.shop.offers[0] = { kind: 'gongfa', defId: 'W01', tier: 1, element: 'water', price: 12, locked: false, sold: false };
    const res = buyOffer(ctx, 0);
    expect(res.ok).toBe(true);
    expect(res.merged).toBe(true);
    expect(res.slotIndex).toBe(0);
    expect(res.newTier).toBe(2);
    expect(ctx.slots[0]?.tier).toBe(2);
    expect(formatSlotBuyToast(res)).toContain('1 号阵眼');
    expect(formatSlotBuyToast(res)).toContain('灵阶');
  });

  it('replaceSlotWithOffer 可直接覆盖已占槽位并自动退还 60% 灵珠', () => {
    const ctx = makeCtx();
    ctx.orbs = 20;
    ctx.shop.offers[1] = { kind: 'gongfa', defId: 'W05', tier: 1, element: 'fire', price: 12, locked: false, sold: false };
    const res = replaceSlotWithOffer(ctx, 1, 0);
    expect(res.ok).toBe(true);
    expect(res.slotIndex).toBe(0);
    expect(ctx.slots[0]?.defId).toBe('W05');
    expect(res.refunded).toBeGreaterThan(0);
    expect(ctx.orbs).toBe(20 + res.refunded - 12);
  });

  it('I01–I20 可无限叠层，R01–R04 唯一不可叠层；破境候选无重复且跳过已拥有唯一心法', () => {
    expect(isItemEligible(ITEM_BY_ID.I01, { I01: 9 })).toBe(true);
    expect(isItemEligible(ITEM_BY_ID.R01, { R01: 1 })).toBe(false);
    expect(isItemEligible(ITEM_BY_ID.R02, {})).toBe(true);

    const rng = createRng(999);
    const slots = createStartingSlots('W01', 'metal');
    const picks = rollBreakthroughChoices(rng, slots, { R01: 1 });
    expect(picks).toHaveLength(3);
    expect(new Set(picks.map((p) => p.id)).size).toBe(3);
    expect(picks.every((p) => p.id !== 'R01')).toBe(true);
  });

  it('重洗五行与体魄丹正常工作', () => {
    const rng = createRng(55);
    const ctx = makeCtx();
    ctx.slots[1] = { defId: 'W02', tier: 1, element: 'metal' };
    const before = ctx.orbs;
    expect(rerollElementCost(2)).toBe(2);
    expect(rerollElementCost(99)).toBe(1);
    const rr = rerollSlotElement(ctx, 1, rng, 2);
    expect(rr.ok).toBe(true);
    expect(rr.element).not.toBe('metal');
    expect(ctx.orbs).toBe(before - 2);

    expect(buyPill(ctx, 'physique')).toBe(true);
    expect(ctx.maxHp).toBe(100 + PILL_EFFECTS.physiqueMaxHp);
  });
});
