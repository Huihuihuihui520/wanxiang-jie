import { describe, expect, it } from 'vitest';
import { createStartingSlots } from '../../src/data/artifacts';
import { createRng } from '../../src/systems/rng';
import {
  buyOffer,
  buyPill,
  createShopState,
  openWaveShop,
  pillPrice,
  refreshCost,
  refreshShop,
  sellSlot,
  swapSlots,
  toggleLockOffer,
  type RunShopContext,
} from '../../src/systems/shop';
import { createPillCounts } from '../../src/systems/stats';

function makeCtx(orbs = 100): RunShopContext {
  return {
    slots: createStartingSlots(),
    orbs,
    hp: 80,
    maxHp: 100,
    pills: createPillCounts(),
    shop: createShopState(createRng(42), 1),
  };
}

describe('波间坊市规则', () => {
  it('购买新法宝放入空槽，同名同阶自动 2 合 1 升阶（满槽亦可直合）', () => {
    const ctx = makeCtx(200);
    ctx.slots = [
      { defId: 'gengjin_needle', tier: 1 },
      { defId: 'hanquan_orb', tier: 1 },
      { defId: 'qingmu_thorn', tier: 1 },
      { defId: 'chiyan_seal', tier: 1 },
      { defId: 'houtu_stamp', tier: 1 },
    ];
    ctx.shop.offers[0] = { defId: 'gengjin_needle', tier: 1, price: 10, locked: false, sold: false };
    ctx.shop.offers[1] = { defId: 'liuhuo_dart', tier: 1, price: 12, locked: false, sold: false };

    // 满槽时不能买不匹配的法宝
    expect(buyOffer(ctx, 1)).toEqual({ ok: false, merged: false, slotIndex: -1 });
    // 满槽时可买同名同阶直接 2 合 1 升到 2 阶
    expect(buyOffer(ctx, 0)).toEqual({ ok: true, merged: true, slotIndex: 0 });
    expect(ctx.slots[0]).toEqual({ defId: 'gengjin_needle', tier: 2 });
    expect(ctx.orbs).toBe(190);
  });

  it('级联升阶：2阶+1阶再次合成后自动合并已有同阶', () => {
    const ctx = makeCtx(200);
    ctx.slots = [
      { defId: 'gengjin_needle', tier: 2 },
      { defId: 'gengjin_needle', tier: 1 },
      null,
      null,
      null,
    ];
    ctx.shop.offers[0] = { defId: 'gengjin_needle', tier: 1, price: 10, locked: false, sold: false };
    const res = buyOffer(ctx, 0);
    expect(res.ok).toBe(true);
    expect(ctx.slots[0]).toEqual({ defId: 'gengjin_needle', tier: 3 });
    expect(ctx.slots[1]).toBeNull();
  });

  it('支持锁定商品、刷新涨价并保留锁定格', () => {
    const rng = createRng(7);
    const ctx = makeCtx(100);
    const firstOffer = { ...ctx.shop.offers[0] };
    expect(toggleLockOffer(ctx.shop, 0)).toBe(true);
    expect(refreshShop(ctx, rng, 2)).toBe(true);
    expect(ctx.orbs).toBe(100 - refreshCost(0));
    expect(ctx.shop.offers[0].defId).toBe(firstOffer.defId);
    expect(ctx.shop.offers[0].locked).toBe(true);

    // 跨波重开坊市重置刷新花费并继续保留锁定格
    openWaveShop(ctx.shop, rng, 3);
    expect(ctx.shop.refreshCount).toBe(0);
    expect(ctx.shop.offers[0].defId).toBe(firstOffer.defId);
  });

  it('支持槽位互换、卖出返还灵珠与购买三种属性丹', () => {
    const ctx = makeCtx(100);
    expect(swapSlots(ctx.slots, 0, 3)).toBe(true);
    expect(ctx.slots[0]).toBeNull();
    expect(ctx.slots[3]?.defId).toBe('gengjin_needle');

    const sellRes = sellSlot(ctx, 3);
    expect(sellRes.ok).toBe(true);
    expect(sellRes.refunded).toBeGreaterThan(0);
    expect(ctx.slots[3]).toBeNull();

    const pCost = pillPrice('physique', 0);
    const orbsBefore = ctx.orbs;
    expect(buyPill(ctx, 'physique')).toBe(true);
    expect(ctx.orbs).toBe(orbsBefore - pCost);
    expect(ctx.maxHp).toBe(120);
    expect(ctx.hp).toBe(100);
    expect(buyPill(ctx, 'agility')).toBe(true);
    expect(buyPill(ctx, 'spirit')).toBe(true);
    expect(ctx.pills).toEqual({ physique: 1, agility: 1, spirit: 1 });
  });
});
