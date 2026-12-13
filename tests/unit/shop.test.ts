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
  rollStarterChoices,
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

describe('波间坊市规则（固定3功法+1心法、高阶覆盖升级与开局三选一）', () => {
  it('开局择法抽3本不重复攻击功法；商店固定3功法+1心法且缺护体/续航时保底给出', () => {
    const rng = createRng(123);
    const starters = rollStarterChoices(rng);
    expect(starters).toHaveLength(3);
    expect(new Set(starters.map((s) => s.id)).size).toBe(3);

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
      expect(offers[0].kind).toBe('gongfa');
      expect(offers[1].kind).toBe('gongfa');
      expect(offers[2].kind).toBe('gongfa');
      expect(offers[3].kind).toBe('xinfa');
      for (let i = 0; i < 3; i++) expect(ELEMENTS_ORDER).toContain(offers[i].element);
      const hasDef = offers.some((o) => {
        if (o.kind === 'gongfa') {
          const role = ARTIFACT_BY_ID[o.defId]?.role;
          return role === 'guard' || role === 'sustain';
        }
        return XINFA_BY_ID[o.defId]?.category === 'survival';
      });
      expect(hasDef).toBe(true);
    }
  });

  it('心法不占5槽可无限购买叠加；唯一心法购后不再重复刷出', () => {
    const ctx = makeCtx(300);
    ctx.shop.offers[3] = { kind: 'xinfa', defId: 'xf_taiji_jade', tier: 3, price: 24, locked: false, sold: false };
    expect(buyOffer(ctx, 3)).toEqual({ ok: true, kind: 'xinfa', merged: false, slotIndex: -1 });
    expect(ctx.ownedXinfa).toEqual({ xf_taiji_jade: 1 });

    const rng = createRng(77);
    for (let i = 0; i < 30; i++) {
      const offers = rollShopOffers([], rng, 8, ctx.slots, ctx.ownedXinfa);
      expect(offers[3].defId).not.toBe('xf_taiji_jade');
    }
  });

  it('支持同阶 2 合 1 与买高阶直接覆盖低阶升阶（均保留原槽五行且满槽亦可）', () => {
    const ctx = makeCtx(300);
    ctx.slots = [
      { defId: 'flying_sword', tier: 1, element: 'metal' },
      { defId: 'qi_ring', tier: 1, element: 'water' },
      { defId: 'sword_rain', tier: 1, element: 'wood' },
      { defId: 'heaven_smite', tier: 1, element: 'fire' },
      { defId: 'bagua_array', tier: 1, element: 'earth' },
    ];
    ctx.shop.offers[0] = { kind: 'gongfa', defId: 'flying_sword', tier: 1, element: 'fire', price: 15, locked: false, sold: false };
    ctx.shop.offers[1] = { kind: 'gongfa', defId: 'heaven_smite', tier: 3, element: 'water', price: 72, locked: false, sold: false };
    ctx.shop.offers[2] = { kind: 'gongfa', defId: 'mystic_shield', tier: 1, element: 'earth', price: 16, locked: false, sold: false };

    expect(buyOffer(ctx, 2)).toEqual({ ok: false, kind: 'gongfa', merged: false, slotIndex: -1 });
    expect(buyOffer(ctx, 0)).toEqual({ ok: true, kind: 'gongfa', merged: true, slotIndex: 0 });
    expect(ctx.slots[0]).toEqual({ defId: 'flying_sword', tier: 2, element: 'metal' });

    // 已装备 1 阶天罚诀（fire），直接买 3 阶天罚诀（water）后原地升至 3 阶且保留 fire
    expect(buyOffer(ctx, 1)).toEqual({ ok: true, kind: 'gongfa', merged: true, slotIndex: 3 });
    expect(ctx.slots[3]).toEqual({ defId: 'heaven_smite', tier: 3, element: 'fire' });
  });

  it('重洗五行必定更换为不同属性；太极转禁止无效重洗', () => {
    const rng = createRng(99);
    const ctx = makeCtx(100);
    for (let i = 0; i < 12; i++) {
      const prev = ctx.slots[0]!.element;
      const beforeOrbs = ctx.orbs;
      const res = rerollSlotElement(ctx, 0, rng);
      expect(res.ok).toBe(true);
      expect(res.element).not.toBe(prev);
      expect(ctx.orbs).toBe(beforeOrbs - SHOP_PARAMS.rerollElementCost);
    }
    ctx.slots[1] = { defId: 'taiji_turn', tier: 1, element: 'metal' };
    expect(rerollSlotElement(ctx, 1, rng)).toEqual({ ok: false, element: null });
  });

  it('支持锁定商品、刷新涨价并保留锁定格，支持互换、散功与服丹', () => {
    const rng = createRng(7);
    const ctx = makeCtx(100);
    const firstOffer = { ...ctx.shop.offers[0] };
    expect(toggleLockOffer(ctx.shop, 0)).toBe(true);
    expect(refreshShop(ctx, rng, 2)).toBe(true);
    expect(ctx.orbs).toBe(100 - refreshCost(0));
    expect(ctx.shop.offers[0].defId).toBe(firstOffer.defId);

    openWaveShop(ctx.shop, rng, 3, ctx.slots, ctx.ownedXinfa);
    expect(ctx.shop.refreshCount).toBe(0);
    expect(ctx.shop.offers[0].defId).toBe(firstOffer.defId);

    expect(swapSlots(ctx.slots, 0, 3)).toBe(true);
    expect(ctx.slots[0]).toBeNull();
    expect(sellSlot(ctx, 3).ok).toBe(true);

    const pCost = pillPrice('physique', 0);
    const orbsBefore = ctx.orbs;
    expect(buyPill(ctx, 'physique')).toBe(true);
    expect(ctx.orbs).toBe(orbsBefore - pCost);
    expect(ctx.maxHp).toBe(120);
  });
});
