import { describe, expect, it } from 'vitest';
import { createStartingSlots, STARTER_GONGFA_IDS } from '../../src/data/artifacts';
import { PILL_EFFECTS } from '../../src/data/shop';
import { XINFA_BY_ID } from '../../src/data/xinfa';
import { createRng } from '../../src/systems/rng';
import {
  buyOffer,
  buyPill,
  createShopState,
  formatSlotBuyToast,
  isXinfaEligible,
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
  const slots = createStartingSlots('S01', 'metal');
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

describe('v2.0 坊市、A09 覆盖槽位、P17<->P26 互斥与破境三选一', () => {
  it('开局择法池仅包含 S01–S06，每轮坊市固定 3 功法 + 1 心法', () => {
    const rng = createRng(101);
    const starters = rollStarterChoices(rng);
    expect(starters).toHaveLength(3);
    for (const s of starters) expect(STARTER_GONGFA_IDS).toContain(s.id);

    const ctx = makeCtx();
    openWaveShop(ctx.shop, rng, 5, ctx.slots, ctx.ownedXinfa, 1);
    expect(ctx.shop.freeRefreshLeft).toBe(1);
    expect(ctx.shop.offers).toHaveLength(4);
    expect(ctx.shop.offers.slice(0, 3).every((o) => o.kind === 'gongfa')).toBe(true);
    expect(ctx.shop.offers[3].kind).toBe('xinfa');
  });

  it('同类低阶二合一自动升阶，且 formatSlotBuyToast 返回明确槽位去向', () => {
    const ctx = makeCtx();
    ctx.shop.offers[0] = { kind: 'gongfa', defId: 'S01', tier: 1, element: 'water', price: 12, locked: false, sold: false };
    const res = buyOffer(ctx, 0);
    expect(res.ok).toBe(true);
    expect(res.merged).toBe(true);
    expect(res.slotIndex).toBe(0);
    expect(res.newTier).toBe(2);
    expect(ctx.slots[0]?.tier).toBe(2);
    expect(formatSlotBuyToast(res)).toContain('1 号槽');
    expect(formatSlotBuyToast(res)).toContain('灵阶');
  });

  it('A09 replaceSlotWithOffer 可直接覆盖已占槽位并自动退还 60% 灵珠', () => {
    const ctx = makeCtx();
    ctx.orbs = 20;
    ctx.shop.offers[1] = { kind: 'gongfa', defId: 'S05', tier: 1, element: 'fire', price: 12, locked: false, sold: false };
    const res = replaceSlotWithOffer(ctx, 1, 0);
    expect(res.ok).toBe(true);
    expect(res.slotIndex).toBe(0);
    expect(ctx.slots[0]?.defId).toBe('S05');
    expect(res.refunded).toBeGreaterThan(0);
    expect(ctx.orbs).toBe(20 + res.refunded - 12);
  });

  it('P17 与 P26 严格互斥，破境赐法必出 3 本合法仙品心法且无重复', () => {
    expect(isXinfaEligible(XINFA_BY_ID.P17, { P26: 1 })).toBe(false);
    expect(isXinfaEligible(XINFA_BY_ID.P26, { P17: 1 })).toBe(false);
    expect(isXinfaEligible(XINFA_BY_ID.P17, {})).toBe(true);

    const rng = createRng(999);
    const slots = createStartingSlots('S01', 'metal');
    const picks = rollBreakthroughChoices(rng, slots, { P17: 1 });
    expect(picks).toHaveLength(3);
    expect(new Set(picks.map((p) => p.id)).size).toBe(3);
    expect(picks.every((p) => p.rarity === 3 && p.id !== 'P26' && p.id !== 'P17')).toBe(true);
  });

  it('重洗五行与 P31 折扣生效，体魄丹加 15 MaxHP', () => {
    const rng = createRng(55);
    const ctx = makeCtx();
    ctx.slots[1] = { defId: 'S02', tier: 1, element: 'metal' };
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
