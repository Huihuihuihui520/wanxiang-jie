// 角色周围 5 槽正五边形阵眼节点与五行连线渲染（相生流动光丝、相克跳动电弧、同源粗光轨）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { ELEMENT_META } from '../data/elements';
import type {
  FiveElementEngineState,
  FormationSlotConfig,
  PentagonEdgeInfo,
} from '../systems/fiveElementEngine';
import { createSpring, pullSpring, stepSpring, type SpringState } from '../systems/spring';

const RING_RADIUS = 46;

interface NodeVisual {
  readonly outer: Phaser.GameObjects.Arc;
  readonly core: Phaser.GameObjects.Arc;
  readonly loadRing: Phaser.GameObjects.Arc;
  readonly pressureBadge: Phaser.GameObjects.Text;
  readonly spring: SpringState;
  x: number;
  y: number;
}

interface EdgePulseFlash {
  from: number;
  to: number;
  kind: 'generate' | 'counter';
  ttlMs: number;
}

export class PentagonNodesView {
  private readonly edgeGfx: Phaser.GameObjects.Graphics;
  private readonly nodes: NodeVisual[] = [];
  private readonly flashes: EdgePulseFlash[] = [];
  private animTime = 0;
  private arcJitterSeed = 0;
  private arcJitterTimerMs = 0;

  constructor(scene: Phaser.Scene, startX: number, startY: number) {
    this.edgeGfx = scene.add.graphics().setDepth(DEPTH.entities - 1);

    for (let i = 0; i < LIMITS.maxCycleSlots; i++) {
      const outer = scene.add
        .circle(startX, startY, 8.5, 0x0f172a, 0.9)
        .setStrokeStyle(1.8, 0x334155, 0.85)
        .setDepth(DEPTH.entities + 1);
      const core = scene.add
        .circle(startX, startY, 4.5, 0x475569, 0.85)
        .setDepth(DEPTH.entities + 1);
      const loadRing = scene.add
        .circle(startX, startY, 12.5, 0x000000, 0)
        .setStrokeStyle(2, 0xff7a26, 0.95)
        .setDepth(DEPTH.entities + 1)
        .setVisible(false);
      const pressureBadge = scene.add
        .text(startX, startY - 12, '', {
          fontSize: '10px',
          color: '#fef08a',
          fontStyle: 'bold',
          stroke: '#050811',
          strokeThickness: 2.5,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.entities + 2)
        .setVisible(false);

      this.nodes.push({
        outer,
        core,
        loadRing,
        pressureBadge,
        spring: createSpring(1, 260, 12),
        x: startX,
        y: startY,
      });
    }
  }

  pulseNode(slotIndex: number): void {
    const node = this.nodes[slotIndex];
    if (node) pullSpring(node.spring, 0.8);
  }

  flashEdgePulse(from: number, to: number, kind: 'generate' | 'counter'): void {
    this.flashes.push({ from, to, kind, ttlMs: 260 });
    if (this.flashes.length > 16) this.flashes.shift();
  }

  reset(): void {
    this.flashes.length = 0;
    this.animTime = 0;
    this.arcJitterSeed = 0;
    this.arcJitterTimerMs = 0;
    for (const node of this.nodes) {
      node.spring.x = 1;
      node.spring.v = 0;
      node.outer.setScale(1);
      node.core.setScale(1);
      node.loadRing.setVisible(false);
      node.pressureBadge.setVisible(false);
    }
    this.edgeGfx.clear();
  }

  sync(
    cx: number,
    cy: number,
    formation: readonly FormationSlotConfig[],
    engineState: FiveElementEngineState,
    edges: readonly PentagonEdgeInfo[],
    dt: number,
  ): void {
    const dtMs = dt * 1000;
    this.animTime += dt;
    this.arcJitterTimerMs += dtMs;
    if (this.arcJitterTimerMs >= 65) {
      this.arcJitterTimerMs = 0;
      this.arcJitterSeed = (this.arcJitterSeed + 1) % 1000;
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].ttlMs -= dtMs;
      if (this.flashes[i].ttlMs <= 0) this.flashes.splice(i, 1);
    }

    for (let i = 0; i < this.nodes.length; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const nx = cx + Math.cos(ang) * RING_RADIUS;
      const ny = cy + Math.sin(ang) * RING_RADIUS;
      const node = this.nodes[i];
      node.x = nx;
      node.y = ny;

      const cfg = formation[i];
      const rt = engineState.slots[i];
      const meta = ELEMENT_META[cfg?.element ?? 'metal'];
      const equipped = Boolean(cfg?.skillId);
      const scale = Math.max(0.75, stepSpring(node.spring, dt));
      const pressure = rt?.pressure ?? 0;

      node.outer
        .setPosition(nx, ny)
        .setScale(scale)
        .setRadius(equipped ? 8.5 + Math.min(3, pressure * 0.6) : 6.5)
        .setFillStyle(equipped ? 0x0b1220 : 0x0f172a, equipped ? 0.92 : 0.45)
        .setStrokeStyle(equipped ? 2.2 : 1.4, meta.hex, equipped ? 1 : 0.45);

      node.core
        .setPosition(nx, ny)
        .setScale(scale)
        .setRadius(equipped ? 4.8 : 2.8)
        .setFillStyle(equipped ? meta.coreHex : meta.hex, equipped ? 1 : 0.35);

      if (equipped && rt?.annihilationLoaded) {
        const pulse = 1 + Math.sin(this.animTime * 16) * 0.14;
        node.loadRing
          .setPosition(nx, ny)
          .setScale(pulse)
          .setStrokeStyle(2.2, 0xff7a26, 0.92)
          .setVisible(true);
      } else {
        node.loadRing.setVisible(false);
      }

      if (equipped && pressure > 0) {
        node.pressureBadge.setPosition(nx, ny - 14).setText(`+${pressure}`).setVisible(true);
      } else {
        node.pressureBadge.setVisible(false);
      }
    }

    this.drawEdges(formation, edges);
  }

  private drawEdges(
    formation: readonly FormationSlotConfig[],
    edges: readonly PentagonEdgeInfo[],
  ): void {
    this.edgeGfx.clear();

    for (const edge of edges) {
      const a = this.nodes[edge.u];
      const b = this.nodes[edge.v];
      if (!a || !b) continue;

      if (!edge.active || edge.kind === 'none') {
        this.edgeGfx.lineStyle(1, 0x334155, 0.22).lineBetween(a.x, a.y, b.x, b.y);
        continue;
      }

      const flash = this.findFlash(edge.u, edge.v);
      const boost = flash ? flash.ttlMs / 260 : 0;

      if (edge.kind === 'same') {
        // 同源粗光轨：双层高亮能量轨道
        const meta = ELEMENT_META[formation[edge.u].element];
        this.edgeGfx.lineStyle(6 + boost * 2, meta.hex, 0.32 + boost * 0.25).lineBetween(a.x, a.y, b.x, b.y);
        this.edgeGfx.lineStyle(2.6, meta.coreHex, 0.92).lineBetween(a.x, a.y, b.x, b.y);
      } else if (edge.kind === 'generate') {
        // 相生流动光丝：从 from 流向 to 的光丝与流动光珠
        const fromNode = this.nodes[edge.from];
        const toNode = this.nodes[edge.to];
        const meta = ELEMENT_META[formation[edge.from].element];
        this.edgeGfx
          .lineStyle(2 + boost * 2.4, meta.hex, 0.55 + boost * 0.4)
          .lineBetween(fromNode.x, fromNode.y, toNode.x, toNode.y);
        for (let k = 0; k < 3; k++) {
          const t = (this.animTime * 1.45 + k / 3) % 1;
          const bx = fromNode.x + (toNode.x - fromNode.x) * t;
          const by = fromNode.y + (toNode.y - fromNode.y) * t;
          this.edgeGfx.fillStyle(meta.coreHex, 0.95).fillCircle(bx, by, 2.3 + boost * 1.3);
        }
      } else {
        // 相克跳动电弧：外层橙金光晕 + 内层跳动锯齿电丝
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const pts: { x: number; y: number }[] = [{ x: a.x, y: a.y }];
        const segs = 4;
        for (let s = 1; s < segs; s++) {
          const u = s / segs;
          const phase = ((this.arcJitterSeed + edge.u * 7 + s * 13) % 5) - 2;
          const jitter = phase * (2.2 + boost * 2.5);
          pts.push({ x: a.x + dx * u + nx * jitter, y: a.y + dy * u + ny * jitter });
        }
        pts.push({ x: b.x, y: b.y });
        this.strokePolyline(pts, 4.2 + boost * 2.5, 0xff7a26, 0.45 + boost * 0.45);
        this.strokePolyline(pts, 1.6 + boost * 1.2, 0xfffbe0, 0.95);
      }
    }
  }

  private strokePolyline(
    pts: readonly { x: number; y: number }[],
    width: number,
    color: number,
    alpha: number,
  ): void {
    this.edgeGfx.lineStyle(width, color, alpha).beginPath().moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) this.edgeGfx.lineTo(pts[i].x, pts[i].y);
    this.edgeGfx.strokePath();
  }

  private findFlash(u: number, v: number): EdgePulseFlash | undefined {
    return this.flashes.find(
      (f) => (f.from === u && f.to === v) || (f.from === v && f.to === u),
    );
  }
}
