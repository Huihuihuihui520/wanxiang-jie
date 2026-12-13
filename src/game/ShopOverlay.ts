// 横屏波间坊市界面（1280×720）：5 槽横排拖拽/点选调序、生克连线、4 格横排商店与属性丹

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ARTIFACT_BY_ID, TIER_NAMES } from '../data/artifacts';
import { ELEMENT_META } from '../data/elements';
import { PILL_DEFS, SHOP_PARAMS } from '../data/shop';
import type { ArtifactForm, ElementRelation, PillKind } from '../data/types';
import { getSlotLinkRelations, isGrandCycle } from '../systems/cycle';
import {
  artifactSellValue,
  canDirectMerge,
  pillPrice,
  refreshCost,
  type RunShopContext,
} from '../systems/shop';

export interface ShopCallbacks {
  readonly onBuyOffer: (index: number) => void;
  readonly onToggleLock: (index: number) => void;
  readonly onRefresh: () => void;
  readonly onSwapSlots: (from: number, to: number) => void;
  readonly onRerollElement: (index: number) => void;
  readonly onSellSlot: (index: number) => void;
  readonly onBuyPill: (kind: PillKind) => void;
  readonly onNextWave: () => void;
}

interface SlotCardView {
  readonly x: number;
  readonly y: number;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly title: Phaser.GameObjects.Text;
  readonly sub: Phaser.GameObjects.Text;
}

interface OfferCardView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly title: Phaser.GameObjects.Text;
  readonly desc: Phaser.GameObjects.Text;
  readonly tag: Phaser.GameObjects.Text;
  readonly lockBg: Phaser.GameObjects.Rectangle;
  readonly lockText: Phaser.GameObjects.Text;
}

interface PillCardView {
  readonly kind: PillKind;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly title: Phaser.GameObjects.Text;
  readonly desc: Phaser.GameObjects.Text;
}

const SLOT_X = [210, 425, 640, 855, 1070] as const;
const SLOT_Y = 162;
const OFFER_X = [215, 498, 781, 1064] as const;
const OFFER_Y = 352;
const FORM_LABEL: Record<ArtifactForm, string> = {
  melee: '近身',
  projectile: '弹道',
  pierce: '穿透',
  boomerang: '回旋',
  chain: '连环',
  homing: '追踪',
  orbit: '剑环',
  zone: '法阵',
  area: '爆印',
  meteor: '陨星',
  wave: '罡波',
};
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
  private readonly slotCards: SlotCardView[] = [];
  private readonly linkTexts: Phaser.GameObjects.Text[] = [];
  private readonly rerollBg: Phaser.GameObjects.Rectangle;
  private readonly rerollText: Phaser.GameObjects.Text;
  private readonly sellBg: Phaser.GameObjects.Rectangle;
  private readonly sellText: Phaser.GameObjects.Text;
  private readonly offerCards: OfferCardView[] = [];
  private readonly refreshBg: Phaser.GameObjects.Rectangle;
  private readonly refreshText: Phaser.GameObjects.Text;
  private readonly pillCards: PillCardView[] = [];
  private readonly nextBtnBg: Phaser.GameObjects.Rectangle;
  private readonly nextBtnText: Phaser.GameObjects.Text;
  private readonly dragGhost: Phaser.GameObjects.Text;
  private selectedSlot: number | null = null;
  private completedWave = 1;
  private latestCtx: RunShopContext | null = null;

  constructor(scene: Phaser.Scene, private readonly cb: ShopCallbacks) {
    this.container = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay)
      .setVisible(false)
      .setName('shop-overlay');

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.88)
      .setInteractive();
    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 1180, 650, 0x111827, 1)
      .setStrokeStyle(2, 0x334155, 1);

    this.titleText = scene.add.text(78, 56, '', { fontSize: '24px', color: '#f8fafc', fontStyle: 'bold' });
    this.statusText = scene.add
      .text(GAME_WIDTH / 2, 68, '', { fontSize: '16px', color: '#94a3b8' })
      .setOrigin(0.5);
    this.orbsText = scene.add
      .text(1202, 56, '', { fontSize: '24px', color: '#fbbf24', fontStyle: 'bold' })
      .setOrigin(1, 0);

    this.container.add([backdrop, panel, this.titleText, this.statusText, this.orbsText]);
    this.buildSlots(scene);

    this.rerollBg = this.makeBtn(scene, 610, 228, 290, 36, 0x1e293b, 0x4338ca, () => {
      if (this.selectedSlot !== null) this.cb.onRerollElement(this.selectedSlot);
    });
    this.rerollText = scene.add
      .text(610, 228, `点选法宝可重洗五行 (${SHOP_PARAMS.rerollElementCost}珠)`, { fontSize: '14px', color: '#94a3b8' })
      .setOrigin(0.5);
    this.container.add([this.rerollBg, this.rerollText]);

    this.sellBg = this.makeBtn(scene, 965, 228, 310, 36, 0x334155, 0x475569, () => {
      if (this.selectedSlot !== null) {
        const slot = this.selectedSlot;
        this.selectedSlot = null;
        this.cb.onSellSlot(slot);
      }
    });
    this.sellText = scene.add.text(965, 228, '点选上方槽位可换位或卖出', { fontSize: '14px', color: '#cbd5e1' }).setOrigin(0.5);
    this.container.add([this.sellBg, this.sellText]);

    this.buildOffers(scene);
    this.buildPills(scene);

    this.refreshBg = this.makeBtn(scene, 1025, 516, 270, 88, 0x1e3a5f, 0x2563eb, () => this.cb.onRefresh());
    this.refreshText = scene.add.text(1025, 516, '', { fontSize: '18px', color: '#e2e8f0', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
    this.container.add([this.refreshBg, this.refreshText]);

    this.nextBtnBg = this.makeBtn(scene, GAME_WIDTH / 2, 626, 340, 58, 0x059669, 0x10b981, () => this.cb.onNextWave());
    this.nextBtnText = scene.add.text(GAME_WIDTH / 2, 626, '', { fontSize: '23px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add([this.nextBtnBg, this.nextBtnText]);

    this.dragGhost = scene.add
      .text(0, 0, '', { fontSize: '16px', color: '#fef08a', backgroundColor: '#1e293b', padding: { x: 8, y: 4 } })
      .setOrigin(0.5)
      .setVisible(false);
    this.container.add(this.dragGhost);
    this.container.setScrollFactor(0, 0, true);
  }

  show(ctx: RunShopContext, completedWave: number): void {
    this.selectedSlot = null;
    this.container.setVisible(true);
    this.refresh(ctx, completedWave);
  }

  hide(): void {
    this.selectedSlot = null;
    this.dragGhost.setVisible(false);
    this.container.setVisible(false);
  }

  refresh(ctx: RunShopContext, completedWave: number): void {
    this.latestCtx = ctx;
    this.completedWave = completedWave;
    this.titleText.setText(`坊市整备 · 第 ${completedWave} 波结束`);
    this.orbsText.setText(`灵珠 ${ctx.orbs}`);
    const grand = isGrandCycle(ctx.slots);
    this.statusText
      .setText(grand ? '★ 大周天闭环已成：满 5 层灵压常驻且每圈加速！' : '拖拽或依次点击两槽调序（金→水→木→火→土→金）')
      .setColor(grand ? '#f5d061' : '#94a3b8');

    const links = getSlotLinkRelations(ctx.slots);
    for (let i = 0; i < 5; i++) {
      const card = this.slotCards[i];
      const item = ctx.slots[i];
      const selected = this.selectedSlot === i;
      if (!item) {
        card.bg.setFillStyle(0x161e2e, 1).setStrokeStyle(selected ? 3 : 1.5, selected ? 0xfef08a : 0x334155, 1);
        card.title.setText(`${i + 1}. 空槽`).setColor('#64748b');
        card.sub.setText('等待购买').setColor('#475569');
      } else {
        const def = ARTIFACT_BY_ID[item.defId];
        const meta = ELEMENT_META[item.element];
        card.bg.setFillStyle(0x1e293b, 1).setStrokeStyle(selected ? 3.5 : 2, selected ? 0xfef08a : meta.hex, 1);
        card.title.setText(`${meta.label}·${def.name}`).setColor(meta.css);
        card.sub.setText(`${TIER_NAMES[item.tier]}阶·${FORM_LABEL[def.form]}`).setColor('#e2e8f0');
      }

      const rel = links[i];
      const prefix = i === 4 ? '5→1 ' : '';
      if (!rel) {
        this.linkTexts[i].setText(prefix ? '5→1 —' : '—').setColor('#475569');
      } else {
        this.linkTexts[i].setText(`${prefix}${REL_TEXT[rel].label}`).setColor(REL_TEXT[rel].color);
      }
    }

    const selItem = this.selectedSlot !== null ? ctx.slots[this.selectedSlot] : null;
    if (selItem && this.selectedSlot !== null) {
      const canReroll = ctx.orbs >= SHOP_PARAMS.rerollElementCost;
      this.rerollBg.setFillStyle(0x312e81, 1);
      this.rerollText
        .setText(`重洗${this.selectedSlot + 1}号五行 (${SHOP_PARAMS.rerollElementCost} 灵珠)`)
        .setColor(canReroll ? '#fde68a' : '#f87171');
      this.sellBg.setFillStyle(0x7f1d1d, 1);
      this.sellText.setText(`卖出 ${this.selectedSlot + 1} 号槽 (+${artifactSellValue(selItem.defId, selItem.tier)} 灵珠)`).setColor('#fecaca');
    } else {
      this.rerollBg.setFillStyle(0x1e293b, 1);
      this.rerollText.setText(`点选法宝可重洗五行 (${SHOP_PARAMS.rerollElementCost}珠)`).setColor('#94a3b8');
      this.sellBg.setFillStyle(0x1e293b, 1);
      this.sellText.setText('拖拽或点选两槽换位，点选法宝可卖出').setColor('#94a3b8');
    }

    for (let i = 0; i < 4; i++) {
      const view = this.offerCards[i];
      const offer = ctx.shop.offers[i];
      if (!offer || offer.sold) {
        view.bg.setFillStyle(0x0f172a, 0.7).setStrokeStyle(1.5, 0x1e293b, 1);
        view.title.setText('已售罄').setColor('#475569');
        view.desc.setText('');
        view.tag.setText('');
        view.lockBg.setVisible(false);
        view.lockText.setVisible(false);
        continue;
      }
      const def = ARTIFACT_BY_ID[offer.defId];
      const meta = ELEMENT_META[offer.element];
      const mergeable = canDirectMerge(ctx.slots, offer.defId, offer.tier) >= 0;
      const affordable = ctx.orbs >= offer.price;
      view.bg.setFillStyle(0x1e293b, 1).setStrokeStyle(mergeable ? 2.5 : 1.8, mergeable ? 0xfbbf24 : meta.hex, 1);
      view.title.setText(`${meta.label}·${def.name} [${TIER_NAMES[offer.tier]}阶]`).setColor(meta.css);
      view.desc.setText(`${FORM_LABEL[def.form]} · ${def.desc}\n价格：${offer.price} 灵珠`).setColor(affordable ? '#e2e8f0' : '#f87171');
      view.tag.setText(mergeable ? '可跨五行2合1升阶!' : '').setColor('#fbbf24');
      view.lockBg.setVisible(true).setFillStyle(offer.locked ? 0xb45309 : 0x334155, 1);
      view.lockText.setVisible(true).setText(offer.locked ? '已锁' : '锁定');
    }

    const rCost = refreshCost(ctx.shop.refreshCount);
    this.refreshText.setText(`刷新商店\n(${rCost} 灵珠)`).setColor(ctx.orbs >= rCost ? '#e2e8f0' : '#f87171');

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
      const bg = scene.add
        .rectangle(x, SLOT_Y, 164, 94, 0x1e293b, 1)
        .setStrokeStyle(2, 0x475569, 1)
        .setInteractive({ useHandCursor: true });
      scene.input.setDraggable(bg);
      const title = scene.add.text(x, SLOT_Y - 16, '', { fontSize: '16px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const sub = scene.add.text(x, SLOT_Y + 18, '', { fontSize: '14px', align: 'center' }).setOrigin(0.5);
      this.container.add([bg, title, sub]);
      this.slotCards.push({ x, y: SLOT_Y, bg, title, sub });

      bg.on('pointerdown', () => this.onSlotClick(i));
      bg.on('dragstart', () => {
        const item = this.latestCtx?.slots[i];
        if (!item) return;
        this.dragGhost.setText(ARTIFACT_BY_ID[item.defId].name).setPosition(x, SLOT_Y).setVisible(true);
      });
      bg.on('drag', (_p: Phaser.Input.Pointer, dragX: number, dragY: number) => {
        if (this.dragGhost.visible) this.dragGhost.setPosition(dragX, dragY);
      });
      bg.on('dragend', (pointer: Phaser.Input.Pointer) => {
        this.dragGhost.setVisible(false);
        const target = this.findDropSlot(pointer.x, pointer.y);
        if (target >= 0 && target !== i) {
          this.selectedSlot = null;
          this.cb.onSwapSlots(i, target);
        }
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
      const x = OFFER_X[i];
      const y = OFFER_Y;
      const bg = this.makeBtn(scene, x, y, 262, 154, 0x1e293b, 0x283548, () => this.cb.onBuyOffer(i));
      const title = scene.add.text(x - 116, y - 58, '', { fontSize: '16px', fontStyle: 'bold' });
      const desc = scene.add.text(x - 116, y - 14, '', {
        fontSize: '14px',
        lineSpacing: 6,
        wordWrap: { width: 232 },
      });
      const tag = scene.add.text(x - 116, y + 46, '', { fontSize: '14px', fontStyle: 'bold' });
      const lockBg = this.makeBtn(scene, x + 92, y - 54, 58, 26, 0x334155, 0x475569, () => this.cb.onToggleLock(i));
      const lockText = scene.add.text(x + 92, y - 54, '锁定', { fontSize: '12px', color: '#f8fafc' }).setOrigin(0.5);
      this.container.add([bg, title, desc, tag, lockBg, lockText]);
      this.offerCards.push({ bg, title, desc, tag, lockBg, lockText });
    }
  }

  private buildPills(scene: Phaser.Scene): void {
    const kinds: PillKind[] = ['physique', 'agility', 'spirit'];
    const xs = [215, 465, 715];
    for (let i = 0; i < 3; i++) {
      const kind = kinds[i];
      const x = xs[i];
      const y = 516;
      const bg = this.makeBtn(scene, x, y, 228, 88, 0x1a2639, 0x263854, () => this.cb.onBuyPill(kind));
      const title = scene.add.text(x, y - 22, '', { fontSize: '17px', color: '#f5d061', fontStyle: 'bold' }).setOrigin(0.5);
      const desc = scene.add.text(x, y + 14, '', { fontSize: '13px', align: 'center', lineSpacing: 4 }).setOrigin(0.5);
      this.container.add([bg, title, desc]);
      this.pillCards.push({ kind, bg, title, desc });
    }
  }

  private makeBtn(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    baseColor: number,
    hoverColor: number,
    onClick: () => void,
  ): Phaser.GameObjects.Rectangle {
    const rect = scene.add
      .rectangle(x, y, w, h, baseColor, 1)
      .setStrokeStyle(1.8, 0x475569, 1)
      .setInteractive({ useHandCursor: true });
    rect.on('pointerover', () => rect.setFillStyle(hoverColor, 1).setScale(1.03));
    rect.on('pointerout', () => rect.setFillStyle(baseColor, 1).setScale(1));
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
    for (let i = 0; i < SLOT_X.length; i++) {
      if (Math.abs(px - SLOT_X[i]) <= 86) return i;
    }
    return -1;
  }
}
