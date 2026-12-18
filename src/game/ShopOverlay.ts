// 横屏波间坊市界面（1280×720）：5 槽调序/重铸/拖拽覆盖、购买去向提示、3功法+1心法商店与属性丹

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { ELEMENT_META } from '../data/elements';
import { PILL_DEFS } from '../data/shop';
import type { ElementRelation, PillKind } from '../data/types';
import { getSlotLinkRelations, isGrandCycle } from '../systems/cycle';
import { artifactSellValue, pillPrice, refreshCost, rerollElementCost, type RunShopContext } from '../systems/shop';
import { formatOfferCard, formatOwnedXinfaSummary, formatSlotSubtitle } from './ShopCardFormatter';

export interface ShopCallbacks {
  readonly onBuyOffer: (index: number) => void;
  readonly onReplaceSlot: (offerIndex: number, slotIndex: number) => void;
  readonly onToggleLock: (index: number) => void;
  readonly onRefresh: () => void;
  readonly onSwapSlots: (from: number, to: number) => void;
  readonly onRerollElement: (index: number) => void;
  readonly onSellSlot: (index: number) => void;
  readonly onBuyPill: (kind: PillKind) => void;
  readonly onNextWave: () => void;
}

interface SlotCardView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly title: Phaser.GameObjects.Text;
  readonly sub: Phaser.GameObjects.Text;
}

interface OfferCardView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly title: Phaser.GameObjects.Text;
  readonly desc: Phaser.GameObjects.Text;
  readonly tag: Phaser.GameObjects.Text;
  readonly price: Phaser.GameObjects.Text;
  readonly lockBg: Phaser.GameObjects.Rectangle;
  readonly lockText: Phaser.GameObjects.Text;
}

interface PillCardView {
  readonly kind: PillKind;
  readonly title: Phaser.GameObjects.Text;
  readonly desc: Phaser.GameObjects.Text;
}

const SLOT_X = [210, 425, 640, 855, 1070] as const;
const SLOT_Y = 162;
const OFFER_X = [215, 498, 781, 1064] as const;
const OFFER_Y = 350;
const REL_TEXT: Record<ElementRelation, { label: string; color: string }> = {
  generate: { label: '生', color: '#34d399' },
  counter: { label: '克', color: '#f87171' },
  neutral: { label: '平', color: '#94a3b8' },
};

export class ShopOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly orbsText: Phaser.GameObjects.Text;
  private readonly statusText: Phaser.GameObjects.Text;
  private readonly toastText: Phaser.GameObjects.Text;
  private readonly slotCards: SlotCardView[] = [];
  private readonly linkTexts: Phaser.GameObjects.Text[] = [];
  private readonly rerollBg: Phaser.GameObjects.Rectangle;
  private readonly rerollText: Phaser.GameObjects.Text;
  private readonly sellBg: Phaser.GameObjects.Rectangle;
  private readonly sellText: Phaser.GameObjects.Text;
  private readonly offerCards: OfferCardView[] = [];
  private readonly xinfaSummaryText: Phaser.GameObjects.Text;
  private readonly refreshText: Phaser.GameObjects.Text;
  private readonly pillCards: PillCardView[] = [];
  private readonly nextBtnText: Phaser.GameObjects.Text;
  private readonly dragGhost: Phaser.GameObjects.Text;
  private selectedSlot: number | null = null;
  private completedWave = 1;
  private rerollDiscount = 0;
  private latestCtx: RunShopContext | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly cb: ShopCallbacks) {
    this.container = scene.add.container(0, 0).setDepth(DEPTH.overlay).setVisible(false).setName('shop-overlay');

    const backdrop = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.88).setInteractive();
    const panel = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 1180, 650, 0x111827, 1).setStrokeStyle(2, 0x334155, 1);
    this.titleText = scene.add.text(78, 48, '', { fontSize: '23px', color: '#f8fafc', fontStyle: 'bold' });
    this.statusText = scene.add.text(GAME_WIDTH / 2, 56, '', { fontSize: '15px', color: '#94a3b8' }).setOrigin(0.5);
    this.toastText = scene.add.text(GAME_WIDTH / 2, 86, '', { fontSize: '15px', color: '#fde68a', fontStyle: 'bold' }).setOrigin(0.5);
    this.orbsText = scene.add.text(1202, 48, '', { fontSize: '23px', color: '#fbbf24', fontStyle: 'bold' }).setOrigin(1, 0);

    this.container.add([backdrop, panel, this.titleText, this.statusText, this.toastText, this.orbsText]);
    this.buildSlots(scene);

    this.rerollBg = this.makeBtn(scene, 610, 228, 290, 36, 0x1e293b, 0x4338ca, () => {
      if (this.selectedSlot !== null) this.cb.onRerollElement(this.selectedSlot);
    });
    this.rerollText = scene.add.text(610, 228, '', { fontSize: '14px', color: '#94a3b8' }).setOrigin(0.5);
    this.container.add([this.rerollBg, this.rerollText]);

    this.sellBg = this.makeBtn(scene, 965, 228, 310, 36, 0x334155, 0x991b1b, () => {
      if (this.selectedSlot !== null) {
        const slot = this.selectedSlot;
        this.selectedSlot = null;
        this.cb.onSellSlot(slot);
      }
    });
    this.sellText = scene.add.text(965, 228, '', { fontSize: '14px', color: '#cbd5e1' }).setOrigin(0.5);
    this.container.add([this.sellBg, this.sellText]);

    this.buildOffers(scene);
    this.xinfaSummaryText = scene.add.text(GAME_WIDTH / 2, 446, '', { fontSize: '13px', color: '#c4b5fd', align: 'center' }).setOrigin(0.5);
    this.container.add(this.xinfaSummaryText);

    this.buildPills(scene);

    const refreshBg = this.makeBtn(scene, 1025, 526, 270, 84, 0x1e3a5f, 0x2563eb, () => this.cb.onRefresh());
    this.refreshText = scene.add.text(1025, 526, '', { fontSize: '18px', color: '#e2e8f0', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
    this.container.add([refreshBg, this.refreshText]);

    const nextBtnBg = this.makeBtn(scene, GAME_WIDTH / 2, 632, 340, 54, 0x059669, 0x10b981, () => this.cb.onNextWave());
    this.nextBtnText = scene.add.text(GAME_WIDTH / 2, 632, '', { fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add([nextBtnBg, this.nextBtnText]);

    this.dragGhost = scene.add.text(0, 0, '', { fontSize: '16px', color: '#fef08a', backgroundColor: '#1e293b', padding: { x: 8, y: 4 } }).setOrigin(0.5).setVisible(false);
    this.container.add(this.dragGhost);
    this.container.setScrollFactor(0, 0, true);
  }

  show(ctx: RunShopContext, completedWave: number, rerollDiscount = 0): void {
    this.selectedSlot = null;
    this.toastText.setText('');
    this.container.setVisible(true);
    this.refresh(ctx, completedWave, undefined, undefined, rerollDiscount);
  }

  hide(): void {
    this.selectedSlot = null;
    this.dragGhost.setVisible(false);
    this.container.setVisible(false);
  }

  refresh(ctx: RunShopContext, completedWave: number, toast?: string, pulseSlotIdx?: number, rerollDiscount?: number): void {
    this.latestCtx = ctx;
    this.completedWave = completedWave;
    if (rerollDiscount !== undefined) this.rerollDiscount = rerollDiscount;
    if (toast !== undefined) this.toastText.setText(toast);

    this.titleText.setText(`坊市整备 · 第 ${completedWave} 波结束`);
    this.orbsText.setText(`灵珠 ${ctx.orbs}`);
    const grand = isGrandCycle(ctx.slots);
    this.statusText
      .setText(grand ? '★ 大周天闭环已成：满 5 层灵压常驻且每圈加速！' : '点按购买/升阶，或将商店功法拖到槽位覆盖 · 第4格心法永久生效不占槽')
      .setColor(grand ? '#f5d061' : '#94a3b8');

    const links = getSlotLinkRelations(ctx.slots);
    for (let i = 0; i < 5; i++) {
      const card = this.slotCards[i];
      const item = ctx.slots[i];
      const selected = this.selectedSlot === i;
      if (!item) {
        card.bg.setFillStyle(0x161e2e, 1).setStrokeStyle(selected ? 3 : 1.5, selected ? 0xfef08a : 0x334155, 1);
        card.title.setText(`${i + 1}. 空槽`).setColor('#64748b');
        card.sub.setText('等待修习').setColor('#475569');
      } else {
        const def = ARTIFACT_BY_ID[item.defId];
        const meta = ELEMENT_META[item.element];
        card.bg.setFillStyle(0x1e293b, 1).setStrokeStyle(selected ? 3.5 : 2, selected ? 0xfef08a : meta.hex, 1);
        card.title.setText(`${meta.label}·${def.name}`).setColor(meta.css);
        card.sub.setText(formatSlotSubtitle(item)).setColor('#e2e8f0');
      }
      const rel = links[i];
      const prefix = i === 4 ? '5→1 ' : '';
      this.linkTexts[i].setText(rel ? `${prefix}${REL_TEXT[rel].label}` : prefix ? '5→1 —' : '—').setColor(rel ? REL_TEXT[rel].color : '#475569');
    }

    if (pulseSlotIdx !== undefined && pulseSlotIdx >= 0 && pulseSlotIdx < 5) {
      const target = this.slotCards[pulseSlotIdx].bg;
      target.setStrokeStyle(4, 0xfbbf24, 1);
      this.scene.tweens?.add({ targets: target, scaleX: 1.09, scaleY: 1.09, yoyo: true, duration: 150 });
    }

    const rElCost = rerollElementCost(this.rerollDiscount);
    const selItem = this.selectedSlot !== null ? ctx.slots[this.selectedSlot] : null;
    if (selItem && this.selectedSlot !== null) {
      this.rerollBg.setData('baseFill', 0x312e81).setFillStyle(0x312e81, 1);
      this.rerollText.setText(`重洗${this.selectedSlot + 1}号五行 (${rElCost} 灵珠)`).setColor(ctx.orbs >= rElCost ? '#fde68a' : '#f87171');
      this.sellBg.setData('baseFill', 0x7f1d1d).setFillStyle(0x7f1d1d, 1);
      this.sellText.setText(`散去 ${this.selectedSlot + 1} 号槽 (+${artifactSellValue(selItem.defId, selItem.tier)} 灵珠)`).setColor('#fecaca');
    } else {
      this.rerollBg.setData('baseFill', 0x1e293b).setFillStyle(0x1e293b, 1);
      this.rerollText.setText(`点选功法可重洗五行 (${rElCost}珠)`).setColor('#94a3b8');
      this.sellBg.setData('baseFill', 0x1e293b).setFillStyle(0x1e293b, 1);
      this.sellText.setText('拖拽或点选两槽调序，点选功法可散功').setColor('#94a3b8');
    }

    for (let i = 0; i < 4; i++) {
      const view = this.offerCards[i];
      const offer = ctx.shop.offers[i];
      if (!offer || offer.sold) {
        view.bg.setData('baseFill', 0x0f172a).setFillStyle(0x0f172a, 0.7).setStrokeStyle(1.5, 0x1e293b, 1);
        view.title.setText('已修习').setColor('#475569');
        view.desc.setText(''); view.tag.setText(''); view.price.setText('');
        view.lockBg.setVisible(false); view.lockText.setVisible(false);
        continue;
      }
      const fmt = formatOfferCard(offer, ctx.slots, ctx.orbs);
      view.bg.setData('baseFill', fmt.fillHex).setFillStyle(fmt.fillHex, 1).setStrokeStyle(fmt.strokeWidth, fmt.strokeHex, 1);
      view.title.setText(fmt.titleText).setColor(fmt.titleColor);
      view.desc.setText(fmt.descText).setColor(fmt.descColor);
      view.tag.setText(fmt.tagText).setColor(fmt.tagColor);
      view.price.setText(fmt.priceText).setColor(fmt.priceColor);
      const lockBase = offer.locked ? 0xb45309 : 0x334155;
      view.lockBg.setVisible(true).setData('baseFill', lockBase).setFillStyle(lockBase, 1);
      view.lockText.setVisible(true).setText(offer.locked ? '已锁' : '锁定');
    }

    this.xinfaSummaryText.setText(formatOwnedXinfaSummary(ctx.ownedXinfa));
    const rCost = refreshCost(ctx.shop.refreshCount, ctx.shop.freeRefreshLeft);
    this.refreshText.setText(rCost === 0 ? '免费刷新\n(0 灵珠)' : `刷新商店\n(${rCost} 灵珠)`).setColor(ctx.orbs >= rCost ? '#e2e8f0' : '#f87171');

    for (const pill of this.pillCards) {
      const def = PILL_DEFS[pill.kind];
      const price = pillPrice(pill.kind, ctx.pills[pill.kind]);
      pill.title.setText(`${def.name} (${price}珠)`);
      pill.desc.setText(`${def.desc}\n已服 ${ctx.pills[pill.kind]} 颗`).setColor(ctx.orbs >= price ? '#cbd5e1' : '#f87171');
    }
    this.nextBtnText.setText(`开始第 ${completedWave + 1} 波`);
  }

  private buildSlots(scene: Phaser.Scene): void {
    for (let i = 0; i < 5; i++) {
      const x = SLOT_X[i];
      const bg = scene.add.rectangle(x, SLOT_Y, 164, 94, 0x1e293b, 1).setStrokeStyle(2, 0x475569, 1).setInteractive({ useHandCursor: true });
      scene.input.setDraggable(bg);
      const title = scene.add.text(x, SLOT_Y - 16, '', { fontSize: '16px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const sub = scene.add.text(x, SLOT_Y + 18, '', { fontSize: '14px', align: 'center' }).setOrigin(0.5);
      this.container.add([bg, title, sub]);
      this.slotCards.push({ bg, title, sub });

      bg.on('pointerdown', () => this.onSlotClick(i));
      bg.on('dragstart', () => {
        const item = this.latestCtx?.slots[i];
        if (item) this.dragGhost.setText(ARTIFACT_BY_ID[item.defId].name).setPosition(x, SLOT_Y).setVisible(true);
      });
      bg.on('drag', (_p: Phaser.Input.Pointer, dragX: number, dragY: number) => {
        if (this.dragGhost.visible) this.dragGhost.setPosition(dragX, dragY);
      });
      bg.on('dragend', (pointer: Phaser.Input.Pointer) => {
        this.dragGhost.setVisible(false);
        const target = this.findDropSlot(pointer.x, pointer.y);
        if (target >= 0 && target !== i) { this.selectedSlot = null; this.cb.onSwapSlots(i, target); }
      });

      const linkX = i < 4 ? (SLOT_X[i] + SLOT_X[i + 1]) / 2 : 240;
      const linkY = i < 4 ? SLOT_Y : 228;
      const linkText = scene.add.text(linkX, linkY, '', { fontSize: '17px', fontStyle: 'bold' }).setOrigin(0.5);
      this.container.add(linkText);
      this.linkTexts.push(linkText);
    }
  }

  private buildOffers(scene: Phaser.Scene): void {
    for (let i = 0; i < 4; i++) {
      const x = OFFER_X[i]; const y = OFFER_Y;
      let dragged = false;
      const bg = scene.add.rectangle(x, y, 262, 150, 0x1e293b, 1).setStrokeStyle(1.8, 0x475569, 1).setInteractive({ useHandCursor: true }).setData('baseFill', 0x1e293b);
      bg.on('pointerover', () => bg.setFillStyle(0x283548, 1).setScale(1.03));
      bg.on('pointerout', () => bg.setFillStyle((bg.getData('baseFill') as number) ?? 0x1e293b, 1).setScale(1));
      bg.on('pointerdown', () => { dragged = false; });
      bg.on('pointerup', () => { if (!dragged) this.cb.onBuyOffer(i); });

      if (i < 3) {
        scene.input.setDraggable(bg);
        bg.on('dragstart', () => {
          const off = this.latestCtx?.shop.offers[i];
          if (!off || off.sold || off.kind !== 'gongfa') return;
          dragged = true;
          this.dragGhost.setText(ARTIFACT_BY_ID[off.defId]?.name ?? '').setPosition(x, y).setVisible(true);
        });
        bg.on('drag', (_p: Phaser.Input.Pointer, dragX: number, dragY: number) => {
          if (this.dragGhost.visible) this.dragGhost.setPosition(dragX, dragY);
        });
        bg.on('dragend', (pointer: Phaser.Input.Pointer) => {
          this.dragGhost.setVisible(false);
          if (!dragged) return;
          const target = this.findDropSlot(pointer.x, pointer.y);
          if (target >= 0) this.cb.onReplaceSlot(i, target);
        });
      }

      const title = scene.add.text(x - 118, y - 58, '', { fontSize: '15px', fontStyle: 'bold' });
      const desc = scene.add.text(x - 118, y - 24, '', { fontSize: '13px', lineSpacing: 4, wordWrap: { width: 236 } });
      const tag = scene.add.text(x - 118, y + 50, '', { fontSize: '12px', fontStyle: 'bold' }).setOrigin(0, 0.5);
      const price = scene.add.text(x + 118, y + 50, '', { fontSize: '14px', fontStyle: 'bold' }).setOrigin(1, 0.5);
      const lockBg = this.makeBtn(scene, x + 92, y - 54, 56, 24, 0x334155, 0x475569, () => this.cb.onToggleLock(i));
      const lockText = scene.add.text(x + 92, y - 54, '锁定', { fontSize: '12px', color: '#f8fafc' }).setOrigin(0.5);
      this.container.add([bg, title, desc, tag, price, lockBg, lockText]);
      this.offerCards.push({ bg, title, desc, tag, price, lockBg, lockText });
    }
  }

  private buildPills(scene: Phaser.Scene): void {
    const kinds: PillKind[] = ['physique', 'agility', 'spirit'];
    const xs = [215, 465, 715];
    for (let i = 0; i < 3; i++) {
      const kind = kinds[i]; const x = xs[i]; const y = 526;
      const bg = this.makeBtn(scene, x, y, 228, 84, 0x1a2639, 0x263854, () => this.cb.onBuyPill(kind));
      const title = scene.add.text(x, y - 21, '', { fontSize: '17px', color: '#f5d061', fontStyle: 'bold' }).setOrigin(0.5);
      const desc = scene.add.text(x, y + 14, '', { fontSize: '13px', align: 'center', lineSpacing: 4 }).setOrigin(0.5);
      this.container.add([bg, title, desc]);
      this.pillCards.push({ kind, title, desc });
    }
  }

  private makeBtn(scene: Phaser.Scene, x: number, y: number, w: number, h: number, baseColor: number, hoverColor: number, onClick: () => void): Phaser.GameObjects.Rectangle {
    const rect = scene.add.rectangle(x, y, w, h, baseColor, 1).setStrokeStyle(1.8, 0x475569, 1).setInteractive({ useHandCursor: true }).setData('baseFill', baseColor);
    rect.on('pointerover', () => rect.setFillStyle(hoverColor, 1).setScale(1.03));
    rect.on('pointerout', () => rect.setFillStyle((rect.getData('baseFill') as number) ?? baseColor, 1).setScale(1));
    rect.on('pointerdown', onClick);
    return rect;
  }

  private onSlotClick(index: number): void {
    if (this.selectedSlot === null) {
      this.selectedSlot = index;
      if (this.latestCtx) this.refresh(this.latestCtx, this.completedWave);
      return;
    }
    if (this.selectedSlot === index) {
      this.selectedSlot = null;
      if (this.latestCtx) this.refresh(this.latestCtx, this.completedWave);
      return;
    }
    const from = this.selectedSlot;
    this.selectedSlot = null;
    this.cb.onSwapSlots(from, index);
  }

  private findDropSlot(px: number, py: number): number {
    if (Math.abs(py - SLOT_Y) > 64) return -1;
    for (let i = 0; i < SLOT_X.length; i++) if (Math.abs(px - SLOT_X[i]) <= 86) return i;
    return -1;
  }
}
