import { describe, expect, it } from 'vitest';
import { ARTIFACT_BY_ID, createStartingSlots } from '../../src/data/artifacts';
import { ELEMENTS_ORDER } from '../../src/data/elements';
import { SHOP_PARAMS } from '../../src/data/shop';
import { XINFA_BY_ID } from '../../src/data/xinfa';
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
  rollShopOffers,
  sellSlot,
  swapSlots,
  toggleLockOffer,
  type RunShopContext,
} from '../../src/systems/shop';
import { createPillCounts } from '../../src/systems/stats';

function makeCtx(orbs = 100): RunShopContext {
  const slots = createStartingSlots();
  return {
    slots,
    ownedXinfa: {},
    orbs,
    hp: 80,
    maxHp: 100,
    pills: createPillCounts(),
    shop: createShopState(createRng(42), 1, slots),
  };
}

describe('波间坊市规则（功法 + 无上限心法 + 倾斜保底）', () => {
  it('每次刷出商品对功法赋有效五行，且缺护体/续航功法时保底给出防御或生存项', () => {
    const rng = createRng(123);
    const pureOffenseSlots = [
      { defId: 'flying_sword', tier: 1 as const, element: 'metal' as const },
      { defId: 'qi_ring', tier: 1 as const, element: 'water' as const },
      null,
      null,
      null,
    ];
    for (let wave = 1; wave <= 10; wave++) {
      const offers = rollShopOffers([], rng, wave, pureOffenseSlots, {});
      expect(offers).toHaveLength(SHOP_PARAMS.offerCount);
      for (const o of offers) {
        if (o.kind === 'gongfa') expect(ELEMENTS_ORDER).toContain(o.element);
      }
      const hasDefensive = offers.some((o) => {
        if (o.kind === 'gongfa') {
          const role = ARTIFACT_BY_ID[o.defId]?.role;
          return role === 'guard' || role === 'sustain';
        }
        return XINFA_BY_ID[o.defId]?.category === 'survival';
      });
      expect(hasDefensive).toBe(true);
    }
  });

  it('心法不占5槽可无限购买叠加；唯一心法购后不再重复刷出', () => {
    const ctx = makeCtx(300);
    ctx.slots = [
      { defId: 'flying_sword', tier: 1, element: 'metal' },
      { defId: 'qi_ring', tier: 1, element: 'water' },
      { defId: 'sword_rain', tier: 1, element: 'wood' },
      { defId: 'heaven_smite', tier: 1, element: 'fire' },
      { defId: 'bagua_array', tier: 1, element: 'earth' },
    ];
    ctx.shop.offers[0] = { kind: 'xinfa', defId: 'xf_sharp_metal', tier: 1, price: 14, locked: false, sold: false };
    ctx.shop.offers[1] = { kind: 'xinfa', defId: 'xf_taiji_jade', tier: 3, price: 24, locked: false, sold: false };

    expect(buyOffer(ctx, 0)).toEqual({ ok: true, kind: 'xinfa', merged: false, slotIndex: -1 });
    expect(buyOffer(ctx, 1)).toEqual({ ok: true, kind: 'xinfa', merged: false, slotIndex: -1 });
    expect(ctx.ownedXinfa).toEqual({ xf_sharp_metal: 1, xf_taiji_jade: 1 });

    // 多次刷新不应再次刷出已持有的唯一心法 xf_taiji_jade
    const rng = createRng(77);
    for (let i = 0; i < 40; i++) {
      const offers = rollShopOffers([], rng, 8, ctx.slots, ctx.ownedXinfa);
      expect(offers.some((o) => o.kind === 'xinfa' && o.defId === 'xf_taiji_jade')).toBe(false);
    }
  });

  it('跨五行 2 合 1 自动升阶（满槽亦可直合，且保留原装备槽位五行）', () => {
    const ctx = makeCtx(200);
    ctx.slots = [
      { defId: 'flying_sword', tier: 1, element: 'metal' },
      { defId: 'qi_ring', tier: 1, element: 'water' },
      { defId: 'sword_rain', tier: 1, element: 'wood' },
      { defId: 'heaven_smite', tier: 1, element: 'fire' },
      { defId: 'bagua_array', tier: 1, element: 'earth' },
    ];
    ctx.shop.offers[0] = { kind: 'gongfa', defId: 'flying_sword', tier: 1, element: 'fire', price: 15, locked: false, sold: false };
    ctx.shop.offers[1] = { kind: 'gongfa', defId: 'mystic_shield', tier: 1, element: 'earth', price: 16, locked: false, sold: false };

    expect(buyOffer(ctx, 1)).toEqual({ ok: false, kind: 'gongfa', merged: false, slotIndex: -1 });
    expect(buyOffer(ctx, 0)).toEqual({ ok: true, kind: 'gongfa', merged: true, slotIndex: 0 });
    expect(ctx.slots[0]).toEqual({ defId: 'flying_sword', tier: 2, element: 'metal' });
  });

  it('重洗五行必定更换为另一种不同属性并扣除对应灵珠', () => {
    const rng = createRng(99);
    const ctx = makeCtx(100);
    for (let i = 0; i < 15; i++) {
      const prev = ctx.slots[0]!.element;
      const beforeOrbs = ctx.orbs;
      const res = rerollSlotElement(ctx, 0, rng);
      expect(res.ok).toBe(true);
      expect(res.element).not.toBeNull();
      expect(res.element).not.toBe(prev);
      expect(ctx.orbs).toBe(beforeOrbs - SHOP_PARAMS.rerollElementCost);
    }
    expect(rerollSlotElement(ctx, 4, rng)).toEqual({ ok: false, element: null });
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

    openWaveShop(ctx.shop, rng, 3, ctx.slots, ctx.ownedXinfa);
    expect(ctx.shop.refreshCount).toBe(0);
    expect(ctx.shop.offers[0].defId).toBe(firstOffer.defId);
  });

  it('支持槽位互换、卖出返还灵珠与购买三种属性丹', () => {
    const ctx = makeCtx(100);
    expect(swapSlots(ctx.slots, 0, 3)).toBe(true);
    expect(ctx.slots[0]).toBeNull();
    expect(ctx.slots[3]?.defId).toBe('flying_sword');

    const sellRes = sellSlot(ctx, 3);
    expect(sellRes.ok).toBe(true);
    expect(ctx.slots[3]).toBeNull();

    const pCost = pillPrice('physique', 0);
    const orbsBefore = ctx.orbs;
    expect(buyPill(ctx, 'physique')).toBe(true);
    expect(ctx.orbs).toBe(orbsBefore - pCost);
    expect(ctx.maxHp).toBe(120);
    expect(ctx.hp).toBe(100);
  });
});
