// Shared top-down helpers for 《万象界》 Xianxia pixelfx effects (MIT License)
import { clamp, TAU, WHITE } from "../../core/index.js";

export const TRIGRAMS = [
  [1, 1, 1], // 乾
  [0, 1, 1], // 兑
  [1, 0, 1], // 离
  [0, 0, 1], // 震
  [0, 0, 0], // 坤
  [1, 0, 0], // 艮
  [0, 1, 0], // 坎
  [1, 1, 0], // 巽
];

/** Top-down glowing ring painted via sub-pixel distance falloff + additive light. */
export function glowCircle(p, cx, cy, r, w, col, bright, glowAlpha = 0.28) {
  if (r < 1) return;
  const B = r + w + 2;
  p.shade(cx - B, cy - B, cx + B, cy + B, (x, y, out) => {
    const d = Math.abs(Math.hypot(x - cx, y - cy) - r);
    if (d > w) return;
    const k = 1 - d / w;
    out.c = k > 0.65 ? bright : col;
    out.a = Math.min(1, k * 1.25);
  });
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    p.glow(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5 + w * 2, col, glowAlpha);
  }
}

/** Smooth octagon perimeter with optional glow halo. */
export function drawOctagon(p, cx, cy, r, rot, col, glowCol, glowAmt = 0.25) {
  const pts = Array.from({ length: 8 }, (_, k) => {
    const a = rot + (k * TAU) / 8 + Math.PI / 8;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
  for (let k = 0; k < 8; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % 8];
    p.line(ax, ay, bx, by, col);
    if (glowAmt > 0) p.glowLine(ax, ay, bx, by, 5, glowCol, glowAmt);
  }
}

/** Shaded filled Taiji Yin-Yang disc at true top-down 1:1 ratio. */
export function drawTaiji(p, cx, cy, r, rot, yangCol, yinCol, rimCol, alpha = 1) {
  if (r < 2) return;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  p.shade(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, (x, y, out) => {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d > r + 0.5) return;
    if (d > r - 1.1) { out.c = rimCol; out.a = alpha; return; }
    const rx = dx * cr + dy * sr, ry = -dx * sr + dy * cr;
    const dTop = Math.hypot(rx, ry + r * 0.5), dBot = Math.hypot(rx, ry - r * 0.5);
    if (dTop <= Math.max(1.2, r * 0.18)) { out.c = yinCol; out.a = alpha; return; }
    if (dBot <= Math.max(1.2, r * 0.18)) { out.c = WHITE; out.a = alpha; return; }
    if (dTop <= r * 0.5) { out.c = yangCol; out.a = alpha; return; }
    if (dBot <= r * 0.5) { out.c = yinCol; out.a = alpha * 0.9; return; }
    out.c = rx >= 0 ? yangCol : yinCol;
    out.a = rx >= 0 ? alpha : alpha * 0.9;
  });
  p.glow(cx, cy, r * 1.4, rimCol, 0.25 * alpha);
}
