import { Particles, P, Rng, fit, smooth, ease, sparkle, TAU, WHITE } from "../../core/index.js";
import { TRIGRAMS, drawOctagon, drawTaiji, glowCircle } from "./_lib.js";

export const meta = {
  name: "Bagua Array",
  desc: "Top-down glowing octagonal Bagua formation with all 8 classical trigrams, central Taiji Yin-Yang disc and rising spirit motes.",
  tags: ["xianxia", "bagua", "formation", "one-shot"],
  size: [128, 128],
  origin: [64, 64],
  duration: 0.7,
  loop: false,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 17,
  },
};

export function create(o) {
  const C = fit(o.palette, 6), R = new Rng(o.seed);
  const ps = new Particles({ rng: R, ground: () => 999, sparks: [WHITE, C[4], C[3], C[2]] });
  let t = 0, burstDone = false;
  return {
    update(dt) {
      t += dt;
      if (!burstDone && t >= 0.08) {
        burstDone = true;
        for (let i = 0; i < 24; i++) {
          const a = (i * TAU) / 24 + R.range(-0.1, 0.1), sp = R.range(45, 115);
          ps.spawn(P.MOTE, Math.cos(a) * 18, Math.sin(a) * 18, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.25, 0.55), R.chance(0.5) ? WHITE : C[4], 0.7);
        }
      }
      ps.update(dt);
    },
    draw(p) {
      const D = meta.duration, u = t / D;
      if (u >= 0.99) return;
      const grow = ease.outCubic(Math.min(1, u / 0.35));
      const alpha = 1 - smooth(0.58, 0.98, u);
      const outerR = 57.5 * (0.45 + 0.55 * grow);
      const innerR = outerR * 0.62;
      const taijiR = outerR * 0.29;
      const rot = t * 0.55;

      p.fade = alpha;
      p.glow(0, 0, outerR * 1.15, C[3], 0.22 * alpha);
      drawOctagon(p, 0, 0, outerR, rot, WHITE, C[3], 0.32 * alpha);
      drawOctagon(p, 0, 0, outerR - 2.2, rot, C[4], C[2], 0.15 * alpha);
      drawOctagon(p, 0, 0, innerR, rot, C[3], C[2], 0.2 * alpha);
      glowCircle(p, 0, 0, taijiR + 2, 1.3, C[3], WHITE, 0.22 * alpha);

      // All 8 classical trigrams between innerR and outerR
      for (let k = 0; k < 8; k++) {
        const ang = rot + (k * TAU) / 8 - Math.PI / 2;
        const ux = Math.cos(ang), uy = Math.sin(ang), tx = -uy, ty = ux;
        const halfLen = 8.2 * grow;
        for (let b = 0; b < 3; b++) {
          const br = innerR + (outerR - innerR) * (0.28 + b * 0.24);
          const bx = ux * br, by = uy * br;
          if (TRIGRAMS[k][b]) {
            p.line(bx - tx * halfLen, by - ty * halfLen, bx + tx * halfLen, by + ty * halfLen, WHITE);
            p.glowLine(bx - tx * halfLen, by - ty * halfLen, bx + tx * halfLen, by + ty * halfLen, 3, C[3], 0.18);
          } else {
            const gap = 2.1 * grow;
            p.line(bx - tx * halfLen, by - ty * halfLen, bx - tx * gap, by - ty * gap, C[4]);
            p.line(bx + tx * gap, by + ty * gap, bx + tx * halfLen, by + ty * halfLen, C[4]);
          }
        }
        if (u < 0.55) {
          const sx = ux * outerR, sy = uy * outerR;
          p.glow(sx, sy, 5, C[4], 0.35 * (1 - u / 0.55));
        }
      }

      drawTaiji(p, 0, 0, taijiR, -rot * 1.8, WHITE, C[1], C[4], alpha);
      if (u < 0.25) sparkle(p, 0, 0, 9 * (1 - u / 0.25), WHITE, C[4], 0.8);
      ps.draw(p);
    },
  };
}
