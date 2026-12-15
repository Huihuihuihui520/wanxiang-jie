import { fit, cycle, sparkle, TAU, WHITE } from "../../core/index.js";
import { drawOctagon, glowCircle } from "./_lib.js";

export const meta = {
  name: "Star Astrolabe",
  desc: "Top-down Xianxia Star-Track Astrolabe with rotating bronze-jade rings, trigram studs and orbiting star jewels.",
  tags: ["xianxia", "astrolabe", "turret", "loop"],
  size: [56, 56],
  origin: [28, 28],
  duration: 1.2,
  loop: true,
  fps: 20,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 31,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D, rot = ph * TAU;
  p.glow(0, 0, 24, C[2], 0.3);
  glowCircle(p, 0, 0, 19, 1.3, C[3], WHITE, 0.25);
  drawOctagon(p, 0, 0, 14, rot * 0.5, C[4], C[3], 0.22);

  // Rotating pointer arms & cardinal compass runes
  for (let k = 0; k < 4; k++) {
    const a = rot + (k * TAU) / 4;
    const x0 = Math.cos(a) * 5, y0 = Math.sin(a) * 5;
    const x1 = Math.cos(a) * 19, y1 = Math.sin(a) * 19;
    p.line(x0, y0, x1, y1, C[3]);
    p.glowLine(x0, y0, x1, y1, 3, C[3], 0.25);
    sparkle(p, x1, y1, 2.2, WHITE, C[4], 0.55);
  }
  // Core star crystal
  glowCircle(p, 0, 0, 5, 1.5, WHITE, WHITE, 0.5);
  sparkle(p, 0, 0, 3.6 + Math.sin(ph * TAU * 2) * 0.8, WHITE, C[4], 0.8);
}
