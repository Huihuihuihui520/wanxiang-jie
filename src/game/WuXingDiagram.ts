// 可视化五行生克罗盘组件（外环绿线相生+灵压，内星橙线相克引爆，支持悬停联动高亮与逆周天翻转）

import Phaser from 'phaser';
import { COUNTERS, ELEMENT_META, ELEMENTS_ORDER, GENERATES, REVERSE_GENERATES } from '../data/elements';
import type { Element } from '../data/types';
import { uiText } from './UiTheme';

export interface WuXingDiagramOpts {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly showCaption?: boolean;
  readonly compact?: boolean;
}

const PAIR_LABEL: Record<Element, string> = {
  water: '水↔火 蒸爆',
  fire: '火↔金 熔金',
  metal: '金↔木 斩棘',
  wood: '木↔土 盘根',
  earth: '土↔水 泥沼',
};

export class WuXingDiagram {
  readonly container: Phaser.GameObjects.Container;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly nodes: Map<Element, { bg: Phaser.GameObjects.Arc; txt: Phaser.GameObjects.Text; px: number; py: number }> = new Map();
  private readonly captionText: Phaser.GameObjects.Text | null;
  private readonly r: number;
  private readonly compact: boolean;
  private reverseGen = false;

  constructor(scene: Phaser.Scene, opts: WuXingDiagramOpts) {
    this.r = opts.radius;
    this.compact = Boolean(opts.compact);
    this.container = scene.add.container(opts.x, opts.y);
    this.gfx = scene.add.graphics();
    this.container.add(this.gfx);

    const nodeR = this.compact ? 14 : Math.max(18, Math.round(this.r * 0.19));
    const fontPx = this.compact ? '13px' : '18px';

    ELEMENTS_ORDER.forEach((el, idx) => {
      const ang = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
      const px = Math.cos(ang) * this.r;
      const py = Math.sin(ang) * this.r;
      const meta = ELEMENT_META[el];
      const bg = scene.add.circle(px, py, nodeR, 0x0f172a, 0.96).setStrokeStyle(2.2, meta.hex, 1).setInteractive({ useHandCursor: true });
      const txt = uiText(scene, px, py, meta.label, { fontSize: fontPx, color: meta.css, fontStyle: 'bold' }).setOrigin(0.5);
      bg.on('pointerover', () => this.update(el, this.reverseGen));
      bg.on('pointerdown', () => this.update(el, this.reverseGen));
      this.container.add([bg, txt]);
      this.nodes.set(el, { bg, txt, px, py });
    });

    this.captionText = opts.showCaption
      ? uiText(scene, 0, this.r + nodeR + (this.compact ? 12 : 20), '', {
          fontSize: this.compact ? '12px' : '15px',
          color: '#cbd5e1',
          align: 'center',
        }).setOrigin(0.5)
      : null;
    if (this.captionText) this.container.add(this.captionText);

    this.update(null, false);
  }

  update(highlightEl: Element | null, reverseGenerate = false): void {
    this.reverseGen = reverseGenerate;
    this.gfx.clear();

    const genMap = reverseGenerate ? REVERSE_GENERATES : GENERATES;
    const nodeR = this.compact ? 14 : Math.max(18, Math.round(this.r * 0.19));

    // 内层五角星：相克引爆（橙金虚实射线）
    for (const a of ELEMENTS_ORDER) {
      const b = COUNTERS[a];
      const na = this.nodes.get(a)!;
      const nb = this.nodes.get(b)!;
      const lit = highlightEl === a || highlightEl === b;
      this.drawArrow(na.px, na.py, nb.px, nb.py, nodeR + 3, lit ? 0xfb923c : 0x7c2d12, lit ? 2.6 : 1.3, lit ? 0.95 : 0.45);
    }

    // 外圈五边形：相邻相生（翠绿顺/逆箭头）
    for (const a of ELEMENTS_ORDER) {
      const b = genMap[a];
      const na = this.nodes.get(a)!;
      const nb = this.nodes.get(b)!;
      const lit = highlightEl === a || (highlightEl !== null && genMap[highlightEl] === b && a === highlightEl);
      const col = lit ? 0x34d399 : 0x166534;
      this.drawArrow(na.px, na.py, nb.px, nb.py, nodeR + 3, col, lit ? 3.2 : 1.8, lit ? 1 : 0.65);
    }

    for (const [el, node] of this.nodes) {
      const meta = ELEMENT_META[el];
      const isMain = el === highlightEl;
      const isGenChild = highlightEl ? genMap[highlightEl] === el : false;
      const isCounter = highlightEl ? COUNTERS[highlightEl] === el : false;
      const stroke = isMain ? 0xffffff : isGenChild ? 0x34d399 : isCounter ? 0xfb923c : meta.hex;
      node.bg.setStrokeStyle(isMain ? 3.5 : isGenChild || isCounter ? 2.8 : 2, stroke, 1);
      node.bg.setFillStyle(isMain ? 0x1e293b : 0x0f172a, 0.96);
    }

    if (this.captionText) {
      if (highlightEl) {
        const m = ELEMENT_META[highlightEl];
        const gTarget = ELEMENT_META[genMap[highlightEl]];
        const cTarget = ELEMENT_META[COUNTERS[highlightEl]];
        const revTag = reverseGenerate ? '(逆生)' : '';
        this.captionText
          .setText(`${m.label} → 生${gTarget.label}${revTag} · ⚔克${cTarget.label} (${PAIR_LABEL[highlightEl]})`)
          .setColor('#fde68a');
      } else {
        this.captionText
          .setText(this.compact ? '绿线相生+压 · 橙线相克引爆' : '绿外环：相邻相生 (+灵压)    ｜    橙内星：隔位相克 (引爆湮灭)')
          .setColor('#cbd5e1');
      }
    }
  }

  private drawArrow(x0: number, y0: number, x1: number, y1: number, trim: number, color: number, width: number, alpha: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const sx = x0 + ux * trim;
    const sy = y0 + uy * trim;
    const ex = x1 - ux * trim;
    const ey = y1 - uy * trim;
    this.gfx.lineStyle(width, color, alpha).lineBetween(sx, sy, ex, ey);
    const headLen = this.compact ? 6 : 9;
    const px = -uy;
    const py = ux;
    this.gfx.fillStyle(color, alpha).fillTriangle(
      ex, ey,
      ex - ux * headLen + px * (headLen * 0.52), ey - uy * headLen + py * (headLen * 0.52),
      ex - ux * headLen - px * (headLen * 0.52), ey - uy * headLen - py * (headLen * 0.52),
    );
  }
}

export function formatElementRelationHint(el: Element, reverseGenerate = false): string {
  const gen = reverseGenerate ? REVERSE_GENERATES[el] : GENERATES[el];
  const meta = ELEMENT_META[el];
  const gMeta = ELEMENT_META[gen];
  const cMeta = ELEMENT_META[COUNTERS[el]];
  return `${meta.label}系：后接【${gMeta.label}】相生+压 ｜ 遇【${cMeta.label}】相克爆(${PAIR_LABEL[el]})`;
}
