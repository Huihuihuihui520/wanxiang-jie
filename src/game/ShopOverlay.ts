// 竖屏三段式单手坊市（540×960）：上区 35% 正五边形阵眼编排 + 中区 45% 2×2 发牌 + 下区 20% 刷新/属性抽屉/下一波

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { SKILL_BY_ID } from '../data/skillsData';
import type { Element } from '../data/types';
import { refreshCost, type RunShopContext } from '../systems/shop';
import type { PlayerStats } from '../systems/stats';
import { shopQuenchCost } from '../systems/upgrade';
import { formatCompactStatsBar, formatOfferCard } from './ShopCardFormatter';
import { ShopPentagonView } from './ShopPentagonView';
import { ShopStatsDrawer } from './ShopStatsDrawer';
import { uiText } from './UiTheme';

export interface ShopCallbacks {
  readonly onBuyOffer: (index: number) => void;
  readonly onBuyOfferToSlot: (offerIndex: number, slotIndex: number) => void;
  readonly onToggleLock: (index: number) => void;
  readonly onRefresh: () => void;
  readonly onBuyQuench: () => void;
  readonly onInteractSlots: (from: number, to: number) => void;
  readonly onSetSlotElement: (slotIndex: number, element: Element) => void;
  readonly onSellSlot: (index: number) => void;
  readonly onNextWave: () => void;
  readonly onOpenCodex?: (tab: 'gongfa' | 'xinfa' | 'wuxing') => void;
}

export const SHOP_OFFER_POS = [
  { x: 138, y: 462 },
  { x: 402, y: 462 },
  { x: 138, y: 660 },
  { x: 402, y: 660 },
] as const;
export const SHOP_REFRESH_POS = { x: 96, y: 846 } as const;
export const SHOP_QUENCH_BTN_POS = { x: 270, y: 846 } as const;
export const SHOP_STATS_BTN_POS = { x: 444, y: 846 } as const;
export const SHOP_NEXT_BTN_POS = { x: 270, y: 916 } as const;

interface OfferCardView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly badge: Phaser.GameObjects.Text;
  readonly title: Phaser.GameObjects.Text;
  readonly pros: Phaser.GameObjects.Text;
  readonly cons: Phaser.GameObjects.Text;
  readonly tag: Phaser.GameObjects.Text;
  readonly price: Phaser.GameObjects.Text;
  readonly lockBg: Phaser.GameObjects.Rectangle;
  readonly lockText: Phaser.GameObjects.Text;
}

export class ShopOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly orbsText: Phaser.GameObjects.Text;
  private readonly toastText: Phaser.GameObjects.Text;
  private readonly shelfHeaderText: Phaser.GameObjects.Text;
  private readonly compactStatsText: Phaser.GameObjects.Text;
  private readonly refreshBg: Phaser.GameObjects.Rectangle;
  private readonly refreshText: Phaser.GameObjects.Text;
  private readonly quenchBg: Phaser.GameObjects.Rectangle;
  private readonly quenchText: Phaser.GameObjects.Text;
  private readonly nextBtnText: Phaser.GameObjects.Text;
  private readonly dragGhost: Phaser.GameObjects.Text;
  private readonly offerCards: OfferCardView[] = [];
  private readonly pentagon: ShopPentagonView;
  private readonly statsDrawer: ShopStatsDrawer;
  private latestCtx: RunShopContext | null = null;
  private latestStats: PlayerStats | null = null;

  constructor(scene: Phaser.Scene, private readonly cb: ShopCallbacks) {
    scene.input.dragDistanceThreshold = 8;

    this.container = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay)
      .setVisible(false)
      .setName('shop-overlay')
      .setScrollFactor(0, 0, true);

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.96)
      .setInteractive();
    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 524, 944, 0x0b1120, 1)
      .setStrokeStyle(1.5, 0x1e293b, 1);

    this.titleText = uiText(scene, 20, 24, '', {
      fontSize: '18px', color: '#f8fafc', fontStyle: 'bold',
    }).setOrigin(0, 0.5);
    this.orbsText = uiText(scene, 520, 24, '', {
      fontSize: '18px', color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(1, 0.5);

    const codexBg = scene.add
      .rectangle(360, 24, 68, 26, 0x1e3a8a, 1)
      .setStrokeStyle(1.5, 0x60a5fa, 1)
      .setInteractive({ useHandCursor: true });
    const codexLabel = uiText(scene, 360, 24, '图鉴', {
      fontSize: '12px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5);
    codexBg.on('pointerdown', () => this.cb.onOpenCodex?.('gongfa'));

    this.toastText = uiText(scene, GAME_WIDTH / 2, 50, '', {
      fontSize: '12.5px', color: '#fde68a', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5);

    this.container.add([backdrop, panel, this.titleText, this.orbsText, codexBg, codexLabel, this.toastText]);

    this.pentagon = new ShopPentagonView(scene, this.container, {
      onInteractSlots: (from, to) => this.cb.onInteractSlots(from, to),
      onSetSlotElement: (slotIdx, el) => this.cb.onSetSlotElement(slotIdx, el),
      onSellSlot: (slotIdx) => this.cb.onSellSlot(slotIdx),
      onDragGhost: (visible, label, x, y) => this.updateDragGhost(visible, label, x, y),
    });

    const midSep = scene.add.rectangle(GAME_WIDTH / 2, 340, 512, 1.5, 0x1e293b, 1);
    this.shelfHeaderText = uiText(scene, 20, 355, '', {
      fontSize: '12.5px', color: '#94a3b8', fontStyle: 'bold',
    }).setOrigin(0, 0.5);
    this.container.add([midSep, this.shelfHeaderText]);

    this.buildOffers(scene);

    const botSep = scene.add.rectangle(GAME_WIDTH / 2, 766, 512, 1.5, 0x1e293b, 1);
    this.compactStatsText = uiText(scene, GAME_WIDTH / 2, 790, '', {
      fontSize: '12px', color: '#7dd3fc', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5);

    this.refreshBg = scene.add
      .rectangle(SHOP_REFRESH_POS.x, SHOP_REFRESH_POS.y, 164, 54, 0x1e3a5f, 1)
      .setStrokeStyle(2, 0x3b82f6, 1)
      .setInteractive({ useHandCursor: true });
    this.refreshText = uiText(scene, SHOP_REFRESH_POS.x, SHOP_REFRESH_POS.y, '', {
      fontSize: '14px', color: '#f8fafc', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.refreshBg.on('pointerdown', () => this.cb.onRefresh());

    this.quenchBg = scene.add
      .rectangle(SHOP_QUENCH_BTN_POS.x, SHOP_QUENCH_BTN_POS.y, 164, 54, 0x4c1d95, 1)
      .setStrokeStyle(2, 0xa78bfa, 1)
      .setInteractive({ useHandCursor: true });
    this.quenchText = uiText(scene, SHOP_QUENCH_BTN_POS.x, SHOP_QUENCH_BTN_POS.y, '', {
      fontSize: '14px', color: '#f5f3ff', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.quenchBg.on('pointerdown', () => this.cb.onBuyQuench());

    const statsBg = scene.add
      .rectangle(SHOP_STATS_BTN_POS.x, SHOP_STATS_BTN_POS.y, 164, 54, 0x1e293b, 1)
      .setStrokeStyle(2, 0x475569, 1)
      .setInteractive({ useHandCursor: true });
    const statsLabel = uiText(scene, SHOP_STATS_BTN_POS.x, SHOP_STATS_BTN_POS.y, '8 维属性 ▲', {
      fontSize: '14px', color: '#e2e8f0', fontStyle: 'bold',
    }).setOrigin(0.5);
    statsBg.on('pointerdown', () => {
      if (this.latestCtx && this.latestStats) {
        this.statsDrawer.show(this.latestStats, this.latestCtx.hp, this.latestCtx.ownedXinfa, this.latestCtx.breakthroughs ?? []);
      }
    });

    const nextBg = scene.add
      .rectangle(SHOP_NEXT_BTN_POS.x, SHOP_NEXT_BTN_POS.y, 512, 56, 0x059669, 1)
      .setStrokeStyle(2, 0x10b981, 1)
      .setInteractive({ useHandCursor: true });
    this.nextBtnText = uiText(scene, SHOP_NEXT_BTN_POS.x, SHOP_NEXT_BTN_POS.y, '', {
      fontSize: '20px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5);
    nextBg.on('pointerdown', () => this.cb.onNextWave());

    this.container.add([
      botSep, this.compactStatsText, this.refreshBg, this.refreshText,
      this.quenchBg, this.quenchText, statsBg, statsLabel, nextBg, this.nextBtnText,
    ]);

    this.dragGhost = uiText(scene, 0, 0, '', {
      fontSize: '14px', color: '#fef08a', backgroundColor: '#1e293b', padding: { x: 8, y: 4 },
    }).setOrigin(0.5).setVisible(false);
    this.container.add(this.dragGhost);

    this.statsDrawer = new ShopStatsDrawer(scene);
  }

  show(ctx: RunShopContext, completedWave: number, stats: PlayerStats, toast = ''): void {
    this.pentagon.clearSelection();
    this.statsDrawer.hide();
    this.toastText.setText(toast);
    this.container.setVisible(true);
    this.refresh(ctx, completedWave, stats);
  }

  hide(): void {
    this.pentagon.clearSelection();
    this.statsDrawer.hide();
    this.dragGhost.setVisible(false);
    this.container.setVisible(false);
  }

  refresh(
    ctx: RunShopContext,
    completedWave: number,
    stats: PlayerStats,
    toast?: string,
    pulseSlotIdx?: number,
  ): void {
    this.latestCtx = ctx;
    this.latestStats = stats;
    if (toast !== undefined) this.toastText.setText(toast);

    this.titleText.setText(`坊市整备 · 第 ${completedWave} 波后`);
    this.orbsText.setText(`灵珠 ${ctx.orbs}`);

    this.pentagon.render(ctx);
    if (pulseSlotIdx !== undefined && pulseSlotIdx >= 0 && pulseSlotIdx < 5) {
      this.pentagon.pulseSlot(pulseSlotIdx);
    }

    const guarantee = completedWave <= 2
      ? '固定 2 招式 + 2 道具'
      : completedWave <= 5 ? '保底至少 1 招式' : '自由混搭';
    const bonusHint = ctx.shop.clearBonusUsedThisWave ? '扫空免刷已领' : '扫空4格送免刷(每波1次)';
    this.shelfHeaderText.setText(`坊市货架（${guarantee} · ${bonusHint}）`);

    for (let i = 0; i < 4; i++) {
      const view = this.offerCards[i];
      const offer = ctx.shop.offers[i];
      if (!offer || offer.sold) {
        view.bg.setFillStyle(0x0f172a, 0.7).setStrokeStyle(1.5, 0x1e293b, 1);
        view.badge.setText('');
        view.title.setText('已购入').setColor('#475569');
        view.pros.setText('');
        view.cons.setText('');
        view.tag.setText('');
        view.price.setText('');
        view.lockBg.setVisible(false);
        view.lockText.setVisible(false);
        continue;
      }
      const fmt = formatOfferCard(offer, ctx.slots, ctx.orbs);
      view.bg.setFillStyle(fmt.fillHex, 1).setStrokeStyle(fmt.strokeWidth, fmt.strokeHex, 1);
      view.badge.setText(fmt.badgeText).setColor(fmt.badgeColor);
      view.title.setText(fmt.titleText).setColor(fmt.titleColor);
      view.pros.setText(fmt.prosText).setColor(fmt.prosColor);
      view.cons.setText(fmt.consText).setColor(fmt.consColor);
      view.tag.setText(fmt.tagText).setColor(fmt.tagColor);
      view.price.setText(fmt.priceText).setColor(fmt.priceColor);
      view.lockBg.setVisible(true).setFillStyle(offer.locked ? 0xb45309 : 0x334155, 1);
      view.lockText.setVisible(true).setText(offer.locked ? '已锁' : '锁定');
    }

    this.compactStatsText.setText(formatCompactStatsBar(stats, ctx.hp));
    const rCost = refreshCost(ctx.shop.refreshCount, completedWave, ctx.shop.freeRefreshLeft);
    const affordable = ctx.orbs >= rCost;
    this.refreshBg
      .setFillStyle(rCost === 0 ? 0x065f46 : affordable ? 0x1e3a5f : 0x1e293b, 1)
      .setStrokeStyle(2, rCost === 0 ? 0x10b981 : affordable ? 0x3b82f6 : 0x475569, 1);
    this.refreshText
      .setText(rCost === 0 ? `免费刷新 (${ctx.shop.freeRefreshLeft})` : `刷新 (${rCost}珠)`)
      .setColor(affordable ? '#f8fafc' : '#f87171');

    const qCost = shopQuenchCost(ctx.quenchCount ?? 0);
    const qAffordable = ctx.orbs >= qCost;
    this.quenchBg
      .setFillStyle(qAffordable ? 0x4c1d95 : 0x1e293b, 1)
      .setStrokeStyle(2, qAffordable ? 0xa78bfa : 0x475569, 1);
    this.quenchText
      .setText(`灵珠淬脉 (${qCost}珠)`)
      .setColor(qAffordable ? '#f5f3ff' : '#f87171');
    this.nextBtnText.setText(`进入第 ${completedWave + 1} 波 ▶`);
  }

  private buildOffers(scene: Phaser.Scene): void {
    for (let i = 0; i < 4; i++) {
      const { x, y } = SHOP_OFFER_POS[i];
      let armed = false;
      let dragged = false;
      const bg = scene.add
        .rectangle(x, y, 248, 186, 0x162033, 1)
        .setStrokeStyle(1.8, 0x475569, 1)
        .setInteractive({ useHandCursor: true });
      scene.input.setDraggable(bg);

      bg.on('pointerdown', () => { armed = true; dragged = false; });
      bg.on('pointerup', () => { if (armed && !dragged) { armed = false; this.cb.onBuyOffer(i); } });
      bg.on('dragstart', () => {
        const off = this.latestCtx?.shop.offers[i];
        if (!off || off.sold || off.kind !== 'gongfa') return;
        armed = false;
        dragged = true;
        this.updateDragGhost(true, SKILL_BY_ID[off.defId]?.name ?? off.defId, x, y);
      });
      bg.on('drag', (p: Phaser.Input.Pointer) => {
        if (!dragged) return;
        this.updateDragGhost(true, undefined, p.x, p.y);
        const hoverSlot = this.pentagon.findDropSlot(p.x, p.y);
        this.pentagon.setDropHighlight(hoverSlot >= 0 ? hoverSlot : null);
      });
      bg.on('dragend', (p: Phaser.Input.Pointer) => {
        this.updateDragGhost(false);
        this.pentagon.setDropHighlight(null);
        if (!dragged) return;
        const target = this.pentagon.findDropSlot(p.x, p.y);
        if (target >= 0) this.cb.onBuyOfferToSlot(i, target);
      });

      const badge = uiText(scene, x - 110, y - 72, '', { fontSize: '11.5px', fontStyle: 'bold' }).setOrigin(0, 0.5);
      const lockBg = scene.add
        .rectangle(x + 84, y - 72, 54, 24, 0x334155, 1)
        .setStrokeStyle(1.2, 0x64748b, 1)
        .setInteractive({ useHandCursor: true });
      const lockText = uiText(scene, x + 84, y - 72, '锁定', { fontSize: '11.5px', color: '#f8fafc', fontStyle: 'bold' }).setOrigin(0.5);
      lockBg.on('pointerdown', () => this.cb.onToggleLock(i));

      const title = uiText(scene, x - 110, y - 44, '', { fontSize: '16.5px', fontStyle: 'bold' }).setOrigin(0, 0.5);
      const pros = uiText(scene, x - 110, y - 4, '', { fontSize: '12px', lineSpacing: 3, wordWrap: { width: 220 } }).setOrigin(0, 0.5);
      const cons = uiText(scene, x - 110, y + 38, '', { fontSize: '11.5px', lineSpacing: 2, wordWrap: { width: 220 } }).setOrigin(0, 0.5);
      const tag = uiText(scene, x - 110, y + 73, '', { fontSize: '11px', fontStyle: 'bold' }).setOrigin(0, 0.5);
      const price = uiText(scene, x + 110, y + 73, '', { fontSize: '15px', fontStyle: 'bold' }).setOrigin(1, 0.5);

      this.container.add([bg, badge, lockBg, lockText, title, pros, cons, tag, price]);
      this.offerCards.push({ bg, badge, title, pros, cons, tag, price, lockBg, lockText });
    }
  }

  private updateDragGhost(visible: boolean, label?: string, x?: number, y?: number): void {
    if (!visible) {
      this.dragGhost.setVisible(false);
      return;
    }
    if (label !== undefined) this.dragGhost.setText(label);
    if (x !== undefined && y !== undefined) this.dragGhost.setPosition(x, y);
    this.dragGhost.setVisible(true);
  }
}
