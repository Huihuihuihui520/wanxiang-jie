import { describe, expect, it } from 'vitest';
import { createStartingSlots } from '../../src/data/artifacts';
import { ELEMENTS_ORDER } from '../../src/data/elements';
import { SHOP_PARAMS } from '../../src/data/shop';
import { createRng } from '../../src/systems/rng';
import {
  buyOffer,
  buyPill,
  createShopState,
  openWaveShop,
  pillPrice,
  refreshCost,
  refreshShop,
  rerollSlotElement,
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
  it('每次刷出的商品均随机赋予有效五行属性', () => {
    const shop = createShopState(createRng(123), 1);
    expect(shop.offers).toHaveLength(SHOP_PARAMS.offerCount);
    for (const offer of shop.offers) {
      expect(ELEMENTS_ORDER).toContain(offer.element);
    }
  });

  it('跨属性 2 合 1 自动升阶（满槽亦可直合，且保留原装备槽位的五行属性）', () => {
    const ctx = makeCtx(200);
    ctx.slots = [
      { defId: 'qingfeng_needle', tier: 1, element: 'metal' },
      { defId: 'liuyun_orb', tier: 1, element: 'water' },
      { defId: 'baoyu_needle', tier: 1, element: 'wood' },
      { defId: 'jinglei_seal', tier: 1, element: 'fire' },
      { defId: 'bagua_zone', tier: 1, element: 'earth' },
    ];
    ctx.shop.offers[0] = {
      defId: 'qingfeng_needle',
      tier: 1,
      element: 'fire',
      price: 10,
      locked: false,
      sold: false,
    };
    ctx.shop.offers[1] = {
      defId: 'yunxing_stamp',
      tier: 1,
      element: 'earth',
      price: 12,
      locked: false,
      sold: false,
    };

    // 满槽时不能买不匹配的法宝
    expect(buyOffer(ctx, 1)).toEqual({ ok: false, merged: false, slotIndex: -1 });
    // 满槽时可买不同五行的同名同阶法宝，升至 2 阶并保留原槽的 metal 属性
    expect(buyOffer(ctx, 0)).toEqual({ ok: true, merged: true, slotIndex: 0 });
    expect(ctx.slots[0]).toEqual({ defId: 'qingfeng_needle', tier: 2, element: 'metal' });
    expect(ctx.orbs).toBe(190);
  });

  it('级联升阶：2阶+1阶再次跨属性合成后自动合并并保留前槽五行', () => {
    const ctx = makeCtx(200);
    ctx.slots = [
      { defId: 'pokong_spear', tier: 2, element: 'wood' },
      { defId: 'pokong_spear', tier: 1, element: 'fire' },
      null,
      null,
      null,
    ];
    ctx.shop.offers[0] = {
      defId: 'pokong_spear',
      tier: 1,
      element: 'water',
      price: 10,
      locked: false,
      sold: false,
    };
    const res = buyOffer(ctx, 0);
    expect(res.ok).toBe(true);
    expect(ctx.slots[0]).toEqual({ defId: 'pokong_spear', tier: 3, element: 'wood' });
    expect(ctx.slots[1]).toBeNull();
  });

  it('重洗五行必定更换为另一种不同属性并扣除对应灵珠', () => {
    const rng = createRng(99);
    const ctx = makeCtx(100);
    for (let i = 0; i < 20; i++) {
      const prev = ctx.slots[0]!.element;
      const beforeOrbs = ctx.orbs;
      const res = rerollSlotElement(ctx, 0, rng);
      expect(res.ok).toBe(true);
      expect(res.element).not.toBeNull();
      expect(res.element).not.toBe(prev);
      expect(ctx.slots[0]!.element).toBe(res.element);
      expect(ctx.orbs).toBe(beforeOrbs - SHOP_PARAMS.rerollElementCost);
    }

    // 空槽与余额不足时失败
    expect(rerollSlotElement(ctx, 4, rng)).toEqual({ ok: false, element: null });
    ctx.orbs = SHOP_PARAMS.rerollElementCost - 1;
    expect(rerollSlotElement(ctx, 0, rng)).toEqual({ ok: false, element: null });
  });

  it('支持锁定商品、刷新涨价并保留锁定格（含五行）', () => {
    const rng = createRng(7);
    const ctx = makeCtx(100);
    const firstOffer = { ...ctx.shop.offers[0] };
    expect(toggleLockOffer(ctx.shop, 0)).toBe(true);
    expect(refreshShop(ctx, rng, 2)).toBe(true);
    expect(ctx.orbs).toBe(100 - refreshCost(0));
    expect(ctx.shop.offers[0].defId).toBe(firstOffer.defId);
    expect(ctx.shop.offers[0].element).toBe(firstOffer.element);
    expect(ctx.shop.offers[0].locked).toBe(true);

    // 跨波重开坊市重置刷新花费并继续保留锁定格
    openWaveShop(ctx.shop, rng, 3);
    expect(ctx.shop.refreshCount).toBe(0);
    expect(ctx.shop.offers[0].defId).toBe(firstOffer.defId);
    expect(ctx.shop.offers[0].element).toBe(firstOffer.element);
  });

  it('支持槽位互换、卖出返还灵珠与购买三种属性丹', () => {
    const ctx = makeCtx(100);
    expect(swapSlots(ctx.slots, 0, 3)).toBe(true);
    expect(ctx.slots[0]).toBeNull();
    expect(ctx.slots[3]?.defId).toBe('qingfeng_needle');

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
