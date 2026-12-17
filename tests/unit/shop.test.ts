import { describe, expect, it } from 'vitest';
import { getBreakthroughChoicesForWave } from '../../src/data/breakthroughData';
import { ITEM_BY_ID } from '../../src/data/itemsData';
import { createDefaultSlotElements, createStartingSlots, STARTER_SKILL_IDS } from '../../src/data/skillsData';
import { createRng } from '../../src/systems/rng';
import {
  artifactPrice,
  buyOffer,
  buyOfferIntoSlot,
  calcSkillOfferProbability,
  changeElementCost,
  createShopState,
  formatSlotBuyToast,
  interactSlots,
  isItemEligible,
  itemPriceForWave,
  openWaveShop,
  refreshCost,
  refreshShop,
  rollShopOffers,
  rollStarterChoices,
  sellSlot,
  setSlotElement,
  type RunShopContext,
} from '../../src/systems/shop';
import { createPillCounts } from '../../src/systems/stats';

function makeCtx(waveNumber = 2): RunShopContext {
  const rng = createRng(777);
  const slotElements = createDefaultSlotElements();
  const slots = createStartingSlots('W01', slotElements[0]);
  return {
    slots,
    slotElements,
    ownedXinfa: {},
    orbs: 200,
    hp: 100,
    maxHp: 100,
    pills: createPillCounts(),
    shop: createShopState(rng, waveNumber, slots),
  };
}

describe('v3.0 Step 4 坊市发牌、扫码免刷、6 灵珠改五行与拖拽编排校验', () => {
  it('开局择法池仅包含 W01–W08；W1–2 固定 2 招式 + 2 道具，W3–5 至少 1 招式', () => {
    const rng = createRng(101);
    const starters = rollStarterChoices(rng);
    expect(starters).toHaveLength(3);
    for (const s of starters) expect(STARTER_SKILL_IDS).toContain(s.id);

    const ctx = makeCtx(1);
    expect(ctx.shop.offers.filter((o) => o.kind === 'gongfa')).toHaveLength(2);
    expect(ctx.shop.offers.filter((o) => o.kind === 'xinfa')).toHaveLength(2);
    expect(ctx.shop.offers.every((o) => !('element' in o))).toBe(true);

    for (let wave = 3; wave <= 5; wave++) {
      for (let seed = 1; seed <= 12; seed++) {
        const offers = rollShopOffers([], createRng(seed * 31 + wave), wave, ctx.slots, {});
        expect(offers.filter((o) => o.kind === 'gongfa').length).toBeGreaterThanOrEqual(1);
        const uniqueRules = offers.filter((o) => o.kind === 'xinfa' && ITEM_BY_ID[o.defId].maxStacks === 1).map((o) => o.defId);
        expect(new Set(uniqueRules).size).toBe(uniqueRules.length);
      }
    }
  });

  it('刷新费遵循 4 + floor(wave*0.5) + count*3；买空 4 格送 1 次免费刷新且不涨价', () => {
    expect(refreshCost(0, 1, 0)).toBe(4);
    expect(refreshCost(1, 1, 0)).toBe(7);
    expect(refreshCost(0, 4, 0)).toBe(6);
    expect(refreshCost(2, 4, 1)).toBe(0);

    const rng = createRng(55);
    const ctx = makeCtx(1);
    openWaveShop(ctx.shop, rng, 1, ctx.slots, ctx.ownedXinfa, 0);
    ctx.slots[1] = { defId: 'W02', tier: 1, element: ctx.slotElements[1] };
    ctx.slots[2] = { defId: 'W03', tier: 1, element: ctx.slotElements[2] };
    ctx.slots[3] = { defId: 'W04', tier: 1, element: ctx.slotElements[3] };
    ctx.slots[4] = { defId: 'W05', tier: 1, element: ctx.slotElements[4] };
    ctx.shop.offers = [
      { kind: 'gongfa', defId: 'W01', tier: 1, price: 12, locked: false, sold: false },
      { kind: 'gongfa', defId: 'W02', tier: 1, price: 12, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I01', tier: 1, price: 14, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I02', tier: 1, price: 14, locked: false, sold: false },
    ];

    expect(buyOffer(ctx, 0).grantedFreeRefresh).toBe(false);
    expect(buyOffer(ctx, 1).grantedFreeRefresh).toBe(false);
    expect(buyOffer(ctx, 2).grantedFreeRefresh).toBe(false);
    const last = buyOffer(ctx, 3);
    expect(last.grantedFreeRefresh).toBe(true);
    expect(ctx.shop.freeRefreshLeft).toBe(1);
    expect(formatSlotBuyToast(last)).toContain('扫空4格送免刷');

    const beforeOrbs = ctx.orbs;
    expect(refreshShop(ctx, rng, 1)).toBe(true);
    expect(ctx.orbs).toBe(beforeOrbs);
    expect(ctx.shop.freeRefreshLeft).toBe(0);
    expect(ctx.shop.refreshCount).toBe(0);
  });

  it('招式购买继承阵眼五行；支持拖拽换序继承五行、手动 2 合 1 升阶与 60% 退珠替换', () => {
    const ctx = makeCtx(1);
    ctx.shop.offers[0] = { kind: 'gongfa', defId: 'W01', tier: 1, price: 12, locked: false, sold: false };
    const bought = buyOffer(ctx, 0);
    expect(bought.ok).toBe(true);
    expect(bought.slotIndex).toBe(1);
    expect(ctx.slots[1]?.element).toBe('water');

    const merged = interactSlots(ctx.slots, ctx.slotElements, 1, 0);
    expect(merged.ok).toBe(true);
    expect(merged.action).toBe('merge');
    expect(ctx.slots[0]?.tier).toBe(2);
    expect(ctx.slots[0]?.element).toBe('metal');
    expect(ctx.slots[1]).toBeNull();

    const swapped = interactSlots(ctx.slots, ctx.slotElements, 0, 2);
    expect(swapped.ok).toBe(true);
    expect(swapped.action).toBe('swap');
    expect(ctx.slots[0]).toBeNull();
    expect(ctx.slots[2]?.defId).toBe('W01');
    expect(ctx.slots[2]?.element).toBe('wood');

    ctx.orbs = 20;
    ctx.shop.offers[1] = { kind: 'gongfa', defId: 'W05', tier: 1, price: 12, locked: false, sold: false };
    const replaced = buyOfferIntoSlot(ctx, 1, 2);
    expect(replaced.ok).toBe(true);
    expect(replaced.refunded).toBe(14);
    expect(ctx.slots[2]?.defId).toBe('W05');
    expect(ctx.slots[2]?.element).toBe('wood');
    expect(ctx.orbs).toBe(20 + 14 - 12);
  });

  it('6 灵珠定向修改阵眼五行（空槽/占槽均生效），散功返还 60% 灵珠并保留阵眼五行', () => {
    const ctx = makeCtx(1);
    expect(changeElementCost()).toBe(6);
    const before = ctx.orbs;

    expect(setSlotElement(ctx, 0, 'metal').ok).toBe(false);
    expect(ctx.orbs).toBe(before);

    const changed = setSlotElement(ctx, 0, 'fire');
    expect(changed.ok).toBe(true);
    expect(ctx.slotElements[0]).toBe('fire');
    expect(ctx.slots[0]?.element).toBe('fire');
    expect(ctx.orbs).toBe(before - 6);

    const emptyChanged = setSlotElement(ctx, 3, 'metal');
    expect(emptyChanged.ok).toBe(true);
    expect(ctx.slotElements[3]).toBe('metal');

    const sold = sellSlot(ctx, 0);
    expect(sold.ok).toBe(true);
    expect(sold.refunded).toBe(7);
    expect(ctx.slots[0]).toBeNull();
    expect(ctx.slotElements[0]).toBe('fire');
  });

  it('I01–I15/I17–I23 可无限叠层，I16 限 3 层，R01–R04 唯一不可叠层；W4/W9/W14 破境各产出 3 个不重复大境界词条', () => {
    expect(isItemEligible(ITEM_BY_ID.I01, { I01: 9 })).toBe(true);
    expect(isItemEligible(ITEM_BY_ID.I16, { I16: 2 })).toBe(true);
    expect(isItemEligible(ITEM_BY_ID.I16, { I16: 3 })).toBe(false);
    expect(isItemEligible(ITEM_BY_ID.R01, { R01: 1 })).toBe(false);
    expect(isItemEligible(ITEM_BY_ID.R02, {})).toBe(true);

    for (const wave of [4, 9, 14] as const) {
      const picks = getBreakthroughChoicesForWave(wave);
      expect(picks).toHaveLength(3);
      expect(new Set(picks.map((p) => p.id)).size).toBe(3);
    }
  });

  it('Step 7：道具售价按 1+(wave-1)*0.08 通胀，招式维持原价；I16 上限 3 层且扫空免刷每波限 1 次', () => {
    expect(itemPriceForWave(14, 1)).toBe(14);
    expect(itemPriceForWave(14, 5)).toBe(Math.round(14 * 1.32));
    expect(itemPriceForWave(44, 10)).toBe(Math.round(44 * 1.72));
    expect(artifactPrice('W01', 1)).toBe(12);
    expect(artifactPrice('W01', 4)).toBe(76);

    const w5Offers = rollShopOffers([], createRng(99), 5, [null, null, null, null, null], {});
    for (const off of w5Offers) {
      if (off.kind === 'xinfa') expect(off.price).toBe(itemPriceForWave(ITEM_BY_ID[off.defId].price, 5));
      else expect(off.price).toBe(artifactPrice(off.defId, off.tier));
    }

    const ctx = makeCtx(1);
    ctx.orbs = 500;
    ctx.ownedXinfa.I16 = 2;
    ctx.shop.offers = [
      { kind: 'xinfa', defId: 'I16', tier: 2, price: 22, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I16', tier: 2, price: 22, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I22', tier: 2, price: 26, locked: false, sold: false },
    ];
    expect(buyOffer(ctx, 0).ok).toBe(true);
    expect(ctx.ownedXinfa.I16).toBe(3);
    expect(buyOffer(ctx, 1).ok).toBe(false);

    // 第一次扫空 4 格送 1 次免费刷新
    ctx.shop.offers = [
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
    ];
    for (let i = 0; i < 3; i++) expect(buyOffer(ctx, i).grantedFreeRefresh).toBe(false);
    expect(buyOffer(ctx, 3).grantedFreeRefresh).toBe(true);
    expect(ctx.shop.freeRefreshLeft).toBe(1);
    expect(ctx.shop.clearBonusUsedThisWave).toBe(true);

    // 同波第二次扫空不再送免费刷新
    expect(refreshShop(ctx, createRng(12), 1)).toBe(true);
    expect(ctx.shop.freeRefreshLeft).toBe(0);
    ctx.shop.offers = [
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
      { kind: 'xinfa', defId: 'I21', tier: 1, price: 16, locked: false, sold: false },
    ];
    for (let i = 0; i < 4; i++) expect(buyOffer(ctx, i).grantedFreeRefresh).toBe(false);
    expect(ctx.shop.freeRefreshLeft).toBe(0);

    // 进下一波后重置扫空免刷标记
    openWaveShop(ctx.shop, createRng(13), 2, ctx.slots, ctx.ownedXinfa, 0);
    expect(ctx.shop.clearBonusUsedThisWave).toBe(false);
  });

  it('Step 7：5 槽满含 >=1 个 4 阶招式时招式概率降为 20% 且跳过已满 4 阶同名；全 4 阶时降为 0%', () => {
    const partialTier4 = [
      { defId: 'W01', tier: 4 as const, element: 'metal' as const },
      { defId: 'W02', tier: 1 as const, element: 'water' as const },
      { defId: 'W03', tier: 2 as const, element: 'wood' as const },
      { defId: 'W04', tier: 1 as const, element: 'fire' as const },
      { defId: 'W05', tier: 3 as const, element: 'earth' as const },
    ];
    expect(calcSkillOfferProbability(5, partialTier4)).toBeCloseTo(0.2);

    const rng = createRng(404);
    let skillOffers = 0;
    let totalOffers = 0;
    for (let i = 0; i < 200; i++) {
      const offers = rollShopOffers([], rng, 5, partialTier4, {});
      for (const o of offers) {
        totalOffers += 1;
        if (o.kind === 'gongfa') {
          skillOffers += 1;
          expect(o.defId).not.toBe('W01');
        }
      }
    }
    const ratio = skillOffers / totalOffers;
    expect(ratio).toBeGreaterThan(0.12);
    expect(ratio).toBeLessThan(0.28);

    const allTier4 = partialTier4.map((s) => ({ ...s, tier: 4 as const }));
    expect(calcSkillOfferProbability(1, allTier4)).toBe(0);
    for (const wave of [1, 3, 8]) {
      const offers = rollShopOffers([], createRng(wave * 17), wave, allTier4, {});
      expect(offers.every((o) => o.kind === 'xinfa')).toBe(true);
    }
  });
});
