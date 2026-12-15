import { fit, sparkle, TAU, WHITE } from "../../core/index.js";
import { drawOctagon } from "./_lib.js";

export const meta = {
  name: "Xuanjia Shield Plate",
  desc: "Beveled octagonal Xianxia shield plate with pulsing bronze-jade runes and bright outer light.",
  tags: ["xianxia", "shield", "guard", "loop"],
  size: [36, 36],
  origin: [18, 18],
  duration: 0.8,
  loop: true,
  fps: 20,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 43,
  },
};

const D = meta.duration, R = 12;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  p.glow(0, 0, 17, C[2], 0.35);
  p.shade(-R, -R, R, R, (x, y, out) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    if (Math.max(ax, ay, (ax + ay) * 0.707) <= R - 1) {
      out.c = Math.abs(ax - ay) < 1.3 ? WHITE : C[2];
      out.a = 0.85;
    }
  });
  drawOctagon(p, 0, 0, R, 0, WHITE, C[3], 0.35);
  drawOctagon(p, 0, 0, R * 0.52, Math.PI / 8, C[4], C[3], 0.2);
  const pulse = 0.65 + 0.35 * Math.sin(ph * TAU * 2);
  sparkle(p, 0, 0, 3.2 * pulse, WHITE, C[4], 0.75 * pulse);
}
