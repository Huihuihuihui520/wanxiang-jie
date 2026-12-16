// 坊市上区（35%）：正五边形阵眼编排、生克同源连线、拖拽换序/2合1/散功与 6 灵珠改五行操作栏

import Phaser from 'phaser';
import { ELEMENT_META, ELEMENTS_ORDER } from '../data/elements';
import { SKILL_BY_ID } from '../data/skillsData';
import type { Element } from '../data/types';
import { analyzePentagonEdges, toFormationConfigs } from '../systems/fiveElementEngine';
import { artifactSellValue, changeElementCost, findMergePartner, type RunShopContext } from '../systems/shop';
import { formatSlotSubtitle } from './ShopCardFormatter';
import { uiText } from './UiTheme';

export interface PentagonNodePos { readonly x: number; readonly y: number; }

export const PENTAGON_NODE_POS: readonly PentagonNodePos[] = [
  { x: 270, y: 102 },
  { x: 378, y: 154 },
  { x: 336, y: 238 },
  { x: 204, y: 238 },
  { x: 162, y: 154 },
];

export const ELEM_PICK_X = [46, 102, 158, 214, 270] as const;
export const ELEM_PICK_Y = 312;
export const MERGE_BTN_POS = { x: 348, y: 312 } as const;
export const SELL_BTN_POS = { x: 460, y: 312 } as const;
export const SELL_DROP_ZONE = { yMin: 280, yMax: 336 } as const;

export interface PentagonViewCallbacks {
  readonly onInteractSlots: (fromIdx: number, toIdx: number) => void;
  readonly onSetSlotElement: (slotIdx: number, element: Element) => void;
  readonly onSellSlot: (slotIdx: number) => void;
  readonly onDragGhost: (visible: boolean, label?: string, x?: number, y?: number) => void;
}

interface NodeCard {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly title: Phaser.GameObjects.Text;
  readonly sub: Phaser.GameObjects.Text;
}

interface ElemPickBtn {
  readonly element: Element;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly label: Phaser.GameObjects.Text;
}

export class ShopPentagonView {
  private readonly edgeGfx: Phaser.GameObjects.Graphics;
  private readonly edgeBadges: Phaser.GameObjects.Text[] = [];
  private readonly nodes: NodeCard[] = [];
  private readonly idleHintText: Phaser.GameObjects.Text;
  private readonly sellZoneBg: Phaser.GameObjects.Rectangle;
  private readonly sellZoneText: Phaser.GameObjects.Text;
  private readonly actionHeader: Phaser.GameObjects.Text;
  private readonly elemBtns: ElemPickBtn[] = [];
  private readonly mergeBg: Phaser.GameObjects.Rectangle;
  private readonly mergeText: Phaser.GameObjects.Text;
  private readonly sellBg: Phaser.GameObjects.Rectangle;
  private readonly sellText: Phaser.GameObjects.Text;
  private selectedSlot: number | null = null;
  private dropHighlightSlot: number | null = null;
  private draggingSlot = false;
  private latestCtx: RunShopContext | null = null;

  constructor(private readonly scene: Phaser.Scene, parent: Phaser.GameObjects.Container, private readonly cb: PentagonViewCallbacks) {
    this.edgeGfx = scene.add.graphics();
    parent.add(this.edgeGfx);
    for (let i = 0; i < 5; i++) {
      const badge = uiText(scene, 0, 0, '', { fontSize: '10.5px', fontStyle: 'bold', backgroundColor: '#0b1220', padding: { x: 3, y: 1 } }).setOrigin(0.5);
      parent.add(badge);
      this.edgeBadges.push(badge);
    }
    this.buildNodes(scene, parent);

    const barBg = scene.add.rectangle(270, 307, 512, 58, 0x0b1220, 0.92).setStrokeStyle(1, 0x1e293b, 1);
    this.idleHintText = uiText(scene, 270, 307, '点选阵眼改五行(6珠)/散功 · 拖拽阵眼换序或2合1升阶', { fontSize: '12px', color: '#94a3b8' }).setOrigin(0.5);
    this.sellZoneBg = scene.add.rectangle(270, 307, 504, 52, 0x7f1d1d, 0.9).setStrokeStyle(2, 0xef4444, 1).setVisible(false);
    this.sellZoneText = uiText(scene, 270, 307, '松手散功该阵眼招式（返还 60% 灵珠）', { fontSize: '14px', color: '#fecaca', fontStyle: 'bold' }).setOrigin(0.5).setVisible(false);
    this.actionHeader = uiText(scene, 24, 285, '', { fontSize: '11.5px', color: '#fde68a', fontStyle: 'bold' }).setOrigin(0, 0.5).setVisible(false);
    parent.add([barBg, this.idleHintText, this.sellZoneBg, this.sellZoneText, this.actionHeader]);

    for (let k = 0; k < ELEMENTS_ORDER.length; k++) {
      const el = ELEMENTS_ORDER[k];
      const meta = ELEMENT_META[el];
      const bg = scene.add.rectangle(ELEM_PICK_X[k], ELEM_PICK_Y, 48, 32, 0x1e293b, 1).setStrokeStyle(1.8, meta.hex, 1).setInteractive({ useHandCursor: true }).setVisible(false);
      const label = uiText(scene, ELEM_PICK_X[k], ELEM_PICK_Y, meta.label, { fontSize: '14px', color: meta.css, fontStyle: 'bold' }).setOrigin(0.5).setVisible(false);
      bg.on('pointerdown', () => { if (this.selectedSlot !== null) this.cb.onSetSlotElement(this.selectedSlot, el); });
      parent.add([bg, label]);
      this.elemBtns.push({ element: el, bg, label });
    }

    this.mergeBg = scene.add.rectangle(MERGE_BTN_POS.x, MERGE_BTN_POS.y, 92, 32, 0x92400e, 1).setStrokeStyle(1.8, 0xfbbf24, 1).setInteractive({ useHandCursor: true }).setVisible(false);
    this.mergeText = uiText(scene, MERGE_BTN_POS.x, MERGE_BTN_POS.y, '2合1升阶', { fontSize: '12.5px', color: '#fef08a', fontStyle: 'bold' }).setOrigin(0.5).setVisible(false);
    this.mergeBg.on('pointerdown', () => {
      if (this.selectedSlot === null || !this.latestCtx) return;
      const partner = findMergePartner(this.latestCtx.slots, this.selectedSlot);
      if (partner >= 0) { const target = this.selectedSlot; this.selectedSlot = null; this.cb.onInteractSlots(partner, target); }
    });

    this.sellBg = scene.add.rectangle(SELL_BTN_POS.x, SELL_BTN_POS.y, 108, 32, 0x7f1d1d, 1).setStrokeStyle(1.8, 0xef4444, 1).setInteractive({ useHandCursor: true }).setVisible(false);
    this.sellText = uiText(scene, SELL_BTN_POS.x, SELL_BTN_POS.y, '', { fontSize: '12.5px', color: '#fecaca', fontStyle: 'bold' }).setOrigin(0.5).setVisible(false);
    this.sellBg.on('pointerdown', () => {
      if (this.selectedSlot === null) return;
      const idx = this.selectedSlot; this.selectedSlot = null; this.cb.onSellSlot(idx);
    });
    parent.add([this.mergeBg, this.mergeText, this.sellBg, this.sellText]);
  }

  clearSelection(): void { this.selectedSlot = null; this.dropHighlightSlot = null; this.draggingSlot = false; }

  setDropHighlight(slotIdx: number | null): void {
    if (this.dropHighlightSlot === slotIdx) return;
    this.dropHighlightSlot = slotIdx;
    if (this.latestCtx) this.renderNodes(this.latestCtx);
  }

  pulseSlot(slotIdx: number): void {
    const node = this.nodes[slotIdx];
    if (!node) return;
    node.bg.setStrokeStyle(3.5, 0xfbbf24, 1);
    this.scene.tweens?.add({ targets: node.bg, scaleX: 1.08, scaleY: 1.08, yoyo: true, duration: 140 });
  }

  findDropSlot(px: number, py: number): number {
    return PENTAGON_NODE_POS.findIndex((pos) => Math.abs(px - pos.x) <= 52 && Math.abs(py - pos.y) <= 30);
  }

  isInSellZone(_px: number, py: number): boolean { return py >= SELL_DROP_ZONE.yMin && py <= SELL_DROP_ZONE.yMax; }

  render(ctx: RunShopContext): void {
    this.latestCtx = ctx;
    this.renderEdges(ctx);
    this.renderNodes(ctx);
    this.renderActionBar();
  }

  private buildNodes(scene: Phaser.Scene, parent: Phaser.GameObjects.Container): void {
    for (let i = 0; i < 5; i++) {
      const pos = PENTAGON_NODE_POS[i];
      let armed = false;
      let dragged = false;
      const bg = scene.add.rectangle(pos.x, pos.y, 94, 50, 0x161e2e, 1).setStrokeStyle(2, 0x334155, 1).setInteractive({ useHandCursor: true });
      scene.input.setDraggable(bg);
      const title = uiText(scene, pos.x, pos.y - 10, '', { fontSize: '12.5px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const sub = uiText(scene, pos.x, pos.y + 11, '', { fontSize: '10.5px', align: 'center' }).setOrigin(0.5);
      parent.add([bg, title, sub]);
      this.nodes.push({ bg, title, sub });

      bg.on('pointerdown', () => { armed = true; dragged = false; });
      bg.on('pointerup', () => { if (armed && !dragged) { armed = false; this.toggleSelect(i); } });
      bg.on('dragstart', () => {
        const item = this.latestCtx?.slots[i];
        if (!item) return;
        armed = false; dragged = true; this.draggingSlot = true;
        this.cb.onDragGhost(true, SKILL_BY_ID[item.defId]?.name ?? '', pos.x, pos.y);
        this.renderActionBar();
      });
      bg.on('drag', (p: Phaser.Input.Pointer) => {
        if (!dragged) return;
        this.cb.onDragGhost(true, undefined, p.x, p.y);
        const hoverSlot = this.findDropSlot(p.x, p.y);
        this.setDropHighlight(hoverSlot >= 0 && hoverSlot !== i ? hoverSlot : null);
      });
      bg.on('dragend', (p: Phaser.Input.Pointer) => {
        this.cb.onDragGhost(false); this.setDropHighlight(null);
        if (!dragged) return;
        this.draggingSlot = false;
        const targetSlot = this.findDropSlot(p.x, p.y);
        if (targetSlot >= 0 && targetSlot !== i) { this.selectedSlot = null; this.cb.onInteractSlots(i, targetSlot); return; }
        if (this.isInSellZone(p.x, p.y)) { this.selectedSlot = null; this.cb.onSellSlot(i); return; }
        this.renderActionBar();
      });
    }
  }

  private toggleSelect(idx: number): void {
    this.selectedSlot = this.selectedSlot === idx ? null : idx;
    if (this.latestCtx) { this.renderNodes(this.latestCtx); this.renderActionBar(); }
  }

  private renderNodes(ctx: RunShopContext): void {
    for (let i = 0; i < 5; i++) {
      const card = this.nodes[i];
      const item = ctx.slots[i];
      const el = item?.element ?? ctx.slotElements[i] ?? 'metal';
      const meta = ELEMENT_META[el];
      const selected = this.selectedSlot === i;
      const dropTarget = this.dropHighlightSlot === i;
      card.bg.setFillStyle(item ? 0x162235 : 0x0f172a, item ? 1 : 0.85)
        .setStrokeStyle(dropTarget || selected ? 3.2 : item ? 2.2 : 1.5, dropTarget ? 0x4ade80 : selected ? 0xfef08a : meta.hex, 1);
      if (!item || !SKILL_BY_ID[item.defId]) {
        card.title.setText(`${i + 1}.${meta.label}·空阵`).setColor(meta.css);
        card.sub.setText('点选改五行').setColor('#64748b');
      } else {
        card.title.setText(`${i + 1}.${meta.label}·${SKILL_BY_ID[item.defId].name}`).setColor(meta.css);
        card.sub.setText(formatSlotSubtitle(item)).setColor('#f1f5f9');
      }
    }
  }

  private renderEdges(ctx: RunShopContext): void {
    const formation = toFormationConfigs(ctx.slots, ctx.slotElements);
    const edges = analyzePentagonEdges(formation);
    this.edgeGfx.clear();
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const a = PENTAGON_NODE_POS[edge.u];
      const b = PENTAGON_NODE_POS[edge.v];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const badge = this.edgeBadges[i];
      if (!edge.active || edge.kind === 'none') {
        this.edgeGfx.lineStyle(1.4, 0x334155, 0.4).lineBetween(a.x, a.y, b.x, b.y);
        badge.setVisible(false);
        continue;
      }
      if (edge.kind === 'same') {
        const meta = ELEMENT_META[formation[edge.u].element];
        this.edgeGfx.lineStyle(6, meta.hex, 0.35).lineBetween(a.x, a.y, b.x, b.y);
        this.edgeGfx.lineStyle(2.4, meta.coreHex, 0.95).lineBetween(a.x, a.y, b.x, b.y);
        badge.setPosition(mx, my).setText('同+12%').setColor('#38bdf8').setVisible(true);
      } else if (edge.kind === 'generate') {
        const fp = PENTAGON_NODE_POS[edge.from];
        const tp = PENTAGON_NODE_POS[edge.to];
        const meta = ELEMENT_META[formation[edge.from].element];
        this.edgeGfx.lineStyle(2.8, meta.hex, 0.9).lineBetween(fp.x, fp.y, tp.x, tp.y);
        this.drawDirectionArrow(fp.x, fp.y, tp.x, tp.y, meta.coreHex);
        badge.setPosition(mx, my).setText('生').setColor('#4ade80').setVisible(true);
      } else {
        this.drawJaggedArc(a.x, a.y, b.x, b.y);
        badge.setPosition(mx, my).setText('克').setColor('#fb923c').setVisible(true);
      }
    }
  }

  private drawDirectionArrow(x0: number, y0: number, x1: number, y1: number, color: number): void {
    const dx = x1 - x0; const dy = y1 - y0; const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len; const uy = dy / len;
    const tx = x0 + dx * 0.64; const ty = y0 + dy * 0.64; const sz = 7;
    this.edgeGfx.fillStyle(color, 0.95).fillTriangle(
      tx, ty, tx - ux * sz - uy * sz * 0.55, ty - uy * sz + ux * sz * 0.55, tx - ux * sz + uy * sz * 0.55, ty - uy * sz - ux * sz * 0.55,
    );
  }

  private drawJaggedArc(x0: number, y0: number, x1: number, y1: number): void {
    const dx = x1 - x0; const dy = y1 - y0; const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 5; const ny = (dx / len) * 5;
    for (const [w, c, a] of [[4, 0xff7a26, 0.55], [1.6, 0xfffbe0, 0.95]] as const) {
      this.edgeGfx.lineStyle(w, c, a).beginPath().moveTo(x0, y0)
        .lineTo(x0 + dx * 0.33 + nx, y0 + dy * 0.33 + ny)
        .lineTo(x0 + dx * 0.67 - nx, y0 + dy * 0.67 - ny)
        .lineTo(x1, y1).strokePath();
    }
  }

  private setActionVisible(showElem: boolean): void {
    this.actionHeader.setVisible(showElem);
    for (const b of this.elemBtns) { b.bg.setVisible(showElem); b.label.setVisible(showElem); }
    if (!showElem) {
      this.mergeBg.setVisible(false); this.mergeText.setVisible(false);
      this.sellBg.setVisible(false); this.sellText.setVisible(false);
    }
  }

  private renderActionBar(): void {
    const showSellDrop = this.draggingSlot;
    this.sellZoneBg.setVisible(showSellDrop);
    this.sellZoneText.setVisible(showSellDrop);
    if (showSellDrop) { this.idleHintText.setVisible(false); this.setActionVisible(false); return; }

    const ctx = this.latestCtx;
    if (this.selectedSlot === null || !ctx) {
      this.idleHintText.setVisible(true);
      this.setActionVisible(false);
      return;
    }

    this.idleHintText.setVisible(false);
    this.setActionVisible(true);
    const idx = this.selectedSlot;
    const item = ctx.slots[idx];
    const curEl = item?.element ?? ctx.slotElements[idx] ?? 'metal';
    const curMeta = ELEMENT_META[curEl];
    const skillName = item ? (SKILL_BY_ID[item.defId]?.name ?? item.defId) : '空阵眼';
    this.actionHeader.setText(`已选 ${idx + 1}号【${curMeta.label}·${skillName}】 点选下方五行改属性 (${changeElementCost()}珠)`);

    for (const btn of this.elemBtns) {
      const isCur = btn.element === curEl;
      const meta = ELEMENT_META[btn.element];
      btn.bg.setFillStyle(isCur ? 0x293548 : 0x161f30, 1).setStrokeStyle(isCur ? 2.5 : 1.5, isCur ? 0xfef08a : meta.hex, 1);
      btn.label.setText(isCur ? `${meta.label}✓` : meta.label).setColor(isCur ? '#fef08a' : meta.css);
    }

    const partner = findMergePartner(ctx.slots, idx);
    const canMerge = partner >= 0 && item !== null;
    this.mergeBg.setVisible(canMerge);
    this.mergeText.setText(canMerge ? `与${partner + 1}号2合1` : '').setVisible(canMerge);
    this.sellBg.setVisible(item !== null);
    this.sellText.setText(item ? `散功+${artifactSellValue(item.defId, item.tier)}珠` : '').setVisible(item !== null);
  }
}
