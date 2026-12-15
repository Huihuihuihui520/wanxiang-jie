import { Particles, P, Rng, fit, clamp, smooth, ease, sparkle, crystal, TAU, WHITE } from "../../core/index.js";
import { drawOctagon, glowCircle } from "./_lib.js";

export const meta = {
  name: "Elemental Reaction Burst",
  desc: "1:1 top-down elemental overcoming explosion with Particles sparks, glowing shockwaves, crystals/blades and central flash.",
  tags: ["xianxia", "reaction", "explosion", "one-shot"],
  size: [148, 148],
  origin: [74, 74],
  duration: 0.65,
  loop: false,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#103860", "#227cc0", "#3cc8f5", "#ff9e44", "#ffe4a8", "#ffffff"],
    kind: "water_fire",
    seed: 61,
  },
};

const RMAX = 58;

export function create(o) {
  const C = fit(o.palette, 6), R = new Rng(o.seed);
  const ps = new Particles({ rng: R, ground: () => 999, sparks: [WHITE, C[4], C[3], C[2]], haze: C[3] });
  let t = 0, didSpawn = false;
  return {
    update(dt) {
      t += dt;
      if (!didSpawn) {
        didSpawn = true;
        for (let i = 0; i < 42; i++) {
          const a = (i * TAU) / 42 + R.range(-0.15, 0.15), sp = R.range(85, 220);
          ps.spawn(P.SPARK, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.18, 0.44));
        }
        for (let i = 0; i < 22; i++) {
          const a = R.range(0, TAU), sp = R.range(30, 105);
          ps.spawn(P.MOTE, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.28, 0.56), R.chance(0.5) ? C[3] : C[4], 0.9);
        }
      }
      ps.update(dt);
    },
    draw(p) {
      const D = meta.duration, u = t / D;
      if (u >= 0.99) return;
      const expand = ease.outCubic(clamp(u / 0.55)), fade = 1 - smooth(0.48, 0.98, u);
      const r = 8 + (RMAX - 8) * expand;
      p.fade = fade;
      p.glow(0, 0, r * 1.2, C[3], 0.36 * fade);
      glowCircle(p, 0, 0, r, 2.5 * (1 - u * 0.4), C[2], C[4], 0.36 * fade);
      glowCircle(p, 0, 0, r * 0.62, 1.6, C[3], WHITE, 0.3 * fade);

      if (o.kind === "water_fire") {
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6 + u * 2.1;
          p.disc(Math.cos(a) * (r * 0.72), Math.sin(a) * (r * 0.72), 6.5, i % 2 ? C[3] : C[4], 0.42 * fade);
        }
      } else if (o.kind === "wood_earth") {
        drawOctagon(p, 0, 0, r * 0.92, u * 0.6, C[4], C[2], 0.32 * fade);
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6 + u * 0.5;
          crystal(p, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 11 * fade, 5, 0, C, { white: u < 0.12 });
        }
      } else if (o.kind === "metal_wood" || o.kind === "fire_metal") {
        for (let k = 0; k < 8; k++) {
          const a = (k * TAU) / 8 + u * (o.kind === "metal_wood" ? 2.4 : 0.4);
          p.glowLine(Math.cos(a) * (r * 0.35), Math.sin(a) * (r * 0.35), Math.cos(a) * r, Math.sin(a) * r, 5, k % 2 ? C[3] : C[4], 0.5 * fade);
          if (o.kind === "fire_metal") p.disc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 5, C[1], 0.3 * fade);
        }
      } else {
        for (let k = 0; k < 8; k++) {
          const a = (k * TAU) / 8 - u * 1.4;
          sparkle(p, Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, 2.5 * fade, WHITE, C[3], 0.7 * fade);
        }
      }
      if (u < 0.28) sparkle(p, 0, 0, 13 * (1 - u / 0.28), WHITE, C[4], 0.95);
      ps.draw(p);
    },
  };
}
