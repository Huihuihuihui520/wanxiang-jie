// Adapted smear arc recipe from pixelfx melee/sword-slash.js (MIT) for top-down 110° whisk sweep.
import { Particles, P, Rng, fit, clamp, smooth, ease, sparkle, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Whisk Sweep",
  desc: "True 110-degree top-down Daoist horsetail whisk qi arc with silk smears, glowing rim and swept motes.",
  tags: ["xianxia", "whisk", "sweep", "one-shot"],
  size: [144, 184],
  origin: [24, 92],
  duration: 0.45,
  loop: false,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#1e2b45", "#3d5e8c", "#74a4d6", "#b2d6f5", "#e6f4ff", "#ffffff"],
    seed: 23,
  },
};

const MAX_R = 98, A0 = -Math.PI * (55 / 180), A1 = Math.PI * (55 / 180);

function drawArcSmear(p, C, aStart, span, width, age) {
  if (span < 0.03 || width < 0.4) return;
  const n = C.length;
  p.shade(-4, -MAX_R - 4, MAX_R + 4, MAX_R + 4, (x, y, out) => {
    const r = Math.hypot(x, y);
    if (r > MAX_R + 0.5 || r < MAX_R - width - 2) return;
    const ang = Math.atan2(y, x);
    let u = ang - aStart;
    while (u < 0) u += TAU;
    if (u > span) return;
    const v = u / span;
    const w = width * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.8)), 0.55);
    if (w < 0.4) return;
    const q = (MAX_R - r) / w;
    if (q < 0 || q > 1) return;
    const rib = Math.sin(q * 16 + v * 6) > 0.3 ? -1 : 0;
    const ci = q < 0.25 && age < 0.55 ? 0 : Math.round(q * (n - 1) * 0.78 + age * 2.2 - v * 0.6 + rib);
    out.c = C[n - 1 - clamp(ci, 0, n - 1)];
    out.a = Math.min(1, v / 0.35);
  });
  for (let u = 0; u <= span; u += 0.22) {
    const a = aStart + u, r = MAX_R - width * 0.35;
    p.glow(Math.cos(a) * r, Math.sin(a) * r, 8, C[3], 0.28 * (1 - age));
  }
}

export function create(o) {
  const C = fit(o.palette, 6), Rg = new Rng(o.seed);
  const ps = new Particles({ rng: Rg, ground: () => 999, sparks: [WHITE, C[4], C[3], C[2]] });
  let t = 0, sparked = false;
  return {
    update(dt) {
      t += dt;
      if (!sparked && t >= 0.06) {
        sparked = true;
        for (let i = 0; i < 22; i++) {
          const a = Rg.range(A0, A1), r = Rg.range(MAX_R * 0.65, MAX_R), sp = Rg.range(40, 120);
          ps.spawn(P.MOTE, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * sp, Math.sin(a) * sp, Rg.range(0.18, 0.38), Rg.chance(0.5) ? WHITE : C[4], 0.8);
        }
      }
      ps.update(dt);
    },
    draw(p) {
      const D = meta.duration, u = t / D;
      if (u >= 0.99) return;
      const span = A1 - A0, head = ease.outExpo(clamp(t / 0.1)), tail = smooth(0.14, D * 0.95, t);
      if (tail < 1) {
        drawArcSmear(p, C, A0 + span * tail, span * (head - tail), 34 * (1 - tail * 0.45), u);
        drawArcSmear(p, C, A0 + span * tail * 0.9, span * (head - tail * 0.9) * 0.9, 14 * (1 - tail * 0.5), u + 0.15);
      }
      // Radiating horsetail silk filaments
      if (u < 0.7) {
        const fA = 1 - u / 0.7;
        for (let k = -2; k <= 2; k++) {
          const a = k * 0.34, r0 = 10, r1 = MAX_R * (0.45 + head * 0.45);
          p.glowLine(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1, 4, C[3], 0.25 * fA);
        }
      }
      if (u < 0.28) sparkle(p, 4, 0, 5 * (1 - u / 0.28), WHITE, C[4], 0.7);
      ps.draw(p);
    },
  };
}
