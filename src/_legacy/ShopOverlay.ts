// 波间坊市界面（Step 2 接入 v3.0 招式与 5 槽并发边提示，保留点击坐标兼容 E2E）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { ELEMENT_META } from '../data/elements';
import { PILL_DEFS } from '../data/shop';
import { SKILL_BY_ID } from '../data/skillsData';
import type { Element, PentagonEdgeKind, PillKind } from '../data/types';
import { analyzePentagonEdges, toFormationConfigs } from '../systems/fiveElementEngine';
import { artifactSellValue, pillPrice, refreshCost, rerollElementCost, type RunShopContext } from '../systems/shop';
import { formatOfferCard, formatOfferHoverDetail, formatOwnedXinfaSummary, formatSlotHoverDetail, formatSlotSubtitle } from './ShopCardFormatter';
import { createLegacyScaledOverlay, LEGACY_HEIGHT, LEGACY_OFFSET_Y, LEGACY_SCALE, LEGACY_WIDTH, uiText } from './UiTheme';
import { WuXingDiagram } from './WuXingDiagram';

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
  readonly onOpenCodex?: (tab: 'gongfa' | 'xinfa' | 'wuxing') => void;
}

interface SlotCardView { readonly bg: Phaser.GameObjects.Rectangle; readonly title: Phaser.GameObjects.Text; readonly sub: Phaser.GameObjects.Text; }
interface OfferCardView {
  readonly bg: Phaser.GameObjects.Rectangle; readonly title: Phaser.GameObjects.Text; readonly desc: Phaser.GameObjects.Text;
  readonly tag: Phaser.GameObjects.Text; readonly price: Phaser.GameObjects.Text;
  readonly lockBg: Phaser.GameObjects.Rectangle; readonly lockText: Phaser.GameObjects.Text;
}
interface PillCardView { readonly kind: PillKind; readonly title: Phaser.GameObjects.Text; readonly desc: Phaser.GameObjects.Text; }

const SLOT_X = [210, 425, 640, 855, 1070] as const;
const SLOT_Y = 162;
const OFFER_X = [215, 498, 781, 1064] as const;
const OFFER_Y = 350;
const EDGE_TEXT: Record<PentagonEdgeKind, { label: string; color: string }> = {
  generate: { label: '生+', color: '#34d399' },
  counter: { label: '克!', color: '#fb923c' },
  same: { label: '同+12%', color: '#38bdf8' },
  none: { label: '—', color: '#475569' },
};

export class ShopOverlay {
  private readonly root: Phaser.GameObjects.Container;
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
  private readonly inspectorText: Phaser.GameObjects.Text;
  private readonly refreshText: Phaser.GameObjects.Text;
  private readonly pillCards: PillCardView[] = [];
  private readonly nextBtnText: Phaser.GameObjects.Text;
  private readonly dragGhost: Phaser.GameObjects.Text;
  private readonly miniWuXing: WuXingDiagram;
  private selectedSlot: number | null = null;
  private completedWave = 1;
  private rerollDiscount = 0;
  private reverseGen = false;
  private latestCtx: RunShopContext | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly cb: ShopCallbacks) {
    const scaled = createLegacyScaledOverlay(scene, DEPTH.overlay, 'shop-overlay', 0.90);
    this.root = scaled.root;
    this.container = scaled.content;

    const panel = scene.add.rectangle(LEGACY_WIDTH / 2, LEGACY_HEIGHT / 2, 1188, 662, 0x0f172a, 1).setStrokeStyle(2, 0x334155, 1);
    this.titleText = uiText(scene, 74, 44, '', { fontSize: '23px', color: '#f8fafc', fontStyle: 'bold' });
    this.statusText = uiText(scene, LEGACY_WIDTH / 2, 54, '', { fontSize: '15px', color: '#94a3b8' }).setOrigin(0.5);
    this.toastText = uiText(scene, LEGACY_WIDTH / 2, 84, '', { fontSize: '15px', color: '#fde68a', fontStyle: 'bold' }).setOrigin(0.5);
    this.orbsText = uiText(scene, 1206, 44, '', { fontSize: '24px', color: '#fbbf24', fontStyle: 'bold' }).setOrigin(1, 0);

    this.container.add([panel, this.titleText, this.statusText, this.toastText, this.orbsText]);
    this.buildSlots(scene);

    this.rerollBg = this.makeBtn(scene, 610, 228, 290, 36, 0x1e293b, 0x4338ca, () => {
      if (this.selectedSlot !== null) this.cb.onRerollElement(this.selectedSlot);
    });
    this.rerollText = uiText(scene, 610, 228, '', { fontSize: '14px', color: '#cbd5e1', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add([this.rerollBg, this.rerollText]);

    this.sellBg = this.makeBtn(scene, 965, 228, 310, 36, 0x334155, 0x991b1b, () => {
      if (this.selectedSlot !== null) {
        const slot = this.selectedSlot; this.selectedSlot = null; this.cb.onSellSlot(slot);
      }
    });
    this.sellText = uiText(scene, 965, 228, '', { fontSize: '14px', color: '#cbd5e1', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add([this.sellBg, this.sellText]);

    this.buildOffers(scene);

    const inspBg = scene.add.rectangle(LEGACY_WIDTH / 2, 454, 1126, 44, 0x162033, 1).setStrokeStyle(1.5, 0x334155, 1);
    this.inspectorText = uiText(scene, LEGACY_WIDTH / 2, 454, '', {
      fontSize: '13.5px', color: '#e2e8f0', align: 'center', fontStyle: 'bold', wordWrap: { width: 1104 },
    }).setOrigin(0.5);
    this.container.add([inspBg, this.inspectorText]);

    this.buildPills(scene);

    const refreshBg = this.makeBtn(scene, 1025, 526, 270, 82, 0x1e3a5f, 0x2563eb, () => this.cb.onRefresh());
    this.refreshText = uiText(scene, 1025, 526, '', { fontSize: '18px', color: '#e2e8f0', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
    this.container.add([refreshBg, this.refreshText]);

    const codexBg = this.makeBtn(scene, 200, 632, 238, 48, 0x1e3a8a, 0x2563eb, () => this.cb.onOpenCodex?.('gongfa'));
    const codexText = uiText(scene, 200, 632, '📖 招式/心法/五行图鉴', { fontSize: '15px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add([codexBg, codexText]);

    const nextBtnBg = this.makeBtn(scene, LEGACY_WIDTH / 2, 632, 300, 52, 0x059669, 0x10b981, () => this.cb.onNextWave());
    this.nextBtnText = uiText(scene, LEGACY_WIDTH / 2, 632, '', { fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add([nextBtnBg, this.nextBtnText]);

    this.miniWuXing = new WuXingDiagram(scene, { x: 1085, y: 622, radius: 34, showCaption: true, compact: true });
    this.container.add(this.miniWuXing.container);

    this.dragGhost = uiText(scene, 0, 0, '', { fontSize: '17px', color: '#fef08a', backgroundColor: '#1e293b', padding: { x: 8, y: 4 } }).setOrigin(0.5).setVisible(false);
    this.container.add(this.dragGhost);
  }

  show(ctx: RunShopContext, completedWave: number, rerollDiscount = 0, reverseGenerate = false): void {
    this.selectedSlot = null;
    this.toastText.setText('');
    this.root.setVisible(true);
    this.refresh(ctx, completedWave, undefined, undefined, rerollDiscount, reverseGenerate);
  }

  hide(): void {
    this.selectedSlot = null;
    this.dragGhost.setVisible(false);
    this.root.setVisible(false);
  }

  refresh(ctx: RunShopContext, completedWave: number, toast?: string, pulseSlotIdx?: number, rerollDiscount?: number, reverseGenerate?: boolean): void {
    this.latestCtx = ctx;
    this.completedWave = completedWave;
    if (rerollDiscount !== undefined) this.rerollDiscount = rerollDiscount;
    if (reverseGenerate !== undefined) this.reverseGen = reverseGenerate;
    if (toast !== undefined) this.toastText.setText(toast);

    this.titleText.setText(`坊市整备 · 第 ${completedWave} 波结束`);
    this.orbsText.setText(`灵珠 ${ctx.orbs}`);
    this.statusText
      .setText('5槽并发正五边形：相生喂招(减15%CD+灵压) ｜ 相克装填湮灭爆 ｜ 同源+12%攻速')
      .setColor('#cbd5e1');

    const formation = toFormationConfigs(ctx.slots, ['metal', 'water', 'wood', 'fire', 'earth']);
    const edges = analyzePentagonEdges(formation);
    for (let i = 0; i < 5; i++) {
      const card = this.slotCards[i]; const item = ctx.slots[i]; const selected = this.selectedSlot === i;
      if (!item || !SKILL_BY_ID[item.defId]) {
        card.bg.setFillStyle(0x161e2e, 1).setStrokeStyle(selected ? 3 : 1.5, selected ? 0xfef08a : 0x334155, 1);
        card.title.setText(`${i + 1}. 空阵眼`).setColor('#64748b');
        card.sub.setText('等待装入').setColor('#475569');
      } else {
        const def = SKILL_BY_ID[item.defId]; const meta = ELEMENT_META[item.element];
        card.bg.setFillStyle(0x1e293b, 1).setStrokeStyle(selected ? 3.5 : 2, selected ? 0xfef08a : meta.hex, 1);
        card.title.setText(`${meta.label}·${def.name}`).setColor(meta.css);
        card.sub.setText(formatSlotSubtitle(item)).setColor('#f1f5f9');
      }
      const edge = edges[i]; const prefix = i === 4 ? '5↔1 ' : '';
      const info = edge.active ? EDGE_TEXT[edge.kind] : EDGE_TEXT.none;
      this.linkTexts[i].setText(`${prefix}${info.label}`).setColor(info.color);
    }

    if (pulseSlotIdx !== undefined && pulseSlotIdx >= 0 && pulseSlotIdx < 5) {
      const target = this.slotCards[pulseSlotIdx].bg.setStrokeStyle(4, 0xfbbf24, 1);
      this.scene.tweens?.add({ targets: target, scaleX: 1.09, scaleY: 1.09, yoyo: true, duration: 150 });
    }

    const rElCost = rerollElementCost(this.rerollDiscount);
    const selItem = this.selectedSlot !== null ? ctx.slots[this.selectedSlot] : null;
    if (selItem && this.selectedSlot !== null) {
      this.rerollBg.setData('baseFill', 0x312e81).setFillStyle(0x312e81, 1);
      this.rerollText.setText(`重洗${this.selectedSlot + 1}号五行 (${rElCost} 灵珠)`).setColor(ctx.orbs >= rElCost ? '#fde68a' : '#f87171');
      this.sellBg.setData('baseFill', 0x7f1d1d).setFillStyle(0x7f1d1d, 1);
      this.sellText.setText(`散去 ${this.selectedSlot + 1} 号阵眼 (+${artifactSellValue(selItem.defId, selItem.tier)} 灵珠)`).setColor('#fecaca');
    } else {
      this.rerollBg.setData('baseFill', 0x1e293b).setFillStyle(0x1e293b, 1);
      this.rerollText.setText(`点选阵眼可重洗五行 (${rElCost}珠)`).setColor('#94a3b8');
      this.sellBg.setData('baseFill', 0x1e293b).setFillStyle(0x1e293b, 1);
      this.sellText.setText('拖拽或点选两槽调序，可拖拽招式覆盖').setColor('#94a3b8');
    }

    for (let i = 0; i < 4; i++) {
      const view = this.offerCards[i]; const offer = ctx.shop.offers[i];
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

    this.inspectorText.setText(formatOwnedXinfaSummary(ctx.ownedXinfa)).setColor('#cbd5e1');
    this.miniWuXing.update(selItem?.element ?? null, this.reverseGen);

    const rCost = refreshCost(ctx.shop.refreshCount, ctx.shop.freeRefreshLeft);
    this.refreshText.setText(rCost === 0 ? '免费刷新\n(0 灵珠)' : `刷新商店\n(${rCost} 灵珠)`).setColor(ctx.orbs >= rCost ? '#e2e8f0' : '#f87171');

    for (const pill of this.pillCards) {
      const def = PILL_DEFS[pill.kind]; const price = pillPrice(pill.kind, ctx.pills[pill.kind]);
      pill.title.setText(`${def.name} (${price}珠)`);
      pill.desc.setText(`${def.desc}\n已服 ${ctx.pills[pill.kind]} 颗`).setColor(ctx.orbs >= price ? '#e2e8f0' : '#f87171');
    }
    this.nextBtnText.setText(`开始第 ${completedWave + 1} 波`);
  }

  private setHoverHighlight(detail: string, el: Element | null): void {
    this.inspectorText.setText(detail).setColor('#fde68a');
    this.miniWuXing.update(el, this.reverseGen);
  }

  private clearHoverHighlight(): void {
    if (!this.latestCtx) return;
    this.inspectorText.setText(formatOwnedXinfaSummary(this.latestCtx.ownedXinfa)).setColor('#cbd5e1');
    const selItem = this.selectedSlot !== null ? this.latestCtx.slots[this.selectedSlot] : null;
    this.miniWuXing.update(selItem?.element ?? null, this.reverseGen);
  }

  private buildSlots(scene: Phaser.Scene): void {
    for (let i = 0; i < 5; i++) {
      const x = SLOT_X[i];
      const bg = scene.add.rectangle(x, SLOT_Y, 164, 92, 0x1e293b, 1).setStrokeStyle(2, 0x475569, 1).setInteractive({ useHandCursor: true });
      scene.input.setDraggable(bg);
      const title = uiText(scene, x, SLOT_Y - 17, '', { fontSize: '18px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const sub = uiText(scene, x, SLOT_Y + 18, '', { fontSize: '15px', align: 'center' }).setOrigin(0.5);
      this.container.add([bg, title, sub]);
      this.slotCards.push({ bg, title, sub });

      bg.on('pointerover', () => {
        const item = this.latestCtx?.slots[i];
        if (item) this.setHoverHighlight(formatSlotHoverDetail(item, this.reverseGen), item.element);
      });
      bg.on('pointerout', () => this.clearHoverHighlight());
      bg.on('pointerdown', () => this.onSlotClick(i));
      bg.on('dragstart', () => {
        const item = this.latestCtx?.slots[i];
        if (item) this.dragGhost.setText(SKILL_BY_ID[item.defId]?.name ?? '').setPosition(x, SLOT_Y).setVisible(true);
      });
      bg.on('drag', (p: Phaser.Input.Pointer) => {
        if (this.dragGhost.visible) this.dragGhost.setPosition(p.x / LEGACY_SCALE, (p.y - LEGACY_OFFSET_Y) / LEGACY_SCALE);
      });
      bg.on('dragend', (pointer: Phaser.Input.Pointer) => {
        this.dragGhost.setVisible(false);
        const target = this.findDropSlot(pointer.x, pointer.y);
        if (target >= 0 && target !== i) { this.selectedSlot = null; this.cb.onSwapSlots(i, target); }
      });

      const linkX = i < 4 ? (SLOT_X[i] + SLOT_X[i + 1]) / 2 : 240;
      const linkY = i < 4 ? SLOT_Y : 228;
      const linkText = uiText(scene, linkX, linkY, '', { fontSize: '14px', fontStyle: 'bold' }).setOrigin(0.5);
      this.container.add(linkText);
      this.linkTexts.push(linkText);
    }
  }

  private buildOffers(scene: Phaser.Scene): void {
    for (let i = 0; i < 4; i++) {
      const x = OFFER_X[i]; const y = OFFER_Y;
      let dragged = false;
      const bg = scene.add.rectangle(x, y, 266, 146, 0x1e293b, 1).setStrokeStyle(1.8, 0x475569, 1).setInteractive({ useHandCursor: true }).setData('baseFill', 0x1e293b);
      bg.on('pointerover', () => {
        bg.setFillStyle(0x283548, 1).setScale(1.03);
        const off = this.latestCtx?.shop.offers[i];
        if (off && !off.sold) this.setHoverHighlight(formatOfferHoverDetail(off, this.reverseGen), off.element ?? null);
      });
      bg.on('pointerout', () => {
        bg.setFillStyle((bg.getData('baseFill') as number) ?? 0x1e293b, 1).setScale(1);
        this.clearHoverHighlight();
      });
      bg.on('pointerdown', () => { dragged = false; });
      bg.on('pointerup', () => { if (!dragged) this.cb.onBuyOffer(i); });

      if (i < 3) {
        scene.input.setDraggable(bg);
        bg.on('dragstart', () => {
          const off = this.latestCtx?.shop.offers[i];
          if (!off || off.sold || off.kind !== 'gongfa') return;
          dragged = true;
          this.dragGhost.setText(SKILL_BY_ID[off.defId]?.name ?? '').setPosition(x, y).setVisible(true);
        });
        bg.on('drag', (p: Phaser.Input.Pointer) => {
          if (this.dragGhost.visible) this.dragGhost.setPosition(p.x / LEGACY_SCALE, (p.y - LEGACY_OFFSET_Y) / LEGACY_SCALE);
        });
        bg.on('dragend', (pointer: Phaser.Input.Pointer) => {
          this.dragGhost.setVisible(false);
          if (!dragged) return;
          const target = this.findDropSlot(pointer.x, pointer.y);
          if (target >= 0) this.cb.onReplaceSlot(i, target);
        });
      }

      const title = uiText(scene, x - 122, y - 58, '', { fontSize: '17px', fontStyle: 'bold' });
      const desc = uiText(scene, x - 122, y - 24, '', { fontSize: '14.5px', lineSpacing: 5, wordWrap: { width: 244 } });
      const tag = uiText(scene, x - 122, y + 52, '', { fontSize: '13.5px', fontStyle: 'bold' }).setOrigin(0, 0.5);
      const price = uiText(scene, x + 122, y + 52, '', { fontSize: '16px', fontStyle: 'bold' }).setOrigin(1, 0.5);
      const lockBg = this.makeBtn(scene, x + 94, y - 52, 56, 24, 0x334155, 0x475569, () => this.cb.onToggleLock(i));
      const lockText = uiText(scene, x + 94, y - 52, '锁定', { fontSize: '13px', color: '#f8fafc', fontStyle: 'bold' }).setOrigin(0.5);
      this.container.add([bg, title, desc, tag, price, lockBg, lockText]);
      this.offerCards.push({ bg, title, desc, tag, price, lockBg, lockText });
    }
  }

  private buildPills(scene: Phaser.Scene): void {
    const kinds: PillKind[] = ['physique', 'agility', 'spirit'];
    const xs = [215, 465, 715];
    for (let i = 0; i < 3; i++) {
      const kind = kinds[i]; const x = xs[i]; const y = 526;
      const bg = this.makeBtn(scene, x, y, 228, 82, 0x1a2639, 0x263854, () => this.cb.onBuyPill(kind));
      const title = uiText(scene, x, y - 21, '', { fontSize: '17px', color: '#f5d061', fontStyle: 'bold' }).setOrigin(0.5);
      const desc = uiText(scene, x, y + 14, '', { fontSize: '13.5px', align: 'center', lineSpacing: 4 }).setOrigin(0.5);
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
    if (this.selectedSlot === null) { this.selectedSlot = index; if (this.latestCtx) this.refresh(this.latestCtx, this.completedWave); return; }
    if (this.selectedSlot === index) { this.selectedSlot = null; if (this.latestCtx) this.refresh(this.latestCtx, this.completedWave); return; }
    const from = this.selectedSlot; this.selectedSlot = null; this.cb.onSwapSlots(from, index);
  }

  private findDropSlot(px: number, py: number): number {
    const lx = px / LEGACY_SCALE;
    const ly = (py - LEGACY_OFFSET_Y) / LEGACY_SCALE;
    if (Math.abs(ly - SLOT_Y) > 64) return -1;
    for (let i = 0; i < SLOT_X.length; i++) if (Math.abs(lx - SLOT_X[i]) <= 86) return i;
    return -1;
  }
}
